import { newId } from './storage';

export const MAX_FILES = 3;
export const MAX_FILE_CHARS = 32_000;
export const MAX_TOTAL_CHARS = 64_000;

export interface TextAttachment {
  id: string;
  name: string;
  size: number;
  text: string;
}

export interface AttachmentResult {
  attachments: TextAttachment[];
  errors: string[];
}

const TEXT_EXTENSIONS = new Set([
  'md', 'markdown', 'txt', 'text', 'json', 'jsonl', 'csv', 'tsv', 'log',
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'rb', 'go', 'rs', 'java',
  'kt', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'sh', 'bash', 'zsh', 'ps1',
  'sql', 'yaml', 'yml', 'toml', 'ini', 'xml', 'html', 'htm', 'css', 'scss',
  'vue', 'svelte',
]);

function looksLikeText(file: File): boolean {
  if (file.type.startsWith('text/')) return true;
  if (file.type === 'application/json' || file.type === 'application/xml') return true;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return TEXT_EXTENSIONS.has(ext);
}

function extensionOf(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

/**
 * Read text files the user picked. Files are sent as text inside the message,
 * so binary files and very large files are rejected with a readable reason.
 */
export async function addTextAttachments(
  files: File[],
  current: TextAttachment[],
): Promise<AttachmentResult> {
  const attachments = [...current];
  const errors: string[] = [];
  let total = attachments.reduce((sum, file) => sum + file.text.length, 0);

  for (const file of files) {
    if (attachments.length >= MAX_FILES) {
      errors.push(`Only ${MAX_FILES} files per message.`);
      break;
    }
    const ext = extensionOf(file.name);
    if (!looksLikeText(file) || ext === '') {
      errors.push(`${file.name}: only text files are supported.`);
      continue;
    }
    if (file.size > MAX_FILE_CHARS) {
      errors.push(`${file.name} is larger than ${Math.round(MAX_FILE_CHARS / 1000)} KB.`);
      continue;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      errors.push(`${file.name}: the browser could not read this file.`);
      continue;
    }
    if (text.includes('\u0000')) {
      errors.push(`${file.name}: this looks like a binary file.`);
      continue;
    }
    if (text.length > MAX_FILE_CHARS) {
      errors.push(`${file.name} is larger than ${Math.round(MAX_FILE_CHARS / 1000)} KB.`);
      continue;
    }
    if (total + text.length > MAX_TOTAL_CHARS) {
      errors.push(`Attachments are limited to ${Math.round(MAX_TOTAL_CHARS / 1000)} KB per message.`);
      break;
    }
    total += text.length;
    attachments.push({ id: newId('file'), name: file.name, size: text.length, text });
  }

  return { attachments, errors };
}

/** Inline file text for the API request. */
export function attachmentBlock(attachments: TextAttachment[]): string {
  if (attachments.length === 0) return '';
  return attachments
    .map((file) => `--- File: ${file.name} ---\n${file.text}`)
    .join('\n\n');
}
