import type {
  RawAnnotation,
  ReasoningDetail,
  SourceLink,
  ToolCallDelta,
  ToolCallRecord,
} from '../api/types';

/** Tool call deltas arrive in pieces; merge them by index. */
export function mergeToolCalls(
  current: ToolCallRecord[],
  deltas: ToolCallDelta[] | undefined,
): ToolCallRecord[] {
  if (!deltas || deltas.length === 0) return current;
  const byIndex = new Map<number, ToolCallRecord>();
  current.forEach((call, index) => byIndex.set(index, { ...call }));

  for (const delta of deltas) {
    const index = typeof delta.index === 'number' ? delta.index : byIndex.size;
    const existing = byIndex.get(index) ?? {
      id: delta.id ?? `tool_${index}`,
      name: '',
      arguments: '',
    };
    byIndex.set(index, {
      id: delta.id ?? existing.id,
      name: delta.function?.name ?? existing.name,
      arguments: existing.arguments + (delta.function?.arguments ?? ''),
    });
  }

  return [...byIndex.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, call]) => call)
    .filter((call) => call.name.length > 0 || call.arguments.length > 0);
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** Collect unique http(s) citations from stream annotations. */
export function annotationSources(
  current: SourceLink[],
  annotations: RawAnnotation[] | undefined,
): SourceLink[] {
  if (!annotations || annotations.length === 0) return current;
  const byUrl = new Map(current.map((source) => [source.url, source]));
  for (const annotation of annotations) {
    const url = annotation.url ?? annotation.url_citation?.url;
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const title =
      annotation.title?.trim() ||
      annotation.url_citation?.title?.trim() ||
      hostOf(url);
    if (!byUrl.has(url)) byUrl.set(url, { url, title });
  }
  return [...byUrl.values()];
}

/** Reasoning text for one chunk: prefer the plain field, else reasoning_details. */
export function reasoningText(delta: {
  reasoning?: string | null;
  reasoning_details?: ReasoningDetail[];
}): string {
  if (typeof delta.reasoning === 'string' && delta.reasoning.length > 0) {
    return delta.reasoning;
  }
  const details = delta.reasoning_details;
  if (!details || details.length === 0) return '';
  return details
    .filter(
      (detail) =>
        (detail.type === 'reasoning.text' || detail.type === 'summary_text') &&
        typeof detail.text === 'string',
    )
    .map((detail) => detail.text ?? '')
    .join('');
}
