import { describe, expect, it } from 'vitest';
import { addTextAttachments, MAX_FILES, type TextAttachment } from './attachments';

function file(name: string, body: string, type = ''): File {
  return new File([body], name, { type });
}

describe('addTextAttachments', () => {
  it('reads a text file', async () => {
    const { attachments, errors } = await addTextAttachments([file('notes.md', '# Hi')], []);
    expect(errors).toEqual([]);
    expect(attachments).toHaveLength(1);
    expect(attachments[0]).toMatchObject({ name: 'notes.md', size: 4, text: '# Hi' });
  });

  it('accepts files by MIME type even without an extension', async () => {
    const { attachments, errors } = await addTextAttachments(
      [file('README', 'text body', 'text/plain')],
      [],
    );
    expect(errors).toEqual([]);
    expect(attachments).toHaveLength(1);
  });

  it('rejects binary files', async () => {
    const { attachments, errors } = await addTextAttachments([file('a.json', '{"a":"\u0000"}')], []);
    expect(attachments).toHaveLength(0);
    expect(errors[0]).toMatch(/binary/i);
  });

  it('rejects unsupported extensions', async () => {
    const { attachments, errors } = await addTextAttachments([file('photo.png', 'not really')], []);
    expect(attachments).toHaveLength(0);
    expect(errors[0]).toMatch(/only text files/i);
  });

  it('rejects files above the size cap', async () => {
    const { errors } = await addTextAttachments([file('big.txt', 'x'.repeat(33_000))], []);
    expect(errors[0]).toMatch(/larger than/i);
  });

  it('caps the number of files', async () => {
    const existing: TextAttachment[] = Array.from({ length: MAX_FILES }, (_, index) => ({
      id: `f${index}`,
      name: `f${index}.txt`,
      size: 1,
      text: 'x',
    }));
    const { attachments, errors } = await addTextAttachments([file('extra.txt', 'x')], existing);
    expect(attachments).toHaveLength(MAX_FILES);
    expect(errors[0]).toMatch(/Only 3 files/);
  });
});
