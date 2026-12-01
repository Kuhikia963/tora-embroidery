import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { IndividualRecordService } from '../services/individualRecordService';

export interface AdminUser {
  email: string;
  adminUserId?: string;
  role: 'admin';
  isSuperAdmin?: boolean;
  paymentExempt?: boolean;
  exemptionReason?: string | null;
  approvalExpiresAt?: string | null;
  issuedAt?: number;
  expiresAt?: number;
}

export interface AdminAuthStatus {
  hasEnvPasscode: boolean;
  claimedCount: number;
  setupAvailable: boolean;
  superAdminApprovalRequired: boolean;
}

export interface PendingApprovalNotice {
  message: string;
  requestId: string;
  adminUserId: string;
  email: string;
  requestedAt: string;
  emailNotified: boolean;
  passwordConfigured?: boolean;
}

export interface AssessmentAccessVerification {
  authenticated: boolean;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  email: string | null;
  paymentExempt: boolean;
  exemptionReason: string | null;
}

export interface SessionVerificationResult {
  valid: boolean;
  error?: string;
}

export interface RememberedAdminAccount {
  identifier: string;
  email: string;
  adminUserId?: string;
  isSuperAdmin: boolean;
  rememberedAt: string;
}

export interface BrowserSavedCredential {
  id: string;
  password: string;
}

interface AuthContextValue {
  currentUser: AdminUser | null;
  authToken: string | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isPaymentExemptAdmin: boolean;
  paymentExemptionReason: string | null;
  isLoading: boolean;
  authError: string | null;
  pendingApprovalNotice: PendingApprovalNotice | null;
  requiresSetupHint: boolean;
  authStatus: AdminAuthStatus;
  rememberedAccounts: RememberedAdminAccount[];
  supportsBrowserCredentialManager: boolean;
  loginWithCredentials: (identifier: string, password: string, rememberMe?: boolean) => Promise<boolean>;
  setupAdminPassword: (identifier: string, password: string, rememberMe?: boolean) => Promise<boolean>;
  verifyAdminSession: () => Promise<SessionVerificationResult>;
  verifyAssessmentAccess: () => Promise<AssessmentAccessVerification>;
  retrieveSavedBrowserCredential: () => Promise<BrowserSavedCredential | null>;
  forgetRememberedAccount: (email: string) => void;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  clearPendingApproval: () => void;
  refreshAuthStatus: () => Promise<void>;
}

const SUPER_ADMIN_EMAIL = 'rituraj1sarma@gmail.com';
const REMEMBERED_ADMIN_ACCOUNTS_KEY = 'tf_remembered_admin_accounts';
const MAX_REMEMBERED_ACCOUNTS = 6;
const DEFAULT_PENDING_APPROVAL_MESSAGE =
  'Your admin access request is pending approval from the Super Admin. You will receive access once authorization is granted.';

function loadRememberedAdminAccounts(): RememberedAdminAccount[] {
  try {
    const raw = window.localStorage.getItem(REMEMBERED_ADMIN_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RememberedAdminAccount =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.email === 'string' &&
          item.email.includes('@') &&
          typeof item.identifier === 'string'
      )
      .slice(0, MAX_REMEMBERED_ACCOUNTS);
  } catch {
    return [];
  }
}

function persistRememberedAdminAccounts(accounts: RememberedAdminAccount[]): void {
  try {
    window.localStorage.setItem(
      REMEMBERED_ADMIN_ACCOUNTS_KEY,
      JSON.stringify(accounts.slice(0, MAX_REMEMBERED_ACCOUNTS))
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function isBrowserCredentialManagerSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return Boolean(
    'PasswordCredential' in window &&
      navigator.credentials &&
      typeof navigator.credentials.store === 'function' &&
      typeof navigator.credentials.get === 'function'
  );
}

async function storeInBrowserPasswordManager(
  id: string,
  name: string,
  password: string
): Promise<void> {
  if (!isBrowserCredentialManagerSupported()) return;
  try {
    const PasswordCredentialCtor = (window as any).PasswordCredential;
    const cred = new PasswordCredentialCtor({
      id,
      name,
      password,
    });
    await navigator.credentials.store(cred);
  } catch {
    // Browser may decline or suppress prompt in embedded contexts; form autofill still applies
  }
}

const AUTH_CONTEXT_KEY = Symbol.for('thriveflourish.AuthContext');
const AuthContext: React.Context<AuthContextValue | undefined> =
  ((globalThis as Record<symbol, unknown>)[AUTH_CONTEXT_KEY] as
    | React.Context<AuthContextValue | undefined>
    | undefined) ??
  (() => {
    const ctx = createContext<AuthContextValue | undefined>(undefined);
    (globalThis as Record<symbol, unknown>)[AUTH_CONTEXT_KEY] = ctx;
    return ctx;
  })();

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<AdminUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingApprovalNotice, setPendingApprovalNotice] = useState<PendingApprovalNotice | null>(null);
  const [requiresSetupHint, setRequiresSetupHint] = useState<boolean>(false);
  const [rememberedAccounts, setRememberedAccounts] = useState<RememberedAdminAccount[]>(() =>
    typeof window !== 'undefined' ? loadRememberedAdminAccounts() : []
  );
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus>({
    hasEnvPasscode: false,
    claimedCount: 0,
    setupAvailable: true,
    superAdminApprovalRequired: true,
  });

  const supportsBrowserCredentialManager = isBrowserCredentialManagerSupported();

  const rememberVerifiedAdminAccount = useCallback((admin: AdminUser, enteredIdentifier?: string) => {
    const normalizedEmail = admin.email.trim().toLowerCase();
    const entry: RememberedAdminAccount = {
      identifier: enteredIdentifier?.trim() || normalizedEmail,
      email: normalizedEmail,
      adminUserId: admin.adminUserId,
      isSuperAdmin: Boolean(admin.isSuperAdmin && normalizedEmail === SUPER_ADMIN_EMAIL),
      rememberedAt: new Date().toISOString(),
    };
    setRememberedAccounts((prev) => {
      const next = [entry, ...prev.filter((item) => item.email.toLowerCase() !== normalizedEmail)].slice(
        0,
        MAX_REMEMBERED_ACCOUNTS
      );
      persistRememberedAdminAccounts(next);
      return next;
    });
  }, []);

  const forgetRememberedAccount = useCallback((email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    setRememberedAccounts((prev) => {
      const next = prev.filter((item) => item.email.toLowerCase() !== normalizedEmail);
      persistRememberedAdminAccounts(next);
      return next;
    });
  }, []);

  const clearLocalSession = useCallback((errorMessage?: string) => {
    IndividualRecordService.setAuthToken(null);
    setAuthToken(null);
    setCurrentUser(null);
    if (errorMessage) {
      setAuthError(errorMessage);
    }
  }, []);

  // Immediately drop local admin session if any server CRM request rejects with 401/403 (revoked/expired)
  useEffect(() => {
    IndividualRecordService.setUnauthorizedHandler((serverMsg) => {
      clearLocalSession(
        serverMsg ||
          'Your administrator authorization is no longer active. Please contact the Super Admin.'
      );
    });
    return () => {
      IndividualRecordService.setUnauthorizedHandler(null);
    };
  }, [clearLocalSession]);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth/status');
      if (res.ok) {
        const data = await res.json();
        setAuthStatus({
          hasEnvPasscode: Boolean(data.hasEnvPasscode),
          claimedCount: Number(data.claimedCount) || 0,
          setupAvailable: Boolean(data.setupAvailable),
          superAdminApprovalRequired: data.superAdminApprovalRequired !== false,
        });
      }
    } catch (err) {
      console.warn('Could not fetch admin auth status:', err);
    }
  }, []);

  const restoreRememberedSession = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth/restore', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.authenticated && data?.token && data?.admin) {
        IndividualRecordService.setAuthToken(data.token);
        setAuthToken(data.token);
        setCurrentUser(data.admin);
        rememberVerifiedAdminAccount(data.admin);
      } else if (data?.revoked && data?.error) {
        clearLocalSession(data.error);
      }
    } catch (err) {
      console.warn('Could not restore remembered admin session:', err);
    }
  }, [clearLocalSession, rememberVerifiedAdminAccount]);

  useEffect(() => {
    let active = true;
    const initAuth = async () => {
      await Promise.all([refreshAuthStatus(), restoreRememberedSession()]);
      if (active) {
        setIsLoading(false);
      }
    };
    initAuth();
    return () => {
      active = false;
    };
  }, [refreshAuthStatus, restoreRememberedSession]);

  const retrieveSavedBrowserCredential = useCallback(async (): Promise<BrowserSavedCredential | null> => {
    if (!isBrowserCredentialManagerSupported()) return null;
    try {
      const cred = (await navigator.credentials.get({
        password: true,
        mediation: 'optional',
      } as CredentialRequestOptions)) as any;
      if (cred && typeof cred.id === 'string' && typeof cred.password === 'string' && cred.password.length > 0) {
        return { id: cred.id, password: cred.password };
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const loginWithCredentials = async (
    identifier: string,
    password: string,
    rememberMe = true
  ): Promise<boolean> => {
    setAuthError(null);
    setPendingApprovalNotice(null);
    setRequiresSetupHint(false);
    setIsLoading(true);
    try {
      const cleanId = identifier.trim();
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanId, identifier: cleanId, password, rememberMe }),
      });
      const data = await res.json();

      if (res.status === 403 && data?.pendingApproval) {
        setPendingApprovalNotice({
          message: data.message || DEFAULT_PENDING_APPROVAL_MESSAGE,
          requestId: data.requestId || 'PENDING',
          adminUserId: data.adminUserId || cleanId.toUpperCase(),
          email: data.email || cleanId,
          requestedAt: data.requestedAt || new Date().toISOString(),
          emailNotified: Boolean(data.emailNotified),
          passwordConfigured: false,
        });
        return false;
      }

      if (!res.ok || !data.token || !data.admin) {
        if (data.requiresSetup) {
          setRequiresSetupHint(true);
        }
        setAuthError(data.error || 'Invalid administrator credentials.');
        return false;
      }

      // Store bearer token strictly in memory (never localStorage/sessionStorage)
      IndividualRecordService.setAuthToken(data.token);
      setAuthToken(data.token);
      setCurrentUser(data.admin);

      // Remember verified Super Admin / Approved Admin ID & offer OS Password Manager storage
      if (rememberMe) {
        rememberVerifiedAdminAccount(data.admin, cleanId);
        await storeInBrowserPasswordManager(
          data.admin.email,
          data.admin.adminUserId || data.admin.email,
          password
        );
      }
      return true;
    } catch {
      setAuthError('Unable to reach authentication server. Please try again.');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const setupAdminPassword = async (
    identifier: string,
    password: string,
    rememberMe = true
  ): Promise<boolean> => {
    setAuthError(null);
    setPendingApprovalNotice(null);
    setRequiresSetupHint(false);
    setIsLoading(true);
    try {
      const cleanId = identifier.trim();
      const res = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanId, identifier: cleanId, password, rememberMe }),
      });
      const data = await res.json();

      if (res.status === 403 && data?.pendingApproval) {
        if (data.passwordConfigured) {
          setAuthStatus((prev) => ({ ...prev, claimedCount: prev.claimedCount + 1 }));
        }
        setPendingApprovalNotice({
          message: data.message || DEFAULT_PENDING_APPROVAL_MESSAGE,
          requestId: data.requestId || 'PENDING',
          adminUserId: data.adminUserId || cleanId.toUpperCase(),
          email: data.email || cleanId,
          requestedAt: data.requestedAt || new Date().toISOString(),
          emailNotified: Boolean(data.emailNotified),
          passwordConfigured: Boolean(data.passwordConfigured),
        });
        return false;
      }

      if (!res.ok || !data.token || !data.admin) {
        setAuthError(data.error || 'Could not set up administrator password.');
        return false;
      }

      IndividualRecordService.setAuthToken(data.token);
      setAuthToken(data.token);
      setCurrentUser(data.admin);
      setAuthStatus((prev) => ({ ...prev, claimedCount: prev.claimedCount + 1 }));

      if (rememberMe) {
        rememberVerifiedAdminAccount(data.admin, cleanId);
        await storeInBrowserPasswordManager(
          data.admin.email,
          data.admin.adminUserId || data.admin.email,
          password
        );
      }
      return true;
    } catch {
      setAuthError('Unable to reach authentication server. Please try again.');
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const verifyAdminSession = useCallback(async (): Promise<SessionVerificationResult> => {
    if (!authToken) {
      return { valid: false, error: 'Administrator sign-in required.' };
    }
    try {
      const res = await fetch('/api/admin/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || !data?.authenticated || !data?.admin) {
        const message =
          data?.error ||
          data?.message ||
          'Your administrator authorization has been revoked or expired. Please request Super Admin approval again.';
        clearLocalSession(message);
        return { valid: false, error: message };
      }
      setCurrentUser(data.admin);
      return { valid: true };
    } catch {
      return {
        valid: false,
        error: 'Unable to verify administrator authorization with the server.',
      };
    }
  }, [authToken, clearLocalSession]);

  const signOutUser = async (): Promise<void> => {
    const tokenToRevoke = authToken;
    IndividualRecordService.setAuthToken(null);
    setAuthToken(null);
    setCurrentUser(null);
    setAuthError(null);
    setPendingApprovalNotice(null);
    setRequiresSetupHint(false);

    if (typeof navigator !== 'undefined' && navigator.credentials?.preventSilentAccess) {
      try {
        await navigator.credentials.preventSilentAccess();
      } catch {
        // Ignore if unsupported in iframe
      }
    }

    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (tokenToRevoke) {
        headers['Authorization'] = `Bearer ${tokenToRevoke}`;
      }
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
    } catch (err) {
      console.warn('Error revoking admin session:', err);
    }
  };

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setRequiresSetupHint(false);
  }, []);

  const clearPendingApproval = useCallback(() => {
    setPendingApprovalNotice(null);
  }, []);

  const verifyAssessmentAccess = async (): Promise<AssessmentAccessVerification> => {
    if (!authToken) {
      return {
        authenticated: false,
        isAdmin: false,
        isSuperAdmin: false,
        email: null,
        paymentExempt: false,
        exemptionReason: null,
      };
    }
    try {
      const res = await fetch('/api/assessment/access', {
        method: 'GET',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        return {
          authenticated: false,
          isAdmin: false,
          isSuperAdmin: false,
          email: null,
          paymentExempt: false,
          exemptionReason: null,
        };
      }
      const data = await res.json();
      const verifiedExempt =
        Boolean(data.authenticated) &&
        Boolean(data.isAdmin) &&
        Boolean(data.paymentExempt);

      if (!data.authenticated) {
        // Server session expired or Super Admin revoked access — clear local auth state immediately
        clearLocalSession();
      }

      return {
        authenticated: Boolean(data.authenticated),
        isAdmin: Boolean(data.isAdmin),
        isSuperAdmin: Boolean(data.isSuperAdmin),
        email: typeof data.email === 'string' ? data.email : null,
        paymentExempt: verifiedExempt,
        exemptionReason: verifiedExempt
          ? data.exemptionReason || (data.isSuperAdmin ? 'Super Admin Account' : 'Approved Admin Account')
          : null,
      };
    } catch {
      return {
        authenticated: false,
        isAdmin: false,
        isSuperAdmin: false,
        email: null,
        paymentExempt: false,
        exemptionReason: null,
      };
    }
  };

  const isAdmin = Boolean(currentUser && currentUser.role === 'admin' && authToken);
  const isSuperAdmin = Boolean(
    isAdmin &&
      currentUser?.isSuperAdmin === true &&
      currentUser.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL
  );
  const isPaymentExemptAdmin = Boolean(
    isAdmin && (isSuperAdmin || currentUser?.paymentExempt === true)
  );
  const paymentExemptionReason = isPaymentExemptAdmin
    ? currentUser?.exemptionReason || (isSuperAdmin ? 'Super Admin Account' : 'Approved Admin Account')
    : null;

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        authToken,
        isAdmin,
        isSuperAdmin,
        isPaymentExemptAdmin,
        paymentExemptionReason,
        isLoading,
        authError,
        pendingApprovalNotice,
        requiresSetupHint,
        authStatus,
        rememberedAccounts,
        supportsBrowserCredentialManager,
        loginWithCredentials,
        setupAdminPassword,
        verifyAdminSession,
        verifyAssessmentAccess,
        retrieveSavedBrowserCredential,
        forgetRememberedAccount,
        signOutUser,
        clearAuthError,
        clearPendingApproval,
        refreshAuthStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
