const CHARS_PER_TOKEN = 4;

/** Cheap heuristic used only for the context meter; real counts come from the API. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function estimateMessagesTokens(messages: Array<{ content: string }>): number {
  // 4 tokens per message accounts for role/format overhead.
  return messages.reduce((sum, message) => sum + estimateTokens(message.content) + 4, 0);
}

export interface ContextStatus {
  tokens: number;
  limit: number;
  ratio: number;
  over: boolean;
  nearLimit: boolean;
}

export function contextStatus(tokens: number, limit: number | null | undefined): ContextStatus {
  if (!limit || limit <= 0) {
    return { tokens, limit: 0, ratio: 0, over: false, nearLimit: false };
  }
  const ratio = tokens / limit;
  return { tokens, limit, ratio, over: ratio > 1, nearLimit: ratio > 0.8 };
}

export interface FitResult<T> {
  messages: T[];
  dropped: number;
}

/**
 * Keep the newest messages that fit the budget. System messages are always kept.
 */
export function fitMessages<T extends { role: string; content: string }>(
  messages: T[],
  maxTokens: number,
): FitResult<T> {
  if (maxTokens <= 0) return { messages, dropped: 0 };
  const system = messages.filter((m) => m.role === 'system');
  const rest = messages.filter((m) => m.role !== 'system');
  const systemCost = estimateMessagesTokens(system);
  const kept: T[] = [];
  let used = systemCost;
  for (let i = rest.length - 1; i >= 0; i -= 1) {
    const cost = estimateTokens(rest[i].content) + 4;
    if (used + cost > maxTokens && kept.length > 0) break;
    used += cost;
    kept.unshift(rest[i]);
  }
  return { messages: [...system, ...kept], dropped: rest.length - kept.length };
}
