import { randomBytes } from 'node:crypto';

export type TraceConfig = {
  sampleRate: number;
  otlpEndpoint?: string;
  serviceName?: string;
};

export type TraceContext = {
  traceId: string;
  spanId: string;
  sampled: boolean;
  traceparent: string;
};

export class TraceInjector {
  private sampleRate: number;
  private serviceName: string;

  constructor(config: TraceConfig) {
    this.sampleRate = Math.max(0, Math.min(1, config.sampleRate));
    this.serviceName = config.serviceName ?? 'loadtest-engine';
  }

  createContext(): TraceContext {
    const traceId = randomBytes(16).toString('hex');
    const spanId = randomBytes(8).toString('hex');
    const sampled = Math.random() < this.sampleRate;

    return {
      traceId,
      spanId,
      sampled,
      traceparent: `00-${traceId}-${spanId}-${sampled ? '01' : '00'}`,
    };
  }

  injectHeaders(headers: Record<string, string>, context?: TraceContext): Record<string, string> {
    const ctx = context ?? this.createContext();
    return {
      ...headers,
      traceparent: ctx.traceparent,
    };
  }
}
