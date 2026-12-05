import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv, apiEnvSchema } from '@trove/config';
import {
  createStorage,
  LocalStorageProvider,
  parseIpfsUri,
  PermanentStorageError,
  PinataStorageProvider,
} from '@trove/shared/storage';
import { describe, expect, it } from 'vitest';

const respond = (res: () => Response) =>
  new PinataStorageProvider('jwt', 'https://gateway.example', (async () => res()) as typeof fetch);

describe('IPFS safety', () => {
  it('refuses non-IPFS and traversal URIs (SSRF)', () => {
    for (const uri of [
      'http://169.254.169.254/',
      'file:///etc/passwd',
      'ipfs://a/../b',
      'ipfs://@evil.com',
    ]) {
      expect(() => parseIpfsUri(uri), uri).toThrow(PermanentStorageError);
    }
    expect(parseIpfsUri('ipfs://QmAbc/1.json')).toBe('QmAbc/1.json');
  });
  it('rejects off-gateway redirects', async () => {
    const p = respond(
      () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } }),
    );
    await expect(p.get('ipfs://QmAbc', 10)).rejects.toThrow('redirect rejected');
  });
  it('enforces the size limit', async () => {
    await expect(
      respond(() => new Response('x'.repeat(50))).get('ipfs://QmAbc', 10),
    ).rejects.toThrow('too large');
  });
  it('surfaces provider failures', async () => {
    await expect(
      respond(() => new Response('', { status: 500 })).put(Buffer.from('a'), 'a', 'image/png'),
    ).rejects.toThrow('500');
  });
  it('reads Sunband’s bundled preview media while retaining Pinata for uploads', async () => {
    const storage = createStorage({
      STORAGE_PROVIDER: 'pinata',
      PINATA_JWT: 'fixture',
      IPFS_GATEWAY_URL: 'https://gateway.invalid',
      LOCAL_STORAGE_DIR: fileURLToPath(new URL('../../../public-sepolia-media/', import.meta.url)),
    });
    const uri = 'ipfs://localmock-72ea9e8b549820537d63ab173c81b59c526e17f242be1ef1d4be07bd890dc44e';
    const metadata = JSON.parse((await storage.get(uri, 65_536)).toString()) as {
      name: string;
      image: string;
    };
    expect(storage.kind).toBe('pinata');
    expect(metadata.name).toBe('Sunband');
    expect((await storage.get(metadata.image, 4_194_304)).subarray(0, 3)).toEqual(
      Buffer.from([0xff, 0xd8, 0xff]),
    );
  });
  it('rejects local media that does not match its content hash', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'trove-content-'));
    try {
      const cid = 'localmock-' + '0'.repeat(64);
      await writeFile(join(dir, cid), 'incorrect content');
      await expect(new LocalStorageProvider(dir).get(`ipfs://${cid}`, 1024)).rejects.toThrow(
        'does not match its CID',
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('environment', () => {
  it('prefers the injected Render port and validates its range', () => {
    expect(loadEnv(apiEnvSchema, { PORT: '10000', API_PORT: '4000' }).API_PORT).toBe(10000);
    expect(loadEnv(apiEnvSchema, { API_PORT: '4001' }).API_PORT).toBe(4001);
    expect(() => loadEnv(apiEnvSchema, { PORT: '65536' })).toThrow('API_PORT');
  });
  it('requires real secrets where needed', () => {
    expect(() => loadEnv(apiEnvSchema, { STORAGE_PROVIDER: 'pinata' })).toThrow('PINATA_JWT');
    expect(() => loadEnv(apiEnvSchema, { NODE_ENV: 'production' })).toThrow('SESSION_SECRET');
    expect(() => loadEnv(apiEnvSchema, { CHAIN_ID: '1' })).toThrow('Invalid environment');
  });
  it('treats blank optional values as unset', () => {
    const env = loadEnv(apiEnvSchema, {
      DEPLOYMENT_START_BLOCK: '',
      COLLECTION_FACTORY_ADDRESS: '',
    });
    expect(env.DEPLOYMENT_START_BLOCK).toBeUndefined();
    expect(env.COLLECTION_FACTORY_ADDRESS).toBeUndefined();
  });
});
