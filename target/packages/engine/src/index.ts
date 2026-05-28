export const VERSION = '0.1.0';

export * from './runner/index.js';
export * from './metrics/index.js';
export * from './protocols/index.js';

export { DistributedWorker, type WorkerConfig } from './worker/distributed-worker.js';
export { RedisPublisher, type RedisPublisherConfig } from './worker/redis-publisher.js';
export { RedisCoordinator } from './worker/redis-coordinator.js';
export { handler as lambdaHandler, type LambdaEvent } from './worker/lambda-handler.js';
export { LambdaOrchestrator, type LambdaConfig } from './worker/lambda-orchestrator.js';
export { TraceInjector, type TraceContext } from './tracing/trace-injector.js';
