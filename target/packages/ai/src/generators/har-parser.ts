export type HARRequestEntry = {
  method: string;
  url: string;
  headers: { name: string; value: string }[];
  queryString: { name: string; value: string }[];
  postData?: { mimeType?: string; text?: string };
};

export type HARResponseEntry = {
  status: number;
  headers: { name: string; value: string }[];
  content: { size: number; mimeType: string };
};

export type HAREntry = {
  startedDateTime: string;
  request: HARRequestEntry;
  response: HARResponseEntry;
  time: number;
};

export type ParsedHAREndpoint = {
  method: string;
  normalizedPath: string;
  originalUrl: string;
};

export type EndpointStats = {
  method: string;
  normalizedPath: string;
  count: number;
  avgResponseTimeMs: number;
};

export type ParsedHAR = {
  baseUrl: string;
  endpoints: ParsedHAREndpoint[];
  journey: ParsedHAREndpoint[];
  thinkTimes: number[];
  endpointStats: EndpointStats[];
};

const UUID_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const NUMERIC_ID_REGEX = /^\d{2,}$/;

function normalizePath(url: string): string {
  const parsed = new URL(url);
  const segments = parsed.pathname.split('/').map((segment) => {
    if (UUID_REGEX.test(segment)) {
      UUID_REGEX.lastIndex = 0;
      return '{id}';
    }
    if (NUMERIC_ID_REGEX.test(segment)) {
      return '{id}';
    }
    return segment;
  });
  return segments.join('/') || '/';
}

function extractBaseUrl(url: string): string {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.host}`;
}

export function parseHAR(content: string): ParsedHAR {
  if (!content || content.trim().length === 0) {
    throw new Error('Empty HAR content');
  }

  const doc = JSON.parse(content) as { log?: { entries?: HAREntry[] } };
  if (!doc.log?.entries || !Array.isArray(doc.log.entries)) {
    throw new Error('Invalid HAR format: missing log.entries array');
  }

  const entries = doc.log.entries;
  if (entries.length === 0) {
    return {
      baseUrl: '',
      endpoints: [],
      journey: [],
      thinkTimes: [],
      endpointStats: [],
    };
  }

  const baseUrl = extractBaseUrl(entries[0].request.url);

  const endpointMap = new Map<string, { count: number; totalTime: number }>();
  const endpoints: ParsedHAREndpoint[] = [];
  const journey: ParsedHAREndpoint[] = [];

  for (const entry of entries) {
    const normalizedPath = normalizePath(entry.request.url);
    const method = entry.request.method.toUpperCase();
    const endpoint: ParsedHAREndpoint = {
      method,
      normalizedPath,
      originalUrl: entry.request.url,
    };
    endpoints.push(endpoint);
    journey.push(endpoint);

    const key = `${method}:${normalizedPath}`;
    const existing = endpointMap.get(key);
    if (existing) {
      existing.count += 1;
      existing.totalTime += entry.time;
    } else {
      endpointMap.set(key, { count: 1, totalTime: entry.time });
    }
  }

  const thinkTimes: number[] = [];
  for (let i = 1; i < entries.length; i++) {
    const prevStart = new Date(entries[i - 1].startedDateTime).getTime();
    const currStart = new Date(entries[i].startedDateTime).getTime();
    const gapMs = currStart - prevStart;
    thinkTimes.push(gapMs / 1000);
  }

  const endpointStats: EndpointStats[] = [];
  for (const [key, stats] of endpointMap) {
    const [method, ...pathParts] = key.split(':');
    endpointStats.push({
      method,
      normalizedPath: pathParts.join(':'),
      count: stats.count,
      avgResponseTimeMs: stats.totalTime / stats.count,
    });
  }

  return {
    baseUrl,
    endpoints,
    journey,
    thinkTimes,
    endpointStats,
  };
}
