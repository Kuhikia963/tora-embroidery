import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  Download,
  FileSpreadsheet,
  Info,
  Sliders,
  AlertCircle,
  FileCode,
  Calculator,
  Users,
} from 'lucide-react';
import { DeterministicScoringEngine } from '../engine/scoringEngine';
import { IndividualRecord, InstrumentConfig, SessionScoringObject } from '../types/clinical';
import { generateClinicianAuditExcel } from '../utils/reportExporter';
import { ThriveFlourishLogo } from './ThriveFlourishLogo';
import { Last50IndividualsLedger } from './Last50IndividualsLedger';

interface ClinicianAuditViewProps {
  session: SessionScoringObject;
  instrument: InstrumentConfig;
  companionSession?: SessionScoringObject | null;
  companionInstrument?: InstrumentConfig | null;
  onBackToPatientView: () => void;
  allIndividuals?: IndividualRecord[];
  onSelectSessionToAudit?: (session: SessionScoringObject) => void;
  onRefreshIndividuals?: () => void;
  initialTab?: 'audit' | 'subscales' | 'json' | 'instrument' | 'individuals';
}

export const ClinicianAuditView: React.FC<ClinicianAuditViewProps> = ({
  session,
  instrument,
  companionSession,
  companionInstrument,
  onBackToPatientView,
  allIndividuals = [],
  onSelectSessionToAudit,
  onRefreshIndividuals,
  initialTab = 'audit',
}) => {
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'audit' | 'subscales' | 'json' | 'instrument' | 'individuals'>(
    initialTab
  );

  const auditReport = DeterministicScoringEngine.auditSession(session, instrument);

  const handleDownloadExcel = () => {
    try {
      setIsExporting(true);
      generateClinicianAuditExcel({
        session,
        instrument,
        companionSession,
        companionInstrument,
      });
      setExportNotice('Excel report downloaded with "Question by Question" and "Subscale Breakdown" sheets!');
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err) {
      console.error('Failed to generate Excel report:', err);
      setExportNotice('Export failed. Please try again.');
      setTimeout(() => setExportNotice(null), 3000);
    } finally {
      setIsExporting(false);
    }
  };

  const cleanSessionExport = {
    session_id: session.session_id,
    instrument: session.instrument,
    instrument_version: session.instrument_version,
    started_at: session.started_at,
    completed_at: session.completed_at,
    patient: session.patient
      ? {
          full_name: session.patient.fullName,
          whatsapp: `${session.patient.whatsappCountryCode} ${session.patient.whatsappNumber}`,
          therapist_name: session.patient.therapistName || 'None assigned',
          therapist_email: session.patient.therapistEmail || 'None provided',
          payment_status: session.patient.paymentStatus,
          transaction_id: session.patient.transactionId,
          fee_amount: session.patient.feeAmount,
          paid_at: session.patient.paidAt,
        }
      : null,
    questions: session.questions.map((q) => ({
      question_id: q.question_id,
      question_name: q.question_name,
      selected_option: q.selected_option,
      score: q.score,
      answered: q.answered,
    })),
    total_score: session.total_score,
    subscale_scores: session.subscale_scores,
    interpretation: session.interpretation?.severity,
    deterministic_verified: auditReport.isValid,
  };

  const copyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(cleanSessionExport, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Clinician Header */}
      <div className="bg-stone-900 text-white rounded-2xl p-4 sm:p-6 shadow-md flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-3">
          <div className="bg-stone-950/60 p-2.5 rounded-xl border border-stone-800 inline-block">
            <ThriveFlourishLogo className="h-8 w-auto" variant="full" inverted={true} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-600 text-white">
                CLINICIAN & AUDIT PORTAL
              </span>
              <span className="text-xs text-stone-400 break-all">
                Session: <code className="text-purple-400">{session.session_id}</code>
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold mt-1 text-stone-100">
              {session.instrument} (v{session.instrument_version})
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              Strict deterministic verification: Option numbers mapped to predefined scoring configuration.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToPatientView}
            className="min-h-[42px] px-3.5 py-2 bg-stone-800 hover:bg-stone-700 text-white text-xs font-semibold rounded-xl border border-stone-700 transition-colors cursor-pointer touch-manipulation"
          >
            ← Return to Patient View
          </button>
          <button
            type="button"
            id="clinician-download-excel-btn"
            onClick={handleDownloadExcel}
            disabled={isExporting}
            className="min-h-[42px] flex items-center justify-center space-x-1.5 px-4 py-2 bg-violet-600 hover:bg-violet-500 active:scale-[0.98] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50 touch-manipulation"
            title="Download Excel spreadsheet with Question by Question Audit and Subscale Breakdown worksheets"
          >
            <FileSpreadsheet className="w-4 h-4 text-violet-100" />
            <span>{isExporting ? 'Generating Excel...' : 'Download Excel (.xlsx)'}</span>
          </button>
          <button
            type="button"
            onClick={copyJson}
            className="min-h-[42px] flex items-center justify-center space-x-1.5 px-3.5 py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold rounded-xl border border-stone-700 transition-colors cursor-pointer touch-manipulation"
            title="Copy raw JSON payload"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-purple-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'JSON'}</span>
          </button>
        </div>
      </div>

      {/* Export Feedback Banner */}
      {exportNotice && (
        <div className="p-3.5 rounded-xl bg-violet-50 border border-violet-300 text-violet-900 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-violet-600 shrink-0" />
            <span>{exportNotice}</span>
          </div>
          <span className="text-[11px] text-violet-700 font-normal">
            Sheets: "Question by Question" • "Subscale Breakdown" • "Summary & Patient Info"
          </span>
        </div>
      )}

      {/* Patient Intake & Payment Information Card */}
      {session.patient && (
        <div className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Test Taker / Patient
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 border border-violet-200">
                Fee Paid: {session.patient.feeAmount || 'Verified'}
              </span>
            </div>
            <h3 className="text-base font-bold text-stone-900">
              {session.patient.fullName}
            </h3>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
              <span>
                <strong>WhatsApp:</strong> {session.patient.whatsappCountryCode} {session.patient.whatsappNumber}
              </span>
              {session.patient.therapistName && (
                <span>
                  <strong>Therapist:</strong> {session.patient.therapistName}
                </span>
              )}
              {session.patient.therapistEmail && (
                <span>
                  <strong>Email:</strong> {session.patient.therapistEmail}
                </span>
              )}
            </div>
          </div>

          <div className="text-left md:text-right border-t md:border-t-0 md:border-l border-stone-100 pt-2 md:pt-0 md:pl-5 text-xs text-stone-500 space-y-0.5 shrink-0">
            <div>
              Receipt ID: <code className="font-mono text-stone-800 font-semibold">{session.patient.transactionId}</code>
            </div>
            <div>Status: <span className="text-violet-700 font-semibold">Authorized & Dispatched</span></div>
          </div>
        </div>
      )}

      {/* Audit Verification Banner */}
      <div
        className={`p-4 rounded-xl border flex items-start space-x-3 ${
          auditReport.isValid
            ? 'bg-violet-50 border-violet-300 text-violet-950'
            : 'bg-rose-50 border-rose-300 text-rose-950'
        }`}
      >
        <ShieldCheck
          className={`w-6 h-6 shrink-0 mt-0.5 ${
            auditReport.isValid ? 'text-violet-600' : 'text-rose-600'
          }`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <h3 className="text-sm font-bold">
              {auditReport.isValid
                ? 'DETERMINISTIC SCORING AUDIT: 100% VERIFIED'
                : 'AUDIT WARNING: Score Mismatch Detected'}
            </h3>
            <span className="text-xs font-mono font-bold bg-white px-2 py-0.5 rounded border border-violet-200 self-start sm:self-auto break-all">
              Formula: {auditReport.mathFormula}
            </span>
          </div>
          <p className="text-xs mt-1 leading-relaxed text-stone-700">
            Every answered question score strictly originates from the instrument's predefined option-to-score lookup table. The total score is computed via pure arithmetic summation without rounding, estimation, or AI inference.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-stone-200 flex space-x-4 text-xs font-semibold overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`min-h-[44px] inline-flex items-center px-1 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'audit'
              ? 'border-purple-600 text-purple-800'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Question-by-Question Audit Table
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('subscales')}
          className={`min-h-[44px] inline-flex items-center px-1 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'subscales'
              ? 'border-purple-600 text-purple-800'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Subscale Breakdown
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('individuals')}
          className={`min-h-[44px] inline-flex items-center px-1 border-b-2 transition-colors whitespace-nowrap gap-1.5 cursor-pointer touch-manipulation ${
            activeTab === 'individuals'
              ? 'border-purple-600 text-purple-800'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Last 50 Individuals</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
            {allIndividuals.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('json')}
          className={`min-h-[44px] inline-flex items-center px-1 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'json'
              ? 'border-purple-600 text-purple-800'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Raw Session JSON
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('instrument')}
          className={`min-h-[44px] inline-flex items-center px-1 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'instrument'
              ? 'border-purple-600 text-purple-800'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Instrument Configuration Rules
        </button>
      </div>

      {/* TAB 1: EXACT QUESTION-BY-QUESTION TABLE */}
      {activeTab === 'audit' && (
        <div className="bg-white border border-stone-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 bg-stone-50 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-stone-900">
                Authorized Clinical Scoring Audit
              </h3>
              <p className="text-xs text-stone-500">
                Comparing Selected Option Number vs Configured Score (Strict Deterministic Arithmetic)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1.5 bg-stone-200 rounded-lg font-semibold text-stone-800">
                Questions Answered: {session.questions.filter((q) => q.answered).length} / {instrument.num_questions}
              </span>
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={isExporting}
                className="min-h-[40px] flex items-center space-x-1.5 px-3.5 py-2 bg-violet-600 hover:bg-violet-500 text-white font-semibold rounded-xl shadow-2xs transition-colors cursor-pointer disabled:opacity-50 touch-manipulation"
                title="Download Question by Question audit table in Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-violet-100" />
                <span>Export to Excel</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-stone-100/70 text-stone-700 font-semibold border-b border-stone-200">
                  <th className="p-3.5">Question ID</th>
                  <th className="p-3.5">Question Name</th>
                  <th className="p-3.5 text-center">Selected Option</th>
                  <th className="p-3.5 text-center">Configured Score</th>
                  <th className="p-3.5">Option ≠ Score Proof</th>
                  <th className="p-3.5 text-right">Audit Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {auditReport.auditLog.map((log) => (
                  <tr key={log.question_id} className="hover:bg-stone-50/60 transition-colors">
                    <td className="p-3.5 font-mono font-semibold text-stone-600">
                      {log.question_id}
                    </td>
                    <td className="p-3.5 font-medium text-stone-900">
                      {log.question_name}
                    </td>
                    <td className="p-3.5 text-center">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-stone-100 font-bold text-stone-800">
                        {log.selected_option}
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-purple-50 text-purple-800 font-bold border border-purple-200">
                        {log.recorded_score}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {log.is_option_different_from_score ? (
                        <span className="text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                          Option {log.selected_option} → Score {log.recorded_score} (Non-identical)
                        </span>
                      ) : (
                        <span className="text-[11px] text-stone-500">
                          Option {log.selected_option} = Score {log.recorded_score}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-right">
                      <span className="inline-flex items-center text-xs font-bold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full border border-violet-200">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-stone-100/90 font-bold text-stone-900 text-sm border-t-2 border-stone-300">
                  <td colSpan={3} className="p-4 uppercase tracking-wider">
                    TOTAL SCORE (Arithmetic Sum)
                  </td>
                  <td className="p-4 text-center">
                    <span className="text-xl font-extrabold text-purple-800 font-mono">
                      {session.total_score}
                    </span>
                  </td>
                  <td colSpan={2} className="p-4 text-right">
                    <span className="text-xs font-mono font-normal text-stone-600">
                      Formula: {auditReport.mathFormula}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: SUBSCALES */}
      {activeTab === 'subscales' && (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                Subscale & Category Breakdown
              </h3>
              <p className="text-xs text-stone-500">
                Calculated deterministically by grouping assigned question scores into configured clinical domains.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={isExporting}
              className="w-full sm:w-auto min-h-[42px] flex items-center justify-center space-x-1.5 px-3.5 py-2 bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold rounded-xl shadow-2xs transition-colors cursor-pointer shrink-0 disabled:opacity-50 touch-manipulation"
              title="Download Subscale Breakdown in Excel spreadsheet format (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-violet-100" />
              <span>Export Subscales to Excel</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
            {session.subscale_scores.map((sub) => {
              const rule = instrument.subscales.find((r) => r.subscale_id === sub.subscale_id);
              const itemCount = sub.item_count || rule?.question_ids.length || 0;
              const avgRating =
                typeof sub.average_rating === 'number'
                  ? sub.average_rating
                  : itemCount > 0
                  ? Number((sub.score / itemCount).toFixed(2))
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
                  className="p-4 rounded-xl border border-stone-200 bg-stone-50/50 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {rule?.item_range_label && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                          {rule.item_range_label}
                        </span>
                      )}
                      <h4 className="text-xs font-bold text-stone-800">{sub.name}</h4>
                    </div>
                    <span className="text-xs font-mono font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 shrink-0">
                      {sub.score} / {sub.max_score} pts
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div className="w-full bg-stone-200 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        meetsTarget === false ? 'bg-amber-500' : 'bg-purple-600'
                      }`}
                      style={{ width: `${Math.min(100, sub.percentage)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-stone-600">
                    <span>Average Rating ({sub.score} ÷ {itemCount}):</span>
                    <strong className="font-mono text-stone-900">{avgRating.toFixed(2)}</strong>
                  </div>
                  {sub.severity && (
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          sub.badge_color || 'bg-stone-100 text-stone-800 border-stone-200'
                        }`}
                      >
                        {sub.severity}
                      </span>
                    </div>
                  )}
                  {targetLabel && (
                    <div className="pt-2 border-t border-stone-200/70 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-stone-500">
                        Target: <strong className="text-stone-700">{targetLabel}</strong>
                      </span>
                      {typeof meetsTarget === 'boolean' && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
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
                  <div className="flex items-center justify-between text-[11px] text-stone-400">
                    <span>Intensity burden: {sub.percentage}%</span>
                    <span>Domain ID: {sub.subscale_id}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: RAW JSON */}
      {activeTab === 'json' && (
        <div className="bg-stone-950 text-stone-100 rounded-2xl p-5 shadow-xs relative">
          <div className="flex items-center justify-between pb-3 border-b border-stone-800 mb-3 text-xs">
            <span className="text-stone-400 font-mono">
              Complete Session Scoring JSON Payload
            </span>
            <button
              type="button"
              onClick={copyJson}
              className="flex items-center space-x-1 text-purple-400 hover:text-purple-300"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="text-xs font-mono overflow-x-auto text-purple-300 leading-relaxed max-h-96">
            {JSON.stringify(cleanSessionExport, null, 2)}
          </pre>
        </div>
      )}

      {/* TAB 4: INSTRUMENT CONFIG */}
      {activeTab === 'instrument' && (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Configured Clinical Instrument Definition
            </h3>
            <p className="text-xs text-stone-500">
              No clinical scoring logic is hard-coded into the AI model; all rules derive from this instrument configuration object.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <span className="text-stone-500 block text-[11px]">Instrument Name</span>
              <strong className="text-stone-900">{instrument.instrument_name}</strong>
            </div>
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <span className="text-stone-500 block text-[11px]">Version</span>
              <strong className="text-stone-900">{instrument.version}</strong>
            </div>
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <span className="text-stone-500 block text-[11px]">Max Possible Score</span>
              <strong className="text-stone-900">{instrument.max_possible_score} points</strong>
            </div>
            <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
              <span className="text-stone-500 block text-[11px]">Question Count</span>
              <strong className="text-stone-900">{instrument.num_questions} questions</strong>
            </div>
          </div>

          {/* Response Option Scoring Weights */}
          {instrument.questions[0]?.options && (
            <div className="mt-4">
              <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider mb-2">
                4-Point Response Scoring Scale
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {instrument.questions[0].options.map((opt) => (
                  <div
                    key={opt.option_id}
                    className="p-2.5 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-between"
                  >
                    <span className="font-semibold text-stone-800">{opt.spoken_option}</span>
                    <span className="font-mono font-bold text-purple-800 bg-white px-2 py-0.5 rounded border border-purple-200">
                      = {opt.score}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Category / Subset Scoring Guidelines & Suggested Targets */}
          {instrument.subscales.some((s) => s.thresholds && s.thresholds.length > 0) ? (
            <div className="mt-4 space-y-4">
              <div>
                <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider mb-2">
                  Suggested Targets (SNAP-IV Scoring Guide)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {instrument.subscales.map((sub) => (
                    <div
                      key={sub.subscale_id}
                      className="p-3 rounded-xl border border-purple-200 bg-purple-50/50"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 block">
                        {sub.item_range_label || sub.name}
                      </span>
                      <strong className="text-stone-900 block mt-0.5">
                        {sub.suggested_target_label || `< ${sub.suggested_target_max_exclusive}/${sub.max_score}`}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider mb-2">
                  Question Category Severity Guidelines
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {instrument.subscales.map((sub) => (
                    <div
                      key={sub.subscale_id}
                      className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-2 text-xs"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                          {sub.item_range_label}
                        </span>
                        <h5 className="font-bold text-stone-900">{sub.name}</h5>
                      </div>
                      <div className="space-y-1.5">
                        {(sub.thresholds || []).map((th) => (
                          <div
                            key={`${sub.subscale_id}_${th.min_score}_${th.max_score}`}
                            className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-stone-200/80"
                          >
                            <span className="font-mono font-bold text-purple-800 shrink-0">
                              {th.min_score === 0 && typeof sub.suggested_target_max_exclusive === 'number'
                                ? `< ${sub.suggested_target_max_exclusive}/${sub.max_score}`
                                : `${th.min_score} – ${th.max_score}`}
                            </span>
                            <span className="text-[11px] font-medium text-stone-700 text-right">
                              {th.severity}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wider mb-2">
                Configured Interpretation Severity Thresholds
              </h4>
              <div className="space-y-2">
                {instrument.interpretation_thresholds.map((th) => (
                  <div
                    key={th.severity}
                    className="p-3 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="font-mono font-bold text-purple-800 bg-white px-2 py-0.5 rounded border border-stone-200">
                        {th.min_score} – {th.max_score} pts
                      </span>
                      <span className="font-semibold text-stone-900">{th.severity}</span>
                    </div>
                    <span className="text-stone-500 text-[11px] hidden sm:inline">
                      {th.clinical_summary}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: LAST 50 INDIVIDUALS LEDGER */}
      {activeTab === 'individuals' && (
        <div className="pt-2">
          <Last50IndividualsLedger
            records={allIndividuals}
            onSelectSessionToAudit={(selectedSession) => {
              if (onSelectSessionToAudit) {
                onSelectSessionToAudit(selectedSession);
                setActiveTab('audit');
              }
            }}
            onRefresh={onRefreshIndividuals}
          />
        </div>
      )}
    </div>
  );
};
