/**
 * The image's MIME type from its first bytes (its signature), or null when it
 * isn't PNG, JPEG, WebP or GIF. The type the browser declares is not used.
 */
export function detectImageType(data: Buffer): string | null {
  const starts = (bytes: number[], offset = 0) =>
    data.length >= offset + bytes.length && bytes.every((byte, i) => data[offset + i] === byte);
  const ascii = (text: string, offset = 0) => starts([...Buffer.from(text, 'ascii')], offset);

  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (ascii('GIF87a') || ascii('GIF89a')) return 'image/gif';
  if (ascii('RIFF') && ascii('WEBP', 8)) return 'image/webp';
  return null;
}
