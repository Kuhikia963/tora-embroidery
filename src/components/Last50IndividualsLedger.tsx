import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  Download,
  FileSpreadsheet,
  Upload,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Mail,
  User,
  Calendar,
  Eye,
  RefreshCw,
  Clock,
  X,
  Activity,
  HeartPulse,
  BarChart3,
  ListChecks,
  Trash2,
  Edit3,
  Save,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';
import { IndividualRecord, RecordFinderMode, SessionScoringObject } from '../types/clinical';
import {
  ExcelImportResult,
  IndividualRecordService,
  RecordFinderMatch,
  RecordUpdatePatch,
} from '../services/individualRecordService';
import { useAuth } from '../context/AuthContext';
import { SuperAdminService } from '../services/superAdminService';
import { SuperAdminAccessPanel } from './SuperAdminAccessPanel';

interface Last50IndividualsLedgerProps {
  records: IndividualRecord[];
  onSelectSessionToAudit?: (session: SessionScoringObject) => void;
  onRefresh?: () => void;
  onClose?: () => void;
}

type CrmTab = 'records' | 'responses' | 'monthly' | 'excel' | 'super_admin';

interface MonthlyReportRow {
  monthKey: string;
  label: string;
  uniquePatients: number;
  totalRecords: number;
  completedCount: number;
  incompleteCount: number;
  totalAssessments: number;
  depressionCount: number;
  anxietyCount: number;
  bothCompleted: number;
  riskAlerts: number;
  paidCount: number;
  avgDep: string;
  avgAnx: string;
}

export const Last50IndividualsLedger: React.FC<Last50IndividualsLedgerProps> = ({
  records,
  onSelectSessionToAudit,
  onRefresh,
  onClose,
}) => {
  const { isSuperAdmin, authToken } = useAuth();
  const [activeTab, setActiveTab] = useState<CrmTab>('records');
  const [pendingAdminRequestsCount, setPendingAdminRequestsCount] = useState<number>(0);

  useEffect(() => {
    if (!isSuperAdmin || !authToken) {
      setPendingAdminRequestsCount(0);
      if (activeTab === 'super_admin') {
        setActiveTab('records');
      }
      return;
    }
    let cancelled = false;
    SuperAdminService.getAccessOverview(authToken)
      .then((overview) => {
        if (!cancelled) {
          setPendingAdminRequestsCount(overview.pendingRequests.length);
        }
      })
      .catch(() => {
        // Non-blocking badge fetch; panel handles errors explicitly
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, authToken]);
  const [searchTerm, setSearchTerm] = useState('');
  const [completionFilter, setCompletionFilter] = useState<'all' | 'completed' | 'incomplete'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'both' | 'depression' | 'anxiety'>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'risk_only' | 'normal_only'>('all');
  const [langFilter, setLangFilter] = useState<'all' | 'en' | 'hi' | 'as'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paid' | 'unpaid' | 'admin_exempt'>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  const [responseSearch, setResponseSearch] = useState('');
  const [responseTestFilter, setResponseTestFilter] = useState<'all' | 'depression' | 'anxiety'>('all');

  const [selectedIndividual, setSelectedIndividual] = useState<IndividualRecord | null>(null);
  const [isEditingRecord, setIsEditingRecord] = useState(false);
  const [editForm, setEditForm] = useState<RecordUpdatePatch>({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [recordActionNotice, setRecordActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<ExcelImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tabsSectionRef = useRef<HTMLDivElement | null>(null);

  // Dedicated Record Finder state (Phone, Name, Email, or All)
  const [finderMode, setFinderMode] = useState<RecordFinderMode>('all');
  const [finderQuery, setFinderQuery] = useState('');
  const [finderMatches, setFinderMatches] = useState<RecordFinderMatch[]>([]);
  const [isFinding, setIsFinding] = useState(false);
  const [hasSearchedFinder, setHasSearchedFinder] = useState(false);

  const runRecordFinder = useCallback(
    async (query: string, mode: RecordFinderMode) => {
      const trimmed = query.trim();
      if (!trimmed) {
        setFinderMatches([]);
        setHasSearchedFinder(false);
        setIsFinding(false);
        return;
      }
      setIsFinding(true);
      try {
        const result = await IndividualRecordService.findRecords({
          query: trimmed,
          mode,
          fallbackRecords: records,
        });
        setFinderMatches(result.matches);
        setHasSearchedFinder(true);
      } finally {
        setIsFinding(false);
      }
    },
    [records]
  );

  // Live debounced lookup as admin types or switches Phone / Name / Email mode
  useEffect(() => {
    const trimmed = finderQuery.trim();
    if (!trimmed) {
      setFinderMatches([]);
      setHasSearchedFinder(false);
      setIsFinding(false);
      return;
    }
    const timer = setTimeout(() => {
      runRecordFinder(trimmed, finderMode);
    }, 200);
    return () => clearTimeout(timer);
  }, [finderQuery, finderMode, runRecordFinder]);

  // Available months for filtering & monthly reports
  const monthlyReports = useMemo<MonthlyReportRow[]>(() => {
    const map = new Map<
      string,
      {
        label: string;
        uniquePatients: Set<string>;
        totalRecords: number;
        completedCount: number;
        incompleteCount: number;
        depressionCount: number;
        anxietyCount: number;
        bothCompleted: number;
        riskAlerts: number;
        paidCount: number;
        depSum: number;
        anxSum: number;
      }
    >();

    records.forEach((r) => {
      const dt = new Date(r.recordedAt);
      if (Number.isNaN(dt.getTime())) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      if (!map.has(key)) {
        map.set(key, {
          label,
          uniquePatients: new Set<string>(),
          totalRecords: 0,
          completedCount: 0,
          incompleteCount: 0,
          depressionCount: 0,
          anxietyCount: 0,
          bothCompleted: 0,
          riskAlerts: 0,
          paidCount: 0,
          depSum: 0,
          anxSum: 0,
        });
      }
      const b = map.get(key)!;
      b.uniquePatients.add(`${r.patientName.trim().toLowerCase()}::${r.whatsappNumber.replace(/\D/g, '') || r.id}`);
      b.totalRecords += 1;
      if (IndividualRecordService.getRecordCompletionStatus(r) === 'completed') {
        b.completedCount += 1;
      } else {
        b.incompleteCount += 1;
      }
      if (r.depressionTest) {
        b.depressionCount += 1;
        b.depSum += r.depressionTest.totalScore;
      }
      if (r.anxietyTest) {
        b.anxietyCount += 1;
        b.anxSum += r.anxietyTest.totalScore;
      }
      if (r.overallStatus === 'Both Tests Completed') b.bothCompleted += 1;
      if (r.riskAlert) b.riskAlerts += 1;
      if (r.paymentStatus === 'paid') b.paidCount += 1;
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([monthKey, b]) => ({
        monthKey,
        label: b.label,
        uniquePatients: b.uniquePatients.size,
        totalRecords: b.totalRecords,
        completedCount: b.completedCount,
        incompleteCount: b.incompleteCount,
        totalAssessments: b.depressionCount + b.anxietyCount,
        depressionCount: b.depressionCount,
        anxietyCount: b.anxietyCount,
        bothCompleted: b.bothCompleted,
        riskAlerts: b.riskAlerts,
        paidCount: b.paidCount,
        avgDep: b.depressionCount > 0 ? (b.depSum / b.depressionCount).toFixed(1) : 'N/A',
        avgAnx: b.anxietyCount > 0 ? (b.anxSum / b.anxietyCount).toFixed(1) : 'N/A',
      }));
  }, [records]);

  // Filtered patient records
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchedFields = IndividualRecordService.matchRecord(r, searchTerm, 'all');
        const matchesNotes = (r.notes || '').toLowerCase().includes(query);
        if (matchedFields.length === 0 && !matchesNotes) {
          return false;
        }
      }

      const recCompletion = IndividualRecordService.getRecordCompletionStatus(r);
      if (completionFilter !== 'all' && recCompletion !== completionFilter) return false;

      if (statusFilter === 'both' && r.overallStatus !== 'Both Tests Completed') return false;
      if (statusFilter === 'depression' && !r.depressionTest) return false;
      if (statusFilter === 'anxiety' && !r.anxietyTest) return false;

      if (riskFilter === 'risk_only' && !r.riskAlert) return false;
      if (riskFilter === 'normal_only' && r.riskAlert) return false;

      if (langFilter !== 'all' && r.language !== langFilter) return false;
      if (paymentFilter !== 'all' && r.paymentStatus !== paymentFilter) return false;

      if (monthFilter !== 'all') {
        const dt = new Date(r.recordedAt);
        const key = Number.isNaN(dt.getTime())
          ? ''
          : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        if (key !== monthFilter) return false;
      }

      return true;
    });
  }, [records, searchTerm, completionFilter, statusFilter, riskFilter, langFilter, paymentFilter, monthFilter]);

  // Flattened question-by-question responses from recorded sessions
  const questionResponseRows = useMemo(() => {
    const rows: {
      key: string;
      recordId: string;
      patientName: string;
      testType: 'depression' | 'anxiety';
      testLabel: string;
      testStatus: 'completed' | 'incomplete';
      questionNumber: number;
      questionId: string;
      questionName: string;
      selectedOption: number;
      score: number;
      answered: boolean;
      completedAt: string;
    }[] = [];

    records.forEach((r) => {
      if (r.depressionTest?.session?.questions) {
        const depStatus = IndividualRecordService.getTestCompletionStatus(r.depressionTest);
        r.depressionTest.session.questions.forEach((q, idx) => {
          rows.push({
            key: `${r.id}-dep-${q.question_id}-${idx}`,
            recordId: r.id,
            patientName: r.patientName,
            testType: 'depression',
            testLabel: 'ADHD Test (SNAP-IV)',
            testStatus: depStatus,
            questionNumber: idx + 1,
            questionId: q.question_id,
            questionName: q.question_name,
            selectedOption: q.selected_option,
            score: q.score,
            answered: q.answered,
            completedAt: r.depressionTest?.completedAt || r.recordedAt,
          });
        });
      }
    });

    return rows.filter((row) => {
      if (responseTestFilter !== 'all' && row.testType !== responseTestFilter) return false;
      if (responseSearch.trim()) {
        const q = responseSearch.toLowerCase().trim();
        return (
          row.patientName.toLowerCase().includes(q) ||
          row.recordId.toLowerCase().includes(q) ||
          row.questionName.toLowerCase().includes(q) ||
          row.questionId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, responseSearch, responseTestFilter]);

  // Aggregate overall stats
  const stats = useMemo(() => {
    const total = records.length;
    const completedRecords = records.filter(
      (r) => IndividualRecordService.getRecordCompletionStatus(r) === 'completed'
    ).length;
    const incompleteRecords = total - completedRecords;
    const bothCompleted = records.filter((r) => r.overallStatus === 'Both Tests Completed').length;
    const riskCount = records.filter((r) => r.riskAlert).length;
    const depScores = records.filter((r) => r.depressionTest).map((r) => r.depressionTest!.totalScore);
    const avgDep = depScores.length > 0 ? (depScores.reduce((a, b) => a + b, 0) / depScores.length).toFixed(1) : 'N/A';
    const anxScores = records.filter((r) => r.anxietyTest).map((r) => r.anxietyTest!.totalScore);
    const avgAnx = anxScores.length > 0 ? (anxScores.reduce((a, b) => a + b, 0) / anxScores.length).toFixed(1) : 'N/A';
    const totalAssessments = depScores.length + anxScores.length;
    return {
      total,
      completedRecords,
      incompleteRecords,
      bothCompleted,
      riskCount,
      avgDep,
      avgAnx,
      totalAssessments,
    };
  }, [records]);

  const handleExportExcel = (targetRecords: IndividualRecord[] = records, label = 'Full_CRM') => {
    setIsExporting(true);
    try {
      IndividualRecordService.exportToExcel(targetRecords, label);
    } finally {
      setTimeout(() => setIsExporting(false), 600);
    }
  };

  const handleExportCSV = (targetRecords: IndividualRecord[] = filteredRecords) => {
    IndividualRecordService.exportToCSV(targetRecords);
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportResult(null);
    setIsImporting(true);
    try {
      const result = await IndividualRecordService.importFromExcelFile(file);
      setImportResult(result);
      onRefresh?.();
    } catch (err: any) {
      setImportError(err?.message || 'Failed to import the selected spreadsheet.');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const openDetailModal = (rec: IndividualRecord) => {
    setSelectedIndividual(rec);
    setIsEditingRecord(false);
    setRecordActionNotice(null);
    setEditForm({
      patientEmail: rec.patientEmail || '',
      paymentStatus: rec.paymentStatus,
      paymentExemptionReason: rec.paymentExemptionReason || '',
      feeAmount: rec.feeAmount || '',
      therapistName: rec.therapistName || '',
      therapistEmail: rec.therapistEmail || '',
      notes: rec.notes || '',
    });
  };

  const handleSaveRecordEdit = async () => {
    if (!selectedIndividual) return;
    setIsSavingEdit(true);
    setRecordActionNotice(null);
    try {
      const updated = await IndividualRecordService.updateRecord(selectedIndividual.id, editForm);
      if (updated) {
        setSelectedIndividual(updated);
      }
      setIsEditingRecord(false);
      setRecordActionNotice({ type: 'success', text: 'Patient record updated successfully.' });
    } catch (err: any) {
      setRecordActionNotice({ type: 'error', text: err?.message || 'Failed to save changes.' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId) return;
    setIsDeleting(true);
    try {
      await IndividualRecordService.deleteRecord(pendingDeleteId);
      if (selectedIndividual?.id === pendingDeleteId) {
        setSelectedIndividual(null);
      }
      setPendingDeleteId(null);
    } catch (err: any) {
      setRecordActionNotice({ type: 'error', text: err?.message || 'Failed to delete record.' });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
      {/* Header Banner */}
      <div className="bg-stone-900 text-white p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-stone-800">
        <div>
          <div className="flex items-center flex-wrap gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500 text-stone-950 uppercase tracking-wider">
              Admin CRM Dashboard
            </span>
            <span className="text-xs text-stone-400 font-mono">
              {records.length} Patients • {stats.totalAssessments} Completed Tests
            </span>
          </div>
          <h2 className="text-lg sm:text-2xl font-bold mt-1.5 flex items-center gap-2">
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-purple-400 shrink-0" />
            <span>Patient Assessment CRM & Reports</span>
          </h2>
          <p className="text-xs text-stone-400 mt-1 max-w-2xl leading-relaxed">
            Manage patient profiles, ADHD Test (SNAP-IV) records, question-level responses, monthly trends, and 4-sheet Excel import/export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <button
              id="crm-header-super-admin-btn"
              type="button"
              onClick={() => {
                setActiveTab('super_admin');
                setTimeout(() => {
                  tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 40);
              }}
              className={`min-h-[40px] flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer border touch-manipulation ${
                activeTab === 'super_admin'
                  ? 'bg-indigo-500 text-white border-indigo-400'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500'
              }`}
              title="Open Super Admin Access Management (approve, reject, or revoke administrators)"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-100 shrink-0" />
              <span>Super Admin Access</span>
              {pendingAdminRequestsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-stone-950 text-[10px] font-extrabold">
                  {pendingAdminRequestsCount}
                </span>
              )}
            </button>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="min-h-[40px] flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold border border-stone-700 transition-colors cursor-pointer touch-manipulation"
              title="Refresh CRM records from server"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleExportExcel(records, 'Full_CRM')}
            disabled={isExporting}
            className="min-h-[40px] flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 touch-manipulation"
            title="Download 4-sheet Excel CRM workbook (Summary, Questions, Monthly, History)"
          >
            <FileSpreadsheet className="w-4 h-4 text-violet-100 shrink-0" />
            <span>{isExporting ? 'Exporting...' : 'Export 4-Sheet Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportCSV(filteredRecords)}
            className="min-h-[40px] flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold border border-stone-700 transition-colors cursor-pointer touch-manipulation"
            title="Download CSV spreadsheet of current filtered records"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 transition-colors cursor-pointer flex items-center justify-center touch-manipulation"
              title="Return to Patient View"
              aria-label="Close Admin CRM Dashboard"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Aggregate Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 p-3.5 sm:p-4 bg-stone-50 border-b border-stone-200 text-xs">
        <div className="p-3 bg-white rounded-xl border border-stone-200/80 shadow-2xs">
          <span className="text-[11px] font-semibold text-stone-500 block">Total Test Takers</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold text-stone-900">{stats.total}</span>
            <span className="text-[10px] text-stone-400 font-medium">recorded</span>
          </div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-violet-200/80 shadow-2xs">
          <span className="text-[11px] font-semibold text-violet-700 block">Completed</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold text-violet-700">{stats.completedRecords}</span>
            <span className="text-[10px] text-stone-400 font-medium">completed</span>
          </div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-amber-200/80 shadow-2xs">
          <span className="text-[11px] font-semibold text-amber-700 block">Incomplete</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold text-amber-700">{stats.incompleteRecords}</span>
            <span className="text-[10px] text-stone-400 font-medium">incomplete</span>
          </div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-stone-200/80 shadow-2xs">
          <span className="text-[11px] font-semibold text-stone-500 block">Risk Alerts</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className={`text-xl font-bold ${stats.riskCount > 0 ? 'text-rose-600' : 'text-stone-700'}`}>
              {stats.riskCount}
            </span>
            <span className="text-[10px] text-stone-400 font-medium">flagged</span>
          </div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-stone-200/80 shadow-2xs col-span-2 sm:col-span-2 lg:col-span-2">
          <span className="text-[11px] font-semibold text-stone-500 block">ADHD Test (SNAP-IV)</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-bold text-stone-900">{stats.totalAssessments}</span>
            <span className="text-[10px] text-stone-400 font-medium">assessments</span>
          </div>
        </div>
      </div>

      {/* Dedicated Record Finder (Phone, Name, or Email) — shown on patient tabs */}
      {activeTab !== 'super_admin' && (
      <div className="p-4 bg-purple-50/40 border-b border-stone-200 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-700 text-white flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-stone-900 uppercase tracking-wider">
                Record Finder
              </h3>
              <p className="text-[11px] text-stone-500">
                Instantly look up any patient record by phone number, full name, or email address.
              </p>
            </div>
          </div>

          {/* Field Mode Selector */}
          <div className="inline-flex flex-wrap items-center bg-white border border-stone-200 rounded-xl p-1 gap-1 self-start md:self-auto text-[11px]">
            {(
              [
                { id: 'all', label: 'All Fields', icon: Search },
                { id: 'phone', label: 'Phone', icon: Phone },
                { id: 'name', label: 'Name', icon: User },
                { id: 'email', label: 'Email', icon: Mail },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                id={`record-finder-mode-${id}`}
                type="button"
                onClick={() => setFinderMode(id)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg font-bold inline-flex items-center gap-1 transition-colors cursor-pointer touch-manipulation ${
                  finderMode === id
                    ? 'bg-purple-700 text-white shadow-2xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Finder Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runRecordFinder(finderQuery, finderMode);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-purple-700" />
            <input
              id="crm-record-finder-input"
              type="text"
              value={finderQuery}
              onChange={(e) => setFinderQuery(e.target.value)}
              placeholder={
                finderMode === 'phone'
                  ? 'Enter phone number (e.g. 9876543210 or +91 98765...)'
                  : finderMode === 'name'
                  ? 'Enter patient full name (e.g. Priyanka Sharma)...'
                  : finderMode === 'email'
                  ? 'Enter patient or therapist email address...'
                  : 'Find record by phone number, name, or email...'
              }
              className="w-full pl-10 pr-9 py-2.5 bg-white border border-stone-300 rounded-xl text-xs text-stone-900 placeholder-stone-400 focus:outline-hidden focus:ring-2 focus:ring-purple-500 focus:border-purple-600 transition-all"
            />
            {finderQuery && (
              <button
                type="button"
                onClick={() => {
                  setFinderQuery('');
                  setFinderMatches([]);
                  setHasSearchedFinder(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            id="crm-record-finder-submit"
            type="submit"
            disabled={isFinding || !finderQuery.trim()}
            className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 shadow-2xs"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{isFinding ? 'Finding...' : 'Find Records'}</span>
          </button>
        </form>

        {/* Live Finder Results Panel */}
        {hasSearchedFinder && finderQuery.trim() && (
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-2xs">
            <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="font-bold text-stone-800">
                {finderMatches.length}{' '}
                {finderMatches.length === 1 ? 'matching record' : 'matching records'} found
                <span className="font-normal text-stone-500 ml-1">
                  for &ldquo;{finderQuery.trim()}&rdquo;
                  {finderMode !== 'all' ? ` in ${finderMode}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {finderMatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm(finderQuery.trim());
                      setActiveTab('records');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold cursor-pointer"
                  >
                    Filter Table View
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFinderQuery('');
                    setFinderMatches([]);
                    setHasSearchedFinder(false);
                  }}
                  className="text-stone-500 hover:text-stone-800 font-semibold cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>

            {finderMatches.length === 0 ? (
              <div className="p-5 text-center text-xs text-stone-500">
                No patient records matched <strong className="text-stone-700">&ldquo;{finderQuery.trim()}&rdquo;</strong>
                {finderMode !== 'all' ? ` by ${finderMode}` : ' by phone, name, or email'}.
              </div>
            ) : (
              <div className="divide-y divide-stone-100 max-h-72 overflow-y-auto">
                {finderMatches.map(({ record: rec, matchedBy }) => {
                  const recStatus = IndividualRecordService.getRecordCompletionStatus(rec);
                  return (
                    <div
                      key={`finder-${rec.id}`}
                      className="p-3 hover:bg-purple-50/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-purple-800 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">
                            {rec.id}
                          </span>
                          <span className="font-bold text-stone-900">{rec.patientName}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold lowercase ${
                              recStatus === 'completed'
                                ? 'bg-violet-100 text-violet-800 border border-violet-200'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}
                          >
                            {recStatus}
                          </span>
                          {matchedBy.map((field) => (
                            <span
                              key={field}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-indigo-50 text-indigo-700 border border-indigo-200"
                            >
                              Matched: {field}
                            </span>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-600">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-violet-600" />
                            <span>
                              {rec.whatsappCountryCode} {rec.whatsappNumber}
                            </span>
                          </span>
                          {rec.patientEmail && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3 text-purple-700" />
                              <span>{rec.patientEmail}</span>
                            </span>
                          )}
                          {rec.therapistEmail && (
                            <span className="inline-flex items-center gap-1 text-indigo-700">
                              <Mail className="w-3 h-3" />
                              <span>Therapist: {rec.therapistEmail}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-[11px] text-stone-500 text-right hidden md:block">
                          <div>
                            ADHD Test:{' '}
                            <strong className="text-stone-800 font-mono">
                              {rec.depressionTest
                                ? `${rec.depressionTest.questionsAnswered}/${rec.depressionTest.totalQuestions || 26} items`
                                : '—'}
                            </strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openDetailModal(rec)}
                          className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-purple-800 text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open Record</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* CRM Navigation Tabs */}
      <div
        ref={tabsSectionRef}
        className="px-3 sm:px-4 pt-3 bg-white border-b border-stone-200 flex flex-wrap items-center gap-1.5 text-xs"
      >
        <button
          id="crm-tab-records"
          type="button"
          onClick={() => setActiveTab('records')}
          className={`min-h-[42px] px-3 sm:px-3.5 py-2.5 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'records'
              ? 'border-purple-700 text-purple-900 bg-purple-50/50'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Patient Records ({records.length})</span>
        </button>

        <button
          id="crm-tab-responses"
          type="button"
          onClick={() => setActiveTab('responses')}
          className={`min-h-[42px] px-3 sm:px-3.5 py-2.5 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'responses'
              ? 'border-purple-700 text-purple-900 bg-purple-50/50'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <ListChecks className="w-4 h-4" />
          <span>Question Responses ({questionResponseRows.length})</span>
        </button>

        <button
          id="crm-tab-monthly"
          type="button"
          onClick={() => setActiveTab('monthly')}
          className={`min-h-[42px] px-3 sm:px-3.5 py-2.5 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'monthly'
              ? 'border-purple-700 text-purple-900 bg-purple-50/50'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Monthly Reports ({monthlyReports.length})</span>
        </button>

        <button
          id="crm-tab-excel"
          type="button"
          onClick={() => setActiveTab('excel')}
          className={`min-h-[42px] px-3 sm:px-3.5 py-2.5 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            activeTab === 'excel'
              ? 'border-purple-700 text-purple-900 bg-purple-50/50'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Excel Import & Export</span>
        </button>

        {isSuperAdmin && (
          <button
            id="crm-tab-super-admin"
            type="button"
            onClick={() => setActiveTab('super_admin')}
            className={`min-h-[42px] px-3 sm:px-3.5 py-2.5 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
              activeTab === 'super_admin'
                ? 'border-indigo-700 text-indigo-950 bg-indigo-50/70'
                : 'border-transparent text-indigo-700 hover:text-indigo-950'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Super Admin Access</span>
            {pendingAdminRequestsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                {pendingAdminRequestsCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* TAB 1: PATIENT RECORDS & PROFILES */}
      {activeTab === 'records' && (
        <>
          <div className="p-3.5 sm:p-4 border-b border-stone-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 lg:max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                id="individuals-ledger-search-input"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by name, phone, email, ID, therapist..."
                className="w-full min-h-[44px] pl-9 pr-9 py-2 bg-stone-50 hover:bg-stone-100 focus:bg-white border border-stone-200 rounded-xl text-stone-800 placeholder-stone-400 focus:outline-hidden focus:ring-2 focus:ring-purple-500 transition-all text-base sm:text-xs"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-stone-400 hover:text-stone-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <select
                id="individuals-completion-filter"
                value={completionFilter}
                onChange={(e: any) => setCompletionFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[40px] px-2.5 py-2 sm:py-1.5 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-lg text-stone-700 font-semibold text-sm sm:text-xs focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="completed">completed</option>
                <option value="incomplete">incomplete</option>
              </select>

              <select
                id="individuals-month-filter"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[40px] px-2.5 py-2 sm:py-1.5 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-lg text-stone-700 font-semibold text-sm sm:text-xs focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Months</option>
                {monthlyReports.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.label} ({m.totalRecords})
                  </option>
                ))}
              </select>

              <select
                id="individuals-status-filter"
                value={statusFilter}
                onChange={(e: any) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[40px] px-2.5 py-2 sm:py-1.5 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-lg text-stone-700 font-semibold text-sm sm:text-xs focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Tests</option>
                <option value="depression">ADHD Test</option>
              </select>

              <select
                id="individuals-risk-filter"
                value={riskFilter}
                onChange={(e: any) => setRiskFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[40px] px-2.5 py-2 sm:py-1.5 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-lg text-stone-700 font-semibold text-sm sm:text-xs focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Safety</option>
                <option value="risk_only">Flagged Risk</option>
                <option value="normal_only">No Risk Flag</option>
              </select>

              <select
                id="individuals-payment-filter"
                value={paymentFilter}
                onChange={(e: any) => setPaymentFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[40px] px-2.5 py-2 sm:py-1.5 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-lg text-stone-700 font-semibold text-sm sm:text-xs focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Payments</option>
                <option value="paid">Paid</option>
                <option value="admin_exempt">Admin Exempt</option>
                <option value="unpaid">Unpaid</option>
              </select>

              <select
                id="individuals-lang-filter"
                value={langFilter}
                onChange={(e: any) => setLangFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[40px] px-2.5 py-2 sm:py-1.5 bg-stone-50 border border-stone-200 rounded-xl sm:rounded-lg text-stone-700 font-semibold text-sm sm:text-xs focus:outline-hidden cursor-pointer"
              >
                <option value="all">All Languages</option>
                <option value="en">English (EN)</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="as">Assamese (অসমীয়া)</option>
              </select>
            </div>
          </div>

          {/* Mobile Card View (< md) */}
          <div className="md:hidden divide-y divide-stone-200">
            {filteredRecords.length === 0 ? (
              <div className="py-10 px-4 text-center text-stone-500 text-xs">
                <Users className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                <p className="font-semibold">No individuals matched your filter criteria.</p>
                <p className="text-[11px] text-stone-400 mt-0.5">Try resetting search filters.</p>
              </div>
            ) : (
              filteredRecords.map((rec, index) => {
                const dateObj = new Date(rec.recordedAt);
                const dateStr = dateObj.toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });
                const timeStr = dateObj.toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const recordCompletion = IndividualRecordService.getRecordCompletionStatus(rec);

                return (
                  <div key={`mobile-card-${rec.id}`} className="p-3.5 space-y-3 bg-white">
                    {/* Top row: Name + Completion + Language */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-stone-400">#{index + 1}</span>
                          <span className="font-bold text-sm text-stone-900 break-words">{rec.patientName}</span>
                          {index === 0 && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-800 uppercase">
                              Latest
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500 mt-0.5">
                          <span className="font-mono text-stone-400">{rec.id}</span>
                          <span>•</span>
                          <a
                            href={`https://wa.me/${rec.whatsappCountryCode.replace('+', '')}${rec.whatsappNumber.replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-violet-700 font-medium inline-flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{rec.whatsappCountryCode} {rec.whatsappNumber}</span>
                          </a>
                        </div>
                        {rec.patientEmail && (
                          <div className="text-[11px] text-purple-700 mt-0.5 flex items-center gap-1 break-all">
                            <Mail className="w-3 h-3 shrink-0" />
                            <span>{rec.patientEmail}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {recordCompletion === 'completed' ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 border border-violet-200 lowercase">
                            completed
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 lowercase">
                            incomplete
                          </span>
                        )}
                        <span className="text-[10px] text-stone-400">{dateStr} · {timeStr}</span>
                      </div>
                    </div>

                    {/* Score Summary Grid */}
                    <div className="grid grid-cols-1 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                          ADHD Test (SNAP-IV)
                        </span>
                        {rec.depressionTest ? (
                          <div className="mt-1 space-y-1">
                            <div className="flex items-baseline gap-1">
                              <span className="font-mono font-extrabold text-base text-stone-900">
                                {rec.depressionTest.maxScore > 0 ? rec.depressionTest.totalScore : 'Pending'}
                              </span>
                              {rec.depressionTest.maxScore > 0 && (
                                <span className="text-[10px] text-stone-400">/ {rec.depressionTest.maxScore}</span>
                              )}
                            </div>
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${rec.depressionTest.badgeColor}`}>
                              {rec.depressionTest.severity}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-stone-400 italic mt-1 block">Not taken</span>
                        )}
                      </div>
                    </div>

                    {/* Badges Strip: Lang + Safety + Payment */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md font-semibold text-[10px] bg-slate-100 text-slate-700 border border-slate-200">
                        {rec.language === 'hi' ? 'हिन्दी' : rec.language === 'as' ? 'অসমীয়া' : 'EN'}
                      </span>
                      {rec.riskAlert ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                          <AlertTriangle className="w-3 h-3 mr-1 text-rose-600" />
                          Risk Flag
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-700 border border-violet-200">
                          <CheckCircle2 className="w-3 h-3 mr-1 text-violet-600" />
                          Normal
                        </span>
                      )}
                      {rec.paymentStatus === 'admin_exempt' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                          Admin Exempt
                        </span>
                      ) : rec.paymentStatus === 'paid' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                          Paid
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          Unpaid
                        </span>
                      )}
                    </div>

                    {/* Mobile Action Buttons */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openDetailModal(rec)}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-stone-100 hover:bg-purple-50 text-stone-800 font-semibold text-xs border border-stone-200 flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                      {onSelectSessionToAudit && (rec.depressionTest?.session || rec.anxietyTest?.session) && (
                        <button
                          type="button"
                          onClick={() => {
                            const sess = rec.depressionTest?.session || rec.anxietyTest?.session;
                            if (sess) onSelectSessionToAudit(sess);
                          }}
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold text-xs border border-indigo-200 flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          <span>Audit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(rec.id)}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-rose-600 bg-rose-50/70 hover:bg-rose-100 border border-rose-200 cursor-pointer touch-manipulation"
                        title="Delete patient record"
                        aria-label="Delete patient record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-100/80 text-stone-600 font-bold border-b border-stone-200 select-none">
                  <th className="py-3 px-3.5 w-12 text-center">#</th>
                  <th className="py-3 px-4">Individual / Patient</th>
                  <th className="py-3 px-3 text-center">Test Status</th>
                  <th className="py-3 px-4">Test Date</th>
                  <th className="py-3 px-3 text-center">Lang</th>
                  <th className="py-3 px-4">ADHD Test (SNAP-IV)</th>
                  <th className="py-3 px-3 text-center">Safety Status</th>
                  <th className="py-3 px-3 text-center">Payment</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-stone-500">
                      <Users className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                      <p className="font-semibold">No individuals matched your filter criteria.</p>
                      <p className="text-[11px] text-stone-400 mt-0.5">Try resetting search filters.</p>
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec, index) => {
                    const dateObj = new Date(rec.recordedAt);
                    const dateStr = dateObj.toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    });
                    const timeStr = dateObj.toLocaleTimeString(undefined, {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    const recordCompletion = IndividualRecordService.getRecordCompletionStatus(rec);
                    const depCompletion = rec.depressionTest
                      ? IndividualRecordService.getTestCompletionStatus(rec.depressionTest)
                      : null;
                    const anxCompletion = rec.anxietyTest
                      ? IndividualRecordService.getTestCompletionStatus(rec.anxietyTest)
                      : null;

                    return (
                      <tr key={rec.id} className="hover:bg-stone-50/80 transition-colors group">
                        <td className="py-3.5 px-3.5 text-center font-mono font-bold text-stone-400 group-hover:text-stone-700">
                          {index + 1}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-bold text-stone-900 flex items-center gap-1.5">
                            <span>{rec.patientName}</span>
                            {index === 0 && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-800 uppercase">
                                Latest
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-stone-500 mt-0.5">
                            <span className="font-mono text-stone-400">{rec.id}</span>
                            <span>•</span>
                            <a
                              href={`https://wa.me/${rec.whatsappCountryCode.replace('+', '')}${rec.whatsappNumber.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:text-violet-700 hover:underline flex items-center gap-1"
                              title="Open in WhatsApp"
                            >
                              <Phone className="w-3 h-3 text-violet-600" />
                              <span>
                                {rec.whatsappCountryCode} {rec.whatsappNumber}
                              </span>
                            </a>
                          </div>
                          {rec.patientEmail && (
                            <div className="text-[10px] text-purple-700 mt-0.5 flex items-center gap-1">
                              <Mail className="w-2.5 h-2.5" />
                              <span>{rec.patientEmail}</span>
                            </div>
                          )}
                          {rec.therapistName && (
                            <div className="text-[10px] text-indigo-700 mt-0.5 font-medium">
                              Therapist: {rec.therapistName}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {recordCompletion === 'completed' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 border border-violet-200 lowercase">
                              completed
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 lowercase">
                              incomplete
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-stone-600">
                          <div className="font-medium text-stone-800">{dateStr}</div>
                          <div className="text-[10px] text-stone-400 flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{timeStr}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md font-semibold text-[10px] bg-slate-100 text-slate-700 border border-slate-200">
                            {rec.language === 'hi' ? 'हिन्दी' : rec.language === 'as' ? 'অসমীয়া' : 'EN'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          {rec.depressionTest ? (
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-stone-900 font-mono text-sm">
                                  {rec.depressionTest.maxScore > 0 ? rec.depressionTest.totalScore : 'Pending'}
                                </span>
                                {rec.depressionTest.maxScore > 0 && (
                                  <span className="text-[10px] text-stone-400">/ {rec.depressionTest.maxScore}</span>
                                )}
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${rec.depressionTest.badgeColor}`}>
                                  {rec.depressionTest.severity}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold lowercase ${
                                    depCompletion === 'completed'
                                      ? 'bg-violet-50 text-violet-700 border border-violet-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {depCompletion}
                                </span>
                              </div>
                              <div className="text-[10px] text-stone-400 mt-0.5">
                                {rec.depressionTest.questionsAnswered} of {rec.depressionTest.totalQuestions || 26} items answered
                              </div>
                            </div>
                          ) : (
                            <span className="text-stone-400 italic text-[11px]">Not taken</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {rec.riskAlert ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                              <AlertTriangle className="w-3 h-3 mr-1 text-rose-600" />
                              Risk Flag
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-700 border border-violet-200">
                              <CheckCircle2 className="w-3 h-3 mr-1 text-violet-600" />
                              Normal
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                          {rec.paymentStatus === 'admin_exempt' ? (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200"
                              title={rec.paymentExemptionReason || 'Authorized Admin Account'}
                            >
                              Admin Exempt
                            </span>
                          ) : rec.paymentStatus === 'paid' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                              Paid
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              Unpaid
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end space-x-1.5">
                            <button
                              type="button"
                              onClick={() => openDetailModal(rec)}
                              className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-purple-50 text-stone-700 hover:text-purple-800 font-semibold text-xs transition-colors cursor-pointer border border-stone-200/80 flex items-center gap-1"
                              title="Inspect profile, responses, and edit notes"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Details</span>
                            </button>
                            {onSelectSessionToAudit && (rec.depressionTest?.session || rec.anxietyTest?.session) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const sess = rec.depressionTest?.session || rec.anxietyTest?.session;
                                  if (sess) onSelectSessionToAudit(sess);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold text-xs transition-colors cursor-pointer border border-indigo-200 flex items-center gap-1"
                                title="Load this session into the Clinician Audit View"
                              >
                                <Activity className="w-3 h-3" />
                                <span>Audit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(rec.id)}
                              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete patient record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: QUESTION-BY-QUESTION RESPONSES */}
      {activeTab === 'responses' && (
        <div className="p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={responseSearch}
                onChange={(e) => setResponseSearch(e.target.value)}
                placeholder="Filter responses by patient name, ID, or question item..."
                className="w-full min-h-[44px] pl-9 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-stone-800 placeholder-stone-400 focus:outline-hidden focus:ring-2 focus:ring-purple-500 text-base sm:text-xs"
              />
            </div>

            <select
              value={responseTestFilter}
              onChange={(e: any) => setResponseTestFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-stone-700 font-semibold text-base sm:text-xs cursor-pointer"
            >
              <option value="all">All Assessments</option>
              <option value="depression">ADHD Test (SNAP-IV)</option>
            </select>
          </div>

          {questionResponseRows.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-stone-200 rounded-2xl bg-stone-50/50 text-stone-500 text-xs">
              <ListChecks className="w-8 h-8 text-stone-300 mx-auto mb-2" />
              <p className="font-bold text-stone-700">No question-by-question session responses match yet.</p>
              <p className="text-[11px] text-stone-500 max-w-md mx-auto mt-1">
                Every newly submitted ADHD Test (SNAP-IV) assessment automatically stores complete item-by-item responses here and in Sheet 2 of the Excel export.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-stone-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-stone-100 text-stone-600 font-bold border-b border-stone-200">
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Assessment</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-center">Q#</th>
                    <th className="py-2.5 px-3">Clinical Item</th>
                    <th className="py-2.5 px-3 text-center">Option</th>
                    <th className="py-2.5 px-3 text-center">Score</th>
                    <th className="py-2.5 px-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {questionResponseRows.slice(0, 250).map((row) => (
                    <tr key={row.key} className="hover:bg-stone-50">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-stone-900">{row.patientName}</div>
                        <div className="text-[10px] font-mono text-stone-400">{row.recordId}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-stone-700">
                        {row.testLabel}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold lowercase ${
                            row.testStatus === 'completed'
                              ? 'bg-violet-100 text-violet-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {row.testStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-stone-500">
                        {row.questionNumber}
                      </td>
                      <td className="py-2.5 px-3 text-stone-800">{row.questionName}</td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        {row.answered ? row.selectedOption : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-purple-800">
                        {row.score}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-stone-500">
                        {new Date(row.completedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MONTHLY & OVERALL REPORTS */}
      {activeTab === 'monthly' && (
        <div className="p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-stone-900">Month-Wise & Year-Wise Clinical Summary</h3>
              <p className="text-xs text-stone-500">
                Tracks unique patients tested vs. completed & incomplete records, average severity scores, risk flags, and payment status by month.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-stone-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-100 text-stone-600 font-bold border-b border-stone-200">
                  <th className="py-3 px-4">Month & Year</th>
                  <th className="py-3 px-3 text-center">Unique Patients</th>
                  <th className="py-3 px-3 text-center">Completed</th>
                  <th className="py-3 px-3 text-center">Incomplete</th>
                  <th className="py-3 px-3 text-center">ADHD Tests</th>
                  <th className="py-3 px-3 text-center">Avg Score</th>
                  <th className="py-3 px-3 text-center">Risk Flags</th>
                  <th className="py-3 px-3 text-center">Paid</th>
                  <th className="py-3 px-4 text-right">Export Month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {monthlyReports.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-stone-500">
                      No monthly records available yet.
                    </td>
                  </tr>
                ) : (
                  monthlyReports.map((m) => (
                    <tr key={m.monthKey} className="hover:bg-stone-50">
                      <td className="py-3 px-4 font-bold text-stone-900 flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-purple-700" />
                        <span>{m.label}</span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-stone-900">{m.uniquePatients}</td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-violet-700">{m.completedCount}</td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-amber-700">{m.incompleteCount}</td>
                      <td className="py-3 px-3 text-center font-mono">{m.depressionCount}</td>
                      <td className="py-3 px-3 text-center font-mono">{m.avgDep}</td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.riskAlerts > 0 ? 'bg-rose-100 text-rose-800' : 'bg-stone-100 text-stone-600'}`}>
                          {m.riskAlerts}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-violet-700 font-semibold">
                        {m.paidCount}/{m.totalRecords}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const monthRecords = records.filter((r) => {
                              const dt = new Date(r.recordedAt);
                              return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}` === m.monthKey;
                            });
                            handleExportExcel(monthRecords, `Month_${m.monthKey}`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 font-bold text-[11px] cursor-pointer inline-flex items-center gap-1"
                        >
                          <FileSpreadsheet className="w-3 h-3" />
                          <span>Excel</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: EXCEL IMPORT & EXPORT */}
      {activeTab === 'excel' && (
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          {/* Import Card */}
          <div className="p-5 rounded-2xl border border-stone-200 bg-stone-50/70 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-900">Import Excel / CSV Records</h3>
                <p className="text-stone-600 mt-0.5 leading-relaxed">
                  Upload a <code>.xlsx</code>, <code>.xls</code>, or <code>.csv</code> file to add patient records into the CRM. Existing records are never overwritten; duplicate IDs or same-day patient entries are automatically skipped.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border-2 border-dashed border-stone-300 bg-white text-center space-y-3">
              <input
                ref={fileInputRef}
                id="crm-excel-import-input"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelFileUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={isImporting}
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-purple-800 hover:bg-purple-900 text-white font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 touch-manipulation"
              >
                <Upload className="w-4 h-4" />
                <span>{isImporting ? 'Validating & Importing...' : 'Choose Excel or CSV File'}</span>
              </button>
              <p className="text-[11px] text-stone-500">
                Supports standard CRM columns: Individual ID, Patient Full Name, WhatsApp Phone, ADHD Test Score, Payment Status, Date, Therapist, Notes.
              </p>
            </div>

            {importError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{importError}</span>
              </div>
            )}

            {importResult && (
              <div className="p-4 rounded-xl bg-violet-50 border border-violet-200 text-violet-900 space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <FileCheck2 className="w-4 h-4 text-violet-700" />
                  <span>Import Summary</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 bg-white rounded-lg border border-violet-200">
                    <div className="text-lg font-bold text-violet-700">{importResult.imported}</div>
                    <div className="text-[10px] text-stone-500">Imported</div>
                  </div>
                  <div className="p-2 bg-white rounded-lg border border-amber-200">
                    <div className="text-lg font-bold text-amber-700">{importResult.duplicates}</div>
                    <div className="text-[10px] text-stone-500">Duplicates Skipped</div>
                  </div>
                  <div className="p-2 bg-white rounded-lg border border-rose-200">
                    <div className="text-lg font-bold text-rose-700">{importResult.failed}</div>
                    <div className="text-[10px] text-stone-500">Failed Rows</div>
                  </div>
                </div>
                {importResult.errors.length > 0 && (
                  <ul className="text-[11px] text-rose-800 list-disc pl-4 space-y-0.5">
                    {importResult.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Export Card */}
          <div className="p-5 rounded-2xl border border-stone-200 bg-stone-50/70 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-800 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-900">Multi-Sheet CRM Excel Export</h3>
                <p className="text-stone-600 mt-0.5 leading-relaxed">
                  Download a structured 4-sheet <code>.xlsx</code> workbook containing Patient Summary, Question Responses, Monthly Reports, and Patient History.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleExportExcel(records, 'All_CRM_Records')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs touch-manipulation"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Full CRM Workbook ({records.length} Patients)</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportExcel(filteredRecords, 'Filtered_Records')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-bold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
              >
                <Download className="w-4 h-4 text-purple-700" />
                <span>Download Current Filtered View ({filteredRecords.length} Patients)</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportCSV(records)}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
              >
                <Download className="w-4 h-4 text-stone-500" />
                <span>Download Flat CSV Spreadsheet</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SUPER ADMIN ACCESS MANAGEMENT (EXCLUSIVELY rituraj1sarma@gmail.com) */}
      {activeTab === 'super_admin' && isSuperAdmin && (
        <SuperAdminAccessPanel onPendingCountChange={setPendingAdminRequestsCount} />
      )}

      {/* Footer Info */}
      <div className="p-3 bg-stone-50 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-stone-500">
        <div>
          Showing {filteredRecords.length} of {records.length} recorded patients.
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-purple-500 inline-block" />
            Protected server-side persistent CRM storage
          </span>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      {pendingDeleteId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-bold text-sm text-stone-900">Delete Patient Record?</h3>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              This will permanently remove record <strong className="font-mono">{pendingDeleteId}</strong> from the CRM ledger. This action cannot be undone.
            </p>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteId(null)}
                disabled={isDeleting}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-50 cursor-pointer touch-manipulation"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50 touch-manipulation"
              >
                {isDeleting ? 'Deleting...' : 'Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Individual Detail & Management Modal */}
      {selectedIndividual && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto shadow-2xl border border-stone-200">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-stone-900 text-white rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono text-purple-400 uppercase tracking-wider">
                    Patient Record #{selectedIndividual.id}
                  </span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold lowercase ${
                      IndividualRecordService.getRecordCompletionStatus(selectedIndividual) === 'completed'
                        ? 'bg-violet-500/20 text-violet-300 border border-violet-400/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                    }`}
                  >
                    {IndividualRecordService.getRecordCompletionStatus(selectedIndividual)}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-stone-100 mt-0.5 break-words">{selectedIndividual.patientName}</h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  Recorded on {new Date(selectedIndividual.recordedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditingRecord((prev) => !prev)}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditingRecord ? 'Cancel Edit' : 'Edit Record'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndividual(null)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 transition-colors cursor-pointer touch-manipulation"
                  aria-label="Close record details"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-5 text-xs">
              {recordActionNotice && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold ${
                    recordActionNotice.type === 'success'
                      ? 'bg-violet-50 border-violet-200 text-violet-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {recordActionNotice.text}
                </div>
              )}

              {/* Edit Record Panel */}
              {isEditingRecord ? (
                <div className="p-4 rounded-xl bg-purple-50/50 border border-purple-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Patient Email</label>
                      <input
                        type="email"
                        value={editForm.patientEmail || ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, patientEmail: e.target.value }))}
                        placeholder="patient@example.com"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Payment Status</label>
                      <select
                        value={editForm.paymentStatus || 'unpaid'}
                        onChange={(e: any) => {
                          const nextStatus = e.target.value;
                          setEditForm((f) => ({
                            ...f,
                            paymentStatus: nextStatus,
                            paymentExemptionReason:
                              nextStatus === 'admin_exempt'
                                ? f.paymentExemptionReason || 'Authorized Admin Account'
                                : '',
                          }));
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-xs"
                      >
                        <option value="paid">Paid</option>
                        <option value="admin_exempt">Admin Exempt</option>
                        <option value="unpaid">Unpaid</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        {editForm.paymentStatus === 'admin_exempt' ? 'Exemption Reason' : 'Fee Amount'}
                      </label>
                      {editForm.paymentStatus === 'admin_exempt' ? (
                        <input
                          type="text"
                          value={editForm.paymentExemptionReason || ''}
                          onChange={(e) =>
                            setEditForm((f) => ({ ...f, paymentExemptionReason: e.target.value }))
                          }
                          placeholder="Authorized Admin Account"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-xs"
                        />
                      ) : (
                        <input
                          type="text"
                          value={editForm.feeAmount || ''}
                          onChange={(e) => setEditForm((f) => ({ ...f, feeAmount: e.target.value }))}
                          placeholder="₹499"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-xs"
                        />
                      )}
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Assigned Therapist</label>
                      <input
                        type="text"
                        value={editForm.therapistName || ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, therapistName: e.target.value }))}
                        placeholder="Dr. Name"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">Therapist Email</label>
                      <input
                        type="email"
                        value={editForm.therapistEmail || ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, therapistEmail: e.target.value }))}
                        placeholder="therapist@clinic.com"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">Clinical / CRM Notes</label>
                    <textarea
                      rows={3}
                      value={editForm.notes || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                      placeholder="Add follow-up notes or administrative remarks..."
                      className="w-full px-3 py-2.5 rounded-xl border border-stone-300 bg-white text-base sm:text-xs"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isSavingEdit}
                      onClick={handleSaveRecordEdit}
                      className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 touch-manipulation"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingEdit ? 'Saving...' : 'Save Record Changes'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                  <div>
                    <span className="text-stone-400 font-semibold block text-[10px]">WhatsApp Contact</span>
                    <a
                      href={`https://wa.me/${selectedIndividual.whatsappCountryCode.replace('+', '')}${selectedIndividual.whatsappNumber.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-violet-700 hover:underline flex items-center gap-1 mt-0.5"
                    >
                      <Phone className="w-3 h-3" />
                      <span>
                        {selectedIndividual.whatsappCountryCode} {selectedIndividual.whatsappNumber}
                      </span>
                    </a>
                  </div>
                  <div>
                    <span className="text-stone-400 font-semibold block text-[10px]">Patient Email</span>
                    {selectedIndividual.patientEmail ? (
                      <a
                        href={`mailto:${selectedIndividual.patientEmail}`}
                        className="font-bold text-purple-700 hover:underline flex items-center gap-1 mt-0.5 break-all"
                      >
                        <Mail className="w-3 h-3 shrink-0" />
                        <span>{selectedIndividual.patientEmail}</span>
                      </a>
                    ) : (
                      <span className="text-stone-400 italic mt-0.5 block">Not provided</span>
                    )}
                  </div>
                  <div>
                    <span className="text-stone-400 font-semibold block text-[10px]">Language Selected</span>
                    <span className="font-bold text-stone-800 mt-0.5 block">
                      {selectedIndividual.language === 'hi'
                        ? 'Hindi (हिन्दी)'
                        : selectedIndividual.language === 'as'
                        ? 'Assamese (অসমীয়া)'
                        : 'English'}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-400 font-semibold block text-[10px]">Payment Status</span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md font-bold text-[10px] mt-0.5 ${
                        selectedIndividual.paymentStatus === 'admin_exempt'
                          ? 'bg-indigo-100 text-indigo-800'
                          : selectedIndividual.paymentStatus === 'paid'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {selectedIndividual.paymentStatus === 'admin_exempt'
                        ? 'Admin Exempt'
                        : selectedIndividual.paymentStatus === 'paid'
                        ? `Paid (${selectedIndividual.feeAmount || '₹499'})`
                        : 'Unpaid'}
                    </span>
                    {selectedIndividual.paymentStatus === 'admin_exempt' && (
                      <span className="block text-[10px] text-indigo-700 font-medium mt-1">
                        Reason: {selectedIndividual.paymentExemptionReason || 'Authorized Admin Account'}
                      </span>
                    )}
                  </div>
                  {selectedIndividual.therapistName && (
                    <div className="col-span-2">
                      <span className="text-stone-400 font-semibold block text-[10px]">Assigned Therapist</span>
                      <span className="font-bold text-stone-800 mt-0.5 block">
                        {selectedIndividual.therapistName}{' '}
                        {selectedIndividual.therapistEmail ? `(${selectedIndividual.therapistEmail})` : ''}
                      </span>
                    </div>
                  )}
                  {selectedIndividual.notes && (
                    <div className="col-span-2 sm:col-span-3 pt-2 border-t border-stone-200">
                      <span className="text-stone-400 font-semibold block text-[10px]">Clinical / CRM Notes</span>
                      <p className="text-stone-700 mt-0.5 whitespace-pre-wrap">{selectedIndividual.notes}</p>
                    </div>
                  )}
                </div>
              )}

              {/* ADHD Test Card */}
              {selectedIndividual.depressionTest ? (
                <div className="border border-stone-200 rounded-xl p-4 bg-white shadow-2xs">
                  <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                    <div className="flex items-center gap-2">
                      <HeartPulse className="w-4 h-4 text-purple-600" />
                      <span className="font-bold text-stone-900 text-sm">
                        ADHD Test (SNAP-IV 26-Item Rating Scale)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold lowercase ${
                          IndividualRecordService.getTestCompletionStatus(selectedIndividual.depressionTest) === 'completed'
                            ? 'bg-violet-100 text-violet-800 border border-violet-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {IndividualRecordService.getTestCompletionStatus(selectedIndividual.depressionTest)}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${selectedIndividual.depressionTest.badgeColor}`}>
                        {selectedIndividual.depressionTest.severity}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                    <div className="p-2 bg-stone-50 rounded-lg">
                      <span className="text-stone-400 text-[10px] block">Total Score</span>
                      <span className="font-mono font-bold text-lg text-stone-900">
                        {selectedIndividual.depressionTest.maxScore > 0
                          ? selectedIndividual.depressionTest.totalScore
                          : 'Pending'}
                        {selectedIndividual.depressionTest.maxScore > 0 && (
                          <span className="text-[10px] text-stone-400 font-normal">
                            {' '}/ {selectedIndividual.depressionTest.maxScore}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="p-2 bg-stone-50 rounded-lg">
                      <span className="text-stone-400 text-[10px] block">Items Answered</span>
                      <span className="font-mono font-bold text-lg text-stone-900">
                        {selectedIndividual.depressionTest.questionsAnswered} / {selectedIndividual.depressionTest.totalQuestions || 26}
                      </span>
                    </div>
                    <div className="p-2 bg-stone-50 rounded-lg">
                      <span className="text-stone-400 text-[10px] block">Risk Flag</span>
                      <span
                        className={`font-bold text-xs mt-1 block ${
                          selectedIndividual.depressionTest.immediateRisk ? 'text-rose-600' : 'text-violet-700'
                        }`}
                      >
                        {selectedIndividual.depressionTest.immediateRisk ? 'Immediate Risk' : 'None'}
                      </span>
                    </div>
                  </div>

                  {selectedIndividual.depressionTest.session?.subscale_scores && (
                    <div className="mt-3 pt-3 border-t border-stone-100">
                      <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-1.5">
                        Question Categories &amp; Suggested Targets
                      </span>
                      <div className="space-y-1.5">
                        {selectedIndividual.depressionTest.session.subscale_scores.map((sub) => (
                          <div key={sub.subscale_id} className="p-2 rounded-lg bg-stone-50 border border-stone-100 text-[11px] space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-stone-700">{sub.name}</span>
                              <span className="font-mono font-bold text-stone-900">
                                {sub.max_score > 0
                                  ? `${sub.score} / ${sub.max_score}${typeof sub.average_rating === 'number' ? ` (avg ${sub.average_rating.toFixed(2)})` : ''}`
                                  : 'Pending'}
                              </span>
                            </div>
                            {(sub.severity || typeof sub.meets_suggested_target === 'boolean') && (
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <span className="text-stone-500">{sub.severity || ''}</span>
                                {typeof sub.meets_suggested_target === 'boolean' && (
                                  <span
                                    className={`font-bold ${
                                      sub.meets_suggested_target ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {sub.meets_suggested_target ? 'Within Target' : 'Above Target'}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedIndividual.depressionTest.session?.questions &&
                    selectedIndividual.depressionTest.session.questions.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-stone-100">
                        <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-1.5">
                          Question-by-Question Responses
                        </span>
                        <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                          {selectedIndividual.depressionTest.session.questions.map((q, idx) => (
                            <div
                              key={q.question_id}
                              className="flex items-center justify-between text-[11px] py-1 border-b border-stone-50"
                            >
                              <span className="text-stone-700 truncate pr-2">
                                Q{idx + 1}. {q.question_name}
                              </span>
                              <span className="font-mono font-bold text-purple-800 shrink-0">
                                Opt {q.selected_option} → {q.score} pts
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              ) : (
                <div className="p-3 bg-stone-50 rounded-xl text-stone-400 italic text-center">
                  ADHD test not completed by this individual.
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="p-4 pb-safe bg-stone-50 border-t border-stone-200 rounded-b-2xl flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedIndividual(null)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-stone-200 text-stone-700 font-semibold hover:bg-stone-100 transition-colors cursor-pointer touch-manipulation"
              >
                Close
              </button>

              {onSelectSessionToAudit && (selectedIndividual.depressionTest?.session || selectedIndividual.anxietyTest?.session) && (
                <button
                  type="button"
                  onClick={() => {
                    const sess = selectedIndividual.depressionTest?.session || selectedIndividual.anxietyTest?.session;
                    if (sess) {
                      onSelectSessionToAudit(sess);
                      setSelectedIndividual(null);
                    }
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 touch-manipulation"
                >
                  <Activity className="w-4 h-4" />
                  <span>Inspect Full Mathematical Audit</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
