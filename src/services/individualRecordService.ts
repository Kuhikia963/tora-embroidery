import * as XLSX from 'xlsx';
import {
  AppLanguage,
  IndividualRecord,
  IndividualTestSummary,
  PatientProfile,
  PaymentStatusType,
  RecordFinderMode,
  SessionScoringObject,
  TestCompletionLabel,
} from '../types/clinical';

export interface RecordFinderMatch {
  record: IndividualRecord;
  matchedBy: ('name' | 'phone' | 'email' | 'id')[];
}

export interface ExcelImportResult {
  success: boolean;
  imported: number;
  duplicates: number;
  failed: number;
  errors: string[];
  totalRecords: number;
}

export interface RecordUpdatePatch {
  patientEmail?: string;
  paymentStatus?: PaymentStatusType;
  paymentExemptionReason?: string;
  feeAmount?: string;
  therapistName?: string;
  therapistEmail?: string;
  notes?: string;
}

type RecordsChangeListener = (records: IndividualRecord[]) => void;
const listeners = new Set<RecordsChangeListener>();

let cachedRecords: IndividualRecord[] = [];
let hasInitialized = false;
let activeAuthToken: string | null = null;
let onUnauthorizedHandler: ((message?: string) => void) | null = null;

function notifyUnauthorized(message?: string) {
  if (onUnauthorizedHandler) {
    try {
      onUnauthorizedHandler(message);
    } catch (e) {
      console.error('Error in unauthorized handler:', e);
    }
  }
}

function notifyListeners(records: IndividualRecord[]) {
  cachedRecords = records;
  listeners.forEach((listener) => {
    try {
      listener(cachedRecords);
    } catch (e) {
      console.error('Error in record listener:', e);
    }
  });
}

function getAuthHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (activeAuthToken) {
    headers['Authorization'] = `Bearer ${activeAuthToken}`;
  }
  return headers;
}

function deriveDepressionSeverity(score: number): { severity: string; badgeColor: string; immediateRisk: boolean } {
  if (score >= 23) {
    return { severity: 'Very Severe Depression', badgeColor: 'bg-rose-200 text-rose-900 font-bold', immediateRisk: true };
  }
  if (score >= 19) {
    return { severity: 'Severe Depression', badgeColor: 'bg-rose-100 text-rose-800', immediateRisk: false };
  }
  if (score >= 14) {
    return { severity: 'Moderate Depression', badgeColor: 'bg-amber-100 text-amber-900', immediateRisk: false };
  }
  if (score >= 8) {
    return { severity: 'Mild Depression', badgeColor: 'bg-amber-50 text-amber-800', immediateRisk: false };
  }
  return { severity: 'Normal', badgeColor: 'bg-emerald-100 text-emerald-800', immediateRisk: false };
}

function deriveAnxietySeverity(score: number): { severity: string; badgeColor: string } {
  if (score >= 25) {
    return { severity: 'Severe Anxiety', badgeColor: 'bg-rose-100 text-rose-800 font-bold' };
  }
  if (score >= 18) {
    return { severity: 'Moderate Anxiety', badgeColor: 'bg-amber-100 text-amber-900' };
  }
  return { severity: 'Mild Anxiety', badgeColor: 'bg-emerald-100 text-emerald-800' };
}

function findCellValue(row: Record<string, any>, candidates: string[]): any {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matchedKey = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === normCandidate);
    if (matchedKey !== undefined && row[matchedKey] !== '' && row[matchedKey] !== null && row[matchedKey] !== undefined) {
      return row[matchedKey];
    }
  }
  // Partial includes fallback
  for (const candidate of candidates) {
    const normCandidate = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matchedKey = keys.find((k) => k.toLowerCase().replace(/[^a-z0-9]/g, '').includes(normCandidate));
    if (matchedKey !== undefined && row[matchedKey] !== '' && row[matchedKey] !== null && row[matchedKey] !== undefined) {
      return row[matchedKey];
    }
  }
  return undefined;
}

function parseNumericScore(val: any): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && !Number.isNaN(val)) return Math.max(0, Math.round(val));
  const str = String(val).trim();
  if (!str || /^(not taken|n\/a|na|none|-|—)$/i.test(str)) return null;
  const match = str.match(/\d+(\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isNaN(num) ? null : Math.max(0, Math.round(num));
}

function parseImportedDate(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    // Excel serial date
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const parsed = Date.parse(String(val));
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

/**
 * Service to manage persistent patient assessment records & CRM operations
 * Uses non-Firebase Express persistence with server-side admin authentication.
 */
export class IndividualRecordService {
  /**
   * Sync in-memory admin bearer token (never persisted in browser storage)
   */
  public static setAuthToken(token: string | null): void {
    activeAuthToken = token;
    if (!token) {
      this.clearMemoryCache();
    }
  }

  /**
   * Register a callback invoked when the server rejects a protected admin request
   * with 401/403 (e.g., Super Admin revoked or expired the session).
   */
  public static setUnauthorizedHandler(handler: ((message?: string) => void) | null): void {
    onUnauthorizedHandler = handler;
  }

  /**
   * Clear in-memory cached patient records (e.g. on admin logout)
   */
  public static clearMemoryCache(): void {
    cachedRecords = [];
    hasInitialized = false;
    notifyListeners([]);
  }

  /**
   * Subscribe to live updates of admin CRM records
   */
  public static subscribe(listener: RecordsChangeListener): () => void {
    listeners.add(listener);
    if (hasInitialized && cachedRecords.length > 0) {
      listener(cachedRecords);
    }
    return () => {
      listeners.delete(listener);
    };
  }

  /**
   * Load all CRM patient records from the server (requires active admin session)
   */
  public static async getRecordedIndividuals(): Promise<IndividualRecord[]> {
    if (!activeAuthToken) {
      this.clearMemoryCache();
      return [];
    }

    try {
      const res = await fetch('/api/individuals', {
        headers: getAuthHeaders(false),
      });
      if (res.status === 401 || res.status === 403) {
        let errMessage: string | undefined;
        try {
          const errData = await res.json();
          errMessage = errData?.error || errData?.message;
        } catch {}
        this.clearMemoryCache();
        notifyUnauthorized(errMessage);
        return [];
      }
      if (res.ok) {
        const data = await res.json();
        if (data.individuals && Array.isArray(data.individuals)) {
          hasInitialized = true;
          notifyListeners(data.individuals);
          return data.individuals;
        }
      }
    } catch (netErr) {
      console.warn('Could not fetch CRM records from server:', netErr);
    }

    return cachedRecords;
  }

  /**
   * Evaluate whether a single record matches a phone, name, email, or unified query.
   * Returns the list of matched fields (empty array if no match).
   */
  public static matchRecord(
    record: IndividualRecord,
    rawQuery: string,
    mode: RecordFinderMode = 'all'
  ): ('name' | 'phone' | 'email' | 'id')[] {
    const query = rawQuery.trim();
    if (!query) return [];

    const qLower = query.toLowerCase();
    const qDigits = query.replace(/\D/g, '');

    const fullPhoneStr = `${record.whatsappCountryCode || ''} ${record.whatsappNumber || ''}`.toLowerCase();
    const fullPhoneDigits = `${record.whatsappCountryCode || ''}${record.whatsappNumber || ''}`.replace(/\D/g, '');
    const localPhoneDigits = (record.whatsappNumber || '').replace(/\D/g, '');
    const patientEmailLower = (record.patientEmail || '').toLowerCase();
    const therapistEmailLower = (record.therapistEmail || '').toLowerCase();
    const patientNameLower = (record.patientName || '').toLowerCase();
    const therapistNameLower = (record.therapistName || '').toLowerCase();
    const idLower = (record.id || '').toLowerCase();

    const matchedBy: ('name' | 'phone' | 'email' | 'id')[] = [];

    if (mode === 'all' || mode === 'phone') {
      const phoneHit =
        (qDigits.length >= 2 &&
          (fullPhoneDigits.includes(qDigits) || localPhoneDigits.includes(qDigits))) ||
        (mode === 'phone' && fullPhoneStr.includes(qLower));
      if (phoneHit) matchedBy.push('phone');
    }

    if (mode === 'all' || mode === 'name') {
      const nameHit =
        patientNameLower.includes(qLower) ||
        (mode === 'all' && therapistNameLower.includes(qLower));
      if (nameHit) matchedBy.push('name');
    }

    if (mode === 'all' || mode === 'email') {
      const emailHit =
        (patientEmailLower.length > 0 && patientEmailLower.includes(qLower)) ||
        (therapistEmailLower.length > 0 && therapistEmailLower.includes(qLower));
      if (emailHit) matchedBy.push('email');
    }

    if (mode === 'all' && idLower.includes(qLower)) {
      matchedBy.push('id');
    }

    return matchedBy;
  }

  /**
   * Search CRM records via the authenticated backend Record Finder endpoint (/api/crm/find)
   * with instant local fallback if offline.
   */
  public static async findRecords(params: {
    query: string;
    mode?: RecordFinderMode;
    fallbackRecords?: IndividualRecord[];
  }): Promise<{ matches: RecordFinderMatch[]; source: 'server' | 'local' }> {
    const query = params.query.trim();
    const mode: RecordFinderMode = params.mode || 'all';
    if (!query) {
      return { matches: [], source: 'local' };
    }

    if (activeAuthToken) {
      try {
        const searchParams = new URLSearchParams({ q: query, mode });
        const res = await fetch(`/api/crm/find?${searchParams.toString()}`, {
          headers: getAuthHeaders(false),
        });
        if (res.status === 401 || res.status === 403) {
          let errMessage: string | undefined;
          try {
            const errData = await res.json();
            errMessage = errData?.error || errData?.message;
          } catch {}
          this.clearMemoryCache();
          notifyUnauthorized(errMessage);
          return { matches: [], source: 'server' };
        }
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.matches)) {
            return { matches: data.matches, source: 'server' };
          }
        }
      } catch (err) {
        console.warn('Record finder server request failed, falling back to local match:', err);
      }
    }

    const pool = params.fallbackRecords || cachedRecords;
    const localMatches: RecordFinderMatch[] = [];
    for (const rec of pool) {
      const matchedBy = this.matchRecord(rec, query, mode);
      if (matchedBy.length > 0) {
        localMatches.push({ record: rec, matchedBy });
      }
    }
    return { matches: localMatches, source: 'local' };
  }

  /**
   * Derive explicit 'completed' or 'incomplete' label for a single test summary
   */
  public static getTestCompletionStatus(test?: IndividualTestSummary): TestCompletionLabel {
    if (!test) return 'incomplete';
    if (test.completionStatus === 'completed' || test.completionStatus === 'incomplete') {
      return test.completionStatus;
    }
    return test.totalQuestions > 0 && test.questionsAnswered >= test.totalQuestions
      ? 'completed'
      : 'incomplete';
  }

  /**
   * Format payment status into user-facing CRM / export label ('Admin Exempt', 'Paid', or 'Unpaid')
   */
  public static formatPaymentStatusLabel(
    status: PaymentStatusType | undefined,
    feeAmount?: string,
    includeFee = false
  ): string {
    if (status === 'admin_exempt') {
      return 'Admin Exempt';
    }
    if (status === 'paid') {
      return includeFee ? `Paid (${feeAmount || '₹499'})` : 'Paid';
    }
    return 'Unpaid';
  }

  /**
   * Derive explicit 'completed' or 'incomplete' label for an entire patient record
   */
  public static getRecordCompletionStatus(record: IndividualRecord): TestCompletionLabel {
    if (record.completionStatus === 'completed' || record.completionStatus === 'incomplete') {
      return record.completionStatus;
    }
    const depStatus = record.depressionTest ? this.getTestCompletionStatus(record.depressionTest) : null;
    const anxStatus = record.anxietyTest ? this.getTestCompletionStatus(record.anxietyTest) : null;
    if (!depStatus && !anxStatus) return 'incomplete';
    if (depStatus === 'incomplete' || anxStatus === 'incomplete') return 'incomplete';
    return 'completed';
  }

  /**
   * Summarize a clinical session object (completed or in-progress/incomplete) for the CRM ledger
   */
  public static summarizeSession(
    session: SessionScoringObject,
    forceStatus?: TestCompletionLabel
  ): IndividualTestSummary {
    const isAnxiety = session.instrument.includes('Anxiety') || session.instrument_version?.includes('HAMA');
    const maxScore = isAnxiety ? 56 : 52;
    const totalQuestions = session.questions.length || (isAnxiety ? 14 : 17);
    const questionsAnswered = session.questions.filter((q) => q.answered).length;
    const completionStatus: TestCompletionLabel =
      forceStatus ||
      (totalQuestions > 0 && questionsAnswered >= totalQuestions ? 'completed' : 'incomplete');

    // Strip large base64 image dataUrl from CRM session payload (retain verification metadata)
    // so POST /api/individuals stays lightweight and never hits browser fetch keepalive limits.
    const sanitizedSession: SessionScoringObject = session.patient?.paymentScreenshot
      ? {
          ...session,
          patient: {
            ...session.patient,
            paymentScreenshot: undefined,
          },
        }
      : session;

    return {
      instrumentId: isAnxiety ? 'HAMA-14' : 'HDRS-17',
      instrumentName: session.instrument,
      version: session.instrument_version || '1.0',
      totalScore: session.total_score,
      maxScore,
      severity:
        completionStatus === 'incomplete'
          ? `In Progress (${questionsAnswered}/${totalQuestions})`
          : session.interpretation?.severity || 'Assessed',
      badgeColor:
        completionStatus === 'incomplete'
          ? 'bg-amber-100 text-amber-900'
          : session.interpretation?.badge_color || 'bg-purple-100 text-purple-800',
      immediateRisk: Boolean(session.immediate_risk_detected),
      completedAt: session.completed_at || new Date().toISOString(),
      questionsAnswered,
      totalQuestions,
      completionStatus,
      session: sanitizedSession,
    };
  }

  /**
   * Records or updates ANY test-taker input (registration, test start, individual answer, or completion)
   * into the CRM without exceptions in the standardized CRM format.
   * Returns the server-assigned Individual ID so subsequent inputs update the same record.
   */
  public static async recordIndividualTest(params: {
    individualId?: string;
    patientProfile?: PatientProfile | null;
    depressionSession?: SessionScoringObject | null;
    anxietySession?: SessionScoringObject | null;
    depressionStatus?: TestCompletionLabel;
    anxietyStatus?: TestCompletionLabel;
    lang: AppLanguage;
  }): Promise<IndividualRecord & { serverAssignedId?: string }> {
    const {
      individualId,
      patientProfile,
      depressionSession,
      anxietySession,
      depressionStatus,
      anxietyStatus,
      lang,
    } = params;

    const patientName = patientProfile?.fullName?.trim() || '';
    const patientEmail = patientProfile?.patientEmail?.trim() || undefined;
    const whatsappCountryCode = patientProfile?.whatsappCountryCode || '+91';
    const whatsappNumber = patientProfile?.whatsappNumber?.trim() || 'Not specified';
    const therapistName = patientProfile?.therapistName?.trim() || undefined;
    const therapistEmail = patientProfile?.therapistEmail?.trim() || undefined;
    const paymentStatus: PaymentStatusType = patientProfile?.paymentStatus || 'unpaid';
    const paymentExemptionReason =
      paymentStatus === 'admin_exempt'
        ? patientProfile?.paymentExemptionReason || 'Authorized Admin Account'
        : undefined;
    const feeAmount =
      paymentStatus === 'admin_exempt'
        ? undefined
        : patientProfile?.feeAmount || (paymentStatus === 'paid' ? '₹499' : undefined);

    const depSummary = depressionSession
      ? this.summarizeSession(depressionSession, depressionStatus)
      : undefined;
    const anxSummary = anxietySession
      ? this.summarizeSession(anxietySession, anxietyStatus)
      : undefined;

    const depDone = depSummary?.completionStatus === 'completed';
    const anxDone = anxSummary?.completionStatus === 'completed';

    let overallStatus: IndividualRecord['overallStatus'] = 'Incomplete Test';
    let completionStatus: TestCompletionLabel = 'incomplete';

    if (depDone && anxDone) {
      overallStatus = 'Both Tests Completed';
      completionStatus = 'completed';
    } else if (depDone && !anxSummary) {
      overallStatus = 'Depression Test Only';
      completionStatus = 'completed';
    } else if (anxDone && !depSummary) {
      overallStatus = 'Anxiety Test Only';
      completionStatus = 'completed';
    } else {
      overallStatus = 'Incomplete Test';
      completionStatus = 'incomplete';
    }

    const riskAlert = Boolean(depSummary?.immediateRisk || anxSummary?.immediateRisk);

    const newRecord: IndividualRecord = {
      id: individualId || '',
      patientName,
      patientEmail,
      whatsappCountryCode,
      whatsappNumber,
      therapistName,
      therapistEmail,
      paymentStatus,
      paymentExemptionReason,
      feeAmount,
      language: lang,
      recordedAt: new Date().toISOString(),
      depressionTest: depSummary,
      anxietyTest: anxSummary,
      completionStatus,
      overallStatus,
      riskAlert,
    };

    try {
      const bodyStr = JSON.stringify(newRecord);
      const res = await fetch('/api/individuals', {
        method: 'POST',
        headers: activeAuthToken ? getAuthHeaders(true) : { 'Content-Type': 'application/json' },
        // Browsers reject fetch keepalive requests > 64KB; only enable keepalive when safely under limit
        keepalive: bodyStr.length < 60000,
        body: bodyStr,
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.individualId) {
          newRecord.id = data.individualId;
        }
        if (data?.paymentStatus) {
          newRecord.paymentStatus = data.paymentStatus;
          newRecord.paymentExemptionReason = data.paymentExemptionReason || undefined;
          if (data.paymentStatus === 'admin_exempt') {
            newRecord.feeAmount = undefined;
          }
        }
        if (activeAuthToken) {
          // Refresh full CRM list only if currently logged in as admin
          await this.getRecordedIndividuals();
        }
        return { ...newRecord, serverAssignedId: data?.individualId };
      }
    } catch (serverErr) {
      console.warn('Failed to sync individual test input to CRM server:', serverErr);
    }

    return newRecord;
  }

  /**
   * Update administrative CRM fields for a specific patient record (Admin Only)
   */
  public static async updateRecord(id: string, patch: RecordUpdatePatch): Promise<IndividualRecord | null> {
    if (!activeAuthToken) {
      throw new Error('Administrator sign-in required.');
    }
    const res = await fetch(`/api/crm/records/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getAuthHeaders(true),
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.status === 401 || res.status === 403) {
      this.clearMemoryCache();
      notifyUnauthorized(data?.error || data?.message);
    }
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update patient record.');
    }
    if (Array.isArray(data.individuals)) {
      notifyListeners(data.individuals);
    }
    return data.record || null;
  }

  /**
   * Delete a specific patient record from the CRM (Admin Only)
   */
  public static async deleteRecord(id: string): Promise<IndividualRecord[]> {
    if (!activeAuthToken) {
      throw new Error('Administrator sign-in required.');
    }
    const res = await fetch(`/api/crm/records/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(false),
    });
    const data = await res.json();
    if (res.status === 401 || res.status === 403) {
      this.clearMemoryCache();
      notifyUnauthorized(data?.error || data?.message);
    }
    if (!res.ok) {
      throw new Error(data.error || 'Failed to delete patient record.');
    }
    if (Array.isArray(data.individuals)) {
      notifyListeners(data.individuals);
      return data.individuals;
    }
    return cachedRecords;
  }

  /**
   * Parse and import an uploaded Excel (.xlsx / .xls) or CSV file into the CRM (Admin Only)
   */
  public static async importFromExcelFile(file: File): Promise<ExcelImportResult> {
    if (!activeAuthToken) {
      throw new Error('Administrator sign-in required to import Excel records.');
    }

    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const preferredSheetName =
      workbook.SheetNames.find((n) => /summary|individual|patient|ledger/i.test(n)) ||
      workbook.SheetNames[0];

    if (!preferredSheetName) {
      throw new Error('The uploaded workbook does not contain any readable sheets.');
    }

    const sheet = workbook.Sheets[preferredSheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

    if (!rawRows || rawRows.length === 0) {
      throw new Error('No data rows were found in the uploaded spreadsheet.');
    }

    const preparedRecords = rawRows.map((row, idx) => {
      const nameVal = findCellValue(row, [
        'Patient Full Name',
        'Patient Name',
        'Full Name',
        'Individual Name',
        'Name',
      ]);
      const idVal = findCellValue(row, ['Individual ID', 'S.I. Number', 'SI Number', 'Patient ID', 'ID', 'S.I. No']);
      const phoneRaw = String(
        findCellValue(row, ['WhatsApp Phone', 'WhatsApp Number', 'Phone', 'Contact', 'Mobile']) || ''
      ).trim();

      let whatsappCountryCode = '+91';
      let whatsappNumber = 'Not specified';
      if (phoneRaw) {
        const ccMatch = phoneRaw.match(/^(\+\d{1,4})\s*(.+)$/);
        if (ccMatch) {
          whatsappCountryCode = ccMatch[1];
          whatsappNumber = ccMatch[2].trim();
        } else {
          whatsappNumber = phoneRaw;
        }
      }

      const langRaw = String(findCellValue(row, ['Test Language', 'Language', 'Lang']) || 'en').toLowerCase();
      const language: AppLanguage =
        langRaw.includes('hi') || langRaw.includes('हिन्द')
          ? 'hi'
          : langRaw.includes('as') || langRaw.includes('অসম')
          ? 'as'
          : 'en';

      const recordedAt = parseImportedDate(
        findCellValue(row, ['Recorded Date & Time', 'Recorded At', 'Assessment Date', 'Test Date', 'Date'])
      );

      const depScore = parseNumericScore(
        findCellValue(row, ['Depression Test (HDRS-17) Score', 'Depression Score', 'HDRS-17 Score', 'HDRS Score'])
      );
      const depSeverityRaw = findCellValue(row, ['Depression Severity']);

      const anxScore = parseNumericScore(
        findCellValue(row, ['Anxiety Test (HAM-A) Score', 'Anxiety Score', 'HAM-A Score', 'HAMA Score'])
      );
      const anxSeverityRaw = findCellValue(row, ['Anxiety Severity']);

      const riskRaw = String(findCellValue(row, ['Immediate Risk / Crisis Flag', 'Risk Flag', 'Risk']) || '').toLowerCase();
      const explicitRisk = riskRaw.includes('alert') || riskRaw.includes('risk') || riskRaw === 'yes' || riskRaw === 'true';

      const paymentRaw = String(findCellValue(row, ['Payment Status', 'Payment']) || '').toLowerCase();
      const isExemptImport =
        paymentRaw.includes('admin exempt') ||
        paymentRaw.includes('admin_exempt') ||
        paymentRaw.includes('exempt');
      const paymentStatus: PaymentStatusType = isExemptImport
        ? 'admin_exempt'
        : paymentRaw.includes('paid') && !paymentRaw.includes('unpaid')
        ? 'paid'
        : 'unpaid';
      const exemptionReasonRaw = String(
        findCellValue(row, ['Exemption Reason', 'Payment Exemption Reason']) || ''
      ).trim();
      const paymentExemptionReason =
        paymentStatus === 'admin_exempt'
          ? exemptionReasonRaw || 'Authorized Admin Account'
          : undefined;
      const feeMatch = paymentRaw.match(/(₹\s?\d+|rs\.?\s?\d+)/i);
      const feeAmount =
        paymentStatus === 'admin_exempt'
          ? undefined
          : feeMatch
          ? feeMatch[0]
          : paymentStatus === 'paid'
          ? '₹499'
          : undefined;

      const patientEmail = String(
        findCellValue(row, ['Patient Email', 'Email Address', 'Email']) || ''
      ).trim();
      const therapistName = String(findCellValue(row, ['Therapist Name', 'Therapist', 'Clinician']) || '').trim();
      const therapistEmail = String(findCellValue(row, ['Therapist Email']) || '').trim();
      const notes = String(findCellValue(row, ['Notes', 'Clinical Notes', 'Remarks']) || '').trim();

      const completionRaw = String(findCellValue(row, ['Completion Status', 'Test Status', 'Status']) || '').toLowerCase();
      const depStatusRaw = String(findCellValue(row, ['Depression Test (HDRS-17) Status', 'Depression Status']) || '').toLowerCase();
      const anxStatusRaw = String(findCellValue(row, ['Anxiety Test (HAM-A) Status', 'Anxiety Status']) || '').toLowerCase();

      const explicitOverallCompletion: TestCompletionLabel | undefined =
        completionRaw.includes('incomplete')
          ? 'incomplete'
          : completionRaw.includes('completed')
          ? 'completed'
          : undefined;

      const depressionTest =
        depScore !== null
          ? (() => {
              const derived = deriveDepressionSeverity(depScore);
              const depCompletion: TestCompletionLabel =
                depStatusRaw.includes('incomplete') || explicitOverallCompletion === 'incomplete'
                  ? 'incomplete'
                  : 'completed';
              return {
                instrumentId: 'HDRS-17',
                instrumentName: 'Hamilton Depression Rating Scale (HDRS-17)',
                version: '1.0',
                totalScore: depScore,
                maxScore: 52,
                severity: depSeverityRaw ? String(depSeverityRaw) : derived.severity,
                badgeColor: depCompletion === 'incomplete' ? 'bg-amber-100 text-amber-900' : derived.badgeColor,
                immediateRisk: explicitRisk || derived.immediateRisk,
                completedAt: recordedAt,
                questionsAnswered: depCompletion === 'incomplete' ? 0 : 17,
                totalQuestions: 17,
                completionStatus: depCompletion,
              };
            })()
          : undefined;

      const anxietyTest =
        anxScore !== null
          ? (() => {
              const derived = deriveAnxietySeverity(anxScore);
              const anxCompletion: TestCompletionLabel =
                anxStatusRaw.includes('incomplete') || explicitOverallCompletion === 'incomplete'
                  ? 'incomplete'
                  : 'completed';
              return {
                instrumentId: 'HAMA-14',
                instrumentName: 'Hamilton Anxiety Rating Scale (HAM-A)',
                version: '1.0',
                totalScore: anxScore,
                maxScore: 56,
                severity: anxSeverityRaw ? String(anxSeverityRaw) : derived.severity,
                badgeColor: anxCompletion === 'incomplete' ? 'bg-amber-100 text-amber-900' : derived.badgeColor,
                immediateRisk: explicitRisk,
                completedAt: recordedAt,
                questionsAnswered: anxCompletion === 'incomplete' ? 0 : 14,
                totalQuestions: 14,
                completionStatus: anxCompletion,
              };
            })()
          : undefined;

      const resolvedCompletion: TestCompletionLabel =
        explicitOverallCompletion ||
        (depressionTest?.completionStatus === 'completed' || anxietyTest?.completionStatus === 'completed'
          ? depressionTest?.completionStatus === 'incomplete' || anxietyTest?.completionStatus === 'incomplete'
            ? 'incomplete'
            : 'completed'
          : 'incomplete');

      return {
        id: idVal ? String(idVal).trim() : `IMP-${Date.now().toString().slice(-5)}-${idx + 1}`,
        patientName: nameVal ? String(nameVal).trim() : '',
        patientEmail: patientEmail && patientEmail.toLowerCase() !== 'none provided' ? patientEmail : undefined,
        whatsappCountryCode,
        whatsappNumber,
        therapistName: therapistName && therapistName.toLowerCase() !== 'none assigned' ? therapistName : undefined,
        therapistEmail: therapistEmail && therapistEmail.toLowerCase() !== 'none provided' ? therapistEmail : undefined,
        paymentStatus,
        paymentExemptionReason,
        feeAmount,
        language,
        recordedAt,
        depressionTest,
        anxietyTest,
        completionStatus: resolvedCompletion,
        overallStatus:
          resolvedCompletion === 'incomplete'
            ? 'Incomplete Test'
            : depressionTest && anxietyTest
            ? 'Both Tests Completed'
            : anxietyTest && !depressionTest
            ? 'Anxiety Test Only'
            : 'Depression Test Only',
        riskAlert: Boolean(explicitRisk || depressionTest?.immediateRisk || anxietyTest?.immediateRisk),
        notes: notes || undefined,
      };
    });

    const res = await fetch('/api/crm/import', {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ records: preparedRecords }),
    });
    const data = await res.json();
    if (res.status === 401 || res.status === 403) {
      this.clearMemoryCache();
      notifyUnauthorized(data?.error || data?.message);
    }
    if (!res.ok) {
      throw new Error(data.error || 'Failed to import Excel records.');
    }

    if (Array.isArray(data.individuals)) {
      notifyListeners(data.individuals);
    }

    return {
      success: true,
      imported: data.imported || 0,
      duplicates: data.duplicates || 0,
      failed: data.failed || 0,
      errors: Array.isArray(data.errors) ? data.errors : [],
      totalRecords: data.count || cachedRecords.length,
    };
  }

  /**
   * Export CRM records to the standardized 4-sheet formatted Excel (.xlsx) workbook:
   * 1. Patient Summary (with explicit 'completed' / 'incomplete' labels)
   * 2. Question Responses
   * 3. Monthly Reports
   * 4. Patient History
   */
  public static exportToExcel(records: IndividualRecord[], labelSuffix = 'All_Records'): void {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Patient Assessment Summary
    const summaryRows = records.map((r, index) => {
      const dt = new Date(r.recordedAt);
      const dateFormatted = Number.isNaN(dt.getTime()) ? r.recordedAt : dt.toLocaleString();
      const monthYear = Number.isNaN(dt.getTime())
        ? 'Unknown'
        : dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const langLabel = r.language === 'hi' ? 'Hindi (हिन्दी)' : r.language === 'as' ? 'Assamese (অসমীয়া)' : 'English';
      const overallCompletion = this.getRecordCompletionStatus(r);
      const depCompletion = r.depressionTest ? this.getTestCompletionStatus(r.depressionTest) : 'N/A';

      return {
        '# Rank': index + 1,
        'Individual ID': r.id,
        'Patient Full Name': r.patientName,
        'Patient Email': r.patientEmail || '',
        'WhatsApp Phone': `${r.whatsappCountryCode} ${r.whatsappNumber}`,
        'Test Language': langLabel,
        'Month & Year': monthYear,
        'Recorded Date & Time': dateFormatted,
        'Completion Status': overallCompletion,
        'Overall Status': r.overallStatus === 'Incomplete Test' ? 'Incomplete Test' : 'ADHD Test Completed',
        'ADHD Test (SNAP-IV) Status': depCompletion,
        'ADHD Test (SNAP-IV) Score': r.depressionTest
          ? r.depressionTest.maxScore > 0
            ? r.depressionTest.totalScore
            : 'Pending'
          : 'Not Taken',
        'ADHD Test Severity': r.depressionTest ? r.depressionTest.severity : 'N/A',
        'Immediate Risk / Crisis Flag': r.riskAlert ? 'ALERT: Immediate Risk' : 'None',
        'Payment Status': this.formatPaymentStatusLabel(r.paymentStatus, r.feeAmount, true),
        'Exemption Reason':
          r.paymentStatus === 'admin_exempt'
            ? r.paymentExemptionReason || 'Authorized Admin Account'
            : '',
        'Therapist Name': r.therapistName || 'None assigned',
        'Therapist Email': r.therapistEmail || 'None provided',
        'Clinical Notes': r.notes || '',
      };
    });
    const wsSummary = XLSX.utils.json_to_sheet(
      summaryRows.length > 0 ? summaryRows : [{ Notice: 'No patient records available' }]
    );
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Patient Summary');

    // Sheet 2: Question-by-Question Responses
    const questionRows: Record<string, any>[] = [];
    records.forEach((r) => {
      const tests = [
        { label: 'ADHD Test (SNAP-IV)', summary: r.depressionTest },
      ];
      tests.forEach(({ label, summary }) => {
        if (summary?.session?.questions && summary.session.questions.length > 0) {
          const testStatus = this.getTestCompletionStatus(summary);
          summary.session.questions.forEach((q, qIdx) => {
            questionRows.push({
              'Individual ID': r.id,
              'Patient Full Name': r.patientName,
              'Assessment': label,
              'Test Status': testStatus,
              'Question #': qIdx + 1,
              'Question ID': q.question_id,
              'Clinical Domain / Item': q.question_name,
              'Selected Option': q.answered ? q.selected_option : 'Not Answered',
              'Item Score': q.score,
              'Answered': q.answered ? 'Yes' : 'No',
              'Assessment Date': new Date(summary.completedAt || r.recordedAt).toLocaleString(),
            });
          });
        }
      });
    });
    const wsQuestions = XLSX.utils.json_to_sheet(
      questionRows.length > 0
        ? questionRows
        : [{ Notice: 'No question-level session responses recorded in the selected dataset yet.' }]
    );
    XLSX.utils.book_append_sheet(wb, wsQuestions, 'Question Responses');

    // Sheet 3: Monthly Summary Report
    const monthBuckets = new Map<
      string,
      {
        label: string;
        uniquePatients: Set<string>;
        totalRecords: number;
        completedCount: number;
        incompleteCount: number;
        depressionTests: number;
        anxietyTests: number;
        bothCompleted: number;
        riskAlerts: number;
        paidCount: number;
        adminExemptCount: number;
        depSum: number;
        anxSum: number;
      }
    >();

    records.forEach((r) => {
      const dt = new Date(r.recordedAt);
      if (Number.isNaN(dt.getTime())) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      if (!monthBuckets.has(key)) {
        monthBuckets.set(key, {
          label,
          uniquePatients: new Set<string>(),
          totalRecords: 0,
          completedCount: 0,
          incompleteCount: 0,
          depressionTests: 0,
          anxietyTests: 0,
          bothCompleted: 0,
          riskAlerts: 0,
          paidCount: 0,
          adminExemptCount: 0,
          depSum: 0,
          anxSum: 0,
        });
      }
      const b = monthBuckets.get(key)!;
      b.uniquePatients.add(`${r.patientName.toLowerCase()}::${r.whatsappNumber}`);
      b.totalRecords += 1;
      if (this.getRecordCompletionStatus(r) === 'completed') {
        b.completedCount += 1;
      } else {
        b.incompleteCount += 1;
      }
      if (r.depressionTest) {
        b.depressionTests += 1;
        b.depSum += r.depressionTest.totalScore;
      }
      if (r.anxietyTest) {
        b.anxietyTests += 1;
        b.anxSum += r.anxietyTest.totalScore;
      }
      if (r.overallStatus === 'Both Tests Completed') b.bothCompleted += 1;
      if (r.riskAlert) b.riskAlerts += 1;
      if (r.paymentStatus === 'paid') b.paidCount += 1;
      if (r.paymentStatus === 'admin_exempt') b.adminExemptCount += 1;
    });

    const monthlyRows = Array.from(monthBuckets.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([monthKey, b]) => ({
        'Month Key': monthKey,
        'Month & Year': b.label,
        'Unique Patients': b.uniquePatients.size,
        'Patient Records': b.totalRecords,
        'Completed Records': b.completedCount,
        'Incomplete Records': b.incompleteCount,
        'Total Test Entries': b.depressionTests,
        'ADHD Tests (SNAP-IV)': b.depressionTests,
        'Risk Alerts': b.riskAlerts,
        'Paid Records': b.paidCount,
        'Admin Exempt Records': b.adminExemptCount,
        'Avg ADHD Test Score': b.depressionTests > 0 ? Number((b.depSum / b.depressionTests).toFixed(1)) : 'N/A',
      }));
    const wsMonthly = XLSX.utils.json_to_sheet(
      monthlyRows.length > 0 ? monthlyRows : [{ Notice: 'No monthly data available' }]
    );
    XLSX.utils.book_append_sheet(wb, wsMonthly, 'Monthly Reports');

    // Sheet 4: Patient Assessment History (1 row per test attempt, completed or incomplete)
    const historyRows: Record<string, any>[] = [];
    records.forEach((r) => {
      if (r.depressionTest) {
        historyRows.push({
          'Individual ID': r.id,
          'Patient Full Name': r.patientName,
          'WhatsApp Phone': `${r.whatsappCountryCode} ${r.whatsappNumber}`,
          'Test Name': 'ADHD Test (SNAP-IV 26-Item Rating Scale)',
          'Completion Status': this.getTestCompletionStatus(r.depressionTest),
          'Score': r.depressionTest.maxScore > 0 ? r.depressionTest.totalScore : 'Pending',
          'Max Score': r.depressionTest.maxScore > 0 ? r.depressionTest.maxScore : 'Pending',
          'Percentage':
            r.depressionTest.maxScore > 0
              ? `${Math.round((r.depressionTest.totalScore / r.depressionTest.maxScore) * 100)}%`
              : 'Pending',
          'Severity': r.depressionTest.severity,
          'Questions Answered': `${r.depressionTest.questionsAnswered}/${r.depressionTest.totalQuestions || 26}`,
          'Risk Alert': r.depressionTest.immediateRisk ? 'Yes' : 'No',
          'Payment Status': this.formatPaymentStatusLabel(r.paymentStatus),
          'Exemption Reason':
            r.paymentStatus === 'admin_exempt'
              ? r.paymentExemptionReason || 'Authorized Admin Account'
              : '',
          'Recorded At': new Date(r.depressionTest.completedAt || r.recordedAt).toLocaleString(),
        });
      }
      if (!r.depressionTest) {
        historyRows.push({
          'Individual ID': r.id,
          'Patient Full Name': r.patientName,
          'WhatsApp Phone': `${r.whatsappCountryCode} ${r.whatsappNumber}`,
          'Test Name': 'Intake / Registration Only',
          'Completion Status': 'incomplete',
          'Score': 0,
          'Max Score': 0,
          'Percentage': '0%',
          'Severity': 'Not Started',
          'Questions Answered': '0/0',
          'Risk Alert': 'No',
          'Payment Status': this.formatPaymentStatusLabel(r.paymentStatus),
          'Exemption Reason':
            r.paymentStatus === 'admin_exempt'
              ? r.paymentExemptionReason || 'Authorized Admin Account'
              : '',
          'Recorded At': new Date(r.recordedAt).toLocaleString(),
        });
      }
    });
    const wsHistory = XLSX.utils.json_to_sheet(
      historyRows.length > 0 ? historyRows : [{ Notice: 'No assessment history available' }]
    );
    XLSX.utils.book_append_sheet(wb, wsHistory, 'Patient History');

    const safeSuffix = labelSuffix.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Thrive_Flourish_CRM_${safeSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }

  /**
   * Export CRM records to CSV with explicit 'completed' / 'incomplete' labels
   */
  public static exportToCSV(records: IndividualRecord[]): void {
    const headers = [
      '# Rank',
      'Individual ID',
      'Patient Full Name',
      'Patient Email',
      'WhatsApp Phone',
      'Language',
      'Recorded At',
      'Completion Status',
      'Overall Status',
      'ADHD Test Status',
      'ADHD Test Score',
      'ADHD Test Severity',
      'Risk Flag',
      'Payment Status',
      'Exemption Reason',
      'Therapist Name',
      'Therapist Email',
      'Notes',
    ];

    const rows = records.map((r, index) => [
      index + 1,
      `"${r.id}"`,
      `"${r.patientName.replace(/"/g, '""')}"`,
      `"${(r.patientEmail || '').replace(/"/g, '""')}"`,
      `"${r.whatsappCountryCode} ${r.whatsappNumber}"`,
      r.language,
      `"${new Date(r.recordedAt).toLocaleString()}"`,
      `"${this.getRecordCompletionStatus(r)}"`,
      `"${r.overallStatus === 'Incomplete Test' ? 'Incomplete Test' : 'ADHD Test Completed'}"`,
      r.depressionTest ? `"${this.getTestCompletionStatus(r.depressionTest)}"` : 'N/A',
      r.depressionTest ? (r.depressionTest.maxScore > 0 ? r.depressionTest.totalScore : '"Pending"') : 'N/A',
      r.depressionTest ? `"${r.depressionTest.severity}"` : 'N/A',
      r.riskAlert ? 'RISK DETECTED' : 'Normal',
      `"${this.formatPaymentStatusLabel(r.paymentStatus)}"`,
      `"${(r.paymentStatus === 'admin_exempt' ? r.paymentExemptionReason || 'Authorized Admin Account' : '').replace(/"/g, '""')}"`,
      `"${(r.therapistName || '').replace(/"/g, '""')}"`,
      `"${(r.therapistEmail || '').replace(/"/g, '""')}"`,
      `"${(r.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Thrive_Flourish_CRM_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}
