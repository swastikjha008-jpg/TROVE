import { createQueue, createRedis, QUEUES, type QueueName } from '@trove/database';
import { Queue, Worker } from 'bullmq';
import { dispatchOutbox } from './outbox.js';
import { processors, type Deps } from './processors.js';

export interface WorkerOptions {
  redisUrl: string;
  concurrency: number;
  prefix?: string;
  outboxIntervalMs?: number;
  reconcileIntervalMs?: number;
  onError?: (message: string) => void;
}

export async function startWorkers(deps: Deps, options: WorkerOptions) {
  const { prefix = 'trove', outboxIntervalMs = 1000, reconcileIntervalMs = 60_000 } = options;
  const report = options.onError ?? (() => {});
  const connection = createRedis(options.redisUrl, true);
  const queues = Object.fromEntries(
    QUEUES.map((n) => [n, createQueue(n, connection, prefix)]),
  ) as Record<QueueName, Queue>;
  const workers = QUEUES.map((name) => {
    const worker = new Worker(name, (job) => processors[name](deps, job.data), {
      connection,
      prefix,
      concurrency: options.concurrency,
    });
    worker.on('error', (e) => report(e.name));
    worker.on('failed', (job, error) => {
      report(`${name} ${job?.id}: ${error.name}`);
      // Metadata that is only temporarily unavailable gets a slower second queue.
      if (name === 'metadata-fetch' && job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
        void queues['metadata-retry']
          .add('metadata-retry', job.data, { jobId: `retry-${job.id}`, delay: 10 * 60_000 })
          .catch((e: Error) => report(e.message));
      }
    });
    return worker;
  });

  let busy = false;
  const pump = setInterval(() => {
    if (busy) return;
    busy = true;
    dispatchOutbox(deps.db, queues)
      .catch((e: Error) => report(`outbox: ${e.message}`))
      .finally(() => (busy = false));
  }, outboxIntervalMs);
  const reconcile = setInterval(() => {
    const slot = Math.floor(Date.now() / reconcileIntervalMs);
    void queues['listing-reconciliation']
      .add('listing-reconciliation', {}, { jobId: `periodic-${slot}` })
      .catch((e: Error) => report(e.message));
  }, reconcileIntervalMs);

  return {
    queues,
    async close() {
      clearInterval(pump);
      clearInterval(reconcile);
      await Promise.all(workers.map((w) => w.close()));
      await Promise.all(Object.values(queues).map((q) => q.close()));
      await connection.quit();
    },
  };
}
