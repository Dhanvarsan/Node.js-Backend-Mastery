import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Define idempotency: repeating the same logical operation leaves the system in the same state (aside from logs/metrics).`,
    `Accept an Idempotency-Key (or client token) on mutating endpoints and store the first response for replay.`,
    `Classify operations as naturally idempotent (PUT) versus needing explicit keys (POST payments, leave submit).`,
    `Implement bounded retries with jitter for transient failures, and never retry non-idempotent calls blindly.`,
    `Distinguish retryable errors (network, 503, 429) from permanent ones (400, 422, 401).`,
    `Combine idempotency keys with database uniqueness constraints for safe at-least-once processing.`,
    `Explain how frontend double-submit and flaky networks make idempotency a product requirement, not an edge case.`,
  ],
  sections: [
    {
      id: 'idempotency',
      title: `Why clients retry and why that hurts`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Networks fail after the server succeeded but before the client saw 201. Users double-click Submit. Job workers crash mid-handler. Without idempotency, you create two leave requests or charge twice. The fix is to identify the logical intent with a client-generated key and ensure the server performs the side effect once, replaying the original result on duplicates.`,
        },
        {
          kind: 'code',
          example: {
            title: `Idempotency-Key store with body-hash strict mode`,
            language: 'typescript',
            code: `/* ========== idempotency.ts ========== */
type Recorded = { status: number; body: unknown; bodyHash: string };

export class IdempotencyStore {
  private map = new Map<string, Recorded | 'in-flight'>();

  begin(key: string): 'new' | 'in-flight' | Recorded {
    const existing = this.map.get(key);
    if (existing === 'in-flight') return 'in-flight';
    if (existing) return existing;
    this.map.set(key, 'in-flight');
    return 'new';
  }

  complete(key: string, status: number, body: unknown, bodyHash: string): void {
    this.map.set(key, { status, body, bodyHash });
  }

  fail(key: string): void {
    this.map.delete(key);
  }
}

/* ========== idempotency-demo.ts ========== */
import { createHash } from 'node:crypto';
import { IdempotencyStore } from './idempotency.js';

const store = new IdempotencyStore();
function hashBody(days: number): string {
  return createHash('sha256').update(JSON.stringify({ days })).digest('hex').slice(0, 8);
}

async function createLeave(key: string, days: number) {
  const bodyHash = hashBody(days);
  const state = store.begin(key);
  if (state === 'in-flight') return { status: 409, body: { error: 'request in progress' } };
  if (state !== 'new') {
    // Strict mode: same key + different body → conflict (not silent replay).
    if (state.bodyHash !== bodyHash) {
      return { status: 422, body: { error: 'idempotency key reused with different body' } };
    }
    return { status: state.status, body: state.body };
  }
  try {
    const body = { id: 1, days, status: 'pending' };
    store.complete(key, 201, body, bodyHash);
    return { status: 201, body };
  } catch (error) {
    store.fail(key);
    throw error;
  }
}

const a = await createLeave('k1', 3);
const b = await createLeave('k1', 3); // same body → replay
const c = await createLeave('k1', 99); // different body → 422
console.log(a.status, JSON.stringify(a.body));
console.log(b.status, JSON.stringify(b.body));
console.log(c.status, JSON.stringify(c.body));`,
            expectedOutput: `201 {"id":1,"days":3,"status":"pending"}
201 {"id":1,"days":3,"status":"pending"}
422 {"error":"idempotency key reused with different body"}`,
          },
        },
        {
          kind: 'list',
          items: [
            `Keys should be unique per actor (user/api-key) + operation scope, with a TTL (e.g. 24h).`,
            `v1 for this course uses strict body-hash mode: same Idempotency-Key with a different body returns 422. A looser "replay-always" store (ignore body) is a product choice — label it explicitly if you ship it.`,
            `In-flight 409 vs waiting for the first completion is also a product choice. Stripe-style locking marks the key in-flight, returns 409 (or blocks briefly) to concurrent duplicates, then stores the final response for later replays.`,
            `Persist the store in Redis or Postgres so all instances share it.`,
          ],
        },
      ],
    },
    {
      id: 'retries',
      title: `Bounded retries with jitter`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Retry helper for transient failures`,
            language: 'typescript',
            code: `function isRetryable(error: { status?: number; code?: string }): boolean {
  if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') return true;
  if (error.status === 429 || error.status === 503) return true;
  return false;
}

export async function withRetries<T>(
  op: () => Promise<T>,
  opts: { attempts: number; baseMs: number; sleep: (ms: number) => Promise<void>; random: () => number },
): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= opts.attempts; attempt += 1) {
    try {
      return await op();
    } catch (error) {
      last = error;
      if (attempt === opts.attempts || !isRetryable(error as { status?: number; code?: string })) throw error;
      const jitter = Math.floor(opts.random() * opts.baseMs);
      await opts.sleep(opts.baseMs * 2 ** (attempt - 1) + jitter);
    }
  }
  throw last;
}

let tries = 0;
const result = await withRetries(
  async () => {
    tries += 1;
    if (tries < 3) throw Object.assign(new Error('busy'), { status: 503 });
    return 'ok';
  },
  { attempts: 5, baseMs: 1, sleep: async () => {}, random: () => 0 },
);
console.log(result + ' after ' + tries + ' tries');`,
            expectedOutput: `ok after 3 tries`,
          },
        },
        {
          kind: 'paragraph',
          text: `Retry only idempotent or explicitly keyed operations. Retrying a non-idempotent POST without a key amplifies duplicates. Honor Retry-After on 429.`,
        },
      ],
    },
    {
      id: 'db-uniqueness',
      title: `Database as the last line of defense`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Unique constraint on idempotency key`,
            language: 'sql',
            code: `CREATE TABLE leave_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id integer NOT NULL,
  start_date date NOT NULL,
  days integer NOT NULL,
  idempotency_key text NOT NULL,
  UNIQUE (employee_id, idempotency_key)
);

-- Second insert with the same key fails; map 23505 to the original row lookup.`,
            expectedOutput: `(schema only — uniqueness enforces one leave per employee idempotency key)`,
          },
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-31-ex1',
      prompt: `A payment POST lacks Idempotency-Key. The client times out and retries. Describe a failure mode and the fix.`,
      solution: {
        explanation: `Both requests may create charges. Require Idempotency-Key, store charge id + response, and return the first result on replay. Also use a unique constraint on the key in the charges table.`,
      },
    },
    {
      id: 'day-31-ex2',
      prompt: `Which of these should a client retry automatically: 400, 401, 404, 409, 422, 429, 500, 503?`,
      solution: {
        explanation: `Retry 429 (honor Retry-After) and 503 (and often 502) with backoff. Do not auto-retry 400/401/404/422. 409 depends on semantics. 500 may be retryable if the operation is idempotent; otherwise use caution.`,
      },
    },
    {
      id: 'day-31-ex3',
      prompt: `Implement a body hash check: if the key exists with a different hash, return a conflict message.`,
      solution: {
        example: {
          title: `Reject mismatched replay`,
          language: 'typescript',
          code: `function replay(existingHash: string, incomingHash: string): string {
  return existingHash === incomingHash ? 'replay' : 'conflict';
}
console.log(replay('abc', 'abc') + ',' + replay('abc', 'zzz'));`,
          expectedOutput: `replay,conflict`,
        },
        explanation: `Store hash with the recorded response; mismatches mean the client reused a key for a different intent.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Retrying every failed fetch without checking method or idempotency.`,
      correction: `Retry policy must be method- and error-aware; POSTs need keys.`,
    },
    {
      mistake: `In-memory idempotency store on a multi-instance deploy.`,
      correction: `Use Redis/Postgres shared storage or sticky routing (worse).`,
    },
    {
      mistake: `Infinite retries without jitter.`,
      correction: `Cap attempts, exponential backoff, jitter, and dead-letter after exhaustion.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-31-q1',
      topic: 'production',
      question: `How do you make a POST endpoint idempotent?`,
      answer: `Require a client Idempotency-Key, persist the first successful response keyed by caller + key (and optionally body hash), and return that response on duplicates. Back it with a uniqueness constraint so concurrent first requests cannot double-apply.`,
    },
    {
      id: 'day-31-q2',
      topic: 'http-and-apis',
      question: `Why are PUT and DELETE often described as idempotent in HTTP semantics?`,
      answer: `Repeating PUT with the same representation should leave the resource in the same state; repeating DELETE on an already-deleted resource should still yield a success or consistent 404 policy. POST is not idempotent by default because each call may create a new resource.`,
    },
    {
      id: 'day-31-q3',
      topic: 'system-design',
      question: `How do retries interact with at-least-once queues?`,
      answer: `Both produce duplicates. Handlers must be idempotent (upserts, keys, state machines). Retries without idempotency multiply damage; together they make reliable systems.`,
    },
  ],
} satisfies LessonContent;
