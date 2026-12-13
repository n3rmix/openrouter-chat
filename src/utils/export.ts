import type { Message } from '../store/chatStore';

export interface ExportConversation {
  title: string;
  systemPrompt: string;
  createdAt: number;
  messages: Message[];
}

export interface ObsidianMeta {
  exportedAt?: string;
  sessionCost?: number;
}

const TAGS = ['openrouter', 'openrouter-chat'];

/** Quote and escape a value for a YAML frontmatter scalar. */
function yamlText(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ').trim()}"`;
}

function isoDate(timestamp: number): string {
  return new Date(timestamp).toISOString();
}

function modelsIn(conversation: ExportConversation): string[] {
  const seen = new Set<string>();
  for (const message of conversation.messages) {
    if (message.model) seen.add(message.model);
  }
  return [...seen];
}

function usageLine(message: Message): string | null {
  if (!message.usage) return null;
  const cost = message.cost ?? message.usage.cost;
  return [
    `${message.usage.prompt_tokens} in`,
    `${message.usage.completion_tokens} out`,
    `${message.usage.total_tokens} total`,
    cost !== undefined && cost !== null ? `$${cost.toFixed(6)}` : 'cost unknown',
  ].join(' · ');
}

/** Build an Obsidian callout. Body lines are prefixed so markdown stays valid. */
function callout(kind: string, title: string | null, body: string[], collapsed = false): string[] {
  const head = `> [!${kind}]${collapsed ? '-' : ''}${title ? ` ${title}` : ''}`;
  const quoted = body.flatMap((line) =>
    line.split('\n').map((part) => (part.length > 0 ? `> ${part}` : '>')),
  );
  return [head, ...quoted];
}

function conversationSections(conversation: ExportConversation, level: number): string[] {
  const heading = (depth: number) => '#'.repeat(depth);
  const models = modelsIn(conversation);
  const lines: string[] = [];

  lines.push(`${heading(level)} ${conversation.title}`, '');
  lines.push(
    `Created ${isoDate(conversation.createdAt)} · ${conversation.messages.length} messages · ` +
      `${models.length} model${models.length === 1 ? '' : 's'}`,
    '',
  );

  if (conversation.systemPrompt.trim()) {
    lines.push(`${heading(level + 1)} System prompt`, '');
    // Four backticks keep prompts that contain code fences intact.
    lines.push('````text', conversation.systemPrompt.trim(), '````', '');
  }

  for (const message of conversation.messages) {
    const who = message.role === 'user' ? 'You' : 'Assistant';
    lines.push(`${heading(level + 1)} ${who}`, '');
    if (message.role === 'assistant' && message.model) {
      lines.push(`Model: \`${message.model}\``, '');
    }
    lines.push(message.content.trim() || '_(empty)_', '');

    const usage = usageLine(message);
    if (usage) {
      lines.push(...callout('info', 'Usage', [usage], true), '');
    }
    if (message.stopped) {
      lines.push(...callout('warning', null, ['Stopped before the answer finished.']), '');
    }
    if (message.error) {
      lines.push(...callout('failure', 'Error', [message.error]), '');
    }
  }

  return lines;
}

/** One conversation as an Obsidian note: YAML frontmatter plus markdown body. */
export function conversationToObsidian(
  conversation: ExportConversation,
  meta: ObsidianMeta = {},
): string {
  const exportedAt = meta.exportedAt ?? new Date().toISOString();
  const models = modelsIn(conversation);
  const lines: string[] = [
    '---',
    `title: ${yamlText(conversation.title)}`,
    `created: "${isoDate(conversation.createdAt)}"`,
    `exported: "${exportedAt}"`,
    `messages: ${conversation.messages.length}`,
  ];
  if (models.length > 0) {
    lines.push('models:');
    for (const model of models) lines.push(`  - ${yamlText(model)}`);
  }
  if (typeof meta.sessionCost === 'number') {
    lines.push(`session_cost_usd: ${meta.sessionCost.toFixed(6)}`);
  }
  lines.push('tags:');
  for (const tag of TAGS) lines.push(`  - ${tag}`);
  lines.push('---', '');

  lines.push(...conversationSections(conversation, 1));
  return `${lines.join('\n').trimEnd()}\n`;
}

/** Every conversation in one Obsidian note, each chat as its own section. */
export function conversationsToObsidian(
  conversations: ExportConversation[],
  meta: ObsidianMeta = {},
): string {
  const exportedAt = meta.exportedAt ?? new Date().toISOString();
  const lines: string[] = [
    '---',
    'title: "OpenRouter chats"',
    `exported: "${exportedAt}"`,
    `chats: ${conversations.length}`,
  ];
  if (typeof meta.sessionCost === 'number') {
    lines.push(`session_cost_usd: ${meta.sessionCost.toFixed(6)}`);
  }
  lines.push('tags:');
  for (const tag of TAGS) lines.push(`  - ${tag}`);
  lines.push('---', '', '# OpenRouter chats', '');
  lines.push(
    `${conversations.length} chat${conversations.length === 1 ? '' : 's'} exported ${exportedAt}.`,
    '',
  );

  for (const conversation of conversations) {
    lines.push('---', '', ...conversationSections(conversation, 2), '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

/** File name that Obsidian and Windows both accept; keeps case and spaces. */
export function safeNoteName(title: string): string {
  const base = title
    .replace(/[\\/:*?"<>|#^[\]]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s-]+$/g, '')
    .slice(0, 80)
    .trim();
  return base || 'OpenRouter chat';
}

export function conversationToJson(
  conversation: ExportConversation,
  meta: { exportedAt: string; sessionCost: number },
): string {
  return JSON.stringify(
    {
      exportedAt: meta.exportedAt,
      application: 'OpenRouter Chat',
      title: conversation.title,
      systemPrompt: conversation.systemPrompt,
      createdAt: new Date(conversation.createdAt).toISOString(),
      sessionCostUsd: meta.sessionCost,
      messages: conversation.messages.map((message) => ({
        role: message.role,
        content: message.content,
        model: message.model ?? null,
        createdAt: new Date(message.createdAt).toISOString(),
        usage: message.usage ?? null,
        costUsd: message.cost ?? null,
        generationId: message.generationId ?? null,
        stopped: message.stopped ?? false,
        error: message.error ?? null,
      })),
    },
    null,
    2,
  );
}

export function conversationToMarkdown(conversation: ExportConversation): string {
  const lines: string[] = [`# ${conversation.title}`, ''];
  if (conversation.systemPrompt.trim()) {
    lines.push('**System prompt**', '', '```text', conversation.systemPrompt.trim(), '```', '');
  }
  for (const message of conversation.messages) {
    const who = message.role === 'user' ? 'User' : 'Assistant';
    const model = message.model ? ` · \`${message.model}\`` : '';
    lines.push(`## ${who}${model}`, '');
    lines.push(message.content || '_(empty)_', '');
    const usage = usageLine(message);
    if (usage) lines.push(`> ${usage}`, '');
    if (message.error) lines.push(`> Error: ${message.error}`, '');
  }
  return lines.join('\n');
}

export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function safeFilename(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'conversation';
}
