/** Identify an image from its leading bytes. SVG and everything else is rejected. */
export function detectImage(data: Buffer): { type: string; ext: string } | null {
  const starts = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return { type: 'image/png', ext: 'png' };
  if (starts(0xff, 0xd8, 0xff)) return { type: 'image/jpeg', ext: 'jpg' };
  const head = data.subarray(0, 12).toString('latin1');
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a'))
    return { type: 'image/gif', ext: 'gif' };
  if (head.startsWith('RIFF') && head.slice(8) === 'WEBP')
    return { type: 'image/webp', ext: 'webp' };
  return null;
}
