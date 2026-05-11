/**
 * Runtime API exports for user test scripts.
 *
 * The core package defines types/interfaces and a `createRuntime()` factory.
 * The engine package provides the actual HTTPClient implementation and wires
 * everything together.
 */

// ---------------------------------------------------------------------------
// HTTP types
// ---------------------------------------------------------------------------

/**
 * Options for HTTP requests made from test scripts.
 */
export type RuntimeHTTPRequestOptions = {
  headers?: Record<string, string>;
  timeout?: number;
};

/**
 * Response object returned to test scripts from HTTP calls.
 */
export type RuntimeHTTPResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
  timings: {
    duration: number;
    waiting: number;
  };
};

/**
 * Interface that an HTTP client must implement to be used by the runtime.
 * The engine's HTTPClient satisfies this contract.
 */
export interface IHTTPClient {
  get(url: string, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  post(url: string, body?: string | object, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  put(url: string, body?: string | object, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  patch(url: string, body?: string | object, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  del(url: string, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
}

// ---------------------------------------------------------------------------
// Runtime `http` object
// ---------------------------------------------------------------------------

/**
 * The `http` object exposed to user test scripts.
 */
export type RuntimeHTTP = {
  get(url: string, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  post(url: string, body?: string | object, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  put(url: string, body?: string | object, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  patch(url: string, body?: string | object, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
  del(url: string, opts?: RuntimeHTTPRequestOptions): Promise<RuntimeHTTPResponse>;
};

// ---------------------------------------------------------------------------
// Check result type
// ---------------------------------------------------------------------------

/**
 * A single named check result with pass/fail counts.
 */
export type CheckResult = {
  name: string;
  passes: number;
  failures: number;
};

// ---------------------------------------------------------------------------
// Runtime API
// ---------------------------------------------------------------------------

/**
 * The full runtime API object available to user test scripts.
 */
export type RuntimeAPI = {
  http: RuntimeHTTP;
  check: (response: RuntimeHTTPResponse, checks: Record<string, (res: RuntimeHTTPResponse) => boolean>) => boolean;
  sleep: (seconds: number) => Promise<void>;
};

// ---------------------------------------------------------------------------
// Check results registry (shared mutable state per test run)
// ---------------------------------------------------------------------------

/**
 * Accumulates check results across all VU iterations within a test run.
 */
export class CheckResultsRegistry {
  private results: Map<string, CheckResult> = new Map();

  record(name: string, passed: boolean): void {
    let entry = this.results.get(name);
    if (!entry) {
      entry = { name, passes: 0, failures: 0 };
      this.results.set(name, entry);
    }
    if (passed) {
      entry.passes++;
    } else {
      entry.failures++;
    }
  }

  getResults(): CheckResult[] {
    return Array.from(this.results.values());
  }

  clear(): void {
    this.results.clear();
  }
}

// ---------------------------------------------------------------------------
// createRuntime factory
// ---------------------------------------------------------------------------

/**
 * Creates the runtime API object that user test scripts use.
 *
 * @param httpClient - An object satisfying IHTTPClient (e.g. engine's HTTPClient)
 * @param checkRegistry - Optional shared registry for accumulating check results
 * @returns The `{ http, check, sleep }` runtime object
 */
export function createRuntime(
  httpClient: IHTTPClient,
  checkRegistry?: CheckResultsRegistry,
): RuntimeAPI {
  const http: RuntimeHTTP = {
    get: (url, opts?) => httpClient.get(url, opts),
    post: (url, body?, opts?) => httpClient.post(url, body, opts),
    put: (url, body?, opts?) => httpClient.put(url, body, opts),
    patch: (url, body?, opts?) => httpClient.patch(url, body, opts),
    del: (url, opts?) => httpClient.del(url, opts),
  };

  const check = (
    response: RuntimeHTTPResponse,
    checks: Record<string, (res: RuntimeHTTPResponse) => boolean>,
  ): boolean => {
    let allPassed = true;
    for (const [name, fn] of Object.entries(checks)) {
      let passed: boolean;
      try {
        passed = fn(response);
      } catch {
        passed = false;
      }
      if (!passed) {
        allPassed = false;
      }
      if (checkRegistry) {
        checkRegistry.record(name, passed);
      }
    }
    return allPassed;
  };

  const sleep = (seconds: number): Promise<void> => {
    return new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  };

  return { http, check, sleep };
}
