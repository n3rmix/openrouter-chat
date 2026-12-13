export interface SSEEvent {
  event?: string;
  data: string;
  id?: string;
  retry?: number;
}

/**
 * Incremental Server-Sent Events parser.
 *
 * Handles:
 * - chunks that split a line, including CRLF split across two chunks
 * - comment lines such as `: OPENROUTER PROCESSING`
 * - multi-line `data:` fields joined with "\n"
 * - `[DONE]` sentinels (returned as a normal data event)
 */
export class SSEParser {
  private buffer = '';
  private dataLines: string[] = [];
  private eventName: string | undefined;
  private lastId: string | undefined;
  private retry: number | undefined;

  feed(chunk: string): SSEEvent[] {
    this.buffer += chunk;
    const events: SSEEvent[] = [];
    for (const line of this.takeLines()) {
      this.consumeLine(line, events);
    }
    return events;
  }

  /** Emit any event left without a trailing blank line. */
  flush(): SSEEvent[] {
    const events: SSEEvent[] = [];
    if (this.buffer.length > 0) {
      const rest = this.buffer;
      this.buffer = '';
      this.consumeLine(rest, events);
    }
    this.dispatch(events);
    return events;
  }

  private takeLines(): string[] {
    const out: string[] = [];
    let start = 0;
    let i = 0;
    while (i < this.buffer.length) {
      const ch = this.buffer[i];
      if (ch === '\n') {
        out.push(this.buffer.slice(start, i));
        i += 1;
        start = i;
      } else if (ch === '\r') {
        if (i + 1 >= this.buffer.length) break; // wait for the next chunk
        out.push(this.buffer.slice(start, i));
        i += this.buffer[i + 1] === '\n' ? 2 : 1;
        start = i;
      } else {
        i += 1;
      }
    }
    this.buffer = this.buffer.slice(start);
    return out;
  }

  private consumeLine(line: string, events: SSEEvent[]): void {
    if (line === '') {
      this.dispatch(events);
      return;
    }
    if (line.startsWith(':')) return; // comment / keep-alive

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    switch (field) {
      case 'data':
        this.dataLines.push(value);
        break;
      case 'event':
        this.eventName = value;
        break;
      case 'id':
        if (!value.includes('\0')) this.lastId = value;
        break;
      case 'retry': {
        const n = Number(value);
        if (Number.isFinite(n)) this.retry = n;
        break;
      }
      default:
        break; // unknown fields are ignored per spec
    }
  }

  private dispatch(events: SSEEvent[]): void {
    if (this.dataLines.length === 0 && this.eventName === undefined) {
      return;
    }
    events.push({
      data: this.dataLines.join('\n'),
      ...(this.eventName !== undefined ? { event: this.eventName } : {}),
      ...(this.lastId !== undefined ? { id: this.lastId } : {}),
      ...(this.retry !== undefined ? { retry: this.retry } : {}),
    });
    this.dataLines = [];
    this.eventName = undefined;
  }
}

/** Convenience wrapper for tests and non-streaming use. */
export function parseSSE(input: string): SSEEvent[] {
  const parser = new SSEParser();
  const events = parser.feed(input);
  return events.concat(parser.flush());
}
