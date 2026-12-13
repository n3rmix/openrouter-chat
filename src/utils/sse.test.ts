import { describe, expect, it } from 'vitest';
import { parseSSE, SSEParser } from './sse';

describe('SSEParser', () => {
  it('parses a simple data event', () => {
    const events = parseSSE('data: hello\n\n');
    expect(events).toEqual([{ data: 'hello' }]);
  });

  it('ignores comment and keep-alive lines', () => {
    const events = parseSSE(': OPENROUTER PROCESSING\n\ndata: {"ok":true}\n\n');
    expect(events).toEqual([{ data: '{"ok":true}' }]);
  });

  it('joins multi-line data with a newline', () => {
    const events = parseSSE('data: line one\ndata: line two\n\n');
    expect(events).toEqual([{ data: 'line one\nline two' }]);
  });

  it('keeps the [DONE] sentinel as a data event', () => {
    const events = parseSSE('data: [DONE]\n\n');
    expect(events).toEqual([{ data: '[DONE]' }]);
  });

  it('parses event, id and retry fields', () => {
    const events = parseSSE('event: ping\nid: 42\nretry: 1500\ndata: x\n\n');
    expect(events).toEqual([{ data: 'x', event: 'ping', id: '42', retry: 1500 }]);
  });

  it('handles a chunk that splits a JSON payload', () => {
    const parser = new SSEParser();
    expect(parser.feed('data: {"choi')).toEqual([]);
    expect(parser.feed('ces":[{"delta":{"content":"Hi"}}]}\n\n')).toEqual([
      { data: '{"choices":[{"delta":{"content":"Hi"}}]}' },
    ]);
  });

  it('handles CRLF split across two chunks', () => {
    const parser = new SSEParser();
    expect(parser.feed('data: one\r')).toEqual([]);
    expect(parser.feed('\ndata: two\r\n\r\n')).toEqual([{ data: 'one\ntwo' }]);
  });

  it('flushes an event without a trailing blank line', () => {
    const parser = new SSEParser();
    expect(parser.feed('data: last')).toEqual([]);
    expect(parser.flush()).toEqual([{ data: 'last' }]);
  });

  it('does not emit an event for a bare blank line', () => {
    expect(parseSSE('\n\n\n')).toEqual([]);
  });

  it('emits many events from one chunk in order', () => {
    const events = parseSSE('data: a\n\ndata: b\n\ndata: c\n\n');
    expect(events.map((event) => event.data)).toEqual(['a', 'b', 'c']);
  });

  it('keeps a pending event when only a comment arrives', () => {
    const parser = new SSEParser();
    expect(parser.feed(': OPENROUTER PROCESSING\n\n')).toEqual([]);
    expect(parser.feed('data: ok\n\n')).toEqual([{ data: 'ok' }]);
  });
});
