import type { Model, ModelPricing } from '../api/types';

/** Convert an OpenRouter per-token price (USD string) to USD per 1M tokens. */
export function perMillion(perToken: string | number | null | undefined): number | null {
  if (perToken === null || perToken === undefined || perToken === '') return null;
  const value = typeof perToken === 'number' ? perToken : Number(perToken);
  if (!Number.isFinite(value)) return null;
  return value * 1_000_000;
}

export function modelPromptPerMillion(pricing: ModelPricing | undefined): number | null {
  return perMillion(pricing?.prompt);
}

export function modelCompletionPerMillion(pricing: ModelPricing | undefined): number | null {
  return perMillion(pricing?.completion);
}

/** A model is free when it is a `:free` variant or has zero prompt and completion price. */
export function isFreeModel(model: Pick<Model, 'id' | 'pricing'>): boolean {
  if (model.id.endsWith(':free')) return true;
  const prompt = modelPromptPerMillion(model.pricing);
  const completion = modelCompletionPerMillion(model.pricing);
  return prompt === 0 && completion === 0;
}

/** Format USD with extra precision for very small amounts. */
export function formatUSD(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  if (amount === 0) return '$0.00';
  const abs = Math.abs(amount);
  if (abs < 0.000001) return amount > 0 ? '<$0.000001' : '>-$0.000001';
  const digits = abs >= 1 ? 2 : 6;
  let text = abs.toFixed(digits);
  if (abs < 1) {
    text = text.replace(/0+$/, '');
    const [whole, fraction = ''] = text.split('.');
    text = `${whole}.${fraction.padEnd(2, '0')}`;
  }
  return `${amount < 0 ? '-' : ''}$${text}`;
}

/** Short label for a per-1M price, e.g. "$3.00 / 1M". */
export function formatPerMillion(perToken: string | number | null | undefined): string {
  const value = perMillion(perToken);
  if (value === null) return '—';
  if (value === 0) return 'Free';
  if (value < 0.01) return `$${value.toFixed(4)} / 1M`;
  return `$${value.toFixed(2)} / 1M`;
}
