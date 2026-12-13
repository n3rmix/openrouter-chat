import { useEffect, useState } from 'react';
import { activeConversation, useChatStore } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import { LockIcon, MoonIcon, SunIcon, XIcon } from './Icons';

interface SettingsPanelProps {
  onClose: () => void;
  onDisconnect: () => void;
}

export function SettingsPanel({ onClose, onDisconnect }: SettingsPanelProps) {
  const conversation = useChatStore((state) => activeConversation(state));
  const setSystemPrompt = useChatStore((state) => state.setSystemPrompt);
  const theme = useSettingsStore((state) => state.theme);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const temperature = useSettingsStore((state) => state.temperature);
  const setTemperature = useSettingsStore((state) => state.setTemperature);
  const topP = useSettingsStore((state) => state.topP);
  const setTopP = useSettingsStore((state) => state.setTopP);
  const maxTokens = useSettingsStore((state) => state.maxTokens);
  const setMaxTokens = useSettingsStore((state) => state.setMaxTokens);
  const budget = useSettingsStore((state) => state.budget);
  const setBudget = useSettingsStore((state) => state.setBudget);

  const [systemPrompt, setLocalPrompt] = useState(conversation?.systemPrompt ?? '');
  const [maxTokensDraft, setMaxTokensDraft] = useState(maxTokens === null ? '' : String(maxTokens));
  const [budgetDraft, setBudgetDraft] = useState(budget === null ? '' : String(budget));

  useEffect(() => {
    setLocalPrompt(conversation?.systemPrompt ?? '');
  }, [conversation?.id, conversation?.systemPrompt]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line p-3">
        <div>
          <h2 className="text-sm font-semibold">Settings</h2>
          <p className="mt-0.5 text-[11px] text-muted">Session only. Nothing is saved to disk.</p>
        </div>
        <button type="button" className="btn btn-ghost p-1.5" onClick={onClose} aria-label="Close settings">
          <XIcon width={16} height={16} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 text-sm">
        <section>
          <h3 className="label">Appearance</h3>
          <div className="flex gap-1 rounded-lg border border-line p-1">
            <button
              type="button"
              className={`btn flex-1 ${theme === 'light' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTheme('light')}
              aria-pressed={theme === 'light'}
            >
              <SunIcon width={15} height={15} /> Light
            </button>
            <button
              type="button"
              className={`btn flex-1 ${theme === 'dark' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTheme('dark')}
              aria-pressed={theme === 'dark'}
            >
              <MoonIcon width={15} height={15} /> Dark
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h3 className="label">Model parameters</h3>
            <p className="text-[11px] text-muted">
              Sent with each request that supports them. Models ignore values they do not support.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="temperature">Temperature</label>
              <span className="tabular-nums text-muted">{temperature.toFixed(2)}</span>
            </div>
            <input
              id="temperature"
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
              className="w-full accent-[var(--brand)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="topp">Top P</label>
              <span className="tabular-nums text-muted">{topP.toFixed(2)}</span>
            </div>
            <input
              id="topp"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={topP}
              onChange={(event) => setTopP(Number(event.target.value))}
              className="w-full accent-[var(--brand)]"
            />
          </div>

          <div>
            <label htmlFor="maxtokens" className="text-xs">
              Max completion tokens
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="maxtokens"
                className="input py-1"
                inputMode="numeric"
                placeholder="Model default"
                value={maxTokensDraft}
                onChange={(event) => setMaxTokensDraft(event.target.value)}
              />
              <button
                type="button"
                className="btn btn-outline shrink-0 px-2 py-1 text-xs"
                onClick={() => {
                  const value = maxTokensDraft.trim() === '' ? null : Math.floor(Number(maxTokensDraft));
                  setMaxTokens(value !== null && Number.isFinite(value) && value > 0 ? value : null);
                }}
              >
                Save
              </button>
            </div>
          </div>
        </section>

        <section>
          <h3 className="label">System prompt</h3>
          <p className="mb-1 text-[11px] text-muted">
            Applies to this conversation only ({conversation?.title ?? 'no chat'}).
          </p>
          <textarea
            className="input min-h-24 resize-y font-mono text-xs"
            value={systemPrompt}
            placeholder="You are a concise, accurate assistant…"
            onChange={(event) => setLocalPrompt(event.target.value)}
            onBlur={() => {
              if (conversation) setSystemPrompt(conversation.id, systemPrompt);
            }}
            aria-label="System prompt for this conversation"
          />
          <button
            type="button"
            className="btn btn-outline mt-1 w-full py-1 text-xs"
            disabled={!conversation}
            onClick={() => {
              if (conversation) {
                setSystemPrompt(conversation.id, systemPrompt);
                onClose();
              }
            }}
          >
            Save system prompt
          </button>
        </section>

        <section>
          <h3 className="label">Session budget</h3>
          <div className="flex gap-2">
            <input
              className="input py-1"
              inputMode="decimal"
              placeholder="No budget"
              value={budgetDraft}
              onChange={(event) => setBudgetDraft(event.target.value)}
              aria-label="Session budget in USD"
            />
            <button
              type="button"
              className="btn btn-outline shrink-0 px-2 py-1 text-xs"
              onClick={() => {
                const value = budgetDraft.trim() === '' ? null : Number(budgetDraft);
                setBudget(value !== null && Number.isFinite(value) && value > 0 ? value : null);
              }}
            >
              Save
            </button>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            Sending is blocked when the session cost reaches the budget.
          </p>
        </section>

        <section>
          <h3 className="label">Keyboard</h3>
          <dl className="space-y-1 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Send message</dt>
              <dd className="font-mono">Enter</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">New line</dt>
              <dd className="font-mono">Shift + Enter</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Model picker</dt>
              <dd className="font-mono">Ctrl/⌘ + K</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Close panel</dt>
              <dd className="font-mono">Esc</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-line bg-raised p-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold">
            <LockIcon width={14} height={14} /> Key &amp; privacy
          </h3>
          <p className="mt-1 text-[11px] text-muted">
            Your key is held in this tab&apos;s session and sent only to openrouter.ai. Disconnect
            removes the key and every chat, setting and cost record in this tab.
          </p>
          <button type="button" className="btn btn-danger mt-2 w-full" onClick={onDisconnect}>
            Disconnect / clear key
          </button>
        </section>

        <p className="pb-2 text-[11px] text-muted">
          OpenRouter Chat · no backend · requests go straight from your browser to OpenRouter.
        </p>
      </div>
    </div>
  );
}
