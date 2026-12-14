import { isAuthError } from '@supabase/supabase-js';

const LOGIN_KEY = 'our-tiny-home:password-login-attempts';
const FAILURE_LIMIT = 5;
const FAILURE_WINDOW_MS = 5 * 60_000;
const COOLDOWN_MS = 60_000;

type LoginAttempts = { failures: number[]; retryAt: number };
const empty: LoginAttempts = { failures: [], retryAt: 0 };
export function createPasswordLoginLimit(storageKey: string) {
  let attemptsInMemory = empty;
  let storageAvailable = true;

  function readAttempts(): LoginAttempts {
    if (!storageAvailable) return attemptsInMemory;
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return empty;
      const attempts = JSON.parse(saved) as LoginAttempts | null;
      if (attempts && Number.isFinite(attempts.retryAt) &&
          Array.isArray(attempts.failures) && attempts.failures.every(Number.isFinite)) {
        return attempts;
      }
      return empty;
    } catch {
      return attemptsInMemory;
    }
  }

  function writeAttempts(attempts: LoginAttempts) {
    attemptsInMemory = attempts;
    try {
      localStorage.setItem(storageKey, JSON.stringify(attempts));
    } catch {
      storageAvailable = false;
    }
  }

  return {
    getPasswordLoginRetryAt() {
      return readAttempts().retryAt;
    },

    recordPasswordLoginFailure(error: unknown) {
      if (!isAuthError(error)) return false;

      const now = Date.now();
      const attempts = readAttempts();
      if (attempts.retryAt > now) return true;
      const throttled = error.status === 429 || error.code === 'over_request_rate_limit';
      const invalidCredentials = error.code === 'invalid_credentials' || error.message.toLowerCase() === 'invalid login credentials';
      if (!invalidCredentials && !throttled) return false;

      const failures = attempts.failures.filter((time) => time > now - FAILURE_WINDOW_MS);
      failures.push(now);
      const blocked = throttled || failures.length >= FAILURE_LIMIT;
      writeAttempts(blocked ? { failures: [], retryAt: now + COOLDOWN_MS } : { failures, retryAt: 0 });
      return blocked;
    },

    clearPasswordLoginFailures() {
      writeAttempts(empty);
    },
  };
}

export const {
  getPasswordLoginRetryAt,
  recordPasswordLoginFailure,
  clearPasswordLoginFailures,
} = createPasswordLoginLimit(LOGIN_KEY);
