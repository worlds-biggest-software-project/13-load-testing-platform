import { performance } from 'node:perf_hooks';

/**
 * Timing data for an HTTP request broken down by phase.
 */
export type HTTPTimingData = {
  duration: number;
  waiting: number;
  dns?: number;
  connect?: number;
  tls?: number;
};

/**
 * Tracks timing phases for an HTTP request using high-resolution timestamps.
 *
 * Usage:
 *   const timings = new HTTPTimings();
 *   timings.markStart();
 *   // ... DNS lookup ...
 *   timings.markDns();
 *   // ... TCP connect ...
 *   timings.markConnect();
 *   // ... TLS handshake ...
 *   timings.markTls();
 *   // ... first byte received ...
 *   timings.markFirstByte();
 *   // ... response complete ...
 *   timings.markEnd();
 *   const data = timings.toTimingData();
 */
export class HTTPTimings {
  private startTime = 0;
  private dnsTime = 0;
  private connectTime = 0;
  private tlsTime = 0;
  private firstByteTime = 0;
  private endTime = 0;

  markStart(): void {
    this.startTime = performance.now();
  }

  markDns(): void {
    this.dnsTime = performance.now();
  }

  markConnect(): void {
    this.connectTime = performance.now();
  }

  markTls(): void {
    this.tlsTime = performance.now();
  }

  markFirstByte(): void {
    this.firstByteTime = performance.now();
  }

  markEnd(): void {
    this.endTime = performance.now();
  }

  /**
   * Convert collected marks into a timings object.
   * All values are in milliseconds.
   */
  toTimingData(): HTTPTimingData {
    const duration = this.endTime - this.startTime;
    const waiting =
      this.firstByteTime > 0
        ? this.firstByteTime - this.startTime
        : duration;

    const result: HTTPTimingData = {
      duration,
      waiting,
    };

    if (this.dnsTime > 0) {
      result.dns = this.dnsTime - this.startTime;
    }

    if (this.connectTime > 0) {
      const connectBase = this.dnsTime > 0 ? this.dnsTime : this.startTime;
      result.connect = this.connectTime - connectBase;
    }

    if (this.tlsTime > 0) {
      const tlsBase = this.connectTime > 0 ? this.connectTime : this.startTime;
      result.tls = this.tlsTime - tlsBase;
    }

    return result;
  }
}

/**
 * Create a simple timing measurement that only captures total duration and waiting (TTFB).
 */
export function createSimpleTiming(
  startMs: number,
  firstByteMs: number,
  endMs: number,
): HTTPTimingData {
  return {
    duration: endMs - startMs,
    waiting: firstByteMs - startMs,
  };
}
