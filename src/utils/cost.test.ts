import { describe, expect, it } from 'vitest';
import { groupByModel, recordCost, sumUsage, type UsageRecord } from './cost';

function record(overrides: Partial<UsageRecord> = {}): UsageRecord {
  return {
    model: 'openai/gpt-mini',
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150, cost: 0.001 },
    cost: null,
    ...overrides,
  };
}

describe('recordCost', () => {
  it('prefers the stored cost over the usage cost', () => {
    expect(recordCost({ model: 'm', cost: 0.002, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2, cost: 0.5 } })).toBe(0.002);
  });

  it('falls back to the usage cost', () => {
    expect(recordCost(record())).toBe(0.001);
  });

  it('returns zero when no cost is known', () => {
    expect(recordCost({ model: 'm', usage: null, cost: null })).toBe(0);
  });
});

describe('sumUsage', () => {
  it('adds tokens, cost and request count', () => {
    const totals = sumUsage([
      record(),
      record({
        cost: 0.004,
        usage: { prompt_tokens: 200, completion_tokens: 100, total_tokens: 300 },
      }),
    ]);
    expect(totals.requests).toBe(2);
    expect(totals.promptTokens).toBe(300);
    expect(totals.completionTokens).toBe(150);
    expect(totals.totalTokens).toBe(450);
    expect(totals.cost).toBeCloseTo(0.005);
  });

  it('counts requests without usage data', () => {
    const totals = sumUsage([{ model: 'm' }]);
    expect(totals.requests).toBe(1);
    expect(totals.cost).toBe(0);
  });

  it('returns zero totals for an empty list', () => {
    expect(sumUsage([])).toEqual({
      requests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cost: 0,
    });
  });
});

describe('groupByModel', () => {
  it('groups per model and sorts by cost', () => {
    const rows = groupByModel([
      record({ model: 'a/model', cost: 0.001 }),
      record({ model: 'b/model', cost: 0.01 }),
      record({
        model: 'a/model',
        cost: 0.002,
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      }),
    ]);
    expect(rows.map((row) => row.model)).toEqual(['b/model', 'a/model']);
    const a = rows.find((row) => row.model === 'a/model');
    expect(a?.requests).toBe(2);
    expect(a?.cost).toBeCloseTo(0.003);
    expect(a?.promptTokens).toBe(110);
    expect(a?.totalTokens).toBe(165);
  });

  it('uses "unknown" for records without a model', () => {
    const rows = groupByModel([{ model: '', cost: 0.5 }]);
    expect(rows[0].model).toBe('unknown');
  });
});
