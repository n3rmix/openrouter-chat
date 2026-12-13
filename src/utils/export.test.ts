import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  conversationToObsidian,
  conversationsToObsidian,
  obsidianClipboardUri,
  obsidianNoteUri,
  openInObsidian,
  safeNoteName,
  type ExportConversation,
} from './export';

function sample(title = 'Cost "math" & SSE'): ExportConversation {
  return {
    title,
    systemPrompt: 'Be brief.',
    createdAt: Date.UTC(2026, 11, 13, 10, 0, 0),
    messages: [
      { id: 'm1', role: 'user', content: 'Hi', createdAt: 0 },
      {
        id: 'm2',
        role: 'assistant',
        content: 'Hello\n\n```ts\nconst a = 1;\n```',
        createdAt: 0,
        model: 'openai/gpt-4o-mini',
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, cost: 0.0001 },
        cost: 0.0001,
      },
    ],
  };
}

describe('conversationToObsidian', () => {
  const note = conversationToObsidian(sample(), {
    exportedAt: '2026-12-13T12:00:00.000Z',
    sessionCost: 0.008859,
  });

  it('starts with YAML frontmatter', () => {
    expect(note.startsWith('---\n')).toBe(true);
    const frontmatter = note.slice(4, note.indexOf('\n---\n'));
    expect(frontmatter).toContain('title: "Cost \\"math\\" & SSE"');
    expect(frontmatter).toContain('exported: "2026-12-13T12:00:00.000Z"');
    expect(frontmatter).toContain('messages: 2');
    expect(frontmatter).toContain('  - "openai/gpt-4o-mini"');
    expect(frontmatter).toContain('session_cost_usd: 0.008859');
    expect(frontmatter).toContain('  - openrouter');
  });

  it('writes the title, system prompt and both turns', () => {
    expect(note).toContain('\n# Cost "math" & SSE\n');
    expect(note).toContain('## System prompt');
    expect(note).toContain('````text\nBe brief.\n````');
    expect(note).toContain('## You');
    expect(note).toContain('## Assistant');
    expect(note).toContain('Model: `openai/gpt-4o-mini`');
    expect(note).toContain('```ts\nconst a = 1;\n```');
  });

  it('adds a collapsed usage callout with tokens and cost', () => {
    expect(note).toContain('> [!info]- Usage');
    expect(note).toContain('> 10 in · 5 out · 15 total · $0.000100');
  });

  it('ends with a single newline', () => {
    expect(note.endsWith('\n')).toBe(true);
    expect(note.endsWith('\n\n')).toBe(false);
  });
});

describe('conversationsToObsidian', () => {
  const bundle = conversationsToObsidian([sample('First chat'), sample('Second chat')], {
    exportedAt: '2026-12-13T12:00:00.000Z',
  });

  it('has one frontmatter block and a bundle title', () => {
    expect(bundle.match(/^title: /gm)?.length).toBe(1);
    expect(bundle).toContain('# OpenRouter chats');
    expect(bundle).toContain('2 chats exported');
  });

  it('keeps every chat as its own section', () => {
    expect(bundle).toContain('\n## First chat\n');
    expect(bundle).toContain('\n## Second chat\n');
    expect(bundle.match(/### Assistant/g)?.length).toBe(2);
  });
});

describe('obsidianNoteUri', () => {
  it('builds an obsidian://new link with the note name and body', () => {
    const uri = obsidianNoteUri('My chat', '# Hi\n\n- a & b');
    expect(uri.startsWith('obsidian://new?')).toBe(true);
    expect(uri).toContain('name=My%20chat');
    expect(uri).toContain('content=%23%20Hi%0A%0A-%20a%20%26%20b');
    expect(uri).not.toContain('vault=');
  });

  it('adds the vault only when one is given', () => {
    expect(obsidianNoteUri('n', 'c', 'My Vault')).toContain('vault=My%20Vault&');
    expect(obsidianNoteUri('n', 'c', '   ')).not.toContain('vault=');
  });
});

describe('obsidianClipboardUri', () => {
  it('ends with the bare clipboard flag', () => {
    const uri = obsidianClipboardUri('My chat');
    expect(uri.startsWith('obsidian://new?')).toBe(true);
    expect(uri).toContain('name=My%20chat');
    expect(uri.endsWith('&clipboard')).toBe(true);
    expect(uri.length).toBeLessThan(500);
  });
});

describe('openInObsidian', () => {
  const opened: string[] = [];

  function stubDom() {
    vi.stubGlobal('document', {
      createElement: () => ({
        rel: '',
        set href(value: string) {
          opened.push(value);
        },
        click: () => {},
        remove: () => {},
      }),
      body: { appendChild: () => {} },
    });
  }

  function stubClipboard(writeText: (text: string) => Promise<void>) {
    vi.stubGlobal('navigator', { clipboard: { writeText } });
  }

  afterEach(() => {
    opened.length = 0;
    vi.unstubAllGlobals();
  });

  it('puts the body on the clipboard so long notes still open', async () => {
    stubDom();
    const written: string[] = [];
    stubClipboard(async (text) => {
      written.push(text);
    });
    const longNote = `# Chat\n\n${'word '.repeat(5000)}`;

    await expect(openInObsidian('Long chat', longNote)).resolves.toBe('clipboard');
    expect(written).toEqual([longNote]);
    expect(opened).toHaveLength(1);
    expect(opened[0]).toContain('&clipboard');
    expect(opened[0].length).toBeLessThan(1000);
  });

  it('falls back to a content link when the clipboard is blocked', async () => {
    stubDom();
    stubClipboard(async () => {
      throw new Error('blocked');
    });

    await expect(openInObsidian('Short chat', 'Hi')).resolves.toBe('link');
    expect(opened[0]).toContain('content=Hi');
  });

  it('reports too-long when the clipboard is blocked and the note is large', async () => {
    stubDom();
    stubClipboard(async () => {
      throw new Error('blocked');
    });

    await expect(openInObsidian('Big chat', 'word '.repeat(5000))).resolves.toBe('too-long');
    expect(opened).toHaveLength(0);
  });
});

describe('safeNoteName', () => {
  it('removes characters Obsidian and Windows reject', () => {
    expect(safeNoteName('a/b:c*d?e"f<g>h|i#j^k[l]m')).toBe('a-b-c-d-e-f-g-h-i-j-k-l-m');
  });

  it('keeps case and spaces', () => {
    expect(safeNoteName('OpenRouter Chat notes')).toBe('OpenRouter Chat notes');
  });

  it('falls back for empty input', () => {
    expect(safeNoteName('   ')).toBe('OpenRouter chat');
    expect(safeNoteName('///')).toBe('OpenRouter chat');
  });
});
