import { useEffect, useMemo, useState } from 'react';
import { collectUsageRecords, useChatStore } from '../store/chatStore';
import { useUsageStore } from '../store/usageStore';
import { useSettingsStore } from '../store/settingsStore';
import { groupByModel, sumUsage, type ModelUsage } from '../utils/cost';
import { formatTokens } from '../utils/format';
import { formatUSD } from '../utils/pricing';
import {
  AlertIcon,
  ChartIcon,
  InfoIcon,
  RefreshIcon,
  XIcon,
} from './Icons';

interface UsageDashboardProps {
  onClose: () => void;
}

function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="mt-2 h-2 overflow-hidden rounded-full bg-raised"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(100, Math.max(0, value)))}
      aria-label={label}
    >
      <div
        className={`h-full rounded-full ${value > 90 ? 'bg-danger' : value > 70 ? 'bg-warn' : 'bg-brand'}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

function CostChart({ items }: { items: ModelUsage[] }) {
  const shown = items.slice(0, 8);
  const usesTokens = shown.every((item) => item.cost === 0);
  const values = shown.map((item) => (usesTokens ? item.totalTokens : item.cost));
  const max = Math.max(...values, 0.000001);
  const rowHeight = 26;
  const width = 360;
  const height = Math.max(rowHeight, shown.length * rowHeight + 4);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      role="img"
      aria-label={usesTokens ? 'Tokens per model' : 'Cost per model'}
    >
      {shown.map((item, index) => {
        const value = values[index];
        const barWidth = Math.max(2, (value / max) * (width - 170));
        const label = usesTokens ? formatTokens(item.totalTokens) : formatUSD(item.cost);
        const name = item.model.replace(/^[^/]+\//, '');
        return (
          <g key={item.model}>
            <title>{`${item.model}: ${label}`}</title>
            <text x={0} y={index * rowHeight + 15} fontSize={10} fill="var(--muted)">
              {name.length > 18 ? `${name.slice(0, 17)}…` : name}
            </text>
            <rect
              x={118}
              y={index * rowHeight + 5}
              width={barWidth}
              height={13}
              rx={3}
              fill="var(--brand)"
              opacity={0.85}
            />
            <text x={124 + barWidth} y={index * rowHeight + 15} fontSize={9} fill="var(--muted)">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function UsageDashboard({ onClose }: UsageDashboardProps) {
  const conversations = useChatStore((state) => state.conversations);
  const selectConversation = useChatStore((state) => state.selectConversation);
  const keyInfo = useUsageStore((state) => state.keyInfo);
  const keyError = useUsageStore((state) => state.keyError);
  const credits = useUsageStore((state) => state.credits);
  const creditsUnavailable = useUsageStore((state) => state.creditsUnavailable);
  const creditsError = useUsageStore((state) => state.creditsError);
  const loading = useUsageStore((state) => state.loading);
  const lastUpdated = useUsageStore((state) => state.lastUpdated);
  const refresh = useUsageStore((state) => state.refresh);
  const budget = useSettingsStore((state) => state.budget);
  const setBudget = useSettingsStore((state) => state.setBudget);
  const [budgetDraft, setBudgetDraft] = useState(budget === null ? '' : String(budget));

  const records = useMemo(() => collectUsageRecords(conversations), [conversations]);
  const totals = useMemo(() => sumUsage(records), [records]);
  const perModel = useMemo(() => groupByModel(records), [records]);
  const perChat = useMemo(
    () =>
      conversations
        .map((conversation) => ({
          id: conversation.id,
          title: conversation.title,
          totals: sumUsage(collectUsageRecords([conversation])),
        }))
        .filter((item) => item.totals.requests > 0)
        .sort((a, b) => b.totals.cost - a.totals.cost || a.title.localeCompare(b.title)),
    [conversations],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const usage = keyInfo?.usage ?? 0;
  const limit = keyInfo?.limit ?? null;
  const remaining = keyInfo?.limit_remaining ?? (limit !== null ? Math.max(0, limit - usage) : null);
  const limitPercent = limit && limit > 0 ? (usage / limit) * 100 : null;
  const creditsRemaining = credits ? credits.total_credits - credits.total_usage : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-line p-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ChartIcon width={16} height={16} /> Usage &amp; Credits
          </h2>
          <p className="mt-0.5 text-[11px] text-muted">
            {lastUpdated ? `Updated ${new Date(lastUpdated).toLocaleTimeString()}` : 'Not loaded yet'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn btn-ghost p-1.5"
            onClick={() => void refresh()}
            aria-label="Refresh usage"
            disabled={loading}
          >
            <RefreshIcon width={16} height={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button type="button" className="btn btn-ghost p-1.5" onClick={onClose} aria-label="Close usage panel">
            <XIcon width={16} height={16} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {keyError ? (
          <div role="alert" className="rounded-lg border border-danger/40 p-2.5 text-xs">
            <p className="flex items-center gap-1 font-semibold">
              <AlertIcon width={13} height={13} /> Key data unavailable
            </p>
            <p className="mt-0.5 text-muted">{keyError}</p>
          </div>
        ) : null}

        <section className="card p-3" aria-label="Key limits">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">This key</h3>
            {keyInfo?.is_free_tier ? <span className="badge">free tier</span> : null}
          </div>

          {!keyInfo && loading ? (
            <div className="mt-2 space-y-2">
              <div className="h-3 w-1/2 animate-pulse rounded bg-raised" />
              <div className="h-2 w-full animate-pulse rounded bg-raised" />
            </div>
          ) : keyInfo ? (
            <>
              <p className="mt-1 truncate text-sm font-semibold" title={keyInfo.label ?? 'Unnamed key'}>
                {keyInfo.label?.trim() || 'Unnamed key'}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-muted">Used</p>
                  <p className="tabular-nums">{formatUSD(usage)}</p>
                </div>
                <div>
                  <p className="text-muted">Remaining</p>
                  <p className="tabular-nums">{remaining === null ? 'No limit' : formatUSD(remaining)}</p>
                </div>
              </div>
              {limitPercent !== null ? (
                <>
                  <Progress value={limitPercent} label="Key spending limit used" />
                  <p className="mt-1 text-[11px] text-muted tabular-nums">
                    {formatUSD(usage)} of {formatUSD(limit ?? 0)} limit
                    {keyInfo.limit_reset ? ` · resets ${keyInfo.limit_reset}` : ''}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[11px] text-muted">
                  This key has no spending limit. Set one on OpenRouter to cap spend.
                </p>
              )}
            </>
          ) : (
            <p className="mt-1 text-xs text-muted">
              Press refresh to load the key limit and usage.
            </p>
          )}
        </section>

        <section className="card p-3" aria-label="Account credits">
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Account credits</h3>
          {credits ? (
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div>
                <p className="text-muted">Purchased</p>
                <p className="tabular-nums">{formatUSD(credits.total_credits)}</p>
              </div>
              <div>
                <p className="text-muted">Used</p>
                <p className="tabular-nums">{formatUSD(credits.total_usage)}</p>
              </div>
              <div className="col-span-2">
                <p className="text-muted">Remaining</p>
                <p className="font-semibold tabular-nums">
                  {creditsRemaining === null ? '—' : formatUSD(creditsRemaining)}
                </p>
              </div>
              {credits.total_credits > 0 ? (
                <div className="col-span-2">
                  <Progress
                    value={(credits.total_usage / credits.total_credits) * 100}
                    label="Credits used"
                  />
                </div>
              ) : null}
            </div>
          ) : (
            <p className="mt-1 flex items-start gap-1.5 text-[11px] text-muted">
              <InfoIcon width={13} height={13} className="mt-0.5 shrink-0" />
              {creditsUnavailable
                ? (creditsError ??
                  'Credit totals need a management key. The rest of this dashboard still works.')
                : 'Credit totals load with the key data.'}
            </p>
          )}
        </section>

        <section className="card p-3" aria-label="This session">
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">This session</h3>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatUSD(totals.cost)}</p>
          <div className="mt-1 grid grid-cols-3 gap-2 text-xs">
            <div>
              <p className="text-muted">Requests</p>
              <p className="tabular-nums">{totals.requests}</p>
            </div>
            <div>
              <p className="text-muted">Input</p>
              <p className="tabular-nums">{formatTokens(totals.promptTokens)}</p>
            </div>
            <div>
              <p className="text-muted">Output</p>
              <p className="tabular-nums">{formatTokens(totals.completionTokens)}</p>
            </div>
          </div>

          <div className="mt-3 border-t border-line pt-2">
            <label htmlFor="budget" className="text-[11px] font-semibold text-muted">
              Session budget (USD)
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="budget"
                className="input py-1"
                inputMode="decimal"
                placeholder="No budget"
                value={budgetDraft}
                onChange={(event) => setBudgetDraft(event.target.value)}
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
            {budget !== null && budget > 0 ? (
              <>
                <Progress value={(totals.cost / budget) * 100} label="Session budget used" />
                <p className="mt-1 text-[11px] text-muted tabular-nums">
                  {formatUSD(totals.cost)} of {formatUSD(budget)} used
                </p>
              </>
            ) : null}
          </div>
        </section>

        <section className="card p-3" aria-label="Cost per chat">
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Cost per chat</h3>
          {perChat.length === 0 ? (
            <p className="mt-2 text-[11px] text-muted">
              No usage yet. Each chat appears here with its own cost after the first answer.
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <caption className="sr-only">Requests, tokens and cost per chat</caption>
                <thead className="text-muted">
                  <tr>
                    <th scope="col" className="py-1 pr-2 font-medium">Chat</th>
                    <th scope="col" className="py-1 pr-2 text-right font-medium">Req</th>
                    <th scope="col" className="py-1 pr-2 text-right font-medium">Tokens</th>
                    <th scope="col" className="py-1 text-right font-medium">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {perChat.map((item) => (
                    <tr key={item.id} className="border-t border-line">
                      <td className="max-w-[9rem] truncate py-1 pr-2">
                        <button
                          type="button"
                          className="truncate text-left hover:text-brand hover:underline"
                          onClick={() => {
                            selectConversation(item.id);
                            onClose();
                          }}
                          title={`Open ${item.title}`}
                        >
                          {item.title}
                        </button>
                      </td>
                      <td className="py-1 pr-2 text-right tabular-nums">{item.totals.requests}</td>
                      <td className="py-1 pr-2 text-right tabular-nums">
                        {formatTokens(item.totals.totalTokens)}
                      </td>
                      <td className="py-1 text-right tabular-nums">
                        {formatUSD(item.totals.cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-line font-semibold">
                    <td className="py-1 pr-2">All chats</td>
                    <td className="py-1 pr-2 text-right tabular-nums">{totals.requests}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">
                      {formatTokens(totals.totalTokens)}
                    </td>
                    <td className="py-1 text-right tabular-nums">{formatUSD(totals.cost)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <section className="card p-3" aria-label="Cost per model">
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Cost per model</h3>
          {perModel.length === 0 ? (
            <p className="mt-2 text-[11px] text-muted">
              No usage yet. Costs appear after your first answer, per model.
            </p>
          ) : (
            <>
              <div className="mt-2">
                <CostChart items={perModel} />
              </div>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <caption className="sr-only">Requests, tokens and cost per model</caption>
                  <thead className="text-muted">
                    <tr>
                      <th scope="col" className="py-1 pr-2 font-medium">Model</th>
                      <th scope="col" className="py-1 pr-2 text-right font-medium">Req</th>
                      <th scope="col" className="py-1 pr-2 text-right font-medium">In</th>
                      <th scope="col" className="py-1 pr-2 text-right font-medium">Out</th>
                      <th scope="col" className="py-1 text-right font-medium">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perModel.map((item) => (
                      <tr key={item.model} className="border-t border-line">
                        <td className="max-w-[9rem] truncate py-1 pr-2 font-mono" title={item.model}>
                          {item.model}
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">{item.requests}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">
                          {formatTokens(item.promptTokens)}
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">
                          {formatTokens(item.completionTokens)}
                        </td>
                        <td className="py-1 text-right tabular-nums">{formatUSD(item.cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <p className="px-1 pb-2 text-[11px] text-muted">
          Costs come from OpenRouter&apos;s usage data. When the stream has no cost, the app asks
          /api/v1/generation for it. Stats can take a second to settle.
        </p>
      </div>
    </div>
  );
}
