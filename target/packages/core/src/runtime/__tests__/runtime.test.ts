import { describe, it, expect, vi } from 'vitest';
import {
  createRuntime,
  CheckResultsRegistry,
  type IHTTPClient,
  type RuntimeHTTPResponse,
} from '../index.js';

// ---------------------------------------------------------------------------
// Mock HTTP client
// ---------------------------------------------------------------------------

function createMockHTTPClient(): IHTTPClient {
  const mockResponse: RuntimeHTTPResponse = {
    status: 200,
    headers: { 'content-type': 'application/json' },
    body: '{"ok":true}',
    timings: { duration: 50, waiting: 20 },
  };

  return {
    get: vi.fn().mockResolvedValue(mockResponse),
    post: vi.fn().mockResolvedValue(mockResponse),
    put: vi.fn().mockResolvedValue(mockResponse),
    patch: vi.fn().mockResolvedValue(mockResponse),
    del: vi.fn().mockResolvedValue(mockResponse),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('createRuntime', () => {
  describe('http', () => {
    it('delegates get() to the HTTP client', async () => {
      const client = createMockHTTPClient();
      const { http } = createRuntime(client);

      const res = await http.get('http://example.com');
      expect(client.get).toHaveBeenCalledWith('http://example.com', undefined);
      expect(res.status).toBe(200);
    });

    it('delegates post() to the HTTP client', async () => {
      const client = createMockHTTPClient();
      const { http } = createRuntime(client);

      await http.post('http://example.com', { foo: 'bar' }, { timeout: 5000 });
      expect(client.post).toHaveBeenCalledWith(
        'http://example.com',
        { foo: 'bar' },
        { timeout: 5000 },
      );
    });

    it('delegates put() to the HTTP client', async () => {
      const client = createMockHTTPClient();
      const { http } = createRuntime(client);

      await http.put('http://example.com', 'data');
      expect(client.put).toHaveBeenCalledWith('http://example.com', 'data', undefined);
    });

    it('delegates patch() to the HTTP client', async () => {
      const client = createMockHTTPClient();
      const { http } = createRuntime(client);

      await http.patch('http://example.com', { field: 1 });
      expect(client.patch).toHaveBeenCalledWith(
        'http://example.com',
        { field: 1 },
        undefined,
      );
    });

    it('delegates del() to the HTTP client', async () => {
      const client = createMockHTTPClient();
      const { http } = createRuntime(client);

      await http.del('http://example.com/1');
      expect(client.del).toHaveBeenCalledWith('http://example.com/1', undefined);
    });
  });

  describe('check', () => {
    it('returns true when all checks pass', () => {
      const client = createMockHTTPClient();
      const { check } = createRuntime(client);

      const response: RuntimeHTTPResponse = {
        status: 200,
        headers: {},
        body: '',
        timings: { duration: 10, waiting: 5 },
      };

      const result = check(response, {
        'status is 200': (res) => res.status === 200,
        'response is fast': (res) => res.timings.duration < 100,
      });

      expect(result).toBe(true);
    });

    it('returns false when any check fails', () => {
      const client = createMockHTTPClient();
      const { check } = createRuntime(client);

      const response: RuntimeHTTPResponse = {
        status: 500,
        headers: {},
        body: '',
        timings: { duration: 10, waiting: 5 },
      };

      const result = check(response, {
        'status is 200': (res) => res.status === 200,
        'response is fast': (res) => res.timings.duration < 100,
      });

      expect(result).toBe(false);
    });

    it('handles check function that throws', () => {
      const client = createMockHTTPClient();
      const { check } = createRuntime(client);

      const response: RuntimeHTTPResponse = {
        status: 200,
        headers: {},
        body: '',
        timings: { duration: 10, waiting: 5 },
      };

      const result = check(response, {
        'throws': () => {
          throw new Error('oops');
        },
      });

      expect(result).toBe(false);
    });

    it('records results in the check registry', () => {
      const client = createMockHTTPClient();
      const registry = new CheckResultsRegistry();
      const { check } = createRuntime(client, registry);

      const response: RuntimeHTTPResponse = {
        status: 200,
        headers: {},
        body: '',
        timings: { duration: 10, waiting: 5 },
      };

      check(response, {
        'status is 200': (res) => res.status === 200,
        'status is 404': (res) => res.status === 404,
      });

      const results = registry.getResults();
      expect(results).toHaveLength(2);

      const pass = results.find((r) => r.name === 'status is 200');
      expect(pass?.passes).toBe(1);
      expect(pass?.failures).toBe(0);

      const fail = results.find((r) => r.name === 'status is 404');
      expect(fail?.passes).toBe(0);
      expect(fail?.failures).toBe(1);
    });
  });

  describe('sleep', () => {
    it('resolves after the specified seconds', async () => {
      const client = createMockHTTPClient();
      const { sleep } = createRuntime(client);

      const start = Date.now();
      await sleep(0.1); // 100ms
      const elapsed = Date.now() - start;

      // Allow some tolerance for timing
      expect(elapsed).toBeGreaterThanOrEqual(80);
      expect(elapsed).toBeLessThan(300);
    });

    it('resolves with 0 seconds', async () => {
      const client = createMockHTTPClient();
      const { sleep } = createRuntime(client);

      const start = Date.now();
      await sleep(0);
      const elapsed = Date.now() - start;
      expect(elapsed).toBeLessThan(100);
    });
  });
});

describe('CheckResultsRegistry', () => {
  it('accumulates pass/fail counts for the same check name', () => {
    const registry = new CheckResultsRegistry();

    registry.record('status check', true);
    registry.record('status check', true);
    registry.record('status check', false);

    const results = registry.getResults();
    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      name: 'status check',
      passes: 2,
      failures: 1,
    });
  });

  it('tracks multiple different checks', () => {
    const registry = new CheckResultsRegistry();

    registry.record('check A', true);
    registry.record('check B', false);

    const results = registry.getResults();
    expect(results).toHaveLength(2);
  });

  it('clears all results', () => {
    const registry = new CheckResultsRegistry();
    registry.record('foo', true);
    expect(registry.getResults()).toHaveLength(1);

    registry.clear();
    expect(registry.getResults()).toHaveLength(0);
  });
});
