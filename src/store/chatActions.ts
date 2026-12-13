import { getGeneration, isAbortError, streamChat } from '../api/openrouter';
import type { ChatCompletionMessage } from '../api/types';
import { describeError } from '../utils/errors';
import { sumUsage } from '../utils/cost';
import { attachmentBlock } from '../utils/attachments';
import { fitMessages, estimateTokens, estimateMessagesTokens } from '../utils/tokens';
import { formatTokens } from '../utils/format';
import { formatUSD } from '../utils/pricing';
import { newId } from '../utils/storage';
import {
  activeConversation,
  collectUsageRecords,
  useChatStore,
  type Conversation,
  type Message,
  type MessageAttachment,
  type TraceStep,
} from './chatStore';
import { findModel, useModelsStore } from './modelsStore';
import { useSettingsStore } from './settingsStore';
import { toast } from './toastStore';
import { useUsageStore } from './usageStore';
import { getKey } from './keyVault';

let controller: AbortController | null = null;

export function stopGeneration(): void {
  controller?.abort();
  controller = null;
}

export function sessionCost(conversations = useChatStore.getState().conversations): number {
  return sumUsage(collectUsageRecords(conversations)).cost;
}

export function isStreaming(): boolean {
  return useChatStore.getState().streaming !== null;
}

function guardSend(): boolean {
  const settings = useSettingsStore.getState();
  if (useChatStore.getState().streaming) return false;
  if (!settings.modelId) {
    toast('error', 'Pick a model before you send a message.');
    return false;
  }
  if (settings.budget !== null && settings.budget > 0 && sessionCost() >= settings.budget) {
    toast(
      'error',
      `Your session budget of $${settings.budget.toFixed(2)} is used up. Raise or clear it in Settings.`,
      'Budget reached',
    );
    return false;
  }
  return true;
}

/** Message text plus the inline text of any attached files. */
function wireContent(message: Message): string {
  const files = message.attachments ?? [];
  if (files.length === 0) return message.content;
  return [message.content, attachmentBlock(files)].filter(Boolean).join('\n\n');
}

function buildMessages(
  conversation: Conversation,
  messages: Message[],
): { messages: ChatCompletionMessage[]; dropped: number } {
  const settings = useSettingsStore.getState();
  const model = findModel(useModelsStore.getState().models, settings.modelId);
  const contextLength = model?.context_length ?? null;
  const reserve = settings.maxTokens ?? Math.min(4096, Math.floor((contextLength ?? 8192) * 0.25));
  const budget = contextLength ? Math.max(512, contextLength - reserve) : Number.MAX_SAFE_INTEGER;

  const raw: ChatCompletionMessage[] = [];
  if (conversation.systemPrompt.trim()) {
    raw.push({ role: 'system', content: conversation.systemPrompt.trim() });
  }
  for (const message of messages) {
    const content = wireContent(message);
    if (!content.trim() || message.error || message.pending) continue;
    raw.push({ role: message.role, content });
  }
  const fitted = fitMessages(raw, budget);
  return { messages: fitted.messages, dropped: fitted.dropped };
}

async function resolveCost(
  generationId: string | undefined,
  knownCost: number | null | undefined,
): Promise<number | null> {
  if (typeof knownCost === 'number') return knownCost;
  if (!generationId) return null;
  try {
    const info = await getGeneration(getKey(), generationId, { attempts: 4, delayMs: 700 });
    if (info && typeof info.total_cost === 'number') return info.total_cost;
  } catch {
    // Cost lookup is best effort.
  }
  return null;
}

async function runAssistant(conversationId: string, history: Message[]): Promise<void> {
  const settings = useSettingsStore.getState();
  const modelId = settings.modelId;
  const conversation = useChatStore.getState().conversations.find((item) => item.id === conversationId);
  if (!conversation || !modelId) return;

  const { messages, dropped } = buildMessages(conversation, history);
  if (messages.length === 0) return;
  if (dropped > 0) {
    toast(
      'info',
      `Trimmed ${dropped} older message${dropped === 1 ? '' : 's'} so the request fits the model context.`,
      'Context limit',
    );
  }

  const model = findModel(useModelsStore.getState().models, modelId);
  const wantsReasoning =
    model?.supported_parameters?.some(
      (parameter) => parameter === 'reasoning' || parameter === 'include_reasoning',
    ) ?? false;

  const assistant: Message = {
    id: newId('msg'),
    role: 'assistant',
    content: '',
    reasoning: '',
    createdAt: Date.now(),
    model: modelId,
    pending: true,
    usage: null,
    cost: null,
    generationId: null,
    trace: [],
    tools: [],
    sources: [],
  };

  useChatStore.getState().addMessage(conversationId, assistant);
  useChatStore.getState().setStreaming({ conversationId, messageId: assistant.id });

  const patch = (value: Partial<Message>) =>
    useChatStore.getState().patchMessage(conversationId, assistant.id, value);

  // Live activity trace: only real steps of this request, with real timings.
  let trace: TraceStep[] = [];
  let stepCount = 0;
  const startStep = (label: string, detail?: string): string => {
    stepCount += 1;
    const id = `${assistant.id}_step${stepCount}`;
    trace = [...trace, { id, label, detail, state: 'active', startedAt: Date.now() }];
    return id;
  };
  const endStep = (id: string | null, detail?: string, state: TraceStep['state'] = 'done') => {
    if (!id) return;
    trace = trace.map((step) =>
      step.id === id ? { ...step, state, detail: detail ?? step.detail, endedAt: Date.now() } : step,
    );
  };
  const commitTrace = () => patch({ trace: trace.map((step) => ({ ...step })) });

  endStep(
    startStep(
      'Prepared context',
      `${messages.length} message${messages.length === 1 ? '' : 's'} · ~${formatTokens(
        estimateMessagesTokens(messages),
      )} tokens`,
    ),
  );
  let requestStep: string | null = startStep('Sent request', modelId);
  let waitStep: string | null = startStep('Waiting for the model');
  let thinkStep: string | null = null;
  let answerStep: string | null = null;
  let sourcesStep: string | null = null;
  let reasoningChars = 0;
  let generationId: string | undefined;

  controller = new AbortController();
  const signal = controller.signal;

  try {
    const result = await streamChat({
      key: getKey(),
      model: modelId,
      messages,
      temperature: settings.temperature,
      topP: settings.topP,
      maxTokens: settings.maxTokens,
      reasoning: wantsReasoning,
      signal,
      onReasoning: (delta) => {
        if (waitStep) {
          endStep(waitStep);
          waitStep = null;
        }
        reasoningChars += delta.length;
        useChatStore.getState().appendReasoning(conversationId, assistant.id, delta);
        if (!thinkStep) {
          thinkStep = startStep('Thinking');
          commitTrace();
        }
      },
      onDelta: (delta) => {
        if (waitStep) {
          endStep(waitStep);
          waitStep = null;
        }
        if (thinkStep) {
          endStep(thinkStep, `${reasoningChars.toLocaleString()} characters`);
          thinkStep = null;
        }
        if (!answerStep) {
          answerStep = startStep('Writing answer');
        }
        commitTrace();
        useChatStore.getState().appendDelta(conversationId, assistant.id, delta);
      },
      onToolCalls: (calls) => {
        patch({ tools: calls });
      },
      onSources: (sources) => {
        patch({ sources });
        if (!sourcesStep) {
          sourcesStep = startStep('Found web sources', `${sources.length} source${sources.length === 1 ? '' : 's'}`);
          endStep(sourcesStep);
          commitTrace();
        }
      },
      onUsage: (usage) => {
        patch({ usage, cost: usage.cost ?? null });
      },
      onRouting: (info) => {
        generationId = info.generationId;
        if (info.generationId) patch({ generationId: info.generationId });
        endStep(requestStep, info.model ?? modelId);
        requestStep = null;
      },
    });

    endStep(waitStep);
    waitStep = null;
    endStep(
      thinkStep,
      `${reasoningChars.toLocaleString()} character${reasoningChars === 1 ? '' : 's'}`,
    );
    thinkStep = null;
    endStep(answerStep, `${result.content.length.toLocaleString()} characters`);
    answerStep = null;

    endStep(
      startStep('Read usage'),
      result.usage
        ? `${formatTokens(result.usage.prompt_tokens)} in · ${formatTokens(
            result.usage.completion_tokens,
          )} out`
        : 'no usage in the stream',
    );

    let finalCost = result.usage?.cost ?? null;
    const generation = result.generationId ?? generationId;
    if (finalCost === null && generation) {
      const costStep = startStep('Fetched cost', '/generation');
      finalCost = await resolveCost(generation, null);
      endStep(costStep, finalCost === null ? 'not available' : formatUSD(finalCost));
    }

    patch({
      content: result.content,
      reasoning: result.reasoning,
      tools: result.toolCalls,
      sources: result.sources,
      usage: result.usage,
      cost: finalCost,
      pending: false,
      finishedAt: Date.now(),
      generationId: result.generationId ?? generationId ?? null,
      model: result.model ?? modelId,
      trace: trace.map((step) => ({ ...step })),
    });
  } catch (error) {
    const aborted = isAbortError(error) || signal.aborted;
    const snapshot = trace.map((step) => ({ ...step }));

    if (aborted) {
      const finished = snapshot.map((step) =>
        step.state === 'active'
          ? { ...step, state: 'done' as const, detail: step.detail ?? 'stopped', endedAt: Date.now() }
          : step,
      );
      const cost = await resolveCost(generationId, null);
      patch({
        pending: false,
        stopped: true,
        cost,
        trace: finished,
        finishedAt: Date.now(),
      });
      toast('info', 'Generation stopped.');
    } else {
      const friendly = describeError(error);
      const detail = [friendly.message, friendly.hint].filter(Boolean).join(' ');
      const failed = snapshot.map((step) =>
        step.state === 'active'
          ? {
              ...step,
              state: 'error' as const,
              detail: step.detail ?? friendly.title,
              endedAt: Date.now(),
            }
          : step,
      );
      patch({
        pending: false,
        error: detail,
        trace: failed,
        finishedAt: Date.now(),
      });
      toast('error', friendly.message, friendly.title);
      if (friendly.retryable) {
        toast('info', 'You can send again or switch models from the header.');
      }
    }
  } finally {
    useChatStore.getState().setStreaming(null);
    controller = null;
    void useUsageStore.getState().refresh();
  }
}

export async function sendMessage(
  text: string,
  attachments: MessageAttachment[] = [],
): Promise<void> {
  const content = text.trim();
  if ((!content && attachments.length === 0) || !guardSend()) return;
  const conversation = activeConversation(useChatStore.getState());
  if (!conversation) return;

  const userMessage: Message = {
    id: newId('msg'),
    role: 'user',
    content,
    createdAt: Date.now(),
    ...(attachments.length > 0 ? { attachments } : {}),
  };
  useChatStore.getState().addMessage(conversation.id, userMessage);

  const updated = useChatStore.getState().conversations.find((item) => item.id === conversation.id);
  await runAssistant(conversation.id, updated?.messages ?? [userMessage]);
}

/** Drop the last assistant answer and ask again with the same history. */
export async function regenerate(): Promise<void> {
  if (useChatStore.getState().streaming) return;
  const conversation = activeConversation(useChatStore.getState());
  if (!conversation) return;

  let index = -1;
  for (let i = conversation.messages.length - 1; i >= 0; i -= 1) {
    if (conversation.messages[i].role === 'assistant') {
      index = i;
      break;
    }
  }
  if (index <= 0) return;

  const history = conversation.messages.slice(0, index);
  const last = history[history.length - 1];
  if (!last) return;
  useChatStore.getState().truncateAfter(conversation.id, last.id);
  await runAssistant(conversation.id, history);
}

export async function editAndResend(messageId: string, newText: string): Promise<void> {
  const content = newText.trim();
  if (!content || !guardSend()) return;
  const conversation = activeConversation(useChatStore.getState());
  if (!conversation) return;
  const index = conversation.messages.findIndex((message) => message.id === messageId);
  if (index === -1 || conversation.messages[index].role !== 'user') return;

  useChatStore.getState().patchMessage(conversation.id, messageId, {
    content,
    cost: null,
    usage: null,
    error: null,
  });
  useChatStore.getState().truncateAfter(conversation.id, messageId);
  const history = useChatStore
    .getState()
    .conversations.find((item) => item.id === conversation.id)?.messages;
  await runAssistant(conversation.id, history ?? []);
}

/** Remove the oldest messages of the active conversation, keeping the newest six. */
export function trimOldMessages(): void {
  const conversation = activeConversation(useChatStore.getState());
  if (!conversation) return;
  const keep = 6;
  if (conversation.messages.length <= keep) return;
  let start = conversation.messages.length - keep;
  while (start < conversation.messages.length && conversation.messages[start].role !== 'user') {
    start += 1;
  }
  if (start >= conversation.messages.length) return;
  const kept = conversation.messages.slice(start);
  const last = kept[kept.length - 1];
  const removed = conversation.messages.length - kept.length;
  useChatStore.getState().truncateAfter(conversation.id, last.id);
  toast('info', `Removed ${removed} older message${removed === 1 ? '' : 's'}.`);
}

/** Rough token count of the next request, for the context meter. */
export function nextRequestTokens(): number {
  const conversation = activeConversation(useChatStore.getState());
  if (!conversation) return 0;
  const system = estimateTokens(conversation.systemPrompt);
  return (
    system +
    conversation.messages.reduce(
      (sum, message) =>
        sum + (message.pending ? 0 : estimateTokens(wireContent(message)) + 4),
      0,
    )
  );
}
