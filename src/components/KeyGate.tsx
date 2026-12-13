import { useRef, useState, type FormEvent } from 'react';
import { getKey as validateKey } from '../api/openrouter';
import { describeError, type FriendlyError } from '../utils/errors';
import {
  getPersistInSession,
  setKey,
  setPersistInSession,
} from '../store/keyVault';
import { AlertIcon, ExternalIcon, EyeIcon, EyeOffIcon, KeyIcon, LockIcon } from './Icons';
import { toast } from '../store/toastStore';

interface KeyGateProps {
  onUnlocked: () => void;
}

/**
 * The key is read from an uncontrolled input ref, never stored in React state.
 */
export function KeyGate({ onUnlocked }: KeyGateProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [remember, setRemember] = useState(getPersistInSession());

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = inputRef.current?.value.trim() ?? '';
    if (!value) {
      setError({
        title: 'Key required',
        message: 'Enter an OpenRouter API key to start.',
        retryable: false,
      });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await validateKey(value);
      setPersistInSession(remember);
      setKey(value);
      if (inputRef.current) inputRef.current.value = '';
      toast('success', 'Key verified. Models are loading.');
      onUnlocked();
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-full items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-brand-ink">
            <KeyIcon width={22} height={22} />
          </span>
          <div>
            <h1 className="text-xl font-semibold">OpenRouter Chat</h1>
            <p className="text-sm text-muted">Bring your own key. Nothing leaves this tab.</p>
          </div>
        </div>

        <form onSubmit={submit} className="card space-y-4 p-5" noValidate>
          <div>
            <label htmlFor="api-key" className="label">
              OpenRouter API key
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                id="api-key"
                name="api-key"
                type={reveal ? 'text' : 'password'}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className="input pr-11 font-mono"
                placeholder="sk-or-v1-..."
                aria-describedby="key-help"
                aria-invalid={error !== null}
              />
              <button
                type="button"
                className="btn btn-ghost absolute inset-y-0 right-0 my-1 mr-1 px-2"
                onClick={() => setReveal((value) => !value)}
                aria-label={reveal ? 'Hide API key' : 'Show API key'}
                aria-pressed={reveal}
              >
                {reveal ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
            <p id="key-help" className="mt-2 text-xs text-muted">
              Get a key at{' '}
              <a
                className="inline-flex items-center gap-1 text-brand underline"
                href="https://openrouter.ai/keys"
                target="_blank"
                rel="noopener noreferrer"
              >
                openrouter.ai/keys
                <ExternalIcon width={12} height={12} />
              </a>
              . The key is checked with a call to OpenRouter before you continue.
            </p>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
            />
            <span>
              Keep the key in this tab&apos;s session
              <span className="block text-xs text-muted">
                On: a reload keeps you signed in, closing the tab deletes the key. Off: memory only.
              </span>
            </span>
          </label>

          {error ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/40 p-3 text-sm">
              <span className="mt-0.5 text-danger">
                <AlertIcon />
              </span>
              <div>
                <p className="font-semibold">{error.title}</p>
                <p className="text-muted">{error.message}</p>
                {error.hint ? <p className="mt-1 text-xs text-muted">{error.hint}</p> : null}
              </div>
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy ? 'Checking key…' : 'Start chatting'}
          </button>

          <p className="flex items-start gap-2 rounded-lg bg-raised p-3 text-xs text-muted">
            <span className="mt-0.5 shrink-0">
              <LockIcon width={14} height={14} />
            </span>
            <span>
              Your key stays in this browser tab&apos;s session and is sent only to OpenRouter. It is
              never written to localStorage, cookies, the URL or the console.
            </span>
          </p>
        </form>

        <p className="mt-4 text-center text-xs text-muted">
          This app has no server. All requests go directly from your browser to openrouter.ai.
        </p>
      </div>
    </main>
  );
}
