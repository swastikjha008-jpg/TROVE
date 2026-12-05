import type { PrismaClient, QueueName } from '@trove/database';
import type { Queue } from 'bullmq';

/**
 * Move committed outbox rows into BullMQ. A row is marked only after the queue accepted
 * the job, so delivery is at-least-once and processors must be idempotent.
 */
export async function dispatchOutbox(
  db: PrismaClient,
  queues: Record<QueueName, Queue>,
): Promise<number> {
  return db.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<
        { id: bigint; queue: string; jobId: string; payload: object }[]
      >`
        SELECT id, queue, "jobId", payload FROM "OutboxJob"
        WHERE "dispatchedAt" IS NULL ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED`;
      for (const row of rows) {
        const queue = queues[row.queue as QueueName];
        await queue.add(row.queue, row.payload, { jobId: row.jobId });
        await tx.outboxJob.update({ where: { id: row.id }, data: { dispatchedAt: new Date() } });
      }
      return rows.length;
    },
    { timeout: 30_000 },
  );
}
