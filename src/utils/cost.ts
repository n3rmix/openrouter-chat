import type { Usage } from '../api/types';

export interface UsageTotals {
  requests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number;
}

export interface UsageRecord {
  model: string;
  usage?: Usage | null;
  cost?: number | null;
}

export interface ModelUsage extends UsageTotals {
  model: string;
}

export function emptyTotals(): UsageTotals {
  return { requests: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, cost: 0 };
}

/** Prefer the explicitly stored cost, fall back to the usage cost. */
export function recordCost(record: UsageRecord): number {
  if (typeof record.cost === 'number' && Number.isFinite(record.cost)) return record.cost;
  const usageCost = record.usage?.cost;
  if (typeof usageCost === 'number' && Number.isFinite(usageCost)) return usageCost;
  return 0;
}

function addInto(target: UsageTotals, record: UsageRecord): UsageTotals {
  const u = record.usage;
  return {
    requests: target.requests + 1,
    promptTokens: target.promptTokens + (u?.prompt_tokens ?? 0),
    completionTokens: target.completionTokens + (u?.completion_tokens ?? 0),
    totalTokens: target.totalTokens + (u?.total_tokens ?? 0),
    cost: target.cost + recordCost(record),
  };
}

export function sumUsage(records: UsageRecord[]): UsageTotals {
  return records.reduce<UsageTotals>((acc, record) => addInto(acc, record), emptyTotals());
}

/** Group usage per model, sorted by cost (desc) then name. */
export function groupByModel(records: UsageRecord[]): ModelUsage[] {
  const groups = new Map<string, ModelUsage>();
  for (const record of records) {
    const key = record.model || 'unknown';
    const current = groups.get(key) ?? { model: key, ...emptyTotals() };
    groups.set(key, { model: key, ...addInto(current, record) });
  }
  return [...groups.values()].sort((a, b) => b.cost - a.cost || a.model.localeCompare(b.model));
}
