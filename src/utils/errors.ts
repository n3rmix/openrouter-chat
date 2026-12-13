import { OpenRouterError, isAbortError } from '../api/openrouter';

export interface FriendlyError {
  title: string;
  message: string;
  hint?: string;
  retryable: boolean;
}

export function describeError(error: unknown): FriendlyError {
  if (isAbortError(error)) {
    return {
      title: 'Generation stopped',
      message: 'You stopped this response.',
      retryable: false,
    };
  }
  if (error instanceof OpenRouterError) {
    const status = error.status;
    if (status === 401) {
      return {
        title: 'Invalid API key',
        message: 'OpenRouter rejected this key. Check that you copied the whole key.',
        hint: 'Disconnect and enter a valid key from openrouter.ai/keys.',
        retryable: false,
      };
    }
    if (status === 402) {
      return {
        title: 'Not enough credits',
        message: 'Your OpenRouter account does not have enough credits for this model.',
        hint: 'Add credits on OpenRouter, or switch to a free model.',
        retryable: false,
      };
    }
    if (status === 403) {
      return {
        title: 'Request not allowed',
        message:
          'OpenRouter refused this request. This can be a moderation block, a provider privacy setting, or a key without permission.',
        hint: 'Try another model or check your OpenRouter privacy settings.',
        retryable: false,
      };
    }
    if (status === 404) {
      return {
        title: 'Model not available',
        message: 'This model is not available for your account right now.',
        hint: 'Pick a different model.',
        retryable: false,
      };
    }
    if (status === 408) {
      return {
        title: 'Request timed out',
        message: 'The provider took too long to answer.',
        hint: 'Try again, or switch to a faster model.',
        retryable: true,
      };
    }
    if (status === 429) {
      return {
        title: 'Rate limited',
        message:
          error.retryAfterMs !== undefined
            ? `Too many requests. OpenRouter asked to wait ${Math.ceil(error.retryAfterMs / 1000)}s.`
            : 'Too many requests. Please wait a moment and try again.',
        hint: 'Free models share a global rate limit; try again shortly.',
        retryable: true,
      };
    }
    if (status !== null && status >= 500) {
      return {
        title: 'Provider error',
        message: 'The model provider returned an error.',
        hint: 'Try again, or switch models.',
        retryable: true,
      };
    }
    if (error.code === 'network') {
      return {
        title: 'Network problem',
        message: 'The browser could not reach openrouter.ai.',
        hint: 'Check your connection, VPN or ad blocker, then retry.',
        retryable: true,
      };
    }
    return {
      title: 'Request failed',
      message: error.message,
      retryable: false,
    };
  }
  if (error instanceof Error) {
    return { title: 'Something went wrong', message: error.message, retryable: false };
  }
  return {
    title: 'Something went wrong',
    message: 'An unknown error occurred.',
    retryable: false,
  };
}

/** One-line message for inline UI, with the hint when present. */
export function errorText(error: unknown): string {
  const friendly = describeError(error);
  return friendly.hint ? `${friendly.message} ${friendly.hint}` : friendly.message;
}
