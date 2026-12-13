import { describe, expect, it } from 'vitest';
import {
  conversationToObsidian,
  conversationsToObsidian,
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
