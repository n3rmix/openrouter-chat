import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { activeConversation, useChatStore, type Message } from '../store/chatStore';
import { useModelsStore, findModel } from '../store/modelsStore';
import { useSettingsStore } from '../store/settingsStore';
import {
  editAndResend,
  regenerate,
  sendMessage,
  sessionCost,
  trimOldMessages,
} from '../store/chatActions';
import { toast } from '../store/toastStore';
import { describeError } from '../utils/errors';
import { useAutoScroll } from '../hooks/useAutoScroll';
import { MessageBubble } from './MessageBubble';
import { ArrowDownIcon, InfoIcon, SparkIcon } from './Icons';
import { formatUSD } from '../utils/pricing';

const SUGGESTIONS = [
  'Explain how SSE streaming works in three sentences.',
  'Write a TypeScript function that debounces a callback.',
  'Compare the trade-offs of REST and GraphQL for a small app.',
];

export function ChatView() {
  const conversation = useChatStore(useShallow(activeConversation));
  const streaming = useChatStore((state) => state.streaming);
  const allConversations = useChatStore((state) => state.conversations);
  const models = useModelsStore((state) => state.models);
  const modelId = useSettingsStore((state) => state.modelId);
  const [sending, setSending] = useState(false);

  const messages = conversation?.messages ?? [];
  const streamingId =
    streaming && conversation && streaming.conversationId === conversation.id
      ? streaming.messageId
      : null;

  const { ref, pinned, scrollToBottom, onScroll } = useAutoScroll<HTMLDivElement>([
    messages.length,
    messages[messages.length - 1]?.content,
    conversation?.id,
  ]);

  const model = findModel(models, modelId);
  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  // Files and prompt text from the request that produced each answer, for the activity trace.
  const promptByMessage = useMemo(() => {
    const files = new Map<string, string[]>();
    const prompt = new Map<string, string>();
    let currentFiles: string[] = [];
    let currentText = '';
    for (const item of messages) {
      if (item.role === 'user') {
        currentFiles = item.attachments?.map((file) => file.name) ?? [];
        currentText = item.content;
      } else {
        files.set(item.id, currentFiles);
        prompt.set(item.id, currentText);
      }
    }
    return { files, prompt };
  }, [messages]);

  const total = sessionCost(allConversations);

  async function handleSend(text: string) {
    if (sending) return;
    setSending(true);
    try {
      await sendMessage(text);
    } finally {
      setSending(false);
    }
  }

  if (!conversation) {
    return <div className="flex-1 p-6 text-sm text-muted">No conversation selected.</div>;
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={ref}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6"
        role="log"
        aria-label="Conversation messages"
        aria-live="polite"
        aria-relevant="additions text"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
          {messages.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-line bg-surface p-6 text-center">
              <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full bg-brand-soft text-brand">
                <SparkIcon width={20} height={20} />
              </span>
              <h2 className="text-lg font-semibold">Start a conversation</h2>
              <p className="mt-1 text-sm text-muted">
                {model
                  ? `You are talking to ${model.name}. Switch models any time from the header.`
                  : 'Pick a model in the header, then send your first message.'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="btn btn-outline text-xs"
                    onClick={() => void handleSend(suggestion)}
                    disabled={!modelId}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message: Message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isLastAssistant={message.id === lastAssistantId}
                streaming={streamingId !== null}
                onRegenerate={() => {
                  void regenerate().catch((error: unknown) => {
                    toast('error', describeError(error).message);
                  });
                }}
                onEdit={(text) => {
                  void editAndResend(message.id, text).catch((error: unknown) => {
                    toast('error', describeError(error).message);
                  });
                }}
                files={promptByMessage.files.get(message.id) ?? []}
                prompt={promptByMessage.prompt.get(message.id) ?? ''}
              />
            ))
          )}

          {conversation.messages.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-muted">
              <span>
                {conversation.messages.length} message
                {conversation.messages.length === 1 ? '' : 's'} · session spend{' '}
                <span className="tabular-nums">{formatUSD(total)}</span>
              </span>
              <div className="flex gap-2">
                {conversation.messages.length > 6 ? (
                  <button type="button" className="btn btn-ghost px-2 py-1 text-[11px]" onClick={trimOldMessages}>
                    <InfoIcon width={12} height={12} /> Trim old messages
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-ghost px-2 py-1 text-[11px]"
                  onClick={() => scrollToBottom(true)}
                >
                  Jump to latest
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {!pinned && messages.length > 0 ? (
        <button
          type="button"
          className="btn btn-outline absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-3 py-1.5 text-xs shadow-lg"
          onClick={() => scrollToBottom(true)}
        >
          <ArrowDownIcon width={14} height={14} /> New messages
        </button>
      ) : null}
    </div>
  );
}
