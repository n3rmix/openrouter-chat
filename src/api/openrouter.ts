import type {
  ChatCompletionChunk,
  ChatCompletionMessage,
  CreditsInfo,
  GenerationInfo,
  Model,
  ModelsResponse,
  OpenRouterErrorBody,
  OpenRouterKeyInfo,
  SourceLink,
  ToolCallRecord,
  Usage,
} from './types';
import { SSEParser, type SSEEvent } from '../utils/sse';
import { annotationSources, mergeToolCalls, reasoningText } from '../utils/streamParts';

export const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';
const APP_TITLE = 'OpenRouter Chat';

export class OpenRouterError extends Error {
  readonly status: number | null;
  readonly code?: string | number;
  readonly retryAfterMs?: number;
  readonly details?: unknown;

  constructor(
    message: string,
    options: {
      status?: number | null;
      code?: string | number;
      retryAfterMs?: number;
      details?: unknown;
    } = {},
  ) {
    super(message);
    this.name = 'OpenRouterError';
    this.status = options.status ?? null;
    this.code = options.code;
    this.retryAfterMs = options.retryAfterMs;
    this.details = options.details;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

function authHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    'X-Title': APP_TITLE,
  };
  if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
    headers['HTTP-Referer'] = window.location.origin;
  }
  return headers;
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return undefined;
}

async function buildError(response: Response): Promise<OpenRouterError> {
  const text = await response.text().catch(() => '');
  let payload: OpenRouterErrorBody | undefined;
  try {
    payload = text ? (JSON.parse(text) as OpenRouterErrorBody) : undefined;
  } catch {
    payload = undefined;
  }
  const message =
    payload?.error?.message?.trim() ||
    text.trim().slice(0, 300) ||
    `Request failed with status ${response.status}`;
  return new OpenRouterError(message, {
    status: response.status,
    code: payload?.error?.code ?? payload?.error?.type,
    retryAfterMs: parseRetryAfter(response.headers.get('retry-after')),
    details: payload,
  });
}

async function apiFetch<T>(path: string, key: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${OPENROUTER_BASE}${path}`, {
      ...init,
      headers: { ...authHeaders(key), ...(init.headers ?? {}) },
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new OpenRouterError(
      'Could not reach OpenRouter. Check your internet connection and try again.',
      { code: 'network' },
    );
  }
  if (!response.ok) throw await buildError(response);
  try {
    return (await response.json()) as T;
  } catch {
    throw new OpenRouterError('OpenRouter returned an unexpected response.', {
      status: response.status,
      code: 'invalid_json',
    });
  }
}

/** GET /key — validates the key and returns its limits. */
export async function getKey(key: string, signal?: AbortSignal): Promise<OpenRouterKeyInfo> {
  const data = await apiFetch<{ data: OpenRouterKeyInfo }>('/key', key, { signal });
  return data.data;
}

/** GET /credits — needs an account/management key; 403 for ordinary keys. */
export async function getCredits(key: string, signal?: AbortSignal): Promise<CreditsInfo> {
  const data = await apiFetch<{ data: CreditsInfo }>('/credits', key, { signal });
  return data.data;
}

export interface ModelsResult {
  models: Model[];
  source: 'user' | 'public';
}

/** GET /models/user, falling back to the public GET /models catalogue. */
export async function getModels(key: string, signal?: AbortSignal): Promise<ModelsResult> {
  try {
    const user = await apiFetch<ModelsResponse>('/models/user', key, { signal });
    if (Array.isArray(user.data) && user.data.length > 0) {
      return { models: user.data, source: 'user' };
    }
  } catch (error) {
    if (isAbortError(error)) throw error;
  }
  const all = await apiFetch<ModelsResponse>('/models', key, { signal });
  return { models: all.data ?? [], source: 'public' };
}

/** GET /generation?id=... — authoritative cost. Stats can lag behind the request. */
export async function getGeneration(
  key: string,
  id: string,
  options: { attempts?: number; delayMs?: number; signal?: AbortSignal } = {},
): Promise<GenerationInfo | null> {
  const attempts = options.attempts ?? 4;
  const delayMs = options.delayMs ?? 700;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      const data = await apiFetch<{ data: GenerationInfo }>(
        `/generation?id=${encodeURIComponent(id)}`,
        key,
        { signal: options.signal },
      );
      const info = data.data;
      if (info && (typeof info.total_cost === 'number' || info.total_cost === null)) {
        return info;
      }
      return info ?? null;
    } catch (error) {
      if (isAbortError(error)) throw error;
      const status = error instanceof OpenRouterError ? error.status : null;
      const retryable = status === 404 || status === 429 || status === null || (status ?? 0) >= 500;
      if (!retryable || attempt === attempts - 1) return null;
      await sleep(delayMs * (attempt + 1), options.signal);
    }
  }
  return null;
}

export interface StreamChatOptions {
  key: string;
  model: string;
  messages: ChatCompletionMessage[];
  temperature?: number | null;
  topP?: number | null;
  maxTokens?: number | null;
  signal?: AbortSignal;
  /** Ask OpenRouter for reasoning tokens when the model supports them. */
  reasoning?: boolean;
  onDelta: (delta: string) => void;
  onReasoning?: (delta: string) => void;
  onToolCalls?: (calls: ToolCallRecord[]) => void;
  onSources?: (sources: SourceLink[]) => void;
  onUsage?: (usage: Usage) => void;
  onRouting?: (info: { generationId?: string; model?: string }) => void;
}

export interface StreamChatResult {
  content: string;
  reasoning: string;
  toolCalls: ToolCallRecord[];
  sources: SourceLink[];
  usage: Usage | null;
  generationId?: string;
  model?: string;
}

interface PartialError extends OpenRouterError {
  partialContent?: boolean;
}

function normalizeUsage(raw: Usage): Usage {
  return {
    ...raw,
    prompt_tokens: Number(raw.prompt_tokens ?? 0),
    completion_tokens: Number(raw.completion_tokens ?? 0),
    total_tokens: Number(raw.total_tokens ?? 0),
    cost: typeof raw.cost === 'number' && Number.isFinite(raw.cost) ? raw.cost : undefined,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function streamOnce(options: StreamChatOptions): Promise<StreamChatResult> {
  const { key, model, messages, signal } = options;
  let response: Response;
  try {
    response = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
      method: 'POST',
      signal,
      headers: authHeaders(key),
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        // Deprecated by OpenRouter but harmless; usage is always returned now.
        usage: { include: true },
        ...(options.reasoning ? { reasoning: { enabled: true } } : {}),
        ...(options.temperature !== null && options.temperature !== undefined
          ? { temperature: options.temperature }
          : {}),
        ...(options.topP !== null && options.topP !== undefined ? { top_p: options.topP } : {}),
        ...(options.maxTokens !== null && options.maxTokens !== undefined && options.maxTokens > 0
          ? { max_tokens: options.maxTokens }
          : {}),
      }),
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    const wrapped = new OpenRouterError(
      'Could not reach OpenRouter. Check your internet connection and try again.',
      { code: 'network' },
    ) as PartialError;
    throw wrapped;
  }

  if (!response.ok) throw await buildError(response);
  if (!response.body) {
    throw new OpenRouterError('OpenRouter sent an empty response body.', {
      status: response.status,
      code: 'empty_body',
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parser = new SSEParser();
  let content = '';
  let reasoning = '';
  let toolCalls: ToolCallRecord[] = [];
  let sources: SourceLink[] = [];
  let usage: Usage | null = null;
  let generationId: string | undefined;
  let responseModel: string | undefined;
  let streamError: PartialError | null = null;
  let routingSent = false;

  const handle = (event: SSEEvent): void => {
    const data = event.data;
    if (!data || data === '[DONE]') return;
    let chunk: ChatCompletionChunk;
    try {
      chunk = JSON.parse(data) as ChatCompletionChunk;
    } catch {
      return; // ignore malformed keep-alive frames
    }
    if (chunk.error) {
      streamError = new OpenRouterError(chunk.error.message || 'The model stream failed.', {
        status: 502,
        code: chunk.error.code,
        details: chunk.error,
      }) as PartialError;
      return;
    }
    if (chunk.id) generationId = chunk.id;
    if (chunk.model) responseModel = chunk.model;
    if (!routingSent && (generationId || responseModel)) {
      routingSent = true;
      options.onRouting?.({ generationId, model: responseModel });
    }
    const delta = chunk.choices?.[0]?.delta;
    if (delta) {
      const reasoningDelta = reasoningText(delta);
      if (reasoningDelta) {
        reasoning += reasoningDelta;
        options.onReasoning?.(reasoningDelta);
      }
      if (delta.tool_calls && delta.tool_calls.length > 0) {
        toolCalls = mergeToolCalls(toolCalls, delta.tool_calls);
        options.onToolCalls?.(toolCalls);
      }
      const nextSources = annotationSources(sources, delta.annotations);
      if (nextSources !== sources && nextSources.length !== sources.length) {
        sources = nextSources;
        options.onSources?.(sources);
      }
      const text = delta.content;
      if (typeof text === 'string' && text.length > 0) {
        content += text;
        options.onDelta(text);
      }
    }
    if (chunk.usage) {
      usage = normalizeUsage(chunk.usage);
      options.onUsage?.(usage);
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        for (const event of parser.feed(decoder.decode(value, { stream: true }))) {
          handle(event);
        }
      }
      if (streamError) break;
    }
    if (!streamError) {
      const tail = decoder.decode();
      if (tail) for (const event of parser.feed(tail)) handle(event);
      for (const event of parser.flush()) handle(event);
    }
  } finally {
    if (streamError) {
      reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
  }

  if (streamError) {
    const error = streamError as PartialError;
    error.partialContent = content.length > 0;
    throw error;
  }

  return {
    content,
    reasoning,
    toolCalls,
    sources,
    usage,
    generationId,
    model: responseModel,
  };
}

/**
 * Streaming chat completion with retry/backoff for 429 and 5xx responses.
 * Retries only happen before any token reached the caller.
 */
export async function streamChat(options: StreamChatOptions): Promise<StreamChatResult> {
  const maxAttempts = 3;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await streamOnce(options);
    } catch (error) {
      if (isAbortError(error) || options.signal?.aborted) throw error;
      const orError = error instanceof OpenRouterError ? (error as PartialError) : null;
      const retryable =
        orError !== null &&
        !orError.partialContent &&
        (orError.status === 429 ||
          orError.code === 'network' ||
          (orError.status !== null && orError.status >= 500));
      if (!retryable || attempt >= maxAttempts - 1) throw error;
      const wait = orError?.retryAfterMs ?? Math.min(8000, 600 * 2 ** attempt);
      await sleep(wait, options.signal);
    }
  }
}
