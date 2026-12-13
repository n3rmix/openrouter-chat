import { useEffect, useId, useMemo, useRef } from 'react';
import type { Usage } from '../api/types';
import { formatTokens } from '../utils/format';
import { formatUSD } from '../utils/pricing';
import { InfoIcon } from './Icons';

/**
 * 2D animated diagram of the request, in the visual language of the
 * "Transformer Explainer" (Polo Club, Georgia Tech): prompt words become
 * embeddings (heat strips), pass through self-attention and the MLP, and come
 * out as answer tokens. Only words, token counts, cost and sampling settings
 * come from the request; the blocks and colour strips are an illustration.
 */

export interface TransformerFlowProps {
  /** Text the user sent with this request. */
  prompt: string;
  /** Answer text received so far. */
  answer: string;
  usage: Usage | null | undefined;
  cost: number | null | undefined;
  streaming: boolean;
  failed: boolean;
  temperature: number;
  topP: number;
}

const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const MAX_ROWS = 5;
const ROW_STEP = 23;
const ROW_TOP = 27;

const BLOCK = { x: 138, y: 20, w: 238, h: 190 };
const ATTENTION = { x: 146, y: 44, w: 222, h: 66 };
const MLP = { x: 146, y: 118, w: 222, h: 76 };
const OUTPUT = { x: 394, y: 22, w: 238, h: 124 };

/** Stable pseudo-random value in [0, 1) for a seed string. */
function heat(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 997) / 997;
}

function words(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean ? clean.split(' ') : [];
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function rowY(row: number): number {
  return ROW_TOP + row * ROW_STEP;
}

const EMBED_CELLS = 8;

export function TransformerFlow({
  prompt,
  answer,
  usage,
  cost,
  streaming,
  failed,
  temperature,
  topP,
}: TransformerFlowProps) {
  const rawId = useId();
  const arrowId = `tf-arrow-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const tailRef = useRef<HTMLPreElement | null>(null);

  const rows = useMemo(() => {
    const all = words(prompt);
    const list = all.slice(0, MAX_ROWS).map((word) => ({ label: clip(word, 8), seed: word }));
    const rest = all.length - list.length;
    if (rest > 0) list.push({ label: `+${rest} more`, seed: `rest:${rest}` });
    if (list.length === 0) list.push({ label: 'your prompt', seed: 'empty' });
    return list;
  }, [prompt]);

  const answerTail = useMemo(() => {
    const clean = answer.trim();
    if (!clean) return '';
    return clean.length > 420 ? `…${clean.slice(-420)}` : clean;
  }, [answer]);

  useEffect(() => {
    const element = tailRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [answerTail]);

  const live = streaming && !failed;
  const decoding = live && answerTail.length > 0;

  const usageLine = usage
    ? `${formatTokens(usage.prompt_tokens)} in · ${formatTokens(usage.completion_tokens)} out`
    : streaming
      ? 'waiting for usage'
      : 'no usage reported';
  const costLine = cost === null || cost === undefined ? 'cost pending' : formatUSD(cost);

  const attentionDots = useMemo(() => {
    const dots: { x: number; y: number; opacity: number; newest: boolean }[] = [];
    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        const visible = column <= row;
        dots.push({
          x: 274 + column * 12,
          y: 65 + row * 12,
          opacity: visible ? 0.3 + heat(`a${row}-${column}`) * 0.7 : 0.07,
          newest: row === 3,
        });
      }
    }
    return dots;
  }, []);

  const mlpColumns = useMemo(
    () => [
      {
        bars: Array.from({ length: 5 }, (_, index) => ({
          x: 156 + index * 9,
          height: 10 + heat(`in${index}`) * 20,
        })),
        width: 5,
        baseline: 172,
      },
      {
        bars: Array.from({ length: 9 }, (_, index) => ({
          x: 216 + index * 8,
          height: 14 + heat(`wide${index}`) * 30,
        })),
        width: 4,
        baseline: 176,
      },
      {
        bars: Array.from({ length: 5 }, (_, index) => ({
          x: 306 + index * 9,
          height: 10 + heat(`out${index}`) * 20,
        })),
        width: 5,
        baseline: 172,
      },
    ],
    [],
  );

  return (
    <div className="rounded-lg border border-line bg-surface/60 p-2">
      <div className="overflow-x-auto">
        <svg
          viewBox="0 0 640 262"
          className="h-auto w-full min-w-[440px]"
          role="img"
          aria-label="Animated diagram of the pipeline: prompt words become embeddings, pass through self-attention and the MLP, and finish as answer tokens."
        >
          <defs>
            <marker
              id={arrowId}
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="5"
              markerHeight="5"
              orient="auto"
            >
              <path d="M0 1 L7 4 L0 7 Z" fill="var(--muted)" />
            </marker>
          </defs>

          {/* Column titles */}
          <text x={8} y={13} fontSize={9} fontWeight={600} letterSpacing={1} fill="var(--muted)" fontFamily={SANS}>
            PROMPT
          </text>
          <text x={146} y={13} fontSize={9} fontWeight={600} letterSpacing={1} fill="var(--muted)" fontFamily={SANS}>
            TRANSFORMER BLOCK
          </text>
          <text x={394} y={13} fontSize={9} fontWeight={600} letterSpacing={1} fill="var(--muted)" fontFamily={SANS}>
            OUTPUT TOKENS
          </text>

          {/* Prompt words + embedding strips */}
          {rows.map((row, index) => {
            const y = rowY(index);
            return (
              <g key={`${row.seed}-${index}`}>
                <rect x={8} y={y} width={66} height={17} rx={4} fill="var(--raised)" />
                <text x={12} y={y + 12.5} fontSize={11.5} fill="var(--ink)" fontFamily={MONO}>
                  {row.label}
                </text>
                {Array.from({ length: EMBED_CELLS }, (_, cell) => (
                  <rect
                    key={cell}
                    x={78 + cell * 6}
                    y={y}
                    width={5}
                    height={17}
                    rx={1}
                    fill="var(--brand)"
                    opacity={0.12 + heat(`${row.seed}:${cell}`) * 0.78}
                  />
                ))}
              </g>
            );
          })}

          {/* Prompt to block */}
          <path d="M127 89 C136 89 130 74 138 74" fill="none" stroke="var(--line)" strokeWidth={2.5} />
          <path
            d="M127 89 C136 89 130 74 138 74"
            fill="none"
            stroke="var(--brand)"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeDasharray="3 5"
            markerEnd={`url(#${arrowId})`}
            className={live ? 'flow-path' : undefined}
            opacity={live ? 0.85 : 0.35}
          />

          {/* Transformer block */}
          <rect
            x={BLOCK.x}
            y={BLOCK.y}
            width={BLOCK.w}
            height={BLOCK.h}
            rx={12}
            fill="var(--raised)"
            opacity={0.35}
            stroke="var(--line)"
          />

          {/* Self-attention */}
          <rect
            x={ATTENTION.x}
            y={ATTENTION.y}
            width={ATTENTION.w}
            height={ATTENTION.h}
            rx={8}
            fill="var(--surface)"
            stroke="var(--line)"
          />
          {live ? (
            <rect
              x={ATTENTION.x}
              y={ATTENTION.y}
              width={ATTENTION.w}
              height={ATTENTION.h}
              rx={8}
              fill="none"
              stroke="var(--brand)"
              strokeWidth={1.5}
              className="tf-glow"
            />
          ) : null}
          <text x={154} y={58} fontSize={11} fontWeight={600} fill="var(--ink)" fontFamily={SANS}>
            Self-attention
          </text>
          {[
            { label: 'Q', color: '#818cf8' },
            { label: 'K', color: '#f472b6' },
            { label: 'V', color: '#34d399' },
          ].map((band, index) => (
            <g key={band.label}>
              <rect x={154} y={65 + index * 10} width={16} height={6} rx={1.5} fill={band.color} />
              <text x={175} y={70.5 + index * 10} fontSize={8.5} fontFamily={MONO} fill="var(--muted)">
                {band.label}
              </text>
            </g>
          ))}
          {attentionDots.map((dot) => (
            <circle
              key={`${dot.x}-${dot.y}`}
              cx={dot.x}
              cy={dot.y}
              r={2.8}
              fill="var(--brand)"
              opacity={dot.opacity}
              className={live && dot.newest ? 'attn-dot' : undefined}
              style={
                live && dot.newest ? { animationDelay: `${((dot.x - 274) / 12) * 0.12}s` } : undefined
              }
            />
          ))}

          {/* MLP */}
          <rect
            x={MLP.x}
            y={MLP.y}
            width={MLP.w}
            height={MLP.h}
            rx={8}
            fill="var(--surface)"
            stroke="var(--line)"
          />
          <text x={154} y={134} fontSize={11} fontWeight={600} fill="var(--ink)" fontFamily={SANS}>
            MLP
          </text>
          {mlpColumns.map((column, columnIndex) =>
            column.bars.map((bar, barIndex) => (
              <rect
                key={`${columnIndex}-${barIndex}`}
                x={bar.x}
                y={column.baseline - bar.height}
                width={column.width}
                height={bar.height}
                rx={1}
                fill="var(--brand)"
                opacity={0.55}
                className={live ? 'mlp-bar' : undefined}
                style={live ? { animationDelay: `${barIndex * 0.06}s` } : undefined}
              />
            )),
          )}
          <text x={204} y={178} fontSize={10} fill="var(--muted)" fontFamily={MONO}>
            ›
          </text>
          <text x={292} y={178} fontSize={10} fill="var(--muted)" fontFamily={MONO}>
            ›
          </text>

          {/* Block to output */}
          <path d="M376 72 C385 72 385 86 394 86" fill="none" stroke="var(--line)" strokeWidth={2.5} />
          <path
            d="M376 72 C385 72 385 86 394 86"
            fill="none"
            stroke="var(--brand)"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeDasharray="3 5"
            markerEnd={`url(#${arrowId})`}
            className={decoding ? 'flow-path' : undefined}
            opacity={decoding ? 0.85 : 0.35}
          />

          {/* Output pane */}
          <rect
            x={OUTPUT.x}
            y={OUTPUT.y}
            width={OUTPUT.w}
            height={OUTPUT.h}
            rx={10}
            fill="var(--surface)"
            stroke={failed ? 'var(--danger)' : 'var(--line)'}
          />
          <foreignObject
            x={OUTPUT.x + 10}
            y={OUTPUT.y + 10}
            width={OUTPUT.w - 20}
            height={OUTPUT.h - 20}
          >
            <div className="h-full w-full overflow-hidden">
              <pre
                ref={tailRef}
                className="m-0 h-full overflow-hidden p-0 font-mono text-[11.5px] leading-[1.45] break-words whitespace-pre-wrap text-ink"
              >
                {answerTail || (streaming ? '…' : 'no text')}
                {streaming ? <span className="trace-caret" aria-hidden="true" /> : null}
              </pre>
            </div>
          </foreignObject>

          {/* Loop back: every new token runs the block again */}
          <path
            d="M612 146 C612 190 598 226 566 226 L180 226 C156 226 146 220 146 210"
            fill="none"
            stroke="var(--line)"
            strokeWidth={2.5}
          />
          <path
            d="M612 146 C612 190 598 226 566 226 L180 226 C156 226 146 220 146 210"
            fill="none"
            stroke="var(--brand)"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeDasharray="3 5"
            markerEnd={`url(#${arrowId})`}
            className={decoding ? 'flow-path' : undefined}
            opacity={decoding ? 0.7 : 0.28}
          />
          <text x={148} y={248} fontSize={9.5} fill="var(--muted)" fontFamily={SANS}>
            Each new token runs the block again.
          </text>

          {/* Live numbers from the stream */}
          <text x={394} y={162} fontSize={9.5} fill="var(--muted)" fontFamily={MONO}>
            tokens {usageLine}
          </text>
          <text x={394} y={176} fontSize={9.5} fill="var(--muted)" fontFamily={MONO}>
            cost {costLine}
          </text>
          <text x={394} y={190} fontSize={9.5} fill="var(--muted)" fontFamily={MONO}>
            temp {temperature.toFixed(2)} · top-p {topP.toFixed(2)}
          </text>
        </svg>
      </div>

      <p className="mt-1.5 flex items-start gap-1 text-[10px] leading-snug text-muted">
        <InfoIcon width={11} height={11} className="mt-px shrink-0" />
        <span>
          Words and numbers come from this request. The blocks and colour strips are a diagram,
          not the model's own values.
        </span>
      </p>
    </div>
  );
}
