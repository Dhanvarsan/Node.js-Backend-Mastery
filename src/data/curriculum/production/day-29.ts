import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `State why caches exist (latency, cost, upstream protection) and what correctness risks they introduce.`,
    `Choose cache keys deliberately and include version or tenant dimensions when needed.`,
    `Apply TTL, explicit invalidation and stampede protection (singleflight / locking) for hot keys.`,
    `Distinguish client HTTP caching (Cache-Control, ETag) from server-side application caches (memory, Redis).`,
    `Implement a small in-memory cache with TTL and a getOrSet helper that avoids thundering herds.`,
    `Know when caching is the wrong fix (incorrect queries, missing indexes, N+1).`,
    `Document invalidation rules: who updates the source of truth must invalidate or version the cache.`,
  ],
  sections: [
    {
      id: 'cache-basics',
      title: `What to cache and what not to`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A cache stores a derived answer so you can skip expensive work. The hard part is not reading from the cache—it is knowing when the answer is still true. Cache data that is read often, changes infrequently, and has a clear invalidation story (department list, public feature flags, computed reports with a known refresh). Do not cache per-user authorization decisions without including the user and role version in the key, and never cache secrets in shared layers.`,
        },
        {
          kind: 'list',
          items: [
            `HTTP caching (Day 10): Cache-Control, ETag, 304—great for intermediaries and browsers when responses are public or correctly marked private.`,
            `Application cache: memory for single-instance hot data; Redis when multiple instances must share.`,
            `CDN for static assets and some public GETs—not for authenticated HR records.`,
          ],
        },
      ],
    },
    {
      id: 'ttl-and-keys',
      title: `Keys, TTL and getOrSet`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `In-memory TTL cache with singleflight (cache.ts + demo)`,
            language: 'typescript',
            code: `/* ========== cache.ts ========== */
type Entry<T> = { value: T; expiresAt: number };

export class TtlCache<T> {
  private store = new Map<string, Entry<T>>();
  private inflight = new Map<string, Promise<T>>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    this.store.set(key, { value, expiresAt: this.now() + ttlMs });
  }

  invalidate(key: string): void {
    this.store.delete(key);
  }

  async getOrSet(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const promise = loader()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, promise);
    return promise;
  }
}

/* ========== cache-demo.ts ========== */
import { TtlCache } from './cache.js';

let loads = 0;
const cache = new TtlCache<string>(() => 1_000);
const loader = async () => {
  loads += 1;
  return 'departments:' + loads;
};

const [a, b] = await Promise.all([
  cache.getOrSet('deps', 5_000, loader),
  cache.getOrSet('deps', 5_000, loader),
]);
console.log(a + ' | ' + b + ' | loads=' + loads);
console.log('hit: ' + (await cache.getOrSet('deps', 5_000, loader)) + ' loads=' + loads);
cache.invalidate('deps');
console.log('after invalidate: ' + (await cache.getOrSet('deps', 5_000, loader)) + ' loads=' + loads);`,
            expectedOutput: `departments:1 | departments:1 | loads=1
hit: departments:1 loads=1
after invalidate: departments:2 loads=2`,
          },
        },
        {
          kind: 'list',
          items: [
            `Singleflight (inflight map) ensures concurrent misses share one loader call—the thundering-herd defense.`,
            `Key design: include resource type, id, and any dimension that changes the representation (locale, role-specific fields, schema version).`,
            `TTL alone is eventually consistent; for read-after-write on the same user session, invalidate on write or use short TTL plus refresh.`,
          ],
        },
      ],
    },
    {
      id: 'invalidation',
      title: `Invalidation and stampedes`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Write paths must update or drop cache entries. Pattern: write database, then invalidate key (or write-through). If invalidation fails, TTL bounds staleness. For expensive keys, soft TTL (serve stale while revalidating) improves availability at the cost of brief staleness—document it.`,
        },
        {
          kind: 'code',
          example: {
            title: `Write-through invalidation sketch`,
            language: 'typescript',
            code: `const cache = new Map<string, string>();
async function updateDepartmentName(id: number, name: string, dbSet: (n: string) => Promise<void>) {
  await dbSet(name);
  cache.delete('department:' + id);
  cache.delete('department:list');
}
await updateDepartmentName(1, 'Engineering', async (n) => {
  console.log('db=' + n);
});
console.log('list cached? ' + cache.has('department:list'));`,
            expectedOutput: `db=Engineering
list cached? false`,
          },
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-29-ex1',
      prompt: `Design cache keys for: (a) public holiday calendar for year Y, (b) employee profile for id E visible to the employee, (c) admin-only payroll summary for month M.`,
      solution: {
        explanation: `(a) holidays:2026—public, long TTL, invalidate on calendar publish. (b) employee:42:self—private, invalidate on profile update; do not share across users. (c) payroll:2026-03:admin—include role/ACL version; short TTL; never store in a shared HTTP CDN.`,
      },
    },
    {
      id: 'day-29-ex2',
      prompt: `Implement peek and size methods on TtlCache that skip expired entries without returning them.`,
      solution: {
        explanation: `Reuse get()'s expiry check; size iterates keys and counts those with get(key) !== undefined.`,
        example: {
          title: `Counting live entries`,
          language: 'typescript',
          code: `function liveSize(store: Map<string, { expiresAt: number }>, now: number): number {
  let n = 0;
  for (const entry of store.values()) if (entry.expiresAt > now) n += 1;
  return n;
}
const store = new Map([['a', { expiresAt: 5 }], ['b', { expiresAt: 15 }]]);
console.log(liveSize(store, 10));`,
          expectedOutput: `1`,
        },
      },
    },
    {
      id: 'day-29-ex3',
      prompt: `Your p99 improved after caching, but users sometimes see a renamed department for up to two minutes. Explain the tradeoff and two mitigations.`,
      solution: {
        explanation: `TTL-based caches trade freshness for speed. Mitigations: invalidate on write; shorten TTL; use versioned keys (department:1:v7) bumped on update; or read-your-writes from the primary for the mutating session.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Caching without a key that includes tenant or authz context, leaking one customer's data to another.`,
      correction: `Include tenant/user/role dimensions in the key or do not cache personalized responses.`,
    },
    {
      mistake: `Fixing slow SQL with a cache instead of an index.`,
      correction: `Measure first; caches hide problems until stampede or cold start. Fix the query plan, then cache if still needed.`,
    },
    {
      mistake: `Infinite TTL with no invalidation path.`,
      correction: `Always bound staleness with TTL or event-driven invalidation you can name and test.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-29-q1',
      topic: 'production',
      question: `How do you invalidate a cache safely after a write?`,
      answer: `Update the source of truth first, then delete or version the affected keys (including list/aggregate keys). Accept that invalidate-after-write can still race; TTL limits damage. For strict read-your-writes, bypass cache for that session or use write-through with careful ordering.`,
    },
    {
      id: 'day-29-q2',
      topic: 'system-design',
      question: `What is a cache stampede and how do you prevent it?`,
      answer: `Many concurrent misses for one hot key all hit the origin. Prevent with singleflight/locking so one loader runs, probabilistic early refresh, or serving stale while revalidating.`,
    },
    {
      id: 'day-29-q3',
      topic: 'http-and-apis',
      question: `When would you prefer HTTP ETag caching over Redis?`,
      answer: `When the client or CDN can avoid transferring unchanged representations and the response is safely cacheable (public or correctly private). Redis helps server-side reuse of expensive computations across instances; ETags save bandwidth and client work but still execute your handler unless a shared cache sits in front.`,
    },
  ],
} satisfies LessonContent;
