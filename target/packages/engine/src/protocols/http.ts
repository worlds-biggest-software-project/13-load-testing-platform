import { request as undiciRequest } from 'undici';
import { performance } from 'node:perf_hooks';
import type { HTTPTimingData } from './http-timings.js';
import { TraceInjector } from '../tracing/trace-injector.js';

export type HTTPClientConfig = {
  timeout?: number;
  followRedirects?: boolean;
  maxRedirects?: number;
  tracing?: { enabled: boolean; sampleRate: number };
};

export type HTTPRequestOptions = {
  headers?: Record<string, string>;
  timeout?: number;
  followRedirects?: boolean;
  maxRedirects?: number;
};

export type HTTPResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
  timings: HTTPTimingData;
};

/**
 * HTTP client using undici for HTTP/1.1 requests.
 * Provides convenience methods for common HTTP verbs and captures timing data.
 */
export class HTTPClient {
  private readonly defaultTimeout: number;
  private readonly defaultFollowRedirects: boolean;
  private readonly defaultMaxRedirects: number;
  private readonly tracingEnabled: boolean;
  private readonly tracingSampleRate: number;
  private readonly traceInjector: TraceInjector;

  constructor(options?: HTTPClientConfig) {
    this.defaultTimeout = options?.timeout ?? 30_000;
    this.defaultFollowRedirects = options?.followRedirects ?? true;
    this.defaultMaxRedirects = options?.maxRedirects ?? 10;
    this.tracingEnabled = options?.tracing?.enabled ?? false;
    this.tracingSampleRate = options?.tracing?.sampleRate ?? 1.0;
    this.traceInjector = new TraceInjector({ sampleRate: this.tracingSampleRate });
  }

  async get(url: string, opts?: HTTPRequestOptions): Promise<HTTPResponse> {
    return this.request('GET', url, opts);
  }

  async post(
    url: string,
    body?: string | object,
    opts?: HTTPRequestOptions,
  ): Promise<HTTPResponse> {
    return this.request('POST', url, { ...opts, _body: body });
  }

  async put(
    url: string,
    body?: string | object,
    opts?: HTTPRequestOptions,
  ): Promise<HTTPResponse> {
    return this.request('PUT', url, { ...opts, _body: body });
  }

  async patch(
    url: string,
    body?: string | object,
    opts?: HTTPRequestOptions,
  ): Promise<HTTPResponse> {
    return this.request('PATCH', url, { ...opts, _body: body });
  }

  async del(url: string, opts?: HTTPRequestOptions): Promise<HTTPResponse> {
    return this.request('DELETE', url, opts);
  }

  async request(
    method: string,
    url: string,
    opts?: HTTPRequestOptions & { _body?: string | object },
  ): Promise<HTTPResponse> {
    const timeout = opts?.timeout ?? this.defaultTimeout;
    const followRedirects =
      opts?.followRedirects ?? this.defaultFollowRedirects;
    const maxRedirects = opts?.maxRedirects ?? this.defaultMaxRedirects;
    const headers: Record<string, string> = { ...opts?.headers };

    // Inject W3C trace context headers when tracing is enabled
    if (this.tracingEnabled) {
      const injected = this.traceInjector.injectHeaders(headers);
      Object.assign(headers, injected);
    }

    let bodyStr: string | undefined;
    if (opts?._body !== undefined) {
      if (typeof opts._body === 'object') {
        bodyStr = JSON.stringify(opts._body);
        if (!headers['content-type'] && !headers['Content-Type']) {
          headers['content-type'] = 'application/json';
        }
      } else {
        bodyStr = opts._body;
      }
    }

    const startTime = performance.now();
    let firstByteTime = 0;

    let currentUrl = url;
    let redirectCount = 0;

    while (true) {
      const response = await undiciRequest(currentUrl, {
        method: method as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
        headers,
        body: bodyStr,
        headersTimeout: timeout,
        bodyTimeout: timeout,
      });

      if (firstByteTime === 0) {
        firstByteTime = performance.now();
      }

      const status = response.statusCode;

      // Handle redirects
      if (
        followRedirects &&
        redirectCount < maxRedirects &&
        status >= 300 &&
        status < 400
      ) {
        const location = response.headers['location'];
        if (location) {
          // Consume the body to free the socket
          await response.body.text();
          redirectCount++;
          currentUrl = new URL(
            location as string,
            currentUrl,
          ).toString();
          // For redirects, don't send body on subsequent requests
          bodyStr = undefined;
          continue;
        }
      }

      const responseBody = await response.body.text();
      const endTime = performance.now();

      // Convert undici headers to flat Record<string, string>
      const flatHeaders: Record<string, string> = {};
      const rawHeaders = response.headers;
      for (const [key, value] of Object.entries(rawHeaders)) {
        if (value !== undefined) {
          flatHeaders[key] = Array.isArray(value) ? value.join(', ') : String(value);
        }
      }

      return {
        status,
        headers: flatHeaders,
        body: responseBody,
        timings: {
          duration: endTime - startTime,
          waiting: firstByteTime - startTime,
        },
      };
    }
  }
}
