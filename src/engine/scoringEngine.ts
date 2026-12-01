/**
 * DETERMINISTIC CLINICAL SCORING ENGINE
 *
 * CRITICAL RULE:
 * Gemini must NEVER invent, modify, estimate, or infer a clinical score.
 * Scores must come strictly from a predefined question-and-answer scoring configuration.
 * The scoring engine is completely deterministic arithmetic and lookups.
 *
 * Notice:
 * Option number and score are NOT necessarily the same.
 * Example: Option 1 -> Score 0, Option 4 -> Score 3.
 * score = configured_score_for_selected_option (NEVER score = option_number)
 */

import {
  AnswerOption,
  InstrumentConfig,
  InterpretationThreshold,
  QuestionScoreRecord,
  ScreeningQuestion,
  SessionScoringObject,
  SubscaleRule,
  SubscaleScoreResult,
} from '../types/clinical';

export class DeterministicScoringEngine {
  /**
   * Look up the configured score for a given question and selected option ID.
   * Deterministic O(n) or O(1) lookup on configured options.
   * Throws error if option ID is not configured.
   */
  public static mapOptionToScore(
    question: ScreeningQuestion,
    selectedOptionId: number
  ): { score: number; option: AnswerOption } {
    const matchedOption = question.options.find(
      (opt) => opt.option_id === selectedOptionId
    );

    if (!matchedOption) {
      throw new Error(
        `Deterministic Engine Error: Option ID ${selectedOptionId} is not configured for question ${question.question_id} (${question.question_name}). Valid options are: ${question.options.map((o) => o.option_id).join(', ')}`
      );
    }

    // Explicitly return configured score - NEVER assign option_id as score
    return {
      score: matchedOption.score,
      option: matchedOption,
    };
  }

  /**
   * Calculate total score deterministically:
   * total_score = sum(all_question_scores)
   * Does NOT round, estimate, or infer.
   */
  public static calculateTotalScore(records: QuestionScoreRecord[]): number {
    let total = 0;
    for (const record of records) {
      if (record.answered) {
        if (typeof record.score !== 'number' || isNaN(record.score)) {
          throw new Error(
            `Deterministic Engine Error: Invalid score value "${record.score}" for question ${record.question_id}`
          );
        }
        total += record.score;
      }
    }
    return total;
  }

  /**
   * Calculate subscale/section scores based on instrument configuration rules.
   * Also computes exact average rating (subset total / number of items),
   * per-subset severity classification, and Suggested Target compliance when configured.
   */
  public static calculateSubscales(
    records: QuestionScoreRecord[],
    subscales: SubscaleRule[]
  ): SubscaleScoreResult[] {
    const recordMap = new Map<string, QuestionScoreRecord>();
    for (const r of records) {
      recordMap.set(r.question_id, r);
    }

    return subscales.map((rule) => {
      let subscaleScore = 0;
      let answeredCount = 0;
      for (const qid of rule.question_ids) {
        const record = recordMap.get(qid);
        if (record && record.answered) {
          subscaleScore += record.score;
          answeredCount += 1;
        }
      }

      const itemCount = rule.question_ids.length;
      const percentage =
        rule.max_score > 0
          ? Math.round((subscaleScore / rule.max_score) * 100)
          : 0;
      const averageRating =
        itemCount > 0 ? Number((subscaleScore / itemCount).toFixed(2)) : 0;

      // Match exact per-subset threshold if configured (e.g. SNAP-IV 26-item PDF rules)
      let severity: string | undefined;
      let badgeColor: string | undefined;
      if (rule.thresholds && rule.thresholds.length > 0) {
        const matched =
          rule.thresholds.find(
            (th) => subscaleScore >= th.min_score && subscaleScore <= th.max_score
          ) ||
          (subscaleScore < rule.thresholds[0].min_score
            ? rule.thresholds[0]
            : rule.thresholds[rule.thresholds.length - 1]);
        severity = matched.severity;
        badgeColor = matched.badge_color;
      }

      const meetsSuggestedTarget =
        typeof rule.suggested_target_max_exclusive === 'number'
          ? subscaleScore < rule.suggested_target_max_exclusive
          : undefined;

      return {
        subscale_id: rule.subscale_id,
        name: rule.name,
        score: subscaleScore,
        max_score: rule.max_score,
        percentage,
        item_count: itemCount,
        answered_count: answeredCount,
        average_rating: averageRating,
        severity,
        badge_color: badgeColor,
        suggested_target_label: rule.suggested_target_label,
        meets_suggested_target: meetsSuggestedTarget,
      };
    });
  }

  /**
   * Determine interpretation category strictly from predefined thresholds.
   * For subset-based Suggested Target scales (such as SNAP-IV 26-Item),
   * evaluates each configured subset against its exact Suggested Target and
   * severity thresholds rather than relying solely on the summed total.
   */
  public static determineInterpretation(
    instrument: InstrumentConfig,
    totalScore: number,
    subscaleScores?: SubscaleScoreResult[]
  ): InterpretationThreshold {
    const hasSuggestedTargetSubscales =
      Array.isArray(subscaleScores) &&
      subscaleScores.length > 0 &&
      instrument.subscales.some(
        (s) =>
          typeof s.suggested_target_max_exclusive === 'number' ||
          (s.thresholds && s.thresholds.length > 0)
      );

    if (hasSuggestedTargetSubscales && subscaleScores) {
      const aboveTarget = subscaleScores.filter(
        (s) => s.meets_suggested_target === false
      );
      const withinTarget = subscaleScores.filter(
        (s) => s.meets_suggested_target === true
      );

      const severityRank = (sev?: string): number => {
        const normalized = (sev || '').toLowerCase();
        if (normalized.includes('severe')) return 3;
        if (normalized.includes('moderate')) return 2;
        if (normalized.includes('mild')) return 1;
        return 0;
      };

      let maxRank = 0;
      for (const s of subscaleScores) {
        const rank = severityRank(s.severity);
        if (rank > maxRank) maxRank = rank;
      }

      const subsetBreakdownText = subscaleScores
        .map((s) => {
          const avgText =
            typeof s.average_rating === 'number'
              ? ` (avg ${s.average_rating.toFixed(2)})`
              : '';
          const targetState =
            s.meets_suggested_target === true
              ? 'Within Suggested Target'
              : s.meets_suggested_target === false
              ? 'Above Suggested Target'
              : '';
          return `${s.name}: ${s.score}/${s.max_score}${avgText} — ${s.severity || 'Assessed'}${targetState ? ` [${targetState}]` : ''}`;
        })
        .join('; ');

      if (aboveTarget.length === 0) {
        return {
          min_score: 0,
          max_score: instrument.max_possible_score,
          severity: 'Within Suggested Targets (Symptoms Not Clinically Significant)',
          clinical_summary: `All ${withinTarget.length} SNAP-IV subsets meet Suggested Targets. ${subsetBreakdownText}.`,
          patient_explanation:
            'All three categories (Inattention, Hyperactivity/Impulsivity, and Opposition/Defiance) are within the Suggested Targets (<13/27 for inattention, <13/27 for hyperactivity/impulsivity, and <8/24 for oppositional defiant disorder), indicating symptoms are not clinically significant.',
          recommendation:
            'This screening is not a clinical diagnosis. Continue supportive routines and consult a healthcare professional if any concerns arise.',
          color: 'emerald',
          badge_color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      }

      const elevatedNames = aboveTarget
        .map((s) => `${s.name} (${s.score}/${s.max_score}, ${s.severity || 'Elevated'})`)
        .join(', ');

      if (maxRank >= 3) {
        return {
          min_score: 0,
          max_score: instrument.max_possible_score,
          severity: 'Above Suggested Target — Severe Symptoms',
          clinical_summary: `Above Suggested Target in: ${elevatedNames}. Full breakdown: ${subsetBreakdownText}.`,
          patient_explanation: `Scores exceed the SNAP-IV Suggested Targets in ${elevatedNames}. This screening is not a clinical diagnosis, but these severe-range results warrant prompt professional evaluation.`,
          recommendation:
            'Share this complete subset breakdown, average ratings, and Suggested Targets comparison with a pediatrician, child psychiatrist, or qualified ADHD specialist.',
          color: 'rose',
          badge_color: 'bg-rose-50 text-rose-800 border-rose-200',
        };
      }

      if (maxRank === 2) {
        return {
          min_score: 0,
          max_score: instrument.max_possible_score,
          severity: 'Above Suggested Target — Moderate Symptoms',
          clinical_summary: `Above Suggested Target in: ${elevatedNames}. Full breakdown: ${subsetBreakdownText}.`,
          patient_explanation: `Scores exceed the SNAP-IV Suggested Targets in ${elevatedNames}. While this screening is not a clinical diagnosis, discussing these moderate-range results with a healthcare professional is recommended.`,
          recommendation:
            'Review the subset scores, average ratings, and Suggested Targets with a qualified clinician or behavioral health specialist.',
          color: 'orange',
          badge_color: 'bg-orange-50 text-orange-800 border-orange-200',
        };
      }

      return {
        min_score: 0,
        max_score: instrument.max_possible_score,
        severity: 'Above Suggested Target — Mild Symptoms',
        clinical_summary: `Above Suggested Target in: ${elevatedNames}. Full breakdown: ${subsetBreakdownText}.`,
        patient_explanation: `Scores exceed the SNAP-IV Suggested Targets in ${elevatedNames}. This screening is not a diagnosis; sharing these mild-range subset scores with a healthcare professional can help clarify next steps.`,
        recommendation:
          'Discuss the subset scores and Suggested Targets with a pediatrician, counselor, or qualified healthcare provider.',
        color: 'amber',
        badge_color: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }

    for (const threshold of instrument.interpretation_thresholds) {
      if (
        totalScore >= threshold.min_score &&
        totalScore <= threshold.max_score
      ) {
        return threshold;
      }
    }

    // Fallback boundary safety
    if (instrument.interpretation_thresholds.length > 0) {
      if (
        totalScore < instrument.interpretation_thresholds[0].min_score
      ) {
        return instrument.interpretation_thresholds[0];
      }
      return instrument.interpretation_thresholds[
        instrument.interpretation_thresholds.length - 1
      ];
    }

    return {
      min_score: 0,
      max_score: 100,
      severity: 'Completed',
      clinical_summary: `Total score: ${totalScore}`,
      patient_explanation: `Your assessment total score is ${totalScore}.`,
      recommendation:
        'Please review results with a qualified healthcare provider.',
      color: 'slate',
      badge_color: 'bg-slate-100 text-slate-800 border-slate-300',
    };
  }

  /**
   * Generates an audit report verifying that:
   * 1. Every question's score matches its configured option score.
   * 2. Proves that score != option_id where configured differently.
   * 3. Confirms total_score = sum(scores) without deviation.
   */
  public static auditSession(
    session: SessionScoringObject,
    instrument: InstrumentConfig
  ): {
    isValid: boolean;
    auditLog: {
      question_id: string;
      question_name: string;
      selected_option: number;
      recorded_score: number;
      expected_score: number;
      is_option_different_from_score: boolean;
      status: 'VERIFIED' | 'MISMATCH';
    }[];
    expectedTotal: number;
    recordedTotal: number;
    totalStatus: 'VERIFIED' | 'MISMATCH';
    mathFormula: string;
  } {
    const questionMap = new Map<string, ScreeningQuestion>();
    for (const q of instrument.questions) {
      questionMap.set(q.question_id, q);
    }

    let calculatedSum = 0;
    let allValid = true;
    const auditLog: {
      question_id: string;
      question_name: string;
      selected_option: number;
      recorded_score: number;
      expected_score: number;
      is_option_different_from_score: boolean;
      status: 'VERIFIED' | 'MISMATCH';
    }[] = [];

    for (const qRecord of session.questions) {
      if (!qRecord.answered) continue;
      const question = questionMap.get(qRecord.question_id);
      if (!question) {
        allValid = false;
        continue;
      }

      const matchedOption = question.options.find(
        (o) => o.option_id === qRecord.selected_option
      );
      const expectedScore = matchedOption ? matchedOption.score : -1;
      calculatedSum += qRecord.score;

      const isVerified = matchedOption && qRecord.score === expectedScore;
      if (!isVerified) allValid = false;

      auditLog.push({
        question_id: qRecord.question_id,
        question_name: qRecord.question_name,
        selected_option: qRecord.selected_option,
        recorded_score: qRecord.score,
        expected_score: expectedScore,
        is_option_different_from_score:
          qRecord.selected_option !== qRecord.score,
        status: isVerified ? 'VERIFIED' : 'MISMATCH',
      });
    }

    const totalStatus =
      calculatedSum === session.total_score ? 'VERIFIED' : 'MISMATCH';
    if (totalStatus === 'MISMATCH') allValid = false;

    const mathFormula = session.questions
      .filter((q) => q.answered)
      .map((q) => `${q.score}`)
      .join(' + ') + ` = ${calculatedSum}`;

    return {
      isValid: allValid,
      auditLog,
      expectedTotal: calculatedSum,
      recordedTotal: session.total_score,
      totalStatus,
      mathFormula,
    };
  }
}
