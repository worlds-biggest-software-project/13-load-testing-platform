import type { FastifyInstance } from 'fastify';

export function registerLiveMetrics(app: FastifyInstance): void {
  app.get('/runs/:runId/live', { websocket: true }, (socket, request) => {
    const runId = (request.params as { runId: string }).runId;

    request.log.info({ runId }, 'WebSocket client connected for live metrics');

    socket.on('message', (message: Buffer) => {
      const data = message.toString();
      request.log.debug({ runId, data }, 'WebSocket message received');
    });

    socket.on('close', () => {
      request.log.info({ runId }, 'WebSocket client disconnected');
    });

    socket.send(
      JSON.stringify({
        type: 'connected',
        data: { runId, message: 'Streaming metrics...' },
      }),
    );
  });
}
