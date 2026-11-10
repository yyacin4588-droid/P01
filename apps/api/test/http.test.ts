import { HttpException, HttpStatus, Logger, type ArgumentsHost } from '@nestjs/common';
import { DomainError } from '@p01/shared';
import type { IncomingHttpHeaders } from 'node:http';
import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from '../src/common/all-exceptions.filter.js';
import { sendWebResponse, toHeaders, toWebRequest } from '../src/common/http.js';

interface CapturedResponse {
  statusCode?: number;
  body?: unknown;
  headers: Record<string, string | string[]>;
  ended?: Buffer;
}

function createResponse(): { res: Response; captured: CapturedResponse } {
  const captured: CapturedResponse = { headers: {} };
  const res = {
    status(code: number) {
      captured.statusCode = code;
      return res;
    },
    json(body: unknown) {
      captured.body = body;
      return res;
    },
    setHeader(key: string, value: string | string[]) {
      captured.headers[key.toLowerCase()] = value;
      return res;
    },
    end(body?: Buffer) {
      captured.ended = body;
      return res;
    },
  } as unknown as Response;
  return { res, captured };
}

function createHost(res: Response): ArgumentsHost {
  return {
    switchToHttp: () => ({ getResponse: () => res }),
  } as unknown as ArgumentsHost;
}

describe('http request adaptation', () => {
  it('copies string and array node headers', () => {
    const headers = toHeaders({
      'x-single': 'one',
      'x-multi': ['a', 'b'],
      'x-missing': undefined,
    } as IncomingHttpHeaders);

    expect(headers.get('x-single')).toBe('one');
    expect(headers.get('x-multi')).toBe('a, b');
    expect(headers.has('x-missing')).toBe(false);
  });

  it('builds a web request for a GET using the forwarded protocol', async () => {
    const request = {
      method: 'GET',
      originalUrl: '/api/v1/me?x=1',
      url: '/api/v1/me?x=1',
      headers: { host: 'api.example.test', 'x-forwarded-proto': 'https, http' },
      protocol: 'http',
    } as unknown as Request;

    const webRequest = toWebRequest(request);
    expect(webRequest.method).toBe('GET');
    expect(webRequest.url).toBe('https://api.example.test/api/v1/me?x=1');
    expect(webRequest.body).toBeNull();
  });

  it('falls back to the request protocol and localhost host', () => {
    const request = {
      method: 'GET',
      originalUrl: '/health',
      url: '/health',
      headers: { 'x-forwarded-proto': ' , http' },
      protocol: 'https',
    } as unknown as Request;

    expect(toWebRequest(request).url).toBe('https://localhost/health');
  });

  it('serializes JSON bodies and adds a content type when missing', async () => {
    const request = {
      method: 'POST',
      originalUrl: '/api/v1/tenants',
      url: '/api/v1/tenants',
      headers: { host: 'api.example.test' },
      body: { name: 'Alpha' },
    } as unknown as Request;

    const webRequest = toWebRequest(request);
    expect(webRequest.headers.get('content-type')).toBe('application/json');
    await expect(webRequest.text()).resolves.toBe('{"name":"Alpha"}');
  });

  it('forwards buffer and string bodies unchanged', async () => {
    const bufferRequest = {
      method: 'PUT',
      originalUrl: '/upload',
      url: '/upload',
      headers: { host: 'api.example.test', 'content-type': 'application/octet-stream' },
      body: Buffer.from('binary'),
    } as unknown as Request;
    await expect(toWebRequest(bufferRequest).text()).resolves.toBe('binary');

    const textRequest = {
      method: 'PATCH',
      originalUrl: '/text',
      url: '/text',
      headers: { host: 'api.example.test', 'content-type': 'text/plain' },
      body: 'plain',
    } as unknown as Request;
    await expect(toWebRequest(textRequest).text()).resolves.toBe('plain');
  });

  it('omits empty bodies', () => {
    const headRequest = {
      method: 'HEAD',
      originalUrl: '/health',
      url: '/health',
      headers: { host: 'api.example.test' },
    } as unknown as Request;
    expect(toWebRequest(headRequest).body).toBeNull();

    const emptyPost = {
      method: 'POST',
      originalUrl: '/empty',
      url: '/empty',
      headers: { host: 'api.example.test' },
      body: null,
    } as unknown as Request;
    expect(toWebRequest(emptyPost).body).toBeNull();
  });

  it('copies response headers, cookies and body to express', async () => {
    const headers = new Headers();
    headers.append('content-type', 'text/plain');
    headers.append('set-cookie', 'a=1; Path=/');
    headers.append('set-cookie', 'b=2; Path=/');
    const webResponse = new Response('payload', { status: 201, headers });
    const { res, captured } = createResponse();

    await sendWebResponse(webResponse, res);

    expect(captured.statusCode).toBe(201);
    expect(captured.headers['content-type']).toBe('text/plain');
    expect(captured.headers['set-cookie']).toEqual(['a=1; Path=/', 'b=2; Path=/']);
    expect(captured.ended?.toString('utf8')).toBe('payload');
  });

  it('handles responses without cookies', async () => {
    const { res, captured } = createResponse();
    await sendWebResponse(new Response(null, { status: 204 }), res);

    expect(captured.statusCode).toBe(204);
    expect(captured.headers['set-cookie']).toBeUndefined();
    expect(captured.ended?.length).toBe(0);
  });
});

describe('exception filter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('formats domain errors with and without details', () => {
    const withDetails = createResponse();
    new AllExceptionsFilter().catch(
      new DomainError('ROLE_IN_USE', 'Role is in use', 409, { roleId: 'r1' }),
      createHost(withDetails.res),
    );
    expect(withDetails.captured.statusCode).toBe(409);
    expect(withDetails.captured.body).toEqual({
      error: { code: 'ROLE_IN_USE', message: 'Role is in use', details: { roleId: 'r1' } },
    });

    const withoutDetails = createResponse();
    new AllExceptionsFilter().catch(
      new DomainError('TENANT_NOT_FOUND', 'Tenant not found', 404),
      createHost(withoutDetails.res),
    );
    expect(withoutDetails.captured.body).toEqual({
      error: { code: 'TENANT_NOT_FOUND', message: 'Tenant not found' },
    });
  });

  it('preserves structured HTTP exception codes and details', () => {
    const { res, captured } = createResponse();
    new AllExceptionsFilter().catch(
      new HttpException(
        { code: 'TEAPOT', message: 'Short and stout', details: { pot: true } },
        HttpStatus.I_AM_A_TEAPOT,
      ),
      createHost(res),
    );

    expect(captured.statusCode).toBe(418);
    expect(captured.body).toEqual({
      error: { code: 'TEAPOT', message: 'Short and stout', details: { pot: true } },
    });
  });

  it('derives codes for plain HTTP exceptions', () => {
    const cases: readonly [number, string][] = [
      [HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED'],
      [HttpStatus.UNAUTHORIZED, 'AUTH_REQUIRED'],
      [HttpStatus.FORBIDDEN, 'FORBIDDEN'],
      [HttpStatus.NOT_FOUND, 'NOT_FOUND'],
      [HttpStatus.CONFLICT, 'CONFLICT'],
      [HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED'],
      [HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR'],
      [HttpStatus.I_AM_A_TEAPOT, 'REQUEST_FAILED'],
    ];

    for (const [status, code] of cases) {
      const { res, captured } = createResponse();
      new AllExceptionsFilter().catch(new HttpException('failure', status), createHost(res));
      expect(captured.statusCode).toBe(status);
      expect((captured.body as { error: { code: string } }).error.code).toBe(code);
    }
  });

  it('falls back when an HTTP exception body has no usable message or code', () => {
    const { res, captured } = createResponse();
    new AllExceptionsFilter().catch(new HttpException({}, 400), createHost(res));

    expect(captured.statusCode).toBe(400);
    expect(captured.body).toEqual({
      error: { code: 'VALIDATION_FAILED', message: 'Http Exception' },
    });
  });

  it('hides unexpected errors behind an internal error envelope', () => {
    const fromError = createResponse();
    new AllExceptionsFilter().catch(new Error('boom'), createHost(fromError.res));
    expect(fromError.captured.statusCode).toBe(500);
    expect(fromError.captured.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });

    const fromString = createResponse();
    new AllExceptionsFilter().catch('boom', createHost(fromString.res));
    expect(fromString.captured.statusCode).toBe(500);
  });
});
