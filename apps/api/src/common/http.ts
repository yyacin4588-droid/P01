import type { IncomingHttpHeaders } from 'node:http';
import type { Request, Response } from 'express';

export function toHeaders(nodeHeaders: IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(nodeHeaders)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (typeof value === 'string') {
      headers.set(key, value);
    }
  }
  return headers;
}

function requestProtocol(req: Request): string {
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string') {
    const first = forwarded.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }
  return req.protocol ?? 'http';
}

function requestBody(req: Request): string | undefined {
  if (req.method === 'GET' || req.method === 'HEAD') {
    return undefined;
  }
  const body = (req as Request & { body?: unknown }).body;
  if (body === undefined || body === null) {
    return undefined;
  }
  if (Buffer.isBuffer(body)) {
    return body.toString('utf8');
  }
  if (typeof body === 'string') {
    return body;
  }
  return JSON.stringify(body);
}

export function toWebRequest(req: Request): globalThis.Request {
  const host = req.headers.host ?? 'localhost';
  const url = new URL(req.originalUrl || req.url, `${requestProtocol(req)}://${host}`);
  const headers = toHeaders(req.headers);
  const body = requestBody(req);
  if (body !== undefined && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  return new globalThis.Request(url, {
    method: req.method,
    headers,
    body,
  });
}

export async function sendWebResponse(
  response: globalThis.Response,
  res: Response,
): Promise<void> {
  res.status(response.status);
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() !== 'set-cookie') {
      res.setHeader(key, value);
    }
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) {
    res.setHeader('set-cookie', cookies);
  }
  const body = Buffer.from(await response.arrayBuffer());
  res.end(body);
}
