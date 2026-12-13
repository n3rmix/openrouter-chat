/** OpenRouter API types. Shapes follow https://openrouter.ai/docs (Dec 2026). */

export interface OpenRouterKeyInfo {
  label: string | null;
  usage: number;
  limit: number | null;
  limit_remaining: number | null;
  is_free_tier: boolean;
  /** Present on the current API. */
  limit_reset?: string | null;
  usage_daily?: number;
  usage_weekly?: number;
  usage_monthly?: number;
  rate_limit?: { requests?: number; interval?: string } | null;
}

export interface CreditsInfo {
  total_credits: number;
  total_usage: number;
}

export interface ModelArchitecture {
  modality?: string;
  input_modalities?: string[];
  output_modalities?: string[];
  tokenizer?: string;
  instruct_type?: string | null;
}

/** USD per single token. */
export interface ModelPricing {
  prompt: string;
  completion: string;
  request?: string;
  image?: string;
  web_search?: string;
  internal_reasoning?: string;
  input_cache_read?: string;
  input_cache_write?: string;
  overrides?: Array<{ min_prompt_tokens: number; prompt: string; completion: string }>;
}

export interface TopProvider {
  context_length?: number | null;
  max_completion_tokens?: number | null;
  is_moderated?: boolean;
}

export interface Model {
  id: string;
  canonical_slug?: string;
  name: string;
  created?: number;
  description?: string;
  context_length: number | null;
  architecture?: ModelArchitecture;
  pricing: ModelPricing;
  top_provider?: TopProvider;
  supported_parameters?: string[];
}

export interface Usage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  /** In USD credits. Included by OpenRouter on every completion. */
  cost?: number;
  cost_details?: {
    upstream_inference_cost?: number | null;
    upstream_inference_prompt_cost?: number | null;
    upstream_inference_completions_cost?: number | null;
  };
  prompt_tokens_details?: {
    cached_tokens?: number;
    cache_write_tokens?: number;
    audio_tokens?: number;
  };
  completion_tokens_details?: {
    reasoning_tokens?: number;
    image_tokens?: number;
  };
}

export interface GenerationInfo {
  id: string;
  model?: string;
  provider_name?: string;
  total_cost?: number | null;
  usage?: number | null;
  tokens_prompt?: number;
  tokens_completion?: number;
  created_at?: string;
  origin?: string | null;
  cancelled?: boolean;
  is_byok?: boolean;
  latency?: number;
  generation_time?: number;
  num_media_prompt?: number;
}

export interface ReasoningDetail {
  type: string;
  text?: string;
  summary?: string;
  signature?: string | null;
  format?: string;
  index?: number;
}

export interface ToolCallDelta {
  index?: number;
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: string };
}

/** Accumulated tool call, as shown in the activity trace. */
export interface ToolCallRecord {
  id: string;
  name: string;
  arguments: string;
}

export interface SourceLink {
  url: string;
  title: string;
}

/** Web-search citation. Older responses nest it under `url_citation`. */
export interface RawAnnotation {
  type?: string;
  url?: string;
  title?: string;
  url_citation?: { url?: string; title?: string; content?: string };
}

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatCompletionMessage {
  role: ChatRole;
  content: string;
}

export interface ChatCompletionChunk {
  id?: string;
  model?: string;
  provider?: string;
  object?: string;
  created?: number;
  choices?: Array<{
    index?: number;
    delta?: {
      role?: string;
      content?: string | null;
      reasoning?: string | null;
      reasoning_details?: ReasoningDetail[];
      tool_calls?: ToolCallDelta[];
      annotations?: RawAnnotation[];
    };
    finish_reason?: string | null;
    native_finish_reason?: string | null;
  }>;
  usage?: Usage | null;
  error?: { code?: number | string; message: string };
}

export interface OpenRouterErrorBody {
  error?: {
    code?: number | string;
    message?: string;
    type?: string;
    metadata?: unknown;
  };
}

export interface ModelsResponse {
  data: Model[];
}
