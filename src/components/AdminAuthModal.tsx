import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  LogOut,
  X,
  UserCheck,
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AdminAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const {
    currentUser,
    isAdmin,
    isSuperAdmin,
    isLoading,
    authError,
    pendingApprovalNotice,
    requiresSetupHint,
    authStatus,
    rememberedAccounts,
    supportsBrowserCredentialManager,
    loginWithCredentials,
    setupAdminPassword,
    retrieveSavedBrowserCredential,
    forgetRememberedAccount,
    signOutUser,
    clearAuthError,
    clearPendingApproval,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isAutofilling, setIsAutofilling] = useState(false);
  const wasOpenRef = React.useRef(false);

  // Reset form state ONLY when the modal transitions from closed -> open
  // Pre-fill the most recently remembered Super Admin or Approved Admin User ID
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const nextMode = !authStatus.hasEnvPasscode && authStatus.claimedCount === 0 ? 'setup' : 'login';
      setMode(nextMode);
      if (nextMode === 'login' && rememberedAccounts.length > 0) {
        setIdentifier(rememberedAccounts[0].email || rememberedAccounts[0].identifier);
      }
      setPassword('');
      setConfirmPassword('');
      setRememberMe(true);
      setLocalError(null);
      clearPendingApproval();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, authStatus.hasEnvPasscode, authStatus.claimedCount, rememberedAccounts, clearPendingApproval]);

  // If server hints that this account needs first-time setup, offer one-click switch
  useEffect(() => {
    if (requiresSetupHint) {
      setMode('setup');
    }
  }, [requiresSetupHint]);

  if (!isOpen) return null;

  const handleClose = () => {
    setLocalError(null);
    clearAuthError();
    clearPendingApproval();
    onClose();
  };

  const handleUseBrowserSavedLogin = async () => {
    setLocalError(null);
    clearAuthError();
    setIsAutofilling(true);
    try {
      const saved = await retrieveSavedBrowserCredential();
      if (saved) {
        setIdentifier(saved.id);
        setPassword(saved.password);
        const ok = await loginWithCredentials(saved.id, saved.password, rememberMe);
        if (ok) {
          setPassword('');
          onSuccess();
        }
      } else {
        setLocalError(
          'No saved browser password was selected. Sign in once with "Remember me" checked and accept your browser prompt to save it.'
        );
      }
    } finally {
      setIsAutofilling(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    clearPendingApproval();

    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      setLocalError('Please enter your registered administrator email or Admin User ID.');
      return;
    }

    if (mode === 'setup') {
      if (password.length < 8) {
        setLocalError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match. Please re-enter.');
        return;
      }
      const ok = await setupAdminPassword(trimmedIdentifier, password, rememberMe);
      if (ok) {
        setPassword('');
        setConfirmPassword('');
        onSuccess();
      }
    } else {
      if (!password) {
        setLocalError('Please enter your administrator password.');
        return;
      }
      const ok = await loginWithCredentials(trimmedIdentifier, password, rememberMe);
      if (ok) {
        setPassword('');
        onSuccess();
      }
    }
  };

  const displayedError = localError || authError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-900/60 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-title"
    >
      <div className="relative w-full max-w-md bg-white rounded-3xl border border-stone-200 shadow-2xl overflow-hidden text-stone-800 max-h-[92dvh] overflow-y-auto overscroll-contain">
        {/* Header Bar */}
        <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3 sm:pb-4 flex items-start justify-between border-b border-stone-100">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
                isSuperAdmin
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                  : 'bg-purple-50 border-purple-200 text-purple-800'
              }`}
            >
              {isAdmin ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="admin-auth-title" className="text-base sm:text-lg font-bold text-stone-900 leading-tight">
                Admin CRM Portal Login
              </h2>
              <p className="text-xs text-stone-500">
                Super Admin Authorized Clinical Access
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer touch-manipulation shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 space-y-3 sm:space-y-4">
          {isAdmin && currentUser ? (
            /* Verified Admin State */
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border space-y-1.5 ${
                  isSuperAdmin
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                    : 'bg-violet-50 border-violet-200 text-violet-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>{isSuperAdmin ? 'Super Admin Authenticated' : 'Administrator Authenticated'}</span>
                  </div>
                  {currentUser.adminUserId && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-current/20 font-mono text-[10px] font-bold">
                      {currentUser.adminUserId}
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono truncate">{currentUser.email}</p>
                <p className="text-[11px] opacity-85">
                  {isSuperAdmin
                    ? 'Full Super Admin authority granted: manage admin approvals, revocations, CRM records, and Excel reports.'
                    : 'Authorized by Super Admin for the Admin CRM Dashboard, patient records, monthly reports, and Excel tools.'}
                </p>
                {!isSuperAdmin && currentUser.approvalExpiresAt && (
                  <p className="text-[11px] font-medium pt-1 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Access expires: {new Date(currentUser.approvalExpiresAt).toLocaleString()}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSuccess();
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs transition-colors cursor-pointer text-center shadow-xs"
                >
                  Open Admin CRM Dashboard
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            /* Sign In / First-Time Setup Form */
            <>
              {/* Mode Toggle */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl border border-stone-200 text-xs">
                <button
                  id="admin-auth-tab-login"
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLocalError(null);
                    clearAuthError();
                    clearPendingApproval();
                  }}
                  className={`min-h-[40px] py-2 px-3 rounded-lg font-bold transition-all cursor-pointer touch-manipulation ${
                    mode === 'login'
                      ? 'bg-white text-purple-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Admin Sign In
                </button>
                <button
                  id="admin-auth-tab-setup"
                  type="button"
                  onClick={() => {
                    setMode('setup');
                    setLocalError(null);
                    clearAuthError();
                    clearPendingApproval();
                  }}
                  className={`min-h-[40px] py-2 px-3 rounded-lg font-bold transition-all cursor-pointer touch-manipulation ${
                    mode === 'setup'
                      ? 'bg-white text-purple-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  First-Time Setup
                </button>
              </div>

              {mode === 'setup' && (
                <div className="p-2.5 sm:p-3 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 text-[11px] leading-relaxed">
                  <strong>First-Time Admin Password Setup:</strong> Create a password (min 8 chars) for your registered admin account. Non-Super Admin accounts automatically submit a Super Admin approval request.
                </div>
              )}

              {/* Remembered Super Admin & Approved Admin Quick-Select */}
              {mode === 'login' && rememberedAccounts.length > 0 && (
                <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-stone-600">
                      Remembered Admin Accounts
                    </span>
                    {supportsBrowserCredentialManager && (
                      <button
                        type="button"
                        onClick={handleUseBrowserSavedLogin}
                        disabled={isLoading || isAutofilling}
                        className="text-[11px] font-semibold text-purple-700 hover:text-purple-900 underline underline-offset-2 cursor-pointer disabled:opacity-50"
                      >
                        {isAutofilling ? 'Filling...' : 'Use Saved Password'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {rememberedAccounts.map((acc) => {
                      const isSelected = identifier.trim().toLowerCase() === acc.email.toLowerCase();
                      return (
                        <div
                          key={acc.email}
                          className={`inline-flex items-center gap-1 rounded-lg border text-[11px] transition-colors max-w-full ${
                            isSelected
                              ? acc.isSuperAdmin
                                ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                                : 'bg-purple-50 border-purple-300 text-purple-900'
                              : 'bg-white border-stone-200 text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setIdentifier(acc.email);
                              setLocalError(null);
                              clearAuthError();
                            }}
                            className="px-2 py-1 flex items-center gap-1.5 truncate cursor-pointer text-left"
                            title={`${acc.isSuperAdmin ? 'Super Admin' : 'Approved Admin'}: ${acc.email}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                acc.isSuperAdmin ? 'bg-indigo-600' : 'bg-purple-600'
                              }`}
                            />
                            <span className="font-mono truncate max-w-[190px]">{acc.email}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              forgetRememberedAccount(acc.email);
                              if (identifier.trim().toLowerCase() === acc.email.toLowerCase()) {
                                setIdentifier('');
                              }
                            }}
                            className="pr-1.5 pl-0.5 py-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                            aria-label={`Forget ${acc.email}`}
                            title="Forget saved account ID"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pending Super Admin Approval Notice */}
              {pendingApprovalNotice && (
                <div
                  id="admin-pending-approval-banner"
                  className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2.5 animate-in fade-in"
                >
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-xs font-bold text-amber-950">
                        Super Admin Authorization Required
                      </p>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        {pendingApprovalNotice.message}
                      </p>
                    </div>
                  </div>

                  {pendingApprovalNotice.passwordConfigured && (
                    <div className="flex items-center gap-1.5 text-[11px] text-violet-800 bg-violet-50 border border-violet-200 rounded-lg px-2.5 py-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Your password has been saved. Use Admin Sign In once the Super Admin approves your request.
                      </span>
                    </div>
                  )}

                  <div className="bg-white/80 rounded-xl border border-amber-200 p-2.5 text-[11px] space-y-1 text-stone-700">
                    <div className="flex justify-between gap-2">
                      <span className="text-stone-500">Request ID:</span>
                      <span className="font-mono font-semibold text-stone-900">
                        {pendingApprovalNotice.requestId}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-stone-500">Admin User ID:</span>
                      <span className="font-mono font-semibold text-stone-900">
                        {pendingApprovalNotice.adminUserId}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-stone-500">Account Email:</span>
                      <span className="font-mono truncate text-stone-900">
                        {pendingApprovalNotice.email}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-stone-500">Submitted:</span>
                      <span className="text-stone-900">
                        {new Date(pendingApprovalNotice.requestedAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="pt-1 border-t border-amber-100 text-[10px] text-amber-900">
                      {pendingApprovalNotice.emailNotified
                        ? 'Request logged in the Super Admin panel and email alert dispatched to the Super Admin.'
                        : 'Request logged in the Super Admin Access panel for immediate review.'}
                    </div>
                  </div>
                </div>
              )}

              {displayedError && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2 animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold">Authentication Notice</p>
                    <p className="text-amber-800 mt-0.5">{displayedError}</p>
                  </div>
                </div>
              )}

              <form method="post" autoComplete="on" onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label htmlFor="admin-email-input" className="block text-xs font-bold text-stone-700 mb-1">
                    Admin User ID or Registered Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-email-input"
                      name="username"
                      type="text"
                      inputMode="email"
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter your admin email or Admin User ID"
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-sm text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-password-input" className="block text-xs font-bold text-stone-700 mb-1">
                    {mode === 'setup' ? 'Create Admin Password (min 8 chars)' : 'Administrator Password'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-password-input"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'setup' ? 8 : 1}
                      autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'setup' ? 'Choose a strong password' : 'Enter your admin password'}
                      className="w-full min-h-[44px] pl-9 pr-11 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-sm text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-purple-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-stone-400 hover:text-stone-700 cursor-pointer touch-manipulation"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'setup' && (
                  <div>
                    <label htmlFor="admin-confirm-password-input" className="block text-xs font-bold text-stone-700 mb-1">
                      Confirm Admin Password
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-confirm-password-input"
                        name="confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-stone-300 bg-white text-base sm:text-sm text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                  </div>
                )}

                <label
                  htmlFor="admin-remember-me"
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer select-none"
                >
                  <input
                    id="admin-remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-stone-300 text-purple-700 focus:ring-purple-500 cursor-pointer"
                  />
                  <span className="text-[11px] leading-snug text-stone-700">
                    <span className="font-bold text-stone-900 block">
                      Remember my Admin ID &amp; keep me signed in
                    </span>
                    Stays signed in for 30 days across reloads for Super Admins and approved admins, and saves your login with your browser&apos;s password manager.
                  </span>
                </label>

                <button
                  id="admin-auth-submit-btn"
                  type="submit"
                  disabled={isLoading}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-purple-800 hover:bg-purple-900 text-white font-bold text-sm transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 touch-manipulation"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {isLoading
                      ? 'Verifying...'
                      : mode === 'setup'
                      ? 'Set Password & Verify Access'
                      : 'Sign In to Admin CRM'}
                  </span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
