import React, { useState } from 'react';
import {
  FileSpreadsheet,
  CheckCircle2,
  Calendar,
  Layers,
  ChevronDown,
  ChevronUp,
  Stethoscope,
  Activity,
  Award,
  Sparkles,
  Info,
} from 'lucide-react';
import { IndividualRecord, PatientProfile, SessionScoringObject } from '../types/clinical';
import { AVAILABLE_INSTRUMENTS, SNAP_IV_26_CONFIG } from '../data/instruments';
import { generateClinicianAuditExcel } from '../utils/reportExporter';

export interface CompletedTestItem {
  id: string;
  instrumentId: string;
  testName: string;
  version: string;
  dateOfTest: string;
  totalQuestions: number;
  symptomFreeCount: number; // Score == 0 (non-endorsed / symptom-free)
  elevatedSymptomsCount: number; // Score > 0 (symptom endorsed)
  finalScore: number;
  maxScore: number;
  percentageScore: number;
  status: 'Completed';
  severity: string;
  badgeColor?: string;
  session: SessionScoringObject;
}

interface TestScoresSectionProps {
  currentProfile?: PatientProfile | null;
  depressionSession?: SessionScoringObject | null;
  anxietySession?: SessionScoringObject | null;
  allRecords: IndividualRecord[];
  onSelectSessionToAudit?: (session: SessionScoringObject) => void;
  highlightedTestId?: string | null;
  hasPaid: boolean;
  isPaymentExemptAdmin?: boolean;
}

export const TestScoresSection: React.FC<TestScoresSectionProps> = ({
  currentProfile,
  depressionSession,
  anxietySession,
  allRecords,
  onSelectSessionToAudit,
  highlightedTestId,
  hasPaid,
  isPaymentExemptAdmin = false,
}) => {
  const [expandedTestId, setExpandedTestId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  // Helper to construct a CompletedTestItem from a SessionScoringObject
  const sessionToTestItem = (
    session: SessionScoringObject
  ): CompletedTestItem => {
    const matchedInstrument =
      AVAILABLE_INSTRUMENTS.find((inst) => inst.instrument_name === session.instrument) ||
      SNAP_IV_26_CONFIG;
    const isScoringConfigured = matchedInstrument.scoring_configured !== false;
    const maxScore = matchedInstrument.max_possible_score || 0;
    const questions = session.questions || [];
    const symptomFreeCount = questions.filter((q) => q.score === 0).length;
    const elevatedSymptomsCount = questions.filter((q) => q.score > 0).length;
    const finalScore = session.total_score;
    const percentageScore =
      isScoringConfigured && maxScore > 0
        ? Math.min(100, Math.round((finalScore / maxScore) * 100))
        : 0;

    return {
      id: session.session_id,
      instrumentId: matchedInstrument.instrument_id,
      testName: 'ADHD Test (SNAP-IV 26-Item Rating Scale)',
      version: session.instrument_version || matchedInstrument.version,
      dateOfTest: session.completed_at || session.started_at || new Date().toISOString(),
      totalQuestions: questions.length,
      symptomFreeCount,
      elevatedSymptomsCount,
      finalScore,
      maxScore,
      percentageScore,
      status: 'Completed',
      severity: isScoringConfigured
        ? session.interpretation?.severity || 'Assessed'
        : 'Scoring Pending',
      badgeColor: session.interpretation?.badge_color,
      session,
    };
  };

  // Payment status check (exempt admin is never labeled Paid)
  const isAdminExempt = Boolean(
    isPaymentExemptAdmin || currentProfile?.paymentStatus === 'admin_exempt'
  );
  const isPaymentVerified =
    !isAdminExempt &&
    (hasPaid ||
      currentProfile?.paymentStatus === 'paid' ||
      Boolean(currentProfile?.paymentScreenshot));

  // Compile unique completed tests for this patient
  const completedTests: CompletedTestItem[] = [];
  const seenIds = new Set<string>();

  // 1. Current active sessions in memory
  if (depressionSession && depressionSession.questions && depressionSession.questions.length > 0) {
    if (!seenIds.has(depressionSession.session_id)) {
      completedTests.push(sessionToTestItem(depressionSession));
      seenIds.add(depressionSession.session_id);
    }
  }

  // 2. Records from persistent ledger matching this patient
  const matchingRecords = allRecords.filter((r) => {
    if (
      currentProfile?.patientEmail &&
      r.patientEmail &&
      r.patientEmail.toLowerCase() === currentProfile.patientEmail.toLowerCase()
    ) {
      return true;
    }
    if (currentProfile?.fullName && r.patientName?.toLowerCase() === currentProfile.fullName.toLowerCase()) {
      return true;
    }
    if (
      currentProfile?.whatsappNumber &&
      currentProfile.whatsappNumber !== 'Not specified' &&
      currentProfile.whatsappNumber !== 'Admin Account' &&
      r.whatsappNumber === currentProfile.whatsappNumber
    ) {
      return true;
    }
    return false;
  });

  const recordsToLoad = matchingRecords;

  recordsToLoad.forEach((r) => {
    if (r.depressionTest?.session && !seenIds.has(r.depressionTest.session.session_id)) {
      completedTests.push(sessionToTestItem(r.depressionTest.session));
      seenIds.add(r.depressionTest.session.session_id);
    }
  });

  // Sort by date descending (latest test at top)
  completedTests.sort((a, b) => new Date(b.dateOfTest).getTime() - new Date(a.dateOfTest).getTime());

  const handleDownloadExcel = (test: CompletedTestItem) => {
    try {
      setIsExporting(test.id);
      generateClinicianAuditExcel({
        session: test.session,
        instrument: SNAP_IV_26_CONFIG,
      });
    } catch (e) {
      console.error('Failed to export test report:', e);
    } finally {
      setIsExporting(null);
    }
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <section
      id="patient-test-scores-section"
      className="bg-white border border-stone-200 rounded-3xl p-4 sm:p-6 shadow-2xs transition-all"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-stone-100 gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-50 border border-purple-200/80 flex items-center justify-center text-purple-800 shrink-0 shadow-2xs">
            <Award className="w-5 h-5 text-purple-700" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-stone-900 tracking-tight">Test Scores</h2>
              <span className="text-xs font-semibold text-stone-500">
                · {completedTests.length} {completedTests.length === 1 ? 'Record' : 'Records'}
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Verified clinical test results and symptom severity breakdown
            </p>
          </div>
        </div>

        {currentProfile?.fullName && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto text-xs text-stone-600 bg-stone-50 border border-stone-200 px-3 py-1.5 rounded-xl max-w-full">
            <span className="font-semibold text-stone-800">Patient:</span>
            <span className="break-words">{currentProfile.fullName}</span>
            {isAdminExempt ? (
              <span className="inline-flex items-center text-indigo-800 font-semibold ml-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 mr-1" />
                Admin Exempt
              </span>
            ) : isPaymentVerified ? (
              <span className="inline-flex items-center text-violet-800 font-semibold ml-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-violet-600 mr-1" />
                Paid
              </span>
            ) : null}
          </div>
        )}
      </div>

      {/* Content: Empty State or Cards List */}
      <div className="mt-5">
        {completedTests.length === 0 ? (
          /* Required Empty State */
          <div
            id="test-scores-empty-state"
            className="text-center py-10 px-4 rounded-2xl bg-stone-50/70 border border-dashed border-stone-200"
          >
            <div className="w-12 h-12 rounded-full bg-stone-100 mx-auto flex items-center justify-center text-stone-400 mb-3">
              <Activity className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-stone-700">No test results available yet.</p>
            <p className="text-xs text-stone-500 max-w-md mx-auto mt-1 leading-relaxed">
              {isAdminExempt
                ? 'Once you finish an assessment, your deterministic clinical test scores will automatically be saved and displayed here.'
                : 'Once you complete payment and finish an assessment, your deterministic clinical test scores will automatically be saved and displayed here.'}
            </p>
          </div>
        ) : (
          /* List of Completed Tests with Latest at Top */
          <div className="space-y-4">
            {completedTests.map((test, index) => {
              const isHighlighted = highlightedTestId === test.id || highlightedTestId === test.instrumentId;
              const isExpanded = expandedTestId === test.id;

              return (
                <div
                  key={test.id}
                  id={`test-score-card-${test.id}`}
                  className={`border rounded-2xl p-4 sm:p-5 transition-all ${
                    isHighlighted
                      ? 'border-purple-500 bg-purple-50/30 ring-2 ring-purple-500/30 shadow-xs'
                      : 'border-stone-200 hover:border-stone-300 bg-white'
                  }`}
                >
                  {/* Top Row: Test Name, Status, Date */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 border-b border-stone-100">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs font-mono font-bold text-stone-500">
                        #{index + 1}
                      </span>
                      <h3 className="text-sm sm:text-base font-bold text-stone-900 tracking-tight">
                        {test.testName}
                      </h3>
                      <span className="text-xs text-stone-400">·</span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-50 text-violet-800 border border-violet-200">
                        <CheckCircle2 className="w-3 h-3 text-violet-600" />
                        {test.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-stone-500 shrink-0">
                      <Calendar className="w-3.5 h-3.5 text-stone-400" />
                      <span>{formatDate(test.dateOfTest)}</span>
                    </div>
                  </div>

                  {/* Primary Metrics Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
                    {/* Final Score */}
                    <div className="p-3 rounded-xl bg-stone-50/80 border border-stone-100">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
                        Final Score
                      </span>
                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-2xl font-extrabold font-mono text-stone-900 tabular-nums">
                          {test.maxScore > 0 ? test.finalScore : 'Pending'}
                        </span>
                        {test.maxScore > 0 && (
                          <span className="text-xs font-mono text-stone-500">/ {test.maxScore}</span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-stone-600 mt-0.5 block">
                        {test.severity}
                      </span>
                    </div>

                    {/* Percentage Score */}
                    <div className="p-3 rounded-xl bg-stone-50/80 border border-stone-100">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
                        Percentage Score
                      </span>
                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-2xl font-extrabold font-mono text-purple-800 tabular-nums">
                          {test.maxScore > 0 ? `${test.percentageScore}%` : 'Pending'}
                        </span>
                      </div>
                      <span className="text-[11px] text-stone-500 mt-0.5 block">Of maximum scale</span>
                    </div>

                    {/* Total Questions */}
                    <div className="p-3 rounded-xl bg-stone-50/80 border border-stone-100">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
                        Total Questions
                      </span>
                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-2xl font-extrabold font-mono text-stone-900 tabular-nums">
                          {test.totalQuestions}
                        </span>
                        <span className="text-xs text-stone-500">items</span>
                      </div>
                      <span className="text-[11px] text-violet-700 font-semibold mt-0.5 block">
                        100% Answered
                      </span>
                    </div>

                    {/* Symptoms Breakdown (Symptom-Free vs Elevated Symptoms) */}
                    <div className="p-3 rounded-xl bg-stone-50/80 border border-stone-100">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
                        Symptom Breakdown
                      </span>
                      <div className="mt-1 space-y-0.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-stone-600">Symptom-Free:</span>
                          <strong className="font-mono text-violet-700 tabular-nums">
                            {test.symptomFreeCount}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-stone-600">Elevated Symptoms:</span>
                          <strong className="font-mono text-amber-700 tabular-nums">
                            {test.elevatedSymptomsCount}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* SNAP-IV Subset Scores & Suggested Targets Summary */}
                  {test.session.subscale_scores && test.session.subscale_scores.length > 0 && (
                    <div className="mb-4 p-3 rounded-xl bg-purple-50/40 border border-purple-100 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 text-[11px]">
                        <span className="font-bold uppercase tracking-wider text-purple-900">
                          Question Categories &amp; Suggested Targets
                        </span>
                        <span className="text-stone-500">
                          Targets: &lt;13/27 Inattention · &lt;13/27 Hyperactivity · &lt;8/24 ODD
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {test.session.subscale_scores.map((sub) => {
                          const rule = SNAP_IV_26_CONFIG.subscales.find((r) => r.subscale_id === sub.subscale_id);
                          const avg =
                            typeof sub.average_rating === 'number'
                              ? sub.average_rating
                              : rule && rule.question_ids.length > 0
                              ? Number((sub.score / rule.question_ids.length).toFixed(2))
                              : 0;
                          const meetsTarget =
                            typeof sub.meets_suggested_target === 'boolean'
                              ? sub.meets_suggested_target
                              : typeof rule?.suggested_target_max_exclusive === 'number'
                              ? sub.score < rule.suggested_target_max_exclusive
                              : undefined;
                          return (
                            <div
                              key={sub.subscale_id}
                              className="bg-white border border-stone-200/80 rounded-lg p-2.5 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-stone-800 truncate">{sub.name}</span>
                                <span className="font-mono font-extrabold text-purple-900 shrink-0">
                                  {sub.score}/{sub.max_score}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-stone-500">
                                <span>Avg: <strong className="font-mono text-stone-700">{avg.toFixed(2)}</strong></span>
                                {typeof meetsTarget === 'boolean' && (
                                  <span
                                    className={`font-bold ${
                                      meetsTarget ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {meetsTarget ? 'Within Target' : 'Above Target'}
                                  </span>
                                )}
                              </div>
                              {sub.severity && (
                                <p className="text-[10px] font-semibold text-stone-600 truncate">
                                  {sub.severity}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Actions & Question Audit Toggle */}
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 pt-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setExpandedTestId(isExpanded ? null : test.id)}
                      className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 transition-colors font-semibold cursor-pointer touch-manipulation"
                    >
                      <Layers className="w-3.5 h-3.5 text-stone-500" />
                      <span>{isExpanded ? 'Hide Question Breakdown' : 'View Question Breakdown'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => handleDownloadExcel(test)}
                        disabled={isExporting === test.id}
                        className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-300 font-semibold transition-colors cursor-pointer disabled:opacity-50 touch-manipulation"
                        title="Download full report (.xlsx)"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-violet-600" />
                        <span>{isExporting === test.id ? 'Generating...' : 'Download Report (.xlsx)'}</span>
                      </button>

                      {onSelectSessionToAudit && (
                        <button
                          type="button"
                          onClick={() => onSelectSessionToAudit(test.session)}
                          className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-black text-white font-semibold transition-colors cursor-pointer shadow-2xs touch-manipulation"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>Clinician Audit</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Itemized Questions Breakdown (Collapsible) */}
                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-stone-200">
                      <div className="flex items-center justify-between mb-3 text-xs">
                        <span className="font-bold text-stone-800">Item-by-Item Scores</span>
                        <span className="text-stone-500">
                          {test.symptomFreeCount} symptom-free items · {test.elevatedSymptomsCount} elevated items
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                        {test.session.questions.map((q, qIdx) => (
                          <div
                            key={q.question_id || qIdx}
                            className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                              q.score === 0
                                ? 'bg-violet-50/40 border-violet-100'
                                : 'bg-stone-50 border-stone-200'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-semibold text-stone-800 truncate">
                                {qIdx + 1}. {q.question_name || `Question ${qIdx + 1}`}
                              </p>
                              <p className="text-[11px] text-stone-500">
                                {q.score === 0 ? 'Symptom-free (No symptoms reported)' : 'Symptom endorsed'}
                              </p>
                            </div>
                            <span
                              className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] shrink-0 ${
                                q.score === 0
                                ? 'bg-violet-100 text-violet-800'
                                : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              Score: {q.score}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
