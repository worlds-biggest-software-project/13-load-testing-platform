import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { HTTPClient } from '../http.js';

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost`);

    if (url.pathname === '/json' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk: Buffer) => {
        body += chunk.toString();
      });
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ received: JSON.parse(body) }));
      });
      return;
    }

    if (url.pathname === '/slow') {
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('slow response');
      }, 2000);
      return;
    }

    if (url.pathname === '/redirect') {
      res.writeHead(302, { Location: '/redirected' });
      res.end();
      return;
    }

    if (url.pathname === '/redirected') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('you were redirected');
      return;
    }

    if (url.pathname === '/hello') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('Hello, World!');
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

describe('HTTPClient', () => {
  it('should perform a GET request and return status and body', async () => {
    const client = new HTTPClient();
    const response = await client.get(`${baseUrl}/hello`);

    expect(response.status).toBe(200);
    expect(response.body).toBe('Hello, World!');
    expect(response.headers['content-type']).toBe('text/plain');
  });

  it('should perform a POST request with JSON body', async () => {
    const client = new HTTPClient();
    const response = await client.post(`${baseUrl}/json`, {
      name: 'test',
      value: 42,
    });

    expect(response.status).toBe(200);
    const parsed = JSON.parse(response.body);
    expect(parsed.received).toEqual({ name: 'test', value: 42 });
  });

  it('should handle timeout', async () => {
    const client = new HTTPClient({ timeout: 100 });

    await expect(client.get(`${baseUrl}/slow`)).rejects.toThrow();
  });

  it('should include timing data with duration > 0', async () => {
    const client = new HTTPClient();
    const response = await client.get(`${baseUrl}/hello`);

    expect(response.timings).toBeDefined();
    expect(response.timings.duration).toBeGreaterThan(0);
    expect(response.timings.waiting).toBeGreaterThan(0);
    expect(response.timings.waiting).toBeLessThanOrEqual(
      response.timings.duration,
    );
  });

  it('should follow redirects by default', async () => {
    const client = new HTTPClient();
    const response = await client.get(`${baseUrl}/redirect`);

    expect(response.status).toBe(200);
    expect(response.body).toBe('you were redirected');
  });

  it('should not follow redirects when disabled', async () => {
    const client = new HTTPClient({ followRedirects: false });
    const response = await client.get(`${baseUrl}/redirect`);

    expect(response.status).toBe(302);
  });

  it('should support DELETE requests', async () => {
    const client = new HTTPClient();
    const response = await client.del(`${baseUrl}/hello`);
    // Our test server returns the same for any method on /hello
    expect(response.status).toBe(200);
  });

  it('should use the generic request method', async () => {
    const client = new HTTPClient();
    const response = await client.request('GET', `${baseUrl}/hello`);

    expect(response.status).toBe(200);
    expect(response.body).toBe('Hello, World!');
  });
});
