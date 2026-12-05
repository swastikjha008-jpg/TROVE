import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 240;
type Context = { params: Promise<{ path: string[] }> };

function failure(status: number, code: string, message: string) {
  return Response.json({ success: false, error: { code, message } }, { status, headers: { "cache-control": "no-store" } });
}

async function forward(request: NextRequest, context: Context) {
  const backend = process.env.TROVE_API_URL;
  if (!backend) return failure(503, "BACKEND_NOT_CONFIGURED", "The testnet backend is disabled.");
  const { path } = await context.params;
  if (path.some((segment) => !/^[a-zA-Z0-9._-]+$/.test(segment) || segment === "." || segment === "..")) {
    return failure(400, "INVALID_PATH", "Invalid API path.");
  }
  const headers = new Headers();
  for (const name of ["cookie", "origin", "content-type", "x-csrf-token"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const method = request.method;
  const body = method !== "GET" && method !== "HEAD" ? request.body : null;
  try {
    const destination = new URL("/api/v1/" + path.join("/") + request.nextUrl.search, backend);
    const init: RequestInit & { duplex?: "half" } = {
      method, headers, cache: "no-store", redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(200_000)]),
      ...(body ? { body, duplex: "half" } : {}),
    };
    const upstream = await fetch(destination, init);
    const outgoing = new Headers({ "cache-control": "no-store", "x-content-type-options": "nosniff" });
    for (const name of ["content-type", "x-request-id", "retry-after"]) {
      const value = upstream.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) outgoing.append("set-cookie", cookie);
    return new Response(upstream.body, { status: upstream.status, headers: outgoing });
  } catch {
    return failure(502, "BACKEND_UNAVAILABLE", "The TROVE API could not be reached.");
  }
}

export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
