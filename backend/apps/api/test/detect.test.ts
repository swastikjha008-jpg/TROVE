import { describe, expect, it } from 'vitest';
import { openApiDocument, routeSpecs } from '../src/openapi.js';
import { detectImage } from '../src/services/uploads.js';

describe('detectImage', () => {
  it('accepts the four supported formats by magic bytes', () => {
    expect(detectImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.type).toBe(
      'image/png',
    );
    expect(detectImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.type).toBe('image/jpeg');
    expect(detectImage(Buffer.from('GIF89a....'))?.type).toBe('image/gif');
    expect(detectImage(Buffer.from('RIFF0000WEBP'))?.type).toBe('image/webp');
  });
  it('rejects SVG, HTML and empty input', () => {
    for (const s of ['<svg></svg>', '<!doctype html>', ''])
      expect(detectImage(Buffer.from(s))).toBeNull();
  });
});

describe('openapi', () => {
  it('documents every route spec', () => {
    const paths = openApiDocument().paths;
    for (const [method, path] of routeSpecs) expect(paths[path]?.[method]).toBeDefined();
  });
});
