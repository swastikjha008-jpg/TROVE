import type {
  ActivityDto,
  ApiResponse,
  CollectionDto,
  ListingDto,
  ListingQuery,
  MetadataInput,
  NftDto,
  NftQuery,
  UserDto,
} from '@trove/shared';

export class TroveApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Typed client for the TROVE REST API. Browser and Node compatible. */
export function createTroveClient(baseUrl: string, fetchImpl: typeof fetch = fetch) {
  let csrfToken: string | undefined;
  let authRevision = 0;
  const base = baseUrl.replace(/\/$/, '');

  async function call<T>(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (csrfToken) headers.set('x-csrf-token', csrfToken);
    let res: Response;
    try {
      res = await fetchImpl(`${base}${path}`, { ...init, headers, credentials: 'include' });
    } catch {
      throw new TroveApiError('NETWORK_ERROR', 'Could not reach the API', 0);
    }
    const body = (await res.json().catch(() => null)) as ApiResponse<T> | null;
    if (!body) throw new TroveApiError('BAD_RESPONSE', 'Response was not JSON', res.status);
    if (!body.success) throw new TroveApiError(body.error.code, body.error.message, res.status);
    return body;
  }
  const get = async <T>(path: string, query: object = {}) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, String(v));
    return (await call<T>(`${path}${params.size ? `?${params}` : ''}`)).data;
  };
  const page = async <T>(path: string, query: object = {}): Promise<Page<T>> => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, String(v));
    const body = await call<T[]>(`${path}${params.size ? `?${params}` : ''}`);
    return { items: body.data, nextCursor: (body.meta.nextCursor as string | null) ?? null };
  };
  const send = async <T>(method: string, path: string, json?: unknown) =>
    (
      await call<T>(path, {
        method,
        ...(json === undefined
          ? {}
          : { body: JSON.stringify(json), headers: { 'content-type': 'application/json' } }),
      })
    ).data;
  const v1 = '/api/v1';
  const e = encodeURIComponent;
  const nftPath = (chainId: number, c: string, id: string) =>
    `${v1}/nfts/${chainId}/${e(c)}/${e(id)}`;

  return {
    auth: {
      nonce: () => get<{ nonce: string }>(`${v1}/auth/nonce`),
      async verify(message: string, signature: string) {
        authRevision++;
        const data = await send<{ walletAddress: string; csrfToken: string }>(
          'POST',
          `${v1}/auth/verify`,
          { message, signature },
        );
        authRevision++;
        csrfToken = data.csrfToken;
        return data;
      },
      async me() {
        const revision = authRevision;
        const data = await get<{ walletAddress: string; csrfToken: string }>(`${v1}/auth/me`);
        if (revision === authRevision) csrfToken = data.csrfToken;
        return data;
      },
      async logout() {
        authRevision++;
        await send('POST', `${v1}/auth/logout`);
        authRevision++;
        csrfToken = undefined;
      },
    },
    marketplace: {
      stats: () => get<Record<string, unknown>>(`${v1}/marketplace/stats`),
      trending: () =>
        get<{ collection: CollectionDto; volume24hWei: string; sales24h: number }[]>(
          `${v1}/marketplace/trending`,
        ),
      listings: (q: Partial<ListingQuery> = {}) =>
        page<ListingDto>(`${v1}/marketplace/listings`, q),
      listing: (id: string) => get<ListingDto>(`${v1}/marketplace/listings/${e(id)}`),
      activity: (q: { limit?: number; cursor?: string } = {}) =>
        page<ActivityDto>(`${v1}/marketplace/activity`, q),
    },
    nfts: {
      list: (q: Partial<NftQuery> = {}) => page<NftDto>(`${v1}/nfts`, q),
      get: (chainId: number, c: string, id: string) => get<NftDto>(nftPath(chainId, c, id)),
      history: (chainId: number, c: string, id: string) =>
        page<ActivityDto>(`${nftPath(chainId, c, id)}/history`),
      traits: (chainId: number, c: string, id: string) =>
        get<{ traitType: string; value: string }[]>(`${nftPath(chainId, c, id)}/traits`),
    },
    collections: {
      list: (q: { limit?: number; cursor?: string } = {}) =>
        page<CollectionDto>(`${v1}/collections`, q),
      get: (a: string) => get<CollectionDto>(`${v1}/collections/${e(a)}`),
      nfts: (a: string) => page<NftDto>(`${v1}/collections/${e(a)}/nfts`),
      stats: (a: string) => get<Record<string, unknown>>(`${v1}/collections/${e(a)}/stats`),
    },
    users: {
      get: (a: string) => get<UserDto>(`${v1}/users/${e(a)}`),
      owned: (a: string) => page<NftDto>(`${v1}/users/${e(a)}/owned`),
      created: (a: string) => page<NftDto>(`${v1}/users/${e(a)}/created`),
      listings: (a: string) => page<ListingDto>(`${v1}/users/${e(a)}/listings`),
      updateMe: (patch: Partial<Pick<UserDto, 'displayName' | 'bio' | 'avatarUrl'>>) =>
        send<UserDto>('PATCH', `${v1}/users/me`, patch),
    },
    favorites: {
      list: () => page<{ id: string; nftId: string; nft: NftDto | null }>(`${v1}/favorites`),
      add: (chainId: number, collection: string, tokenId: string) =>
        send<{ id: string }>('POST', `${v1}/favorites`, { chainId, collection, tokenId }),
      remove: (id: string) => send('DELETE', `${v1}/favorites/${e(id)}`),
    },
    uploads: {
      async artwork(file: Blob) {
        const form = new FormData();
        form.append('file', file, 'artwork');
        return (
          await call<{ cid: string; uri: string }>(`${v1}/uploads/artwork`, {
            method: 'POST',
            body: form,
          })
        ).data;
      },
      metadata: (input: MetadataInput) =>
        send<{ cid: string; uri: string }>('POST', `${v1}/uploads/metadata`, input),
    },
    blockchain: {
      config: () =>
        get<{
          chainId: number;
          marketplace: string | null;
          collectionFactory: string | null;
          maxUploadSizeMb?: number;
        }>(`${v1}/blockchain/config`),
      syncStatus: () => get<Record<string, unknown>>(`${v1}/blockchain/sync-status`),
      transaction: (hash: string) =>
        get<{ hash: string; status: string }>(`${v1}/transactions/${e(hash)}`),
    },
  };
}
