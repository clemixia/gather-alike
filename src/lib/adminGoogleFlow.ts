import { AUTH_CALLBACK_PATH } from '../app/paths';

const GOOGLE_FLOW_KEY = 'our-tiny-home:superadmin-google-flow';

export function saveAdminGoogleFlow(flowId: string) {
  sessionStorage.setItem(GOOGLE_FLOW_KEY, flowId);
}

export function clearAdminGoogleFlow() {
  try {
    sessionStorage.removeItem(GOOGLE_FLOW_KEY);
  } catch {
    // A browser that blocks session storage cannot have a saved flow.
  }
}

export function readAdminGoogleFlow(url: URL): string | null {
  if (url.pathname.replace(/\/$/, '') !== AUTH_CALLBACK_PATH) return null;
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (fragment.has('access_token')) return null;
  const hasResult = url.searchParams.has('code') ||
    ['error', 'error_code', 'error_description'].some((key) => url.searchParams.has(key) || fragment.has(key));
  if (!hasResult) return null;

  try {
    return sessionStorage.getItem(GOOGLE_FLOW_KEY);
  } catch {
    return null;
  }
}
