export type AdminRequestStatus = 'pending' | 'approved' | 'rejected';

export type AdminGrantStatus = 'active' | 'revoked' | 'expired';

export type AuthorizationHistoryAction =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'revoked'
  | 'expiry_updated'
  | 'expired_blocked';

export interface AdminAccessRequest {
  requestId: string;
  adminUserId: string;
  email: string;
  requestedAt: string;
  lastAttemptAt: string;
  attemptCount: number;
  status: AdminRequestStatus;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  decisionNote?: string | null;
  emailNotified?: boolean;
}

export interface ApprovedAdminGrant {
  adminUserId: string;
  email: string;
  status: AdminGrantStatus;
  approvedBy: string;
  approvedAt: string;
  expiresAt: string | null;
  revokedAt?: string | null;
  revokedBy?: string | null;
  notes?: string | null;
  isSuperAdmin?: boolean;
}

export interface AuthorizationHistoryEntry {
  eventId: string;
  timestamp: string;
  action: AuthorizationHistoryAction;
  actorEmail: string;
  targetEmail: string;
  targetUserId: string;
  details: string;
}

export interface RegisteredAdminSummary {
  email: string;
  adminUserId: string;
  hasPassword: boolean;
  isPaymentExempt: boolean;
  grantStatus: AdminGrantStatus | 'not_approved';
  hasPendingRequest: boolean;
}

export interface SuperAdminAccessOverview {
  superAdminEmail: string;
  smtpConfigured: boolean;
  pendingRequests: AdminAccessRequest[];
  approvedAdmins: ApprovedAdminGrant[];
  registeredAdmins?: RegisteredAdminSummary[];
  history: AuthorizationHistoryEntry[];
}
