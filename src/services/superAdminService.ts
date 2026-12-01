import { SuperAdminAccessOverview } from '../types/superAdmin';

export interface ApproveRequestOptions {
  expiresAt?: string | null;
  durationHours?: number | null;
  note?: string;
}

export interface UpdateExpiryOptions {
  expiresAt: string | null;
  reactivate?: boolean;
}

export interface SuperAdminMutationResult extends SuperAdminAccessOverview {
  message?: string;
  purgedSessions?: number;
}

async function parseSuperAdminResponse<T>(res: Response, fallbackError: string): Promise<T> {
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message =
      (data && (data.error || data.message)) ||
      fallbackError ||
      `Request failed (${res.status})`;
    const err = new Error(message) as Error & { status?: number; code?: string };
    err.status = res.status;
    if (data?.code) err.code = data.code;
    throw err;
  }

  return data as T;
}

function buildHeaders(token: string, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

/**
 * Client service for Super Admin access approval, rejection, revocation,
 * optional expiry management, and authorization audit history.
 * All endpoints enforce server-side Super Admin authorization (rituraj1sarma@gmail.com).
 */
export class SuperAdminService {
  public static async getAccessOverview(token: string): Promise<SuperAdminAccessOverview> {
    if (!token) {
      throw new Error('Super Admin authentication required.');
    }
    const res = await fetch('/api/super-admin/access', {
      method: 'GET',
      headers: buildHeaders(token, false),
    });
    return parseSuperAdminResponse<SuperAdminAccessOverview>(
      res,
      'Failed to load Super Admin access management overview.'
    );
  }

  public static async approveRequest(
    token: string,
    requestId: string,
    options: ApproveRequestOptions = {}
  ): Promise<SuperAdminMutationResult> {
    if (!token) {
      throw new Error('Super Admin authentication required.');
    }
    const res = await fetch(
      `/api/super-admin/requests/${encodeURIComponent(requestId)}/approve`,
      {
        method: 'POST',
        headers: buildHeaders(token, true),
        body: JSON.stringify({
          expiresAt: options.expiresAt || null,
          durationHours:
            typeof options.durationHours === 'number' && options.durationHours > 0
              ? options.durationHours
              : null,
          note: options.note?.trim() || undefined,
        }),
      }
    );
    return parseSuperAdminResponse<SuperAdminMutationResult>(
      res,
      'Failed to approve administrator access request.'
    );
  }

  public static async rejectRequest(
    token: string,
    requestId: string,
    note?: string
  ): Promise<SuperAdminMutationResult> {
    if (!token) {
      throw new Error('Super Admin authentication required.');
    }
    const res = await fetch(
      `/api/super-admin/requests/${encodeURIComponent(requestId)}/reject`,
      {
        method: 'POST',
        headers: buildHeaders(token, true),
        body: JSON.stringify({ note: note?.trim() || undefined }),
      }
    );
    return parseSuperAdminResponse<SuperAdminMutationResult>(
      res,
      'Failed to reject administrator access request.'
    );
  }

  public static async authorizeAdmin(
    token: string,
    email: string,
    options: ApproveRequestOptions = {}
  ): Promise<SuperAdminMutationResult> {
    if (!token) {
      throw new Error('Super Admin authentication required.');
    }
    const res = await fetch(
      `/api/super-admin/admins/${encodeURIComponent(email.trim().toLowerCase())}/authorize`,
      {
        method: 'POST',
        headers: buildHeaders(token, true),
        body: JSON.stringify({
          expiresAt: options.expiresAt || null,
          durationHours:
            typeof options.durationHours === 'number' && options.durationHours > 0
              ? options.durationHours
              : null,
          note: options.note?.trim() || undefined,
        }),
      }
    );
    return parseSuperAdminResponse<SuperAdminMutationResult>(
      res,
      'Failed to authorize administrator account.'
    );
  }

  public static async revokeAdmin(
    token: string,
    email: string,
    reason?: string
  ): Promise<SuperAdminMutationResult> {
    if (!token) {
      throw new Error('Super Admin authentication required.');
    }
    const res = await fetch(
      `/api/super-admin/admins/${encodeURIComponent(email.trim().toLowerCase())}/revoke`,
      {
        method: 'POST',
        headers: buildHeaders(token, true),
        body: JSON.stringify({ reason: reason?.trim() || undefined }),
      }
    );
    return parseSuperAdminResponse<SuperAdminMutationResult>(
      res,
      'Failed to revoke administrator access.'
    );
  }

  public static async updateAdminExpiry(
    token: string,
    email: string,
    options: UpdateExpiryOptions
  ): Promise<SuperAdminMutationResult> {
    if (!token) {
      throw new Error('Super Admin authentication required.');
    }
    const res = await fetch(
      `/api/super-admin/admins/${encodeURIComponent(email.trim().toLowerCase())}/expiry`,
      {
        method: 'PATCH',
        headers: buildHeaders(token, true),
        body: JSON.stringify({
          expiresAt: options.expiresAt,
          reactivate: Boolean(options.reactivate),
        }),
      }
    );
    return parseSuperAdminResponse<SuperAdminMutationResult>(
      res,
      'Failed to update administrator authorization expiry.'
    );
  }
}
