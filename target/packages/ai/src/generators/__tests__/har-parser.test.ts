import { describe, it, expect } from 'vitest';
import {
  parseHAR,
  type HAREntry,
} from '../har-parser.js';

function makeHAREntry(overrides: Partial<HAREntry> = {}): HAREntry {
  return {
    startedDateTime: overrides.startedDateTime ?? '2026-01-15T10:00:00.000Z',
    request: {
      method: overrides.request?.method ?? 'GET',
      url: overrides.request?.url ?? 'https://api.example.com/users',
      headers: overrides.request?.headers ?? [],
      queryString: overrides.request?.queryString ?? [],
      postData: overrides.request?.postData,
    },
    response: {
      status: overrides.response?.status ?? 200,
      headers: overrides.response?.headers ?? [],
      content: overrides.response?.content ?? { size: 100, mimeType: 'application/json' },
    },
    time: overrides.time ?? 150,
  };
}

function makeHAR(entries: HAREntry[]) {
  return JSON.stringify({
    log: {
      version: '1.2',
      creator: { name: 'test', version: '1.0' },
      entries,
    },
  });
}

describe('HAR Parser', () => {
  describe('URL normalization', () => {
    it('normalizes UUIDs in URL paths to {id}', () => {
      const entry = makeHAREntry({
        request: {
          method: 'GET',
          url: 'https://api.example.com/users/550e8400-e29b-41d4-a716-446655440000/orders',
          headers: [],
          queryString: [],
        },
      });
      const result = parseHAR(makeHAR([entry]));
      expect(result.endpoints[0].normalizedPath).toBe('/users/{id}/orders');
    });

    it('normalizes numeric IDs in URL paths to {id}', () => {
      const entry = makeHAREntry({
        request: {
          method: 'GET',
          url: 'https://api.example.com/products/12345',
          headers: [],
          queryString: [],
        },
      });
      const result = parseHAR(makeHAR([entry]));
      expect(result.endpoints[0].normalizedPath).toBe('/products/{id}');
    });

    it('preserves non-ID path segments', () => {
      const entry = makeHAREntry({
        request: {
          method: 'GET',
          url: 'https://api.example.com/api/v2/health',
          headers: [],
          queryString: [],
        },
      });
      const result = parseHAR(makeHAR([entry]));
      expect(result.endpoints[0].normalizedPath).toBe('/api/v2/health');
    });
  });

  describe('think time computation', () => {
    it('computes think times between sequential requests', () => {
      const entries = [
        makeHAREntry({
          startedDateTime: '2026-01-15T10:00:00.000Z',
          time: 100,
        }),
        makeHAREntry({
          startedDateTime: '2026-01-15T10:00:02.000Z',
          time: 100,
        }),
        makeHAREntry({
          startedDateTime: '2026-01-15T10:00:05.000Z',
          time: 100,
        }),
      ];
      const result = parseHAR(makeHAR(entries));
      expect(result.thinkTimes).toBeDefined();
      expect(result.thinkTimes.length).toBe(2);
      expect(result.thinkTimes[0]).toBeCloseTo(2, 0);
      expect(result.thinkTimes[1]).toBeCloseTo(3, 0);
    });
  });

  describe('journey detection', () => {
    it('groups requests into a sequential journey', () => {
      const entries = [
        makeHAREntry({
          startedDateTime: '2026-01-15T10:00:00.000Z',
          request: { method: 'GET', url: 'https://api.example.com/products', headers: [], queryString: [] },
        }),
        makeHAREntry({
          startedDateTime: '2026-01-15T10:00:01.000Z',
          request: { method: 'POST', url: 'https://api.example.com/cart', headers: [], queryString: [] },
        }),
        makeHAREntry({
          startedDateTime: '2026-01-15T10:00:02.000Z',
          request: { method: 'POST', url: 'https://api.example.com/checkout', headers: [], queryString: [] },
        }),
      ];
      const result = parseHAR(makeHAR(entries));
      expect(result.journey).toBeDefined();
      expect(result.journey.length).toBe(3);
      expect(result.journey[0].method).toBe('GET');
      expect(result.journey[1].method).toBe('POST');
      expect(result.journey[2].method).toBe('POST');
    });
  });

  describe('endpoint stats', () => {
    it('computes per-endpoint request counts and average response times', () => {
      const entries = [
        makeHAREntry({
          request: { method: 'GET', url: 'https://api.example.com/users', headers: [], queryString: [] },
          time: 100,
        }),
        makeHAREntry({
          request: { method: 'GET', url: 'https://api.example.com/users', headers: [], queryString: [] },
          time: 200,
        }),
        makeHAREntry({
          request: { method: 'POST', url: 'https://api.example.com/users', headers: [], queryString: [] },
          time: 300,
        }),
      ];
      const result = parseHAR(makeHAR(entries));
      const getUsers = result.endpointStats.find(
        (s) => s.method === 'GET' && s.normalizedPath === '/users',
      );
      expect(getUsers).toBeDefined();
      expect(getUsers!.count).toBe(2);
      expect(getUsers!.avgResponseTimeMs).toBeCloseTo(150, 0);

      const postUsers = result.endpointStats.find(
        (s) => s.method === 'POST' && s.normalizedPath === '/users',
      );
      expect(postUsers).toBeDefined();
      expect(postUsers!.count).toBe(1);
    });
  });

  describe('invalid input', () => {
    it('throws on empty input', () => {
      expect(() => parseHAR('')).toThrow();
    });

    it('throws on missing log.entries', () => {
      expect(() => parseHAR(JSON.stringify({ log: {} }))).toThrow(/entries/i);
    });

    it('throws on malformed JSON', () => {
      expect(() => parseHAR('{broken')).toThrow();
    });
  });
});
