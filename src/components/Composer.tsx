import { useEffect, useRef, useState } from 'react';
import { activeConversation, collectUsageRecords, useChatStore } from '../store/chatStore';
import { findModel, useModelsStore } from '../store/modelsStore';
import { useSettingsStore } from '../store/settingsStore';
import { nextRequestTokens, sendMessage, stopGeneration, trimOldMessages } from '../store/chatActions';
import { toast } from '../store/toastStore';
import { addTextAttachments, type TextAttachment } from '../utils/attachments';
import { sumUsage } from '../utils/cost';
import { contextStatus } from '../utils/tokens';
import { formatTokens } from '../utils/format';
import { formatUSD } from '../utils/pricing';
import { AlertIcon, PaperclipIcon, SendIcon, StopIcon, XIcon } from './Icons';

const MAX_TEXTAREA_HEIGHT = 200;

export function Composer() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [attachments, setAttachments] = useState<TextAttachment[]>([]);
  const [reading, setReading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const conversation = useChatStore((state) => activeConversation(state));
  const streaming = useChatStore((state) => state.streaming);
  const models = useModelsStore((state) => state.models);
  const modelsStatus = useModelsStore((state) => state.status);
  const modelId = useSettingsStore((state) => state.modelId);
  const budget = useSettingsStore((state) => state.budget);
  const budgetSpent = useChatStore(
    (state) => sumUsage(collectUsageRecords(state.conversations)).cost,
  );

  const isStreaming = streaming !== null;
  const model = findModel(models, modelId);
  const tokens = nextRequestTokens();
  const status = contextStatus(tokens, model?.context_length);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
  }, [text]);

  const budgetReached = budget !== null && budget > 0 && budgetSpent >= budget;
  const canAttach = !isStreaming && !busy && !reading && Boolean(conversation);
  const disabled = isStreaming || busy || reading || !modelId || !conversation || budgetReached;

  async function handleFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setReading(true);
    try {
      const result = await addTextAttachments(Array.from(list), attachments);
      setAttachments(result.attachments);
      for (const error of result.errors) toast('error', error);
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function submit() {
    const value = text.trim();
    if (disabled || (!value && attachments.length === 0)) return;
    const files = attachments;
    setText('');
    setAttachments([]);
    setBusy(true);
    try {
      await sendMessage(value, files);
    } finally {
      setBusy(false);
      textareaRef.current?.focus();
    }
  }

  return (
    <div className="border-t border-line bg-surface/80 px-3 pt-2 pb-3 backdrop-blur sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        {status.limit > 0 && status.ratio > 0.5 ? (
          <div className="mb-1.5" aria-live="polite">
            <div className="mb-1 flex items-center justify-between text-[11px] text-muted">
              <span className={status.over ? 'text-danger' : status.nearLimit ? 'text-warn' : ''}>
                {status.over
                  ? 'This conversation may not fit the model context'
                  : status.nearLimit
                    ? 'Close to the model context limit'
                    : 'Context estimate'}
                {' · '}
                {formatTokens(tokens)} / {formatTokens(status.limit)} tokens
              </span>
              {status.nearLimit ? (
                <button
                  type="button"
                  className="text-brand underline"
                  onClick={() => trimOldMessages()}
                >
                  Trim old messages
                </button>
              ) : null}
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-raised">
              <div
                className={`h-full rounded-full ${status.over ? 'bg-danger' : status.nearLimit ? 'bg-warn' : 'bg-brand'}`}
                style={{ width: `${Math.min(100, Math.max(2, status.ratio * 100))}%` }}
              />
            </div>
          </div>
        ) : null}

        {budgetReached ? (
          <p className="mb-1.5 flex items-center gap-1.5 text-xs text-danger" role="alert">
            <AlertIcon width={13} height={13} />
            Session budget used ({formatUSD(budgetSpent)} of {formatUSD(budget)}). Change it in Settings.
          </p>
        ) : null}

        {attachments.length > 0 ? (
          <ul className="mb-1.5 flex flex-wrap gap-1" aria-label="Attached files">
            {attachments.map((file) => (
              <li
                key={file.id}
                className="chip gap-1 border border-line bg-surface py-1 font-mono"
                title={`${file.name} · ${file.size.toLocaleString()} characters`}
              >
                {file.name}
                <span className="text-muted">{Math.max(1, Math.round(file.size / 1024))} KB</span>
                <button
                  type="button"
                  className="text-muted hover:text-danger"
                  onClick={() =>
                    setAttachments((current) => current.filter((item) => item.id !== file.id))
                  }
                  aria-label={`Remove ${file.name}`}
                >
                  <XIcon width={11} height={11} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex items-end gap-1.5 rounded-xl border border-line bg-surface p-2 focus-within:border-brand">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".md,.markdown,.txt,.json,.csv,.log,.ts,.tsx,.js,.jsx,.py,.yaml,.yml,.xml,.html,.css,.sql,.sh,text/plain,text/markdown,application/json"
            className="hidden"
            onChange={(event) => void handleFiles(event.target.files)}
            tabIndex={-1}
          />
          <button
            type="button"
            className="btn btn-ghost shrink-0 p-2"
            onClick={() => fileRef.current?.click()}
            disabled={!canAttach}
            aria-label="Attach text files"
            title="Attach text files (max 3, 32 KB each)"
          >
            <PaperclipIcon width={16} height={16} />
          </button>

          <label htmlFor="composer" className="sr-only">
            Message
          </label>
          <textarea
            id="composer"
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void submit();
              }
            }}
            placeholder={
              modelsStatus === 'loading'
                ? 'Loading models…'
                : modelId
                  ? `Message ${model?.name ?? ''}…`
                  : 'Choose a model to start'
            }
            className="max-h-[200px] min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none placeholder:text-muted"
            aria-describedby="composer-help"
            disabled={!modelId}
          />
          {isStreaming ? (
            <button
              type="button"
              className="btn btn-danger shrink-0"
              onClick={() => stopGeneration()}
              aria-label="Stop generation"
            >
              <StopIcon width={15} height={15} /> Stop
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary shrink-0"
              onClick={() => void submit()}
              disabled={disabled || (!text.trim() && attachments.length === 0)}
              aria-label="Send message"
            >
              <SendIcon width={16} height={16} />
              <span className="hidden sm:inline">Send</span>
            </button>
          )}
        </div>

        <div id="composer-help" className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted">
          <span className="hidden sm:inline">
            {reading ? 'Reading files…' : 'Enter sends · Shift+Enter adds a line · Ctrl/⌘+K switches model'}
          </span>
          <span className="flex items-center gap-2">
            {budget !== null && budget > 0 ? (
              <span className="tabular-nums">
                budget {formatUSD(budgetSpent)} / {formatUSD(budget)}
              </span>
            ) : null}
            <span className="tabular-nums">session {formatUSD(budgetSpent)}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
