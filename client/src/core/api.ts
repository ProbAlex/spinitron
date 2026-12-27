import type {
  AuthUser,
  SharedWheelResponse,
  ShareSnapshot,
  WorkspaceData,
} from './types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const text = await res.text();
  let payload: Record<string, unknown> = {};
  if (text) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      payload = {};
    }
  }

  if (!res.ok) {
    const msg =
      typeof payload.error === 'string'
        ? payload.error
        : typeof payload.message === 'string'
          ? payload.message
          : `Request failed (${res.status})`;
    throw new ApiError(
      msg,
      res.status,
      typeof payload.code === 'string' ? payload.code : undefined,
      payload,
    );
  }

  return payload as T;
}

export async function getMe(): Promise<{ user: AuthUser | null }> {
  return requestJson<{ user: AuthUser | null }>('/api/auth/me', { method: 'GET' });
}

export async function registerAccount(input: {
  username: string;
  password: string;
  displayName?: string;
}): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function loginAccount(input: {
  username: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function logoutAccount(allDevices = false): Promise<{ ok: true }> {
  return requestJson<{ ok: true }>('/api/auth/logout', {
    method: 'POST',
    body: JSON.stringify({ allDevices }),
  });
}

export async function changeAccountPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true }> {
  return requestJson<{ ok: true }>('/api/auth/password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteAccount(password: string): Promise<{ ok: true }> {
  return requestJson<{ ok: true }>('/api/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({ password }),
  });
}

export async function fetchCloudWorkspace(): Promise<{
  workspace: WorkspaceData | null;
  revision: number;
  updatedAt: string | null;
}> {
  return requestJson('/api/workspace', { method: 'GET' });
}

export async function saveCloudWorkspace(
  workspace: WorkspaceData,
  expectedRevision: number | null,
): Promise<{ revision: number; updatedAt: string }> {
  return requestJson('/api/workspace', {
    method: 'PUT',
    body: JSON.stringify({ workspace, expectedRevision }),
  });
}

export interface UserShareSummary {
  slug: string;
  title: string;
  views: number;
  createdAt: string;
  path: string;
}

export async function createShareLink(input: {
  title: string;
  snapshot: ShareSnapshot;
}): Promise<{ slug: string; path: string }> {
  return requestJson('/api/shares', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listMyShares(): Promise<{ shares: UserShareSummary[] }> {
  return requestJson<{ shares: UserShareSummary[] }>('/api/shares', { method: 'GET' });
}

export async function deleteShareLink(slug: string): Promise<{ ok: true }> {
  return requestJson<{ ok: true }>(`/api/shares/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
  });
}

export async function fetchSharedWheel(slug: string): Promise<SharedWheelResponse> {
  return requestJson(`/api/shares/${encodeURIComponent(slug)}`, { method: 'GET' });
}

export async function importWheelOfNamesProfile(apiKey: string): Promise<{
  rawPayload: unknown;
}> {
  return requestJson('/api/import/wheelofnames/profile', {
    method: 'POST',
    body: JSON.stringify({ apiKey }),
  });
}

export async function importWheelOfNamesShareUrl(url: string): Promise<{
  rawPayload: unknown;
}> {
  return requestJson('/api/import/wheelofnames/url', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}
