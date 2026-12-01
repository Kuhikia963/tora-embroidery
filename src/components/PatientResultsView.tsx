import React, { useEffect, useState } from 'react';
import { Volume2, Sparkles, Stethoscope, RotateCcw, HeartHandshake, CheckCircle2, FileSpreadsheet, Award, ArrowRight } from 'lucide-react';
import { VoiceService } from '../services/voiceService';
import { SessionScoringObject } from '../types/clinical';
import { AVAILABLE_INSTRUMENTS, SNAP_IV_26_CONFIG } from '../data/instruments';
import { generateClinicianAuditExcel } from '../utils/reportExporter';
import { ThriveFlourishLogo } from './ThriveFlourishLogo';

interface PatientResultsViewProps {
  session: SessionScoringObject;
  onHearResultAgain: () => void;
  onOpenClinicianView: () => void;
  onRestartAssessment: () => void;
  isSpeaking: boolean;
  onOpenLiveVoice?: () => void;
  onViewPayment?: () => void;
  onViewScores?: () => void;
}

export const PatientResultsView: React.FC<PatientResultsViewProps> = ({
  session,
  onHearResultAgain,
  onOpenClinicianView,
  onRestartAssessment,
  isSpeaking,
  onOpenLiveVoice,
  onViewPayment,
  onViewScores,
}) => {
  const [isExporting, setIsExporting] = useState(false);

  // Voice result read-out on completion
  useEffect(() => {
    onHearResultAgain();
  }, []);

  const resolvedInstrument =
    AVAILABLE_INSTRUMENTS.find((inst) => inst.instrument_name === session.instrument) ||
    SNAP_IV_26_CONFIG;
  const isScoringConfigured = resolvedInstrument.scoring_configured !== false;

  const handleDownloadExcel = () => {
    try {
      setIsExporting(true);
      generateClinicianAuditExcel({
        session,
        instrument: resolvedInstrument,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Primary Patient Result Card */}
      <div className="bg-white border border-stone-200 rounded-3xl p-4 sm:p-8 shadow-xs text-center">
        {/* Brand Identity */}
        <div className="flex justify-center mb-5">
          <ThriveFlourishLogo className="h-10 sm:h-12 w-auto" variant="full" />
        </div>

        {/* Badge */}
        <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-purple-50 text-purple-800 text-xs font-semibold mb-4 border border-purple-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-purple-600" />
          <span>Screening Completed</span>
        </div>

        {/* Headline */}
        <h2 className="text-2xl sm:text-3xl font-semibold text-stone-900 tracking-tight">
          {session.patient?.fullName ? `${session.patient.fullName}, we have finished the assessment.` : 'We have finished the assessment.'}
        </h2>

        {session.patient && (
          <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-1 text-center text-xs text-violet-800 bg-violet-50 px-3 py-1.5 rounded-2xl sm:rounded-full border border-violet-200 max-w-full">
            <span>✓ Complete summary dispatched to WhatsApp: <strong>{session.patient.whatsappCountryCode} {session.patient.whatsappNumber}</strong></span>
          </div>
        )}

        {/* Large Score Announcement */}
        <div className="my-6 py-6 px-4 bg-stone-50 rounded-2xl border border-stone-200 max-w-md mx-auto">
          <p className="text-xs font-medium text-stone-500 uppercase tracking-wider">
            Your Assessment Result
          </p>
          <div className="text-5xl sm:text-6xl font-extrabold text-stone-900 mt-2 font-mono">
            {isScoringConfigured ? (
              <>
                {session.total_score}
                {resolvedInstrument.max_possible_score > 0 && (
                  <span className="text-xl sm:text-2xl font-semibold text-stone-400">
                    {' '}/ {resolvedInstrument.max_possible_score}
                  </span>
                )}
              </>
            ) : (
              'Pending'
            )}
          </div>
          {isScoringConfigured && session.interpretation?.severity && (
            <div className="mt-2.5">
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${
                  session.interpretation.badge_color || 'bg-purple-50 text-purple-800 border-purple-200'
                }`}
              >
                {session.interpretation.severity}
              </span>
            </div>
          )}
          <p className="text-base font-medium text-stone-700 mt-2">
            {isScoringConfigured ? (
              <>
                Your total score is{' '}
                <strong className="text-purple-800 font-bold">
                  {session.total_score}
                </strong>
                {resolvedInstrument.max_possible_score > 0
                  ? ` out of ${resolvedInstrument.max_possible_score}`
                  : ''}
                .
              </>
            ) : (
              <>Scoring has not yet been assigned for this screening.</>
            )}
          </p>
          <p className="text-xs text-stone-400 mt-1">
            {isScoringConfigured
              ? `Calculated deterministically from your ${session.questions.length} confirmed responses`
              : `All ${session.questions.length} responses have been recorded`}
          </p>
        </div>

        {/* Category Breakdown & Suggested Targets */}
        {isScoringConfigured && session.subscale_scores && session.subscale_scores.length > 0 && (
          <div className="my-6 text-left bg-stone-50/70 border border-stone-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-stone-200 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  Question Categories &amp; Suggested Targets
                </h3>
                <p className="text-[11px] text-stone-500">
                  SNAP-IV 26-Item scoring: Not at all = 0, Just a little = 1, Quite a bit = 2, Very much = 3
                </p>
              </div>
              <span className="text-[11px] font-semibold text-purple-800 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-full self-start sm:self-auto">
                Suggested Targets Interpretation
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {session.subscale_scores.map((sub) => {
                const rule = resolvedInstrument.subscales.find((r) => r.subscale_id === sub.subscale_id);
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
                const targetLabel = sub.suggested_target_label || rule?.suggested_target_label;

                return (
                  <div
                    key={sub.subscale_id}
                    className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                          {rule?.item_range_label || 'Subset'}
                        </p>
                        <h4 className="text-xs font-bold text-stone-900 leading-snug">
                          {sub.name}
                        </h4>
                      </div>
                      <span className="text-sm font-mono font-extrabold text-purple-900 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-lg shrink-0">
                        {sub.score} / {sub.max_score}
                      </span>
                    </div>

                    <div className="w-full bg-stone-200 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          meetsTarget === false ? 'bg-amber-500' : 'bg-purple-600'
                        }`}
                        style={{ width: `${Math.min(100, sub.percentage)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-stone-600">
                      <span>Average Rating:</span>
                      <strong className="font-mono text-stone-900">{avg.toFixed(2)} / 3.00</strong>
                    </div>

                    {sub.severity && (
                      <div className="pt-0.5">
                        <span
                          className={`inline-block w-full text-center px-2 py-1 rounded-lg text-[11px] font-bold border ${
                            sub.badge_color || 'bg-stone-100 text-stone-800 border-stone-200'
                          }`}
                        >
                          {sub.severity}
                        </span>
                      </div>
                    )}

                    {/* Exact Scoring Guideline Bands */}
                    {rule?.thresholds && rule.thresholds.length > 0 && (
                      <div className="pt-1.5 border-t border-stone-100 space-y-1">
                        {rule.thresholds.map((th) => {
                          const isActiveBand = sub.score >= th.min_score && sub.score <= th.max_score;
                          const rangeLabel =
                            th.min_score === 0 && typeof rule.suggested_target_max_exclusive === 'number'
                              ? `< ${rule.suggested_target_max_exclusive}/${sub.max_score}`
                              : `${th.min_score} – ${th.max_score}`;
                          return (
                            <div
                              key={`${sub.subscale_id}_${th.min_score}_${th.max_score}`}
                              className={`flex items-center justify-between gap-1.5 px-2 py-0.5 rounded text-[10px] ${
                                isActiveBand
                                  ? 'bg-purple-50 text-purple-950 font-bold border border-purple-200'
                                  : 'text-stone-500'
                              }`}
                            >
                              <span className="font-mono shrink-0">{rangeLabel}</span>
                              <span className="text-right truncate">{th.severity}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {targetLabel && (
                      <div className="pt-1.5 border-t border-stone-100 flex items-center justify-between gap-1 text-[10px]">
                        <span className="text-stone-500 font-medium">
                          Target: <strong className="text-stone-700">{targetLabel}</strong>
                        </span>
                        {typeof meetsTarget === 'boolean' && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold shrink-0 ${
                              meetsTarget
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {meetsTarget ? 'Within Target' : 'Above Target'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Primary Completion Action: View Scores in Patient View */}
        {onViewScores && (
          <div className="mb-5 flex flex-col items-center justify-center">
            <button
              id="patient-results-view-scores-btn"
              type="button"
              onClick={onViewScores}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 sm:px-8 py-3.5 rounded-2xl bg-purple-800 hover:bg-purple-900 active:scale-[0.98] text-white text-base font-bold shadow-md hover:shadow-lg transition-all cursor-pointer ring-4 ring-purple-100 touch-manipulation"
            >
              <Award className="w-5 h-5 text-purple-200" />
              <span>View Scores</span>
              <ArrowRight className="w-4 h-4 text-purple-200 ml-1" />
            </button>
            <p className="text-xs text-stone-500 mt-2">
              Opens your verified Test Scores in the Patient View
            </p>
          </div>
        )}

        {/* Voice-First Action: Large Speaker Button */}
        <div className="flex flex-col items-center justify-center space-y-2">
          <button
            type="button"
            onClick={() => {
              VoiceService.unlockMobileAudio();
              onHearResultAgain();
            }}
            className={`w-full sm:w-auto min-h-[48px] flex items-center justify-center space-x-3 px-6 sm:px-8 py-3.5 rounded-2xl text-sm font-bold shadow-sm transition-all transform active:scale-[0.98] cursor-pointer touch-manipulation ${
              isSpeaking
                ? 'bg-purple-700 text-white ring-4 ring-purple-200'
                : 'bg-purple-600 hover:bg-purple-700 text-white hover:shadow-md'
            }`}
          >
            <Volume2 className="w-5 h-5" />
            <span>Hear result again</span>
          </button>
          <p className="text-xs text-stone-500">
            You can also say <span className="font-semibold text-stone-700">"Repeat my result"</span>
          </p>
        </div>

        {/* Patient Guidance & Non-Diagnostic Reassurance */}
        <div className="mt-8 p-5 bg-purple-50/60 border border-purple-100 rounded-2xl text-left space-y-3">
          <div className="flex items-start space-x-3">
            <Sparkles className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-purple-950">
                This score is not a clinical diagnosis.
              </p>
              <p className="text-xs text-purple-900 mt-1 leading-relaxed">
                {session.interpretation?.patient_explanation ||
                  'Your responses have been recorded. Based on this result, it may be helpful to speak with a healthcare professional.'}
              </p>
              <p className="text-xs text-purple-800 mt-2 font-medium">
                {session.interpretation?.recommendation ||
                  'Professional healthcare providers are responsible for clinical diagnosis and treatment.'}
              </p>
            </div>
          </div>
        </div>

        {/* Action Row */}
        <div className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-stone-200 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={onRestartAssessment}
              className="w-full sm:w-auto min-h-[44px] flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 transition-colors font-semibold cursor-pointer touch-manipulation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Start Fresh Assessment</span>
            </button>

            {onViewPayment && (
              <button
                type="button"
                onClick={onViewPayment}
                className="w-full sm:w-auto min-h-[44px] flex items-center justify-center space-x-1.5 px-3.5 py-2.5 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 transition-colors font-semibold cursor-pointer touch-manipulation"
                title="View registration and transaction details"
              >
                <span>Payment Details / Receipt</span>
              </button>
            )}

            {onOpenLiveVoice && (
              <button
                id="results-open-live-voice-btn"
                type="button"
                onClick={onOpenLiveVoice}
                className="w-full sm:w-auto min-h-[44px] flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-semibold transition-colors shadow-xs cursor-pointer touch-manipulation"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-200" />
                <span>Discuss Results with Voice Companion</span>
              </button>
            )}

            <button
              type="button"
              id="patient-results-download-excel-btn"
              onClick={handleDownloadExcel}
              disabled={isExporting}
              className="w-full sm:w-auto min-h-[44px] flex items-center justify-center space-x-1.5 px-3.5 py-2.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-300 font-semibold transition-colors shadow-2xs cursor-pointer disabled:opacity-50 touch-manipulation"
              title="Download full clinical report in Excel sheet format (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-violet-600" />
              <span>{isExporting ? 'Generating...' : 'Download Excel Report'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenClinicianView}
            className="w-full sm:w-auto min-h-[44px] flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-stone-900 text-white hover:bg-black transition-colors font-semibold shadow-xs cursor-pointer touch-manipulation"
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Open Clinician & Audit Breakdown</span>
          </button>
        </div>
      </div>
    </div>
  );
};
