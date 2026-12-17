import type {
  PlandayApiCredentials,
  Employee,
  DefinitionCollection,
  SecurityGroup,
  EmployeeSecurityGroupMembership,
  AssignSecurityGroupPayload,
  RemoveSecurityGroupPayload,
} from '../types';

export const PLANDAY_CONNECT_APP_ID = '2f1e9ff4-24b5-478c-9230-111779b06d11';

const AUTH_URL = 'https://id.planday.com/connect/token';
const REVOCATION_URL = 'https://id.planday.com/connect/revocation';
const API_BASE_URL = 'https://openapi.planday.com';

let credentialsInternal: PlandayApiCredentials | null = null;
let accessToken: string | null = null;
let tokenExpiry: number | null = null;
let pendingTokenPromise: Promise<string> | null = null;
let globalDelayUntil = 0;

export function initializeService(credentials: PlandayApiCredentials) {
  if (
    credentialsInternal?.clientId !== credentials.clientId ||
    credentialsInternal?.refreshToken !== credentials.refreshToken
  ) {
    accessToken = null;
    tokenExpiry = null;
    pendingTokenPromise = null;
  }
  credentialsInternal = { ...credentials };
}

export function resetService() {
  credentialsInternal = null;
  accessToken = null;
  tokenExpiry = null;
  pendingTokenPromise = null;
}

export async function validateAndAuthenticate(
  credentials: PlandayApiCredentials
): Promise<{ ok: boolean; error?: string }> {
  try {
    initializeService(credentials);
    await getAccessToken();
    return { ok: true };
  } catch (err: any) {
    resetService();
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('plandayCredentials');
      }
    } catch {}
    return { ok: false, error: err?.message || 'Invalid or expired refresh token.' };
  }
}

export async function revokeToken(): Promise<void> {
  let creds = credentialsInternal;
  if (!creds) {
    try {
      const saved = sessionStorage.getItem('plandayCredentials');
      if (saved) creds = JSON.parse(saved);
    } catch {}
  }
  if (!creds || !creds.clientId || !creds.refreshToken) {
    resetService();
    return;
  }

  try {
    const payload = new URLSearchParams({
      client_id: creds.clientId,
      token: creds.refreshToken,
    });

    await fetch(REVOCATION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: payload.toString(),
    });
  } catch (err) {
    console.warn('Failed to revoke Planday token on server:', err);
  } finally {
    resetService();
  }
}

async function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getAccessToken(): Promise<string> {
  if (accessToken && tokenExpiry && Date.now() < tokenExpiry) {
    return accessToken;
  }

  if (pendingTokenPromise) {
    return pendingTokenPromise;
  }

  pendingTokenPromise = (async () => {
    try {
      if (!credentialsInternal) {
        try {
          const saved =
            typeof window !== 'undefined'
              ? sessionStorage.getItem('plandayCredentials')
              : null;
          if (saved) {
            credentialsInternal = JSON.parse(saved);
          }
        } catch {}
      }

      if (!credentialsInternal) {
        throw new Error('Planday service not initialized with credentials.');
      }

      const payload = new URLSearchParams({
        client_id: credentialsInternal.clientId,
        grant_type: 'refresh_token',
        refresh_token: credentialsInternal.refreshToken,
      });

      let response: Response;
      try {
        response = await fetch(AUTH_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: payload.toString(),
        });
      } catch (networkErr: any) {
        throw new Error(
          `Unable to reach Planday authentication server: ${
            networkErr?.message || 'Network connection failed'
          }. Please check your connection and try again.`
        );
      }

      if (!response.ok) {
        const errorText = await response.text();
        let parsedMsg = errorText;
        try {
          const errJson = JSON.parse(errorText);
          if (errJson.error_description) {
            parsedMsg = errJson.error_description;
          } else if (errJson.error) {
            parsedMsg = errJson.error;
          }
        } catch {}

        try {
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem('plandayCredentials');
          }
        } catch {}
        credentialsInternal = null;
        accessToken = null;
        tokenExpiry = null;
        throw new Error(
          `Failed to refresh access token (${response.status}): ${parsedMsg}. Your credentials may be invalid or expired. Please re-enter them.`
        );
      }

      const data = await response.json();
      accessToken = data.access_token;
      tokenExpiry = Date.now() + ((data.expires_in || 3600) - 60) * 1000;

      if (data.refresh_token && credentialsInternal) {
        credentialsInternal.refreshToken = data.refresh_token;
        try {
          if (typeof window !== 'undefined') {
            sessionStorage.setItem(
              'plandayCredentials',
              JSON.stringify(credentialsInternal)
            );
          }
        } catch {}
      }

      return accessToken as string;
    } finally {
      pendingTokenPromise = null;
    }
  })();

  return pendingTokenPromise;
}

async function fetchWithAuth(
  url: string,
  options: RequestInit = { method: 'GET' },
  retries = 5,
  backoffDelay = 2000
): Promise<Response> {
  if (!credentialsInternal) throw new Error('Service not initialized');

  const now = Date.now();
  if (globalDelayUntil > now) {
    await wait(globalDelayUntil - now);
  }

  const token = await getAccessToken();
  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
    'X-ClientId': credentialsInternal.clientId,
  };

  try {
    const response = await fetch(url, { ...options, headers });

    if (response.status === 401 && retries > 0) {
      accessToken = null;
      tokenExpiry = null;
      return fetchWithAuth(url, options, retries - 1, backoffDelay);
    }

    if (response.status === 429 && retries > 0) {
      const retryAfterHeader = response.headers.get('Retry-After');
      const xRateLimitReset = response.headers.get('x-ratelimit-reset');
      let waitTime = 1500;
      if (retryAfterHeader) {
        const parsed = parseInt(retryAfterHeader, 10);
        if (!isNaN(parsed)) waitTime = Math.max(parsed, 1) * 1000;
      } else if (xRateLimitReset) {
        const parsed = parseInt(xRateLimitReset, 10);
        if (!isNaN(parsed)) waitTime = (parsed + 1) * 1000;
      }
      globalDelayUntil = Math.max(globalDelayUntil, Date.now() + waitTime);
      await wait(waitTime);
      return fetchWithAuth(url, options, retries - 1, backoffDelay);
    }

    if (response.ok) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      const reset = response.headers.get('x-ratelimit-reset');
      if (remaining !== null && reset !== null && parseInt(remaining, 10) === 0) {
        const waitTime = (parseInt(reset, 10) + 1) * 1000;
        globalDelayUntil = Math.max(globalDelayUntil, Date.now() + waitTime);
      }
    }

    if (response.status >= 500 && retries > 0) {
      await wait(1000);
      return fetchWithAuth(url, options, retries - 1, backoffDelay);
    }

    return response;
  } catch (error: any) {
    const isNetworkError =
      error?.name === 'TypeError' ||
      error?.message?.includes('NetworkError') ||
      error?.message?.includes('fetch');
    if (isNetworkError && retries > 0) {
      await wait(backoffDelay);
      return fetchWithAuth(url, options, retries - 1, backoffDelay * 1.5);
    }
    throw error;
  }
}

export function parseApiError(text: string): string {
  try {
    const json = JSON.parse(text);
    const parts: string[] = [];

    if (json.modelState) {
      const ms = Object.entries(json.modelState)
        .map(
          ([key, msgs]) =>
            `${key.replace('model.', '')}: ${
              Array.isArray(msgs) ? msgs.join(', ') : msgs
            }`
        )
        .join('; ');
      if (ms) parts.push(ms);
    }

    if (json.errors) {
      if (Array.isArray(json.errors)) {
        const errs = json.errors
          .map((e: any) => `${e.key || ''}: ${e.message || ''}`)
          .join(', ');
        if (errs) parts.push(errs);
      } else if (typeof json.errors === 'object') {
        const errs = Object.entries(json.errors)
          .map(
            ([key, msgs]) =>
              `${key}: ${Array.isArray(msgs) ? msgs.join(', ') : msgs}`
          )
          .join('; ');
        if (errs) parts.push(errs);
      }
    }

    if (json.error && typeof json.error === 'object') {
      const err = json.error;
      if (err.validation_errors && Array.isArray(err.validation_errors)) {
        const msgs = err.validation_errors.map(
          (ve: any) =>
            `${ve.property_name}: ${ve.error_message || ve.error_message_key}`
        );
        if (msgs.length > 0) parts.push(msgs.join('; '));
      }
      if (err.code) parts.push(`${err.code}${err.message ? ': ' + err.message : ''}`);
      else if (err.message) parts.push(err.message);
    }

    if (json.detail) parts.push(json.detail);
    if (json.message) parts.push(json.message);
    if (json.error_description) parts.push(json.error_description);
    if (json.title && !json.message && !json.detail) parts.push(json.title);

    if (parts.length > 0) {
      return [...new Set(parts)].join(' | ');
    }

    if (Object.keys(json).length > 0) return JSON.stringify(json);
  } catch {}

  if (text.toLowerCase().includes('<!doctype html>')) {
    return 'Server returned HTML (500/404). Endpoint might be down or invalid.';
  }
  return text.substring(0, 300) || 'Unknown API error';
}

export async function fetchPaginatedData(endpoint: string): Promise<any[]> {
  let allData: any[] = [];
  let offset = 0;
  const limit = 50;

  while (true) {
    const separator = endpoint.includes('?') ? '&' : '?';
    const url = `${API_BASE_URL}${endpoint}${separator}limit=${limit}&offset=${offset}`;
    const response = await fetchWithAuth(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${endpoint}: ${parseApiError(await response.text())}`);
    }
    const result = await response.json();

    if (Array.isArray(result)) {
      allData = allData.concat(result);
      break;
    } else if (result && Array.isArray(result.data)) {
      const items = result.data;
      allData = allData.concat(items);
      if (
        items.length < limit ||
        (result.paging && result.paging.total <= allData.length)
      ) {
        break;
      }
      offset += items.length;
    } else {
      break;
    }
  }

  return allData;
}

export async function fetchPortalInfo(): Promise<any> {
  const response = await fetchWithAuth(`${API_BASE_URL}/portal/v1.0/info`);
  if (!response.ok) return null;
  const json = await response.json();
  return json.data || json;
}

export async function fetchEmployees(): Promise<Employee[]> {
  return fetchPaginatedData('/hr/v1.0/employees');
}

export async function fetchSecurityGroups(): Promise<SecurityGroup[]> {
  const response = await fetchWithAuth(
    `${API_BASE_URL}/securityGroupMembership/v1.0/securityGroups`
  );
  if (!response.ok) {
    throw new Error(
      `Failed to fetch access levels (${response.status}): ${parseApiError(
        await response.text()
      )}`
    );
  }
  const json = await response.json();
  const list = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
  return list
    .map((item: any) => ({
      id: Number(item.id),
      name: String(item.name || '').trim(),
      employeeCount: Number(item.employeeCount || 0),
    }))
    .sort((a: SecurityGroup, b: SecurityGroup) => a.name.localeCompare(b.name));
}

export async function fetchEmployeeSecurityGroupMembership(
  userId: number
): Promise<EmployeeSecurityGroupMembership[]> {
  const response = await fetchWithAuth(
    `${API_BASE_URL}/securityGroupMembership/v1.0/securityGroups/membership/${userId}`
  );
  if (response.status === 404 || response.status === 204) return [];
  if (!response.ok) {
    throw new Error(
      `Failed to fetch access levels for employee ${userId} (${response.status}): ${parseApiError(
        await response.text()
      )}`
    );
  }
  const text = await response.text();
  if (!text || !text.trim()) return [];
  const json = JSON.parse(text);
  const list = Array.isArray(json) ? json : Array.isArray(json?.data) ? json.data : [];
  return list.map((item: any) => ({
    id: Number(item.id),
    name: String(item.name || '').trim(),
    allDepartments: Boolean(item.allDepartments),
    departments: Array.isArray(item.departments)
      ? item.departments.map((d: any) => ({
          id: Number(d.id),
          basedOnPrimary: Boolean(d.basedOnPrimary),
        }))
      : [],
  }));
}

export async function fetchAllDefinitions(): Promise<DefinitionCollection> {
  const [departments, employeeGroups, employeeTypes, securityGroups] =
    await Promise.all([
      fetchPaginatedData('/hr/v1.0/departments'),
      fetchPaginatedData('/hr/v1.0/employeegroups').catch(() => []),
      fetchPaginatedData('/hr/v1.0/employeetypes').catch(() => []),
      fetchSecurityGroups(),
    ]);

  return {
    departments: departments.sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    employeeGroups: employeeGroups.sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    employeeTypes: employeeTypes.sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    securityGroups,
  };
}

export async function assignSecurityGroupMembership(
  payload: AssignSecurityGroupPayload
): Promise<void> {
  // When manageAllDepartments is true, explicitly send empty departments array (no basedOnPrimary objects)
  const requestBody = payload.manageAllDepartments
    ? {
        userId: payload.userId,
        roleId: payload.roleId,
        manageAllDepartments: true,
        departments: [],
      }
    : {
        userId: payload.userId,
        roleId: payload.roleId,
        manageAllDepartments: false,
        departments: payload.departments.map((d) => ({
          id: d.id,
          basedOnPrimary: d.basedOnPrimary,
        })),
      };

  const response = await fetchWithAuth(
    `${API_BASE_URL}/securityGroupMembership/v1.0/securityGroups/membership`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`${response.status}: ${parseApiError(errText)}`);
  }
}

export async function removeSecurityGroupMembership(
  payload: RemoveSecurityGroupPayload
): Promise<void> {
  const response = await fetchWithAuth(
    `${API_BASE_URL}/securityGroupMembership/v1.0/securityGroups/membership`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: payload.userId,
        roleIds: payload.roleIds,
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`${response.status}: ${parseApiError(errText)}`);
  }
}