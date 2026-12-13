import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Highlight, themes, type Language } from 'prism-react-renderer';
import { CheckIcon, CopyIcon } from './Icons';
import { useSettingsStore } from '../store/settingsStore';

function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  return Promise.resolve();
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost gap-1 px-2 py-1 text-xs"
      onClick={() => {
        void copyText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      aria-label={copied ? 'Copied' : `${label} to clipboard`}
    >
      {copied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const dark = useSettingsStore((state) => state.theme === 'dark');
  const trimmed = code.replace(/\n$/, '');
  return (
    <div className="my-3 overflow-hidden rounded-lg border border-line">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-raised px-2 py-1">
        <span className="font-mono text-[11px] tracking-wide text-muted uppercase">
          {language || 'code'}
        </span>
        <CopyButton text={trimmed} />
      </div>
      <Highlight
        theme={dark ? themes.vsDark : themes.github}
        code={trimmed}
        language={(language || 'text') as Language}
      >
        {({ style, tokens, getLineProps, getTokenProps }) => (
          <pre
            className="max-h-[520px] overflow-auto p-3 text-[13px] leading-relaxed"
            style={{ ...style, background: 'transparent' }}
          >
            <code>
              {tokens.map((line, index) => (
                <div key={index} {...getLineProps({ line })}>
                  {line.map((token, key) => (
                    <span key={key} {...getTokenProps({ token })} />
                  ))}
                </div>
              ))}
            </code>
          </pre>
        )}
      </Highlight>
    </div>
  );
}

/** Only http(s) and mailto links are allowed; javascript: and data: are dropped. */
function safeUrl(url: string): string {
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : '';
}

export function Markdown({ content }: { content: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={safeUrl}
        components={{
          a: ({ href, children, ...rest }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow" {...rest}>
              {children}
            </a>
          ),
          img: ({ src, alt, ...rest }) => (
            <img
              src={typeof src === 'string' ? safeUrl(src) : ''}
              alt={alt ?? ''}
              loading="lazy"
              referrerPolicy="no-referrer"
              {...rest}
            />
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, ...rest }) => {
            const text = String(children ?? '');
            const match = /language-([\w+-]+)/.exec(className ?? '');
            if (match || (className === undefined && text.includes('\n'))) {
              return <CodeBlock code={text} language={match?.[1] ?? ''} />;
            }
            return (
              <code className={className} {...rest}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
