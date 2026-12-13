import { useState } from 'react';
import type { Message } from '../store/chatStore';
import { findModel, useModelsStore } from '../store/modelsStore';
import { formatTokens } from '../utils/format';
import { formatUSD } from '../utils/pricing';
import { Markdown, CopyButton } from './Markdown';
import { ActivityTrace } from './ActivityTrace';
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  PencilIcon,
  RefreshIcon,
  SparkIcon,
  StopIcon,
  UserIcon,
} from './Icons';

interface MessageBubbleProps {
  message: Message;
  isLastAssistant: boolean;
  streaming: boolean;
  onRegenerate: () => void;
  onEdit: (text: string) => void;
  /** Attached file names sent with the prompt that produced this answer. */
  files?: string[];
  /** Text the user sent with the prompt that produced this answer. */
  prompt?: string;
}

function UserIconBadge() {
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-raised text-muted">
      <UserIcon width={15} height={15} />
    </span>
  );
}

export function MessageBubble({
  message,
  isLastAssistant,
  streaming,
  onRegenerate,
  onEdit,
  files = [],
  prompt = '',
}: MessageBubbleProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [showDetails, setShowDetails] = useState(false);
  const modelName = useModelsStore(
    (state) => findModel(state.models, message.model ?? null)?.name ?? message.model ?? 'Unknown model',
  );

  const cost = message.cost ?? message.usage?.cost ?? null;
  const isAssistant = message.role === 'assistant';

  if (!isAssistant) {
    return (
      <article
        className="group flex justify-end gap-2"
        aria-label={`Message from you at ${new Date(message.createdAt).toLocaleTimeString()}`}
      >
        <div className="max-w-[min(46rem,88%)]">
          {editing ? (
            <div className="card p-2">
              <label className="sr-only" htmlFor={`edit-${message.id}`}>
                Edit message
              </label>
              <textarea
                id={`edit-${message.id}`}
                className="input min-h-24 resize-y"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                autoFocus
              />
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setDraft(message.content);
                    setEditing(false);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!draft.trim() || streaming}
                  onClick={() => {
                    onEdit(draft);
                    setEditing(false);
                  }}
                >
                  <CheckIcon width={15} height={15} /> Save &amp; resend
                </button>
              </div>
            </div>
          ) : (
            <>
              {message.attachments?.length ? (
                <ul className="mb-1 flex flex-wrap justify-end gap-1">
                  {message.attachments.map((file) => (
                    <li
                      key={file.id}
                      className="chip border border-line bg-surface font-mono text-[10px]"
                      title={`${file.name} · ${file.size.toLocaleString()} characters`}
                    >
                      {file.name}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="rounded-2xl rounded-tr-sm border border-line bg-brand-soft px-4 py-2.5 text-sm whitespace-pre-wrap">
                {message.content || <span className="text-muted">(files only)</span>}
              </div>
              <div className="mt-1 flex justify-end gap-1 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                <CopyButton text={message.content} />
                <button
                  type="button"
                  className="btn btn-ghost gap-1 px-2 py-1 text-xs"
                  onClick={() => {
                    setDraft(message.content);
                    setEditing(true);
                  }}
                  disabled={streaming}
                  aria-label="Edit this message and resend"
                >
                  <PencilIcon width={14} height={14} /> Edit
                </button>
              </div>
            </>
          )}
        </div>
        <UserIconBadge />
      </article>
    );
  }

  return (
    <article
      className="group flex gap-2.5"
      aria-label={`Answer from ${modelName} at ${new Date(message.createdAt).toLocaleTimeString()}`}
    >
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-brand-ink">
        <SparkIcon width={15} height={15} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold">{modelName}</span>
          {message.stopped ? (
            <span className="badge">
              <StopIcon width={9} height={9} /> stopped
            </span>
          ) : null}
          {message.pending ? (
            <span className="badge animate-pulse">generating…</span>
          ) : null}
        </div>

        <ActivityTrace
          message={message}
          streaming={Boolean(message.pending)}
          prompt={prompt}
          files={files}
        />

        {message.content ? (
          <Markdown content={message.content} />
        ) : message.pending && !(message.trace?.length ?? 0) ? (
          <div className="space-y-2" aria-hidden="true">
            <div className="h-3 w-2/3 animate-pulse rounded bg-raised" />
            <div className="h-3 w-full animate-pulse rounded bg-raised" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-raised" />
          </div>
        ) : null}

        {message.error ? (
          <div
            role="alert"
            className="mt-2 flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/5 p-2.5 text-sm"
          >
            <span className="mt-0.5 shrink-0 text-danger">
              <AlertIcon width={15} height={15} />
            </span>
            <div className="min-w-0">
              <p className="text-muted">{message.error}</p>
              {isLastAssistant && !streaming ? (
                <button
                  type="button"
                  className="btn btn-outline mt-2 px-2 py-1 text-xs"
                  onClick={onRegenerate}
                >
                  <RefreshIcon width={13} height={13} /> Try again
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {message.usage || cost !== null ? (
          <div className="mt-2">
            <button
              type="button"
              className="flex items-center gap-1.5 text-[11px] text-muted hover:text-ink"
              onClick={() => setShowDetails((value) => !value)}
              aria-expanded={showDetails}
            >
              <ChevronDownIcon
                width={12}
                height={12}
                className={showDetails ? 'rotate-180 transition' : 'transition'}
              />
              <span className="tabular-nums">
                {message.usage
                  ? `${formatTokens(message.usage.prompt_tokens)} in · ${formatTokens(
                      message.usage.completion_tokens,
                    )} out`
                  : 'tokens pending'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{cost === null ? 'cost pending' : formatUSD(cost)}</span>
            </button>
            {showDetails ? (
              <dl className="mt-1 grid max-w-xs grid-cols-2 gap-x-3 gap-y-0.5 rounded-lg border border-line p-2 text-[11px]">
                <dt className="text-muted">Prompt tokens</dt>
                <dd className="text-right tabular-nums">
                  {formatTokens(message.usage?.prompt_tokens ?? 0)}
                </dd>
                <dt className="text-muted">Completion tokens</dt>
                <dd className="text-right tabular-nums">
                  {formatTokens(message.usage?.completion_tokens ?? 0)}
                </dd>
                <dt className="text-muted">Total tokens</dt>
                <dd className="text-right tabular-nums">
                  {formatTokens(message.usage?.total_tokens ?? 0)}
                </dd>
                <dt className="text-muted">Cost</dt>
                <dd className="text-right tabular-nums">{cost === null ? '—' : formatUSD(cost)}</dd>
                <dt className="text-muted">Model</dt>
                <dd className="truncate text-right font-mono" title={message.model}>
                  {message.model ?? '—'}
                </dd>
                {message.generationId ? (
                  <>
                    <dt className="text-muted">Generation</dt>
                    <dd className="truncate text-right font-mono" title={message.generationId}>
                      {message.generationId}
                    </dd>
                  </>
                ) : null}
              </dl>
            ) : null}
          </div>
        ) : null}

        {!message.pending && !message.error && message.content ? (
          <div className="mt-1 flex gap-1 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
            <CopyButton text={message.content} />
            {isLastAssistant ? (
              <button
                type="button"
                className="btn btn-ghost gap-1 px-2 py-1 text-xs"
                onClick={onRegenerate}
                disabled={streaming}
              >
                <RefreshIcon width={14} height={14} /> Regenerate
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
