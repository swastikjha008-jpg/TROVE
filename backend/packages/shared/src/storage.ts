import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export interface StorageProvider {
  readonly kind: 'local' | 'pinata';
  put(data: Buffer, filename: string, contentType: string): Promise<{ cid: string }>;
  /** Read an ipfs:// URI with a size limit. */
  get(uri: string, maxBytes: number): Promise<Buffer>;
}

/** Content that can never become valid; retrying is pointless. */
export class PermanentStorageError extends Error {}

const localCidPattern = /^localmock-([0-9a-f]{64})$/;

export function parseIpfsUri(uri: string): string {
  const match = /^ipfs:\/\/([A-Za-z0-9-]+(?:\/[A-Za-z0-9._-]+)*)$/.exec(uri);
  if (!match || match[1]!.split('/').some((p) => p === '.' || p === '..')) {
    throw new PermanentStorageError('Only well-formed ipfs:// URIs are fetched');
  }
  return match[1]!;
}

/** Deterministic test adapter. Its CIDs are mock values and are not published to IPFS. */
export class LocalStorageProvider implements StorageProvider {
  readonly kind = 'local';
  constructor(private readonly dir: string) {}

  async put(data: Buffer): Promise<{ cid: string }> {
    const cid = `localmock-${createHash('sha256').update(data).digest('hex')}`;
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(resolve(this.dir), cid), data);
    return { cid };
  }

  async get(uri: string, maxBytes: number): Promise<Buffer> {
    const path = parseIpfsUri(uri);
    const expectedHash = localCidPattern.exec(path)?.[1];
    if (!expectedHash) throw new PermanentStorageError('Not a local mock CID');
    const data = await readFile(join(resolve(this.dir), path));
    if (data.length > maxBytes) throw new PermanentStorageError('Content too large');
    if (createHash('sha256').update(data).digest('hex') !== expectedHash) {
      throw new PermanentStorageError('Local content does not match its CID');
    }
    return data;
  }
}

export class PinataStorageProvider implements StorageProvider {
  readonly kind = 'pinata';
  constructor(
    private readonly jwt: string,
    private readonly gateway: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly localFallback?: LocalStorageProvider,
  ) {}

  async put(data: Buffer, filename: string, contentType: string): Promise<{ cid: string }> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(data)], { type: contentType }), filename);
    const res = await this.fetchImpl('https://api.pinata.cloud/pinning/pinFileToIPFS', {
      method: 'POST',
      headers: { authorization: `Bearer ${this.jwt}` },
      body: form,
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`Pinning provider returned ${res.status}`);
    const body = (await res.json()) as { IpfsHash?: unknown };
    if (typeof body.IpfsHash !== 'string') throw new Error('Pinning provider response had no CID');
    return { cid: body.IpfsHash };
  }

  async get(uri: string, maxBytes: number): Promise<Buffer> {
    const path = parseIpfsUri(uri);
    if (localCidPattern.test(path)) {
      if (!this.localFallback) throw new PermanentStorageError('Local mock CID unavailable');
      return this.localFallback.get(uri, maxBytes);
    }
    const base = new URL(this.gateway);
    let url = new URL(`/ipfs/${path}`, base);
    for (let hop = 0; hop < 4; hop++) {
      // Redirects are followed by hand so they cannot leave the configured gateway.
      const res = await this.fetchImpl(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status >= 300 && res.status < 400) {
        const next = new URL(res.headers.get('location') ?? '', url);
        const sameHost =
          next.hostname === base.hostname || next.hostname.endsWith(`.${base.hostname}`);
        if (next.protocol !== base.protocol || !sameHost)
          throw new Error('Gateway redirect rejected');
        url = next;
        continue;
      }
      if (!res.ok || !res.body) throw new Error(`Gateway returned ${res.status}`);
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.length;
        if (size > maxBytes) throw new PermanentStorageError('Content too large');
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    }
    throw new Error('Too many gateway redirects');
  }
}

export function createStorage(env: {
  STORAGE_PROVIDER: 'local' | 'pinata';
  PINATA_JWT?: string | undefined;
  IPFS_GATEWAY_URL: string;
  LOCAL_STORAGE_DIR: string;
}): StorageProvider {
  const local = new LocalStorageProvider(env.LOCAL_STORAGE_DIR);
  return env.STORAGE_PROVIDER === 'pinata'
    ? new PinataStorageProvider(env.PINATA_JWT!, env.IPFS_GATEWAY_URL, undefined, local)
    : local;
}
