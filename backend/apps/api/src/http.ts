import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export const notFound = (what: string) => new ApiError(404, 'NOT_FOUND', `${what} not found`);

export function ok(res: Response, data: unknown, meta: Record<string, unknown> = {}, status = 200) {
  res.status(status).json({ success: true, data, meta });
}

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value ?? {});
  if (!result.success) {
    const message = result.error.issues
      .map((i) => `${i.path.join('.') || 'value'}: ${i.message}`)
      .join('; ');
    throw new ApiError(400, 'VALIDATION_ERROR', message);
  }
  return result.data;
}

export const encodeCursor = (value: string, id: string) =>
  Buffer.from(JSON.stringify([value, id])).toString('base64url');

export function decodeCursor(cursor: string, pattern: RegExp): { value: string; id: string } {
  try {
    const [value, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown[];
    if (typeof value === 'string' && typeof id === 'string' && pattern.test(value))
      return { value, id };
  } catch {
    /* handled below */
  }
  throw new ApiError(400, 'INVALID_CURSOR', 'Invalid pagination cursor');
}

export const DATE_CURSOR = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export const WEI_CURSOR = /^\d{1,78}$/;

export function errorHandler(log: { error(o: object, m?: string): void }) {
  // Express identifies error handlers by their four parameters.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (error: unknown, req: Request, res: Response, _next: NextFunction) => {
    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'Unexpected server error';
    const e = error as { type?: string; name?: string; code?: string };
    if (error instanceof ApiError) ({ status, code, message } = error);
    else if (e.type === 'entity.too.large')
      [status, code, message] = [413, 'PAYLOAD_TOO_LARGE', 'Request body too large'];
    else if (e.type === 'entity.parse.failed')
      [status, code, message] = [400, 'INVALID_JSON', 'Malformed JSON'];
    else if (e.name === 'MulterError') {
      status = e.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      [code, message] = ['UPLOAD_REJECTED', 'Upload exceeds the allowed limits'];
    } else log.error({ requestId: req.id, error: e?.name, code: e?.code }, 'unhandled error');
    res.status(status).json({ success: false, error: { code, message } });
  };
}
