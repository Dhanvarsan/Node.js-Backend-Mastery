import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain when work should leave the request path (emails, reports, webhooks, image processing) and run as a background job.`,
    `Design a job payload that is small, versioned and self-contained enough to process after a restart.`,
    `Implement a minimal in-process queue with retries, backoff and a dead-letter list to learn the mechanics.`,
    `Distinguish at-least-once delivery from exactly-once processing, and make handlers idempotent (Day 31).`,
    `Choose visibility timeout / lease semantics so crashed workers do not lose jobs forever or double-run unboundedly.`,
    `Wire HTTP handlers to enqueue work and return 202 Accepted with a status link when appropriate.`,
    `Know production options (BullMQ/Redis, SQS, Cloud Tasks) and what the curriculum's in-memory queue deliberately omits.`,
  ],
  sections: [
    {
      id: 'why-jobs',
      title: `Keep the request path short`,
      blocks: [
        {
          kind: 'paragraph',
          text: `HTTP requests should acknowledge quickly. Sending email, generating PDF reports, calling slow third parties or fan-out notifications belong in a queue: the API writes a job and returns, a worker processes asynchronously. Users get a fast 202 or 201; failures retry without blocking the browser. Frontend analogy: optimistic UI plus a job status poller.`,
        },
        {
          kind: 'list',
          items: [
            `Good job candidates: anything > a few hundred ms that is not needed to form the response, or that must survive the HTTP connection closing.`,
            `Bad candidates: work required to decide the HTTP status (validation, authz, balance checks)—keep that synchronous in the service.`,
            `Payloads: store ids and parameters, not huge blobs; fetch fresh data in the worker when consistency matters.`,
          ],
        },
      ],
    },
    {
      id: 'mini-queue',
      title: `A teaching queue with retries`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `queue.ts (library) + queue-demo.ts`,
            language: 'typescript',
            code: `/* ========== queue.ts ========== */
export type Job<T> = {
  id: string;
  type: string;
  payload: T;
  attempts: number;
  availableAt: number;
};

export class MemoryQueue<T> {
  private pending: Job<T>[] = [];
  private dead: Job<T>[] = [];
  private nextId = 1;

  constructor(
    private readonly maxAttempts: number,
    private readonly now: () => number,
    private readonly backoffMs: (attempt: number) => number,
  ) {}

  enqueue(type: string, payload: T): Job<T> {
    const job: Job<T> = {
      id: String(this.nextId++),
      type,
      payload,
      attempts: 0,
      availableAt: this.now(),
    };
    this.pending.push(job);
    return job;
  }

  // 'processed' = attempt finished (success OR failed-and-requeued). Not "business success".
  async processNext(handler: (job: Job<T>) => Promise<void>): Promise<'idle' | 'processed' | 'dead'> {
    const now = this.now();
    const index = this.pending.findIndex((j) => j.availableAt <= now);
    if (index < 0) return 'idle';
    const [job] = this.pending.splice(index, 1)!;
    try {
      await handler(job);
      return 'processed';
    } catch {
      job.attempts += 1;
      if (job.attempts >= this.maxAttempts) {
        this.dead.push(job);
        return 'dead';
      }
      job.availableAt = now + this.backoffMs(job.attempts);
      this.pending.push(job);
      return 'processed';
    }
  }

  deadLetters(): readonly Job<T>[] {
    return this.dead;
  }
}

/* ========== queue-demo.ts ========== */
import { MemoryQueue } from './queue.js';

let clock = 0;
const queue = new MemoryQueue<{ email: string }>(3, () => clock, (a) => a * 100);
const job = queue.enqueue('email.welcome', { email: 'ada@example.com' });
console.log('enqueued id=' + job.id);

let failures = 0;
const handler = async () => {
  failures += 1;
  if (failures < 3) throw new Error('smtp down');
};

console.log(await queue.processNext(handler)); // fail 1
clock = 100;
console.log(await queue.processNext(handler)); // fail 2
clock = 300;
console.log(await queue.processNext(handler)); // success
console.log('dead=' + queue.deadLetters().length);

const q2 = new MemoryQueue<number>(2, () => 0, () => 0);
q2.enqueue('x', 1);
await q2.processNext(async () => {
  throw new Error('boom');
});
await q2.processNext(async () => {
  throw new Error('boom');
});
console.log('dead ids=' + q2.deadLetters().map((j) => j.id).join(','));`,
            expectedOutput: `enqueued id=1
processed
processed
processed
dead=0
dead ids=1`,
          },
        },
      ],
    },
    {
      id: 'http-enqueue',
      title: `HTTP enqueues; workers process`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `202 Accepted after enqueue`,
            language: 'typescript',
            code: `import express from 'express';

const jobs = new Map<string, { status: 'queued' | 'done'; type: string }>();
let n = 1;
const app = express();
app.use(express.json());
app.post('/reports', (req, res) => {
  const id = String(n++);
  jobs.set(id, { status: 'queued', type: 'report.monthly' });
  // worker would pick this up; here we only enqueue
  res.status(202).location('/reports/' + id).json({ id, status: 'queued' });
});
app.get('/reports/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) {
    res.status(404).json({ error: 'not found' });
    return;
  }
  res.json({ id: req.params.id, ...job });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  const created = await fetch('http://127.0.0.1:' + port + '/reports', { method: 'POST' });
  console.log(created.status + ' ' + created.headers.get('location') + ' ' + (await created.text()));
  const status = await fetch('http://127.0.0.1:' + port + '/reports/1');
  console.log(await status.text());
  server.close();
});`,
            expectedOutput: `202 /reports/1 {"id":"1","status":"queued"}
{"id":"1","status":"queued","type":"report.monthly"}`,
          },
        },
        {
          kind: 'list',
          items: [
            `At-least-once: after a crash, a job may run again. Handlers must be safe to repeat (idempotency keys, upserts).`,
            `Poison messages go to a dead-letter queue for human inspection after max attempts.`,
            `processNext returns 'processed' for both handler success and a failed attempt that was requeued — it means "this attempt was handled", not "the job succeeded". Only 'dead' means permanent failure; 'idle' means nothing was due.`,
            `This in-memory queue has no visibility timeout / lease: a crashed worker loses the job until you requeue. Production workers claim a row with FOR UPDATE SKIP LOCKED (Day 23), set locked_until, and only release or complete within that lease so another worker can reclaim expired locks.`,
            `Production: BullMQ, SQS, Pub/Sub, or database-backed jobs (SKIP LOCKED). Separate worker processes from web processes for scaling.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-30-ex1',
      prompt: `A leave approval must send email and write an audit row. Which parts stay in the HTTP transaction, and what is enqueued?`,
      solution: {
        explanation: `Balance debit, status change and audit row stay in the DB transaction that decides approval (consistency). Email (and maybe search index updates) enqueue after commit, using the leave request id. If email is enqueued before commit, the worker may run on rolled-back data.`,
      },
    },
    {
      id: 'day-30-ex2',
      prompt: `Implement exponential backoff: attempt 1 → 100ms, 2 → 200ms, 3 → 400ms. Show the function.`,
      solution: {
        example: {
          title: `Exponential backoff`,
          language: 'typescript',
          code: `const backoffMs = (attempt: number) => 100 * 2 ** (attempt - 1);
console.log([1, 2, 3].map(backoffMs).join(','));`,
          expectedOutput: `100,200,400`,
        },
        explanation: `Cap backoff and add jitter in production to avoid synchronized retries.`,
      },
    },
    {
      id: 'day-30-ex3',
      prompt: `Why is returning 200 after "email sent" inside the request handler riskier than 202 + job?`,
      solution: {
        explanation: `SMTP latency and failures couple user response time to a flaky dependency; timeouts cause duplicate sends on client retry. Enqueue + 202 isolates the dependency and lets you retry safely with idempotency.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Enqueueing before the database transaction commits.`,
      correction: `Commit first, then enqueue (or use an outbox table in the same transaction).`,
    },
    {
      mistake: `Assuming jobs run exactly once.`,
      correction: `Design for at-least-once: idempotent handlers and dedupe keys.`,
    },
    {
      mistake: `Putting huge payloads in the queue.`,
      correction: `Store blobs in object storage; pass the reference id in the job.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-30-q1',
      topic: 'production',
      question: `When should a backend use a job queue?`,
      answer: `When work is slow, unreliable, or fan-out and is not required to compute the HTTP response. Queues absorb spikes, enable retries and let web and worker tiers scale independently.`,
    },
    {
      id: 'day-30-q2',
      topic: 'system-design',
      question: `What is the transactional outbox pattern?`,
      answer: `Write the business change and an outbox row in one DB transaction. A publisher relays outbox rows to the queue. This avoids "DB committed but enqueue failed" and "enqueued but DB rolled back" splits.`,
    },
    {
      id: 'day-30-q3',
      topic: 'production',
      question: `How do you handle poison messages?`,
      answer: `Limit attempts, send failures to a dead-letter queue, alert, inspect payloads, fix the bug or data, then replay. Do not retry forever without backoff.`,
    },
  ],
} satisfies LessonContent;
