import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  UserCheck,
  UserX,
  Clock,
  RefreshCw,
  CheckCircle2,
  XCircle,
  History,
  Mail,
  Search,
  Ban,
  CalendarClock,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SuperAdminService } from '../services/superAdminService';
import {
  AdminAccessRequest,
  ApprovedAdminGrant,
  AuthorizationHistoryAction,
  SuperAdminAccessOverview,
} from '../types/superAdmin';

interface SuperAdminAccessPanelProps {
  onPendingCountChange?: (count: number) => void;
}

type PanelSubTab = 'pending' | 'admins' | 'history';
type ExpiryPreset = 'never' | '24h' | '7d' | '30d' | 'custom';

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolveExpiryPayload(
  preset: ExpiryPreset,
  customLocal: string
): { expiresAt?: string | null; durationHours?: number | null; error?: string } {
  if (preset === 'never') {
    return { expiresAt: null, durationHours: null };
  }
  if (preset === '24h') {
    return { durationHours: 24, expiresAt: null };
  }
  if (preset === '7d') {
    return { durationHours: 24 * 7, expiresAt: null };
  }
  if (preset === '30d') {
    return { durationHours: 24 * 30, expiresAt: null };
  }
  if (!customLocal.trim()) {
    return { error: 'Please select a custom future date and time.' };
  }
  const parsed = new Date(customLocal);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
    return { error: 'Custom expiry date/time must be in the future.' };
  }
  return { expiresAt: parsed.toISOString(), durationHours: null };
}

function getActionBadgeStyle(action: AuthorizationHistoryAction): { label: string; className: string } {
  switch (action) {
    case 'approved':
      return { label: 'Approved', className: 'bg-violet-50 text-violet-800 border-violet-200' };
    case 'rejected':
      return { label: 'Rejected', className: 'bg-rose-50 text-rose-800 border-rose-200' };
    case 'revoked':
      return { label: 'Revoked', className: 'bg-red-100 text-red-900 border-red-300' };
    case 'expiry_updated':
      return { label: 'Expiry Updated', className: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    case 'expired_blocked':
      return { label: 'Expired Blocked', className: 'bg-amber-100 text-amber-900 border-amber-300' };
    case 'requested':
    default:
      return { label: 'Requested', className: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
}

export const SuperAdminAccessPanel: React.FC<SuperAdminAccessPanelProps> = ({
  onPendingCountChange,
}) => {
  const { authToken, isSuperAdmin } = useAuth();
  const [subTab, setSubTab] = useState<PanelSubTab>('pending');
  const [overview, setOverview] = useState<SuperAdminAccessOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Per-request approval form state
  const [expiryPresetByReq, setExpiryPresetByReq] = useState<Record<string, ExpiryPreset>>({});
  const [customExpiryByReq, setCustomExpiryByReq] = useState<Record<string, string>>({});
  const [noteByReq, setNoteByReq] = useState<Record<string, string>>({});

  // Per-admin revoke confirmation & expiry editing state
  const [confirmRevokeEmail, setConfirmRevokeEmail] = useState<string | null>(null);
  const [revokeReasonByEmail, setRevokeReasonByEmail] = useState<Record<string, string>>({});
  const [editingExpiryEmail, setEditingExpiryEmail] = useState<string | null>(null);
  const [editExpiryPreset, setEditExpiryPreset] = useState<ExpiryPreset>('never');
  const [editCustomExpiry, setEditCustomExpiry] = useState<string>('');

  // History filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyActionFilter, setHistoryActionFilter] = useState<'all' | AuthorizationHistoryAction>('all');

  const applyOverview = useCallback(
    (data: SuperAdminAccessOverview) => {
      setOverview(data);
      onPendingCountChange?.(data.pendingRequests.length);
    },
    [onPendingCountChange]
  );

  const loadOverview = useCallback(async () => {
    if (!authToken || !isSuperAdmin) return;
    setIsLoading(true);
    try {
      const data = await SuperAdminService.getAccessOverview(authToken);
      applyOverview(data);
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Unable to load Super Admin access overview.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [authToken, isSuperAdmin, applyOverview]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleApproveRequest = async (reqItem: AdminAccessRequest) => {
    if (!authToken) return;
    const preset = expiryPresetByReq[reqItem.requestId] || 'never';
    const customVal = customExpiryByReq[reqItem.requestId] || '';
    const resolved = resolveExpiryPayload(preset, customVal);
    if (resolved.error) {
      setBanner({ type: 'error', text: resolved.error });
      return;
    }

    setBusyKey(`approve:${reqItem.requestId}`);
    setBanner(null);
    try {
      const updated = await SuperAdminService.approveRequest(authToken, reqItem.requestId, {
        expiresAt: resolved.expiresAt,
        durationHours: resolved.durationHours,
        note: noteByReq[reqItem.requestId] || '',
      });
      applyOverview(updated);
      setBanner({
        type: 'success',
        text: updated.message || `Approved admin access for ${reqItem.email}.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Failed to approve admin access request.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRejectRequest = async (reqItem: AdminAccessRequest) => {
    if (!authToken) return;
    setBusyKey(`reject:${reqItem.requestId}`);
    setBanner(null);
    try {
      const updated = await SuperAdminService.rejectRequest(
        authToken,
        reqItem.requestId,
        noteByReq[reqItem.requestId] || ''
      );
      applyOverview(updated);
      setBanner({
        type: 'success',
        text: updated.message || `Rejected admin access request for ${reqItem.email}.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Failed to reject admin access request.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRevoke = async (email: string) => {
    if (!authToken) return;
    setBusyKey(`revoke:${email}`);
    setBanner(null);
    try {
      const updated = await SuperAdminService.revokeAdmin(
        authToken,
        email,
        revokeReasonByEmail[email] || ''
      );
      applyOverview(updated);
      setConfirmRevokeEmail(null);
      setBanner({
        type: 'success',
        text: updated.message || `Revoked admin access for ${email}. Active sessions terminated.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Failed to revoke administrator access.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveExpiryOrReactivate = async (
    grant: ApprovedAdminGrant,
    reactivate: boolean
  ) => {
    if (!authToken) return;
    let nextExpiresAt: string | null = null;
    if (editingExpiryEmail === grant.email) {
      const resolved = resolveExpiryPayload(editExpiryPreset, editCustomExpiry);
      if (resolved.error) {
        setBanner({ type: 'error', text: resolved.error });
        return;
      }
      if (resolved.expiresAt) {
        nextExpiresAt = resolved.expiresAt;
      } else if (resolved.durationHours) {
        nextExpiresAt = new Date(
          Date.now() + resolved.durationHours * 60 * 60 * 1000
        ).toISOString();
      } else {
        nextExpiresAt = null;
      }
    }

    setBusyKey(`expiry:${grant.email}`);
    setBanner(null);
    try {
      const updated = await SuperAdminService.updateAdminExpiry(authToken, grant.email, {
        expiresAt: nextExpiresAt,
        reactivate,
      });
      applyOverview(updated);
      setEditingExpiryEmail(null);
      setBanner({
        type: 'success',
        text:
          updated.message ||
          (reactivate
            ? `Re-approved admin access for ${grant.email}.`
            : `Updated expiry settings for ${grant.email}.`),
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Failed to update administrator authorization.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDirectAuthorize = async (email: string) => {
    if (!authToken) return;
    setBusyKey(`authorize:${email}`);
    setBanner(null);
    try {
      const updated = await SuperAdminService.authorizeAdmin(authToken, email, {
        expiresAt: null,
        durationHours: null,
      });
      applyOverview(updated);
      setBanner({
        type: 'success',
        text: updated.message || `Authorized admin access for ${email}. They can now sign in.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.message || 'Failed to authorize administrator account.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const nonSuperGrants = useMemo(
    () => (overview?.approvedAdmins || []).filter((g) => !g.isSuperAdmin),
    [overview]
  );

  const superAdminGrant = useMemo(
    () => (overview?.approvedAdmins || []).find((g) => g.isSuperAdmin),
    [overview]
  );

  const unapprovedRegisteredAdmins = useMemo(
    () => (overview?.registeredAdmins || []).filter((a) => a.grantStatus === 'not_approved'),
    [overview]
  );

  const activeApprovedCount = useMemo(
    () => nonSuperGrants.filter((g) => g.status === 'active').length,
    [nonSuperGrants]
  );

  const revokedOrExpiredCount = useMemo(
    () => nonSuperGrants.filter((g) => g.status !== 'active').length,
    [nonSuperGrants]
  );

  const filteredHistory = useMemo(() => {
    const entries = overview?.history || [];
    const q = historySearch.trim().toLowerCase();
    return entries.filter((item) => {
      if (historyActionFilter !== 'all' && item.action !== historyActionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.targetEmail.toLowerCase().includes(q) ||
        item.targetUserId.toLowerCase().includes(q) ||
        item.actorEmail.toLowerCase().includes(q) ||
        item.details.toLowerCase().includes(q)
      );
    });
  }, [overview, historySearch, historyActionFilter]);

  if (!isSuperAdmin) {
    return (
      <div className="p-8 text-center text-stone-600 text-xs space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <p className="font-bold text-stone-800">Super Admin Access Only</p>
        <p>Only the designated Super Admin can manage administrator approvals and revocations.</p>
      </div>
    );
  }

  return (
    <div id="super-admin-access-panel" className="p-3.5 sm:p-5 space-y-4 sm:space-y-5 text-xs">
      {/* Header & Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3.5 sm:p-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h3 className="text-sm font-bold text-indigo-950">
                Super Admin Access Authorization Console
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-indigo-100 border border-indigo-200 text-indigo-900 font-mono text-[10px] font-bold break-all">
                {overview?.superAdminEmail || 'rituraj1sarma@gmail.com'}
              </span>
            </div>
            <p className="text-[11px] text-indigo-900/80 mt-0.5 leading-relaxed">
              Every other administrator requires your explicit server-side approval before accessing the Admin Dashboard, CRM, patient records, or Excel exports. Revoking access terminates active sessions immediately.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 ${
              overview?.smtpConfigured
                ? 'bg-violet-50 border-violet-200 text-violet-800'
                : 'bg-white border-stone-200 text-stone-600'
            }`}
            title={
              overview?.smtpConfigured
                ? 'SMTP email notifications active for pending requests'
                : 'Configure SMTP_HOST, SMTP_USER, and SMTP_PASS env vars to enable optional email alerts'
            }
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>
              {overview?.smtpConfigured ? 'SMTP Email Alerts: Active' : 'In-App Panel (SMTP Optional)'}
            </span>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            disabled={isLoading}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-stone-50 border border-indigo-200 text-indigo-900 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 touch-manipulation"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics (click any card to jump directly to that section) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setSubTab('pending')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            subTab === 'pending'
              ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-300/60'
              : 'border-amber-200 bg-amber-50/60 hover:bg-amber-50'
          }`}
        >
          <div className="text-[11px] font-semibold text-amber-900">Pending Requests</div>
          <div className="text-2xl font-bold text-amber-950 mt-0.5">
            {overview?.pendingRequests.length ?? 0}
          </div>
          <div className="text-[10px] text-amber-800 mt-0.5">Awaiting your decision</div>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('admins')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            subTab === 'admins'
              ? 'border-violet-400 bg-violet-50 ring-2 ring-violet-300/60'
              : 'border-violet-200 bg-violet-50/60 hover:bg-violet-50'
          }`}
        >
          <div className="text-[11px] font-semibold text-violet-900">Approved Admins</div>
          <div className="text-2xl font-bold text-violet-950 mt-0.5">{activeApprovedCount}</div>
          <div className="text-[10px] text-violet-800 mt-0.5">Active delegated access</div>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('admins')}
          className="p-3.5 rounded-2xl border border-stone-200 bg-stone-50 hover:bg-stone-100/80 text-left transition-all cursor-pointer"
        >
          <div className="text-[11px] font-semibold text-stone-700">Revoked / Expired</div>
          <div className="text-2xl font-bold text-stone-900 mt-0.5">{revokedOrExpiredCount}</div>
          <div className="text-[10px] text-stone-500 mt-0.5">Blocked from CRM</div>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
            subTab === 'history'
              ? 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-300/60'
              : 'border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50'
          }`}
        >
          <div className="text-[11px] font-semibold text-indigo-900">Audit Events</div>
          <div className="text-2xl font-bold text-indigo-950 mt-0.5">
            {overview?.history.length ?? 0}
          </div>
          <div className="text-[10px] text-indigo-800 mt-0.5">Authorization trail</div>
        </button>
      </div>

      {/* Quick Approve Registered Administrators — immediately visible without switching sub-tabs */}
      {unapprovedRegisteredAdmins.length > 0 && (
        <div
          id="super-admin-quick-approve-section"
          className="p-4 rounded-2xl border border-purple-200 bg-purple-50/50 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div>
              <h4 className="text-xs font-bold text-purple-950">
                Registered Administrators — Grant Immediate Access
              </h4>
              <p className="text-[11px] text-purple-900/80 mt-0.5">
                Click <strong>Approve Access</strong> next to any administrator below to authorize them to sign in right away.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {unapprovedRegisteredAdmins.map((admin) => (
              <div
                key={admin.email}
                className="p-3 rounded-xl bg-white border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="font-mono font-bold text-xs text-stone-900 break-all">
                      {admin.email}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 font-mono text-[10px] text-stone-600 shrink-0">
                      {admin.adminUserId}
                    </span>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 mt-1 text-[10px] text-stone-500">
                    <span>{admin.hasPassword ? 'Personal password set' : 'Uses passcode / needs setup'}</span>
                    {admin.isPaymentExempt && (
                      <span className="px-1.5 py-0.2 rounded bg-violet-50 border border-violet-200 text-violet-800 font-semibold">
                        Payment Exempt Admin
                      </span>
                    )}
                    {admin.hasPendingRequest && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                        Request Pending
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey === `authorize:${admin.email}`}
                  onClick={() => handleDirectAuthorize(admin.email)}
                  className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-xs shrink-0 cursor-pointer disabled:opacity-50 shadow-2xs touch-manipulation"
                >
                  {busyKey === `authorize:${admin.email}` ? 'Approving...' : 'Approve Access'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-3 rounded-xl border flex items-start justify-between gap-2 animate-in fade-in ${
            banner.type === 'success'
              ? 'bg-violet-50 border-violet-200 text-violet-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            )}
            <span className="font-medium">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-200 pb-2.5">
        <button
          id="super-admin-subtab-pending"
          type="button"
          onClick={() => setSubTab('pending')}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            subTab === 'pending'
              ? 'bg-amber-100 text-amber-950 border border-amber-300'
              : 'bg-stone-50 text-stone-600 hover:bg-stone-100 border border-stone-200'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Pending Requests</span>
          <span className="px-1.5 py-0.2 rounded-md bg-white/80 text-[10px] font-bold">
            {overview?.pendingRequests.length ?? 0}
          </span>
        </button>

        <button
          id="super-admin-subtab-admins"
          type="button"
          onClick={() => setSubTab('admins')}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            subTab === 'admins'
              ? 'bg-violet-100 text-violet-950 border border-violet-300'
              : 'bg-stone-50 text-stone-600 hover:bg-stone-100 border border-stone-200'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Approved Administrators</span>
          <span className="px-1.5 py-0.2 rounded-md bg-white/80 text-[10px] font-bold">
            {activeApprovedCount}
          </span>
        </button>

        <button
          id="super-admin-subtab-history"
          type="button"
          onClick={() => setSubTab('history')}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer touch-manipulation ${
            subTab === 'history'
              ? 'bg-indigo-100 text-indigo-950 border border-indigo-300'
              : 'bg-stone-50 text-stone-600 hover:bg-stone-100 border border-stone-200'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Authorization History</span>
          <span className="px-1.5 py-0.2 rounded-md bg-white/80 text-[10px] font-bold">
            {overview?.history.length ?? 0}
          </span>
        </button>
      </div>

      {/* SUB-TAB 1: PENDING REQUESTS */}
      {subTab === 'pending' && (
        <div className="space-y-3">
          {isLoading && !overview ? (
            <div className="p-8 text-center text-stone-500">Loading pending requests...</div>
          ) : !overview || overview.pendingRequests.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-stone-200 bg-stone-50/70 space-y-1.5">
              <CheckCircle2 className="w-7 h-7 text-violet-600 mx-auto" />
              <p className="font-bold text-stone-800">No Pending Admin Access Requests</p>
              <p className="text-stone-500 max-w-md mx-auto">
                When another administrator enters valid credentials without prior authorization, their request will appear here for your approval or rejection.
              </p>
            </div>
          ) : (
            overview.pendingRequests.map((reqItem) => {
              const preset = expiryPresetByReq[reqItem.requestId] || 'never';
              const isBusy =
                busyKey === `approve:${reqItem.requestId}` ||
                busyKey === `reject:${reqItem.requestId}`;

              return (
                <div
                  key={reqItem.requestId}
                  className="p-4 rounded-2xl border border-amber-200 bg-white shadow-2xs space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-2.5 border-b border-stone-100">
                    <div className="space-y-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 font-mono text-[11px] font-bold">
                          {reqItem.adminUserId}
                        </span>
                        <span className="font-mono font-bold text-sm text-stone-900">
                          {reqItem.email}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold uppercase">
                          Pending Approval
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-500">
                        <span>Request ID: <strong className="font-mono text-stone-700">{reqItem.requestId}</strong></span>
                        <span>Requested: <strong className="text-stone-700">{formatDateTime(reqItem.requestedAt)}</strong></span>
                        {reqItem.attemptCount > 1 && (
                          <span>
                            Attempts: <strong className="text-stone-700">{reqItem.attemptCount}</strong> (last {formatDateTime(reqItem.lastAttemptAt)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Approval Options & Actions */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-4 space-y-1">
                      <label className="block text-[11px] font-bold text-stone-700">
                        Authorization Duration (Optional Expiry)
                      </label>
                      <select
                        value={preset}
                        onChange={(e) =>
                          setExpiryPresetByReq((prev) => ({
                            ...prev,
                            [reqItem.requestId]: e.target.value as ExpiryPreset,
                          }))
                        }
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:bg-white text-base sm:text-xs font-semibold text-stone-800"
                      >
                        <option value="never">Active Until Revoked (No Expiry)</option>
                        <option value="24h">24 Hours</option>
                        <option value="7d">7 Days</option>
                        <option value="30d">30 Days</option>
                        <option value="custom">Custom Date & Time</option>
                      </select>
                      {preset === 'custom' && (
                        <input
                          type="datetime-local"
                          value={customExpiryByReq[reqItem.requestId] || ''}
                          onChange={(e) =>
                            setCustomExpiryByReq((prev) => ({
                              ...prev,
                              [reqItem.requestId]: e.target.value,
                            }))
                          }
                          className="w-full min-h-[42px] mt-1.5 px-3 py-1.5 rounded-xl border border-stone-300 bg-white text-base sm:text-xs text-stone-800"
                        />
                      )}
                    </div>

                    <div className="lg:col-span-4 space-y-1">
                      <label className="block text-[11px] font-bold text-stone-700">
                        Decision Note (Optional)
                      </label>
                      <input
                        type="text"
                        value={noteByReq[reqItem.requestId] || ''}
                        onChange={(e) =>
                          setNoteByReq((prev) => ({
                            ...prev,
                            [reqItem.requestId]: e.target.value,
                          }))
                        }
                        placeholder="e.g., Approved for clinical review"
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:bg-white text-base sm:text-xs text-stone-800"
                      />
                    </div>

                    <div className="lg:col-span-4 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApproveRequest(reqItem)}
                        className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs touch-manipulation"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{busyKey === `approve:${reqItem.requestId}` ? 'Approving...' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRejectRequest(reqItem)}
                        className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs touch-manipulation"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{busyKey === `reject:${reqItem.requestId}` ? 'Rejecting...' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUB-TAB 2: APPROVED ADMINISTRATORS */}
      {subTab === 'admins' && (
        <div className="space-y-4">
          {/* Exclusive Super Admin Anchor Card */}
          <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center flex-wrap gap-2">
                  <span className="font-mono font-bold text-sm text-indigo-950">
                    {superAdminGrant?.email || overview?.superAdminEmail || 'rituraj1sarma@gmail.com'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 font-mono text-[10px] font-bold text-indigo-900">
                    {superAdminGrant?.adminUserId || 'SADM-0001'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-700 text-white text-[10px] font-bold uppercase">
                    Permanent Super Admin Authority
                  </span>
                </div>
                <p className="text-[11px] text-indigo-900/80 mt-0.5">
                  Sole authority able to approve, reject, expire, or revoke administrator access.
                </p>
              </div>
            </div>
          </div>

          {/* Delegated Administrators */}
          {nonSuperGrants.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-stone-200 bg-stone-50/70 space-y-1.5">
              <UserX className="w-7 h-7 text-stone-400 mx-auto" />
              <p className="font-bold text-stone-800">No Delegated Administrators Approved Yet</p>
              <p className="text-stone-500">
                Approved administrators will appear here with their expiry settings and immediate revoke controls.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {nonSuperGrants.map((grant) => {
                const isActive = grant.status === 'active';
                const isEditingExpiry = editingExpiryEmail === grant.email;
                const isConfirmingRevoke = confirmRevokeEmail === grant.email;
                const isBusy =
                  busyKey === `revoke:${grant.email}` || busyKey === `expiry:${grant.email}`;

                return (
                  <div
                    key={grant.email}
                    className={`p-4 rounded-2xl border bg-white space-y-3 ${
                      isActive ? 'border-violet-200' : 'border-stone-200 bg-stone-50/40'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 font-mono text-[11px] font-bold text-stone-800">
                            {grant.adminUserId}
                          </span>
                          <span className="font-mono font-bold text-sm text-stone-900">
                            {grant.email}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                              grant.status === 'active'
                                ? 'bg-violet-50 border-violet-200 text-violet-800'
                                : grant.status === 'expired'
                                ? 'bg-amber-50 border-amber-200 text-amber-900'
                                : 'bg-rose-50 border-rose-200 text-rose-800'
                            }`}
                          >
                            {grant.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-500">
                          <span>Approved: <strong className="text-stone-700">{formatDateTime(grant.approvedAt)}</strong></span>
                          <span>
                            Expiry:{' '}
                            <strong className="text-stone-700">
                              {grant.expiresAt ? formatDateTime(grant.expiresAt) : 'Active Until Revoked'}
                            </strong>
                          </span>
                          {grant.revokedAt && (
                            <span className="text-rose-700">
                              Revoked: <strong>{formatDateTime(grant.revokedAt)}</strong>
                            </span>
                          )}
                        </div>
                        {grant.notes && (
                          <p className="text-[11px] text-stone-600 italic">Note: {grant.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (isEditingExpiry) {
                              setEditingExpiryEmail(null);
                            } else {
                              setEditingExpiryEmail(grant.email);
                              setEditExpiryPreset(grant.expiresAt ? 'custom' : 'never');
                              setEditCustomExpiry('');
                              setConfirmRevokeEmail(null);
                            }
                          }}
                          className="flex-1 sm:flex-none min-h-[42px] px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                        >
                          <CalendarClock className="w-3.5 h-3.5 text-indigo-700" />
                          <span>{isActive ? 'Set Expiry' : 'Re-Approve'}</span>
                        </button>

                        {isActive && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setConfirmRevokeEmail(isConfirmingRevoke ? null : grant.email);
                              setEditingExpiryEmail(null);
                            }}
                            className="flex-1 sm:flex-none min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Revoke Access</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Expiry / Re-Approve Editor */}
                    {isEditingExpiry && (
                      <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 flex flex-col md:flex-row md:items-end gap-2.5">
                        <div className="flex-1 space-y-1">
                          <label className="block text-[11px] font-bold text-indigo-950">
                            {isActive ? 'Update Authorization Expiry' : 'Re-Approve With Expiry Setting'}
                          </label>
                          <select
                            value={editExpiryPreset}
                            onChange={(e) => setEditExpiryPreset(e.target.value as ExpiryPreset)}
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-indigo-200 bg-white text-base sm:text-xs font-semibold text-stone-800"
                          >
                            <option value="never">Active Until Revoked (No Expiry)</option>
                            <option value="24h">24 Hours from Now</option>
                            <option value="7d">7 Days from Now</option>
                            <option value="30d">30 Days from Now</option>
                            <option value="custom">Custom Future Date & Time</option>
                          </select>
                        </div>

                        {editExpiryPreset === 'custom' && (
                          <div className="flex-1 space-y-1">
                            <label className="block text-[11px] font-bold text-indigo-950">
                              Custom Expiry Date & Time
                            </label>
                            <input
                              type="datetime-local"
                              value={editCustomExpiry}
                              onChange={(e) => setEditCustomExpiry(e.target.value)}
                              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-indigo-200 bg-white text-base sm:text-xs text-stone-800"
                            />
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveExpiryOrReactivate(grant, !isActive)}
                            className="flex-1 sm:flex-none min-h-[42px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 touch-manipulation"
                          >
                            {isActive ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <RotateCcw className="w-3.5 h-3.5" />
                            )}
                            <span>{isActive ? 'Save Expiry' : 'Confirm Re-Approve'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingExpiryEmail(null)}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-stone-600 font-semibold cursor-pointer touch-manipulation"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline 2-Step Revoke Confirmation */}
                    {isConfirmingRevoke && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                        <div className="flex items-start gap-2 text-rose-900">
                          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                          <p className="text-[11px] leading-relaxed">
                            <strong>Confirm Immediate Revocation:</strong> Revoking{' '}
                            <span className="font-mono font-bold break-all">{grant.email}</span> will immediately terminate all of their active admin sessions and block access to the CRM, patient records, and Excel exports until you approve them again.
                          </p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={revokeReasonByEmail[grant.email] || ''}
                            onChange={(e) =>
                              setRevokeReasonByEmail((prev) => ({
                                ...prev,
                                [grant.email]: e.target.value,
                              }))
                            }
                            placeholder="Optional reason for audit log..."
                            className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-rose-200 bg-white text-base sm:text-xs text-stone-800"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirmRevoke(grant.email)}
                              className="flex-1 sm:flex-none min-h-[42px] px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer disabled:opacity-50 touch-manipulation"
                            >
                              {busyKey === `revoke:${grant.email}` ? 'Revoking...' : 'Confirm Revoke Now'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeEmail(null)}
                              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-stone-700 font-semibold cursor-pointer touch-manipulation"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: AUTHORIZATION HISTORY */}
      {subTab === 'history' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search history by Admin ID, email, actor, or details..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white text-base sm:text-xs text-stone-800"
              />
            </div>
            <select
              value={historyActionFilter}
              onChange={(e) =>
                setHistoryActionFilter(e.target.value as 'all' | AuthorizationHistoryAction)
              }
              className="min-h-[42px] px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-base sm:text-xs font-semibold text-stone-700"
            >
              <option value="all">All Actions</option>
              <option value="requested">Requested</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="revoked">Revoked</option>
              <option value="expiry_updated">Expiry Updated</option>
              <option value="expired_blocked">Expired Blocked</option>
            </select>
          </div>

          {/* Mobile Card Layout (< 768px) */}
          <div className="md:hidden space-y-2.5">
            {filteredHistory.length === 0 ? (
              <div className="p-6 text-center rounded-2xl border border-stone-200 bg-white text-stone-500">
                No authorization history events match your current filter.
              </div>
            ) : (
              filteredHistory.map((entry) => {
                const badge = getActionBadgeStyle(entry.action);
                return (
                  <div
                    key={`mobile-${entry.eventId}`}
                    className="p-3.5 rounded-2xl border border-stone-200 bg-white space-y-2 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono text-[10px] text-stone-500">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-[10px] uppercase font-bold text-stone-400">Target Admin</div>
                      <div className="font-mono font-bold text-xs text-stone-900 break-all">
                        {entry.targetEmail}{' '}
                        <span className="text-[10px] font-normal text-stone-500">
                          ({entry.targetUserId})
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] text-stone-600">
                      <span className="font-semibold text-stone-500">Actor:</span>{' '}
                      <span className="font-mono break-all">{entry.actorEmail}</span>
                    </div>
                    <p className="text-xs text-stone-700 leading-relaxed pt-1 border-t border-stone-100">
                      {entry.details}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Tablet & Desktop Table (>= 768px) */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold text-stone-600 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Date & Time</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Target Admin</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-stone-500">
                      No authorization history events match your current filter.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((entry) => {
                    const badge = getActionBadgeStyle(entry.action);
                    return (
                      <tr key={entry.eventId} className="hover:bg-stone-50/70">
                        <td className="py-2.5 px-3 whitespace-nowrap text-stone-600 font-mono text-[11px]">
                          {formatDateTime(entry.timestamp)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-semibold text-stone-900">
                            {entry.targetEmail}
                          </div>
                          <div className="text-[10px] font-mono text-stone-500">
                            {entry.targetUserId}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-stone-600">
                          {entry.actorEmail}
                        </td>
                        <td className="py-2.5 px-3 text-stone-700 leading-relaxed">
                          {entry.details}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
