import { useEffect, useRef, useState } from 'react';
import type { Message, TraceStep } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import { CheckIcon, ChevronDownIcon, EyeIcon, ImageIcon, WrenchIcon, XIcon } from './Icons';
import { TransformerFlow } from './TransformerFlow';

interface ActivityTraceProps {
  message: Message;
  streaming: boolean;
  /** Text the user sent with this prompt. */
  prompt: string;
  /** Names of files sent with the prompt. */
  files: string[];
}

function duration(from: number, to: number | undefined): string {
  const ms = Math.max(0, (to ?? Date.now()) - from);
  if (ms < 1000) return `${Math.max(1, Math.round(ms))} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
}

function Waveform({ active }: { active: boolean }) {
  return (
    <span className="flex h-4 items-center gap-[3px]" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((index) => (
        <span
          key={index}
          className={`w-[3px] rounded-full bg-brand ${active ? 'trace-bar' : 'h-1 opacity-30'}`}
          style={active ? { height: '14px', animationDelay: `${index * 0.13}s` } : undefined}
        />
      ))}
    </span>
  );
}

function StepRow({ step, live }: { step: TraceStep; live: boolean }) {
  const active = step.state === 'active' && live;
  return (
    <li className="flex items-start gap-2 py-0.5">
      <span
        className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
          step.state === 'error'
            ? 'border-danger/50 text-danger'
            : active
              ? 'border-brand text-brand'
              : 'border-ok/40 text-ok'
        }`}
      >
        {step.state === 'error' ? (
          <XIcon width={10} height={10} />
        ) : active ? (
          <span className="h-1.5 w-1.5 animate-ping rounded-full bg-brand" />
        ) : (
          <CheckIcon width={10} height={10} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`${active ? 'font-medium' : 'text-muted'}`}>{step.label}</span>
        {step.detail ? (
          <span className="ml-1 text-muted">· {step.detail}</span>
        ) : null}
      </span>
      <span className="shrink-0 text-[10px] tabular-nums text-muted">
        {duration(step.startedAt, step.endedAt)}
      </span>
    </li>
  );
}

function ReasoningBlock({ text, streaming }: { text: string; streaming: boolean }) {
  const [open, setOpen] = useState(true);
  const scrollRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element || !streaming) return;
    element.scrollTop = element.scrollHeight;
  }, [text, streaming]);

  return (
    <div className="rounded-lg border border-line bg-raised/60">
      <button
        type="button"
        className="flex w-full items-center gap-1.5 px-2 py-1.5 text-left text-[11px] font-semibold"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <EyeIcon width={13} height={13} />
        Thought process
        <span className="ml-1 font-normal text-muted">{text.length.toLocaleString()} chars</span>
        <ChevronDownIcon
          width={12}
          height={12}
          className={`ml-auto transition ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <pre
          ref={scrollRef}
          className="max-h-40 overflow-y-auto border-t border-line px-2 py-1.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted"
        >
          {text}
          {streaming ? <span className="trace-caret" aria-hidden="true" /> : null}
        </pre>
      ) : null}
    </div>
  );
}

export function ActivityTrace({ message, streaming, prompt, files }: ActivityTraceProps) {
  const [open, setOpen] = useState(streaming);
  const [now, setNow] = useState(() => Date.now());
  const temperature = useSettingsStore((state) => state.temperature);
  const topP = useSettingsStore((state) => state.topP);

  useEffect(() => {
    if (!streaming) {
      // Finished: fold the trace into a one-line summary.
      setOpen(false);
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [streaming]);

  const trace = message.trace ?? [];
  const tools = message.tools ?? [];
  const sources = message.sources ?? [];
  const reasoning = message.reasoning ?? '';
  const hasContent = trace.length > 0 || tools.length > 0 || sources.length > 0 || reasoning.length > 0 || files.length > 0;

  if (!hasContent) return null;

  const active = trace.find((step) => step.state === 'active');
  const failed = trace.some((step) => step.state === 'error');
  const status = streaming
    ? active
      ? active.label
      : 'Working'
    : failed
      ? 'Stopped with an error'
      : 'Done';

  const totalMs = (message.finishedAt ?? now) - message.createdAt;
  const summary = [
    streaming ? 'working' : 'done',
    `${(totalMs / 1000).toFixed(1)} s`,
    `${trace.length} step${trace.length === 1 ? '' : 's'}`,
    files.length ? `${files.length} file${files.length === 1 ? '' : 's'}` : null,
    tools.length ? `${tools.length} tool${tools.length === 1 ? '' : 's'}` : null,
    sources.length ? `${sources.length} source${sources.length === 1 ? '' : 's'}` : null,
    reasoning.length ? 'thought process' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      className={`mb-2 overflow-hidden rounded-xl border ${
        streaming ? 'border-brand/40 bg-brand-soft/40' : 'border-line bg-raised/40'
      }`}
      aria-label="Model activity"
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <Waveform active={streaming} />
        <span className="text-[11px] font-semibold">{status}</span>
        <span className="truncate text-[11px] text-muted">{summary}</span>
        <ChevronDownIcon
          width={13}
          height={13}
          className={`ml-auto shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div className="space-y-2 border-t border-line px-2.5 py-2">
          <TransformerFlow
            prompt={prompt}
            answer={message.content}
            usage={message.usage}
            cost={message.cost}
            streaming={streaming}
            failed={failed}
            temperature={temperature}
            topP={topP}
          />

          {trace.length > 0 ? (
            <ol className="text-[11px]" aria-live="polite">
              {trace.map((step) => (
                <StepRow key={step.id} step={step} live={streaming} />
              ))}
            </ol>
          ) : null}

          {files.length > 0 ? (
            <div>
              <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                <ImageIcon width={11} height={11} /> Files in this request
              </p>
              <ul className="flex flex-wrap gap-1">
                {files.map((name) => (
                  <li key={name} className="chip border border-line bg-surface font-mono">
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {tools.length > 0 ? (
            <div>
              <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                <WrenchIcon width={11} height={11} /> Tools called
              </p>
              <ul className="space-y-1">
                {tools.map((tool) => (
                  <li key={tool.id} className="rounded-md border border-line bg-surface px-2 py-1">
                    <p className="font-mono text-[11px]">{tool.name || 'tool'}</p>
                    {tool.arguments ? (
                      <p className="mt-0.5 max-h-16 overflow-y-auto font-mono text-[10px] break-words whitespace-pre-wrap text-muted">
                        {tool.arguments}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {sources.length > 0 ? (
            <div>
              <p className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                Sources
              </p>
              <ul className="space-y-0.5">
                {sources.map((source) => (
                  <li key={source.url} className="truncate">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="text-[11px] text-brand underline"
                      title={source.url}
                    >
                      {source.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {reasoning ? <ReasoningBlock text={reasoning} streaming={streaming} /> : null}
        </div>
      ) : null}
    </section>
  );
}
