/**
 * Single source of truth for the OpenRouter API key.
 *
 * The key is never put into React state, zustand, logs, the URL or localStorage.
 * It lives in a module variable and, optionally, in sessionStorage so a tab
 * reload keeps the session. Closing the tab removes it.
 */
const KEY_STORAGE = 'orchat.apikey';
const PERSIST_STORAGE = 'orchat.apikey.persist';
const PREFIX = 'orchat.';

let key: string | null = null;
let persistInSession = true;
let initialised = false;

export function initKeyVault(): void {
  if (initialised) return;
  initialised = true;
  try {
    persistInSession = sessionStorage.getItem(PERSIST_STORAGE) !== '0';
  } catch {
    persistInSession = true;
  }
  if (!persistInSession) {
    key = null;
    return;
  }
  try {
    const stored = sessionStorage.getItem(KEY_STORAGE);
    key = stored && stored.trim() ? stored.trim() : null;
  } catch {
    key = null;
  }
}

export function hasKey(): boolean {
  return key !== null && key.length > 0;
}

/** Only the API client should call this. Throws when no key is loaded. */
export function getKey(): string {
  if (!key) throw new Error('No OpenRouter API key is loaded.');
  return key;
}

export function setKey(next: string): void {
  const trimmed = next.trim();
  key = trimmed.length > 0 ? trimmed : null;
  try {
    if (key && persistInSession) sessionStorage.setItem(KEY_STORAGE, key);
    else sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    // Storage blocked: keep the key in memory only.
  }
}

export function clearKey(): void {
  key = null;
  try {
    sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    // Ignore.
  }
}

export function getPersistInSession(): boolean {
  return persistInSession;
}

export function setPersistInSession(next: boolean): void {
  persistInSession = next;
  try {
    sessionStorage.setItem(PERSIST_STORAGE, next ? '1' : '0');
    if (!next) sessionStorage.removeItem(KEY_STORAGE);
    else if (key) sessionStorage.setItem(KEY_STORAGE, key);
  } catch {
    // Ignore.
  }
}

/** Remove every key this app wrote to sessionStorage. */
export function clearSessionData(): void {
  clearKey();
  try {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const name = sessionStorage.key(i);
      if (name && (name.startsWith(PREFIX) || name === KEY_STORAGE)) keys.push(name);
    }
    for (const name of keys) sessionStorage.removeItem(name);
  } catch {
    // Ignore.
  }
}
