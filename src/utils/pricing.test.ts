import { describe, expect, it } from 'vitest';
import { formatPerMillion, formatUSD, isFreeModel, perMillion } from './pricing';

describe('perMillion', () => {
  it('converts a per-token string price to per 1M tokens', () => {
    expect(perMillion('0.000003')).toBeCloseTo(3);
    expect(perMillion('0.000015')).toBeCloseTo(15);
  });

  it('handles scientific notation and numbers', () => {
    expect(perMillion('1.5e-7')).toBeCloseTo(0.15);
    expect(perMillion(0.0000012)).toBeCloseTo(1.2);
  });

  it('treats free and missing prices correctly', () => {
    expect(perMillion('0')).toBe(0);
    expect(perMillion('')).toBeNull();
    expect(perMillion(null)).toBeNull();
    expect(perMillion(undefined)).toBeNull();
    expect(perMillion('not-a-number')).toBeNull();
  });
});

describe('isFreeModel', () => {
  it('flags :free variants', () => {
    expect(
      isFreeModel({ id: 'meta/llama:free', pricing: { prompt: '0.0000001', completion: '0' } }),
    ).toBe(true);
  });

  it('flags models priced at zero per token', () => {
    expect(isFreeModel({ id: 'x/y', pricing: { prompt: '0', completion: '0' } })).toBe(true);
  });

  it('does not flag paid models', () => {
    expect(isFreeModel({ id: 'x/y', pricing: { prompt: '0.000001', completion: '0' } })).toBe(false);
  });
});

describe('formatUSD', () => {
  it('uses more precision for tiny amounts', () => {
    expect(formatUSD(1.2345)).toBe('$1.23');
    expect(formatUSD(0.0123)).toBe('$0.0123');
    expect(formatUSD(0.000123)).toBe('$0.000123');
    expect(formatUSD(0.0087)).toBe('$0.0087');
    expect(formatUSD(0.5)).toBe('$0.50');
    expect(formatUSD(0)).toBe('$0.00');
  });

  it('shows a floor for values below one micro-dollar', () => {
    expect(formatUSD(0.0000001)).toBe('<$0.000001');
  });

  it('handles missing values', () => {
    expect(formatUSD(null)).toBe('—');
    expect(formatUSD(undefined)).toBe('—');
    expect(formatUSD(Number.NaN)).toBe('—');
  });
});

describe('formatPerMillion', () => {
  it('renders a per-1M label', () => {
    expect(formatPerMillion('0.000003')).toBe('$3.00 / 1M');
    expect(formatPerMillion('0')).toBe('Free');
    expect(formatPerMillion(undefined)).toBe('—');
    expect(formatPerMillion('0.0000005')).toBe('$0.50 / 1M');
    expect(formatPerMillion('0.000000005')).toBe('$0.0050 / 1M');
  });
});
