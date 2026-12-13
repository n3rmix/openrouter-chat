import { describe, expect, it } from 'vitest';
import { annotationSources, mergeToolCalls, reasoningText } from './streamParts';

describe('reasoningText', () => {
  it('reads the plain reasoning field', () => {
    expect(reasoningText({ reasoning: 'Think ' })).toBe('Think ');
  });

  it('falls back to reasoning_details text entries', () => {
    expect(
      reasoningText({
        reasoning_details: [
          { type: 'reasoning.text', text: 'First. ' },
          { type: 'reasoning.text', text: 'Second.' },
          { type: 'reasoning.summary', text: 'ignored' },
        ],
      }),
    ).toBe('First. Second.');
  });

  it('returns nothing for empty deltas', () => {
    expect(reasoningText({})).toBe('');
    expect(reasoningText({ reasoning: null, reasoning_details: [] })).toBe('');
  });

  it('prefers the plain field when both are present', () => {
    expect(
      reasoningText({ reasoning: 'a', reasoning_details: [{ type: 'reasoning.text', text: 'b' }] }),
    ).toBe('a');
  });
});

describe('mergeToolCalls', () => {
  it('builds a tool call from split deltas', () => {
    let calls = mergeToolCalls([], [
      { index: 0, id: 'call_1', function: { name: 'web_search', arguments: '{"q":' } },
    ]);
    calls = mergeToolCalls(calls, [{ index: 0, function: { arguments: '"sse"}' } }]);
    expect(calls).toEqual([
      { id: 'call_1', name: 'web_search', arguments: '{"q":"sse"}' },
    ]);
  });

  it('keeps several calls in index order', () => {
    const calls = mergeToolCalls([], [
      { index: 1, id: 'b', function: { name: 'read_file', arguments: '{}' } },
      { index: 0, id: 'a', function: { name: 'list_files', arguments: '{}' } },
    ]);
    expect(calls.map((call) => call.name)).toEqual(['list_files', 'read_file']);
  });

  it('returns the same list when there are no deltas', () => {
    const current = [{ id: 'a', name: 'x', arguments: '' }];
    expect(mergeToolCalls(current, undefined)).toBe(current);
    expect(mergeToolCalls(current, [])).toBe(current);
  });

  it('drops empty entries', () => {
    expect(mergeToolCalls([], [{ index: 0 }])).toEqual([]);
  });
});

describe('annotationSources', () => {
  it('reads url_citation objects', () => {
    const sources = annotationSources([], [
      { type: 'url_citation', url_citation: { url: 'https://openrouter.ai/docs', title: 'Docs' } },
    ]);
    expect(sources).toEqual([{ url: 'https://openrouter.ai/docs', title: 'Docs' }]);
  });

  it('reads flat annotations and de-duplicates by URL', () => {
    const sources = annotationSources(
      [{ url: 'https://a.test/x', title: 'A' }],
      [
        { url: 'https://a.test/x', title: 'A again' },
        { url: 'https://b.test/y' },
      ],
    );
    expect(sources).toEqual([
      { url: 'https://a.test/x', title: 'A' },
      { url: 'https://b.test/y', title: 'b.test' },
    ]);
  });

  it('rejects non-http URLs', () => {
    const sources = annotationSources([], [
      { url: 'javascript:alert(1)' },
      { url: 'data:text/html,x' },
    ]);
    expect(sources).toEqual([]);
  });
});
