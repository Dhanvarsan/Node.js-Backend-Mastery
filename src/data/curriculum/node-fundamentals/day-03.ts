import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    'Explain why Node can serve many concurrent requests on one JavaScript thread, and what "non-blocking I/O" actually means.',
    'Name the libuv event-loop phases (timers, pending callbacks, poll, check, close) and what runs in each.',
    'Distinguish macrotasks (timers, I/O callbacks, setImmediate) from microtasks (Promise reactions, queueMicrotask) and the process.nextTick queue, and predict their ordering.',
    'Identify which work uses the libuv thread pool (fs, dns.lookup, crypto, zlib) and which uses OS-level async networking, and tune UV_THREADPOOL_SIZE when appropriate.',
    'Recognize and fix event-loop blocking (CPU-bound loops, sync APIs, catastrophic regex, huge JSON) and starvation caused by recursive nextTick/microtasks.',
    'Run independent asynchronous operations concurrently (Promise.all, allSettled) while bounding concurrency, and know when sequential awaiting is required.',
    'Compare the Node event loop with the browser event loop and with React rendering to reason about latency.',
    'Measure event-loop delay to detect blocking in a running service.',
  ],
  sections: [
    {
      id: 'why-event-loop',
      title: 'Why an event loop at all?',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'A typical API request does very little computing. It parses a URL, validates a body, asks a database for rows, maybe calls another service, and serializes JSON. Perhaps 1 ms of that is your JavaScript; 50 ms is waiting on other machines. A thread-per-request server (the classic Java servlet or PHP-FPM model) parks a whole thread, with its stack memory, while it waits. Ten thousand waiting clients means ten thousand threads.',
        },
        {
          kind: 'paragraph',
          text:
            'Node takes the opposite approach: one thread runs JavaScript and never waits. When your code asks for I/O it registers a callback (or a Promise continuation) and returns immediately. The operating system or a helper thread performs the operation. When the result is ready, the event loop picks up your callback and runs it to completion. The thread is therefore busy only while your JavaScript actually executes. This is the same model as the browser: while fetch() is in flight your UI keeps responding, and the response handler runs later.',
        },
        {
          kind: 'list',
          items: [
            'Concurrency (many things in progress) is not parallelism (many things executing at the same instant). Node gives you concurrency for I/O-bound work by default and parallelism only through threads or processes.',
            'The model is cooperative: a callback runs until it returns or awaits. Nothing preempts it. Therefore a long-running callback delays every other callback, including incoming requests, timers and health checks.',
            'The guarantee that your JavaScript is never interrupted also means no data races on ordinary variables: two requests cannot modify the same object at the same instant. Races still occur across await points, where other code can run in between.',
          ],
        },
      ],
    },
    {
      id: 'loop-phases',
      title: 'Inside the loop: libuv phases',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'The event loop is implemented by libuv. Conceptually it is a while-loop that repeatedly walks a fixed sequence of phases. Each phase has a FIFO queue of callbacks to run. When the queue is empty or a limit is hit, the loop moves to the next phase. If there is nothing left to do in any phase and no active handles remain, the loop ends and the process exits.',
        },
        {
          kind: 'list',
          items: [
            'timers: runs callbacks of setTimeout and setInterval whose threshold has elapsed. The delay is a minimum, not a promise: a timer fires no sooner than requested but possibly much later if the loop is busy.',
            'pending callbacks: runs certain deferred system callbacks (for example some TCP error notifications). You rarely think about this phase.',
            'idle, prepare: internal housekeeping.',
            'poll: the heart of the loop. It computes how long it may block waiting for I/O events, then processes ready I/O callbacks (finished file reads, sockets with incoming data, new connections). If there is nothing ready and setImmediate callbacks are queued, it does not wait and moves on; otherwise it may sleep until a timer is due or I/O arrives.',
            'check: runs setImmediate callbacks, immediately after the poll phase.',
            'close callbacks: runs close handlers such as socket.on("close").',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Between every individual callback (since Node 11) Node drains two extra queues before continuing: first the process.nextTick queue, then the microtask queue (Promise .then/await continuations and queueMicrotask). They are not phases of libuv; they are drained by Node after each callback returns from JavaScript. Order matters: nextTick callbacks run before Promise microtasks, except in an ES module entry file where the module is itself evaluated inside a microtask, so Promise reactions run before nextTick callbacks there.',
        },
        {
          kind: 'code',
          example: {
            title: 'Ordering of sync code, nextTick, microtasks and timers (order.cjs)',
            language: 'javascript',
            code: `console.log('A: sync start');

setTimeout(() => console.log('E: setTimeout 0'), 0);

Promise.resolve().then(() => console.log('D: promise microtask'));

process.nextTick(() => console.log('C: process.nextTick'));

console.log('B: sync end');

// Run as CommonJS:  node order.cjs
// In an ES module entry file D prints before C because the module body itself runs as a microtask.`,
            expectedOutput: `A: sync start
B: sync end
C: process.nextTick
D: promise microtask
E: setTimeout 0`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'In this CommonJS example the Promise is already fulfilled: synchronous code finishes, then nextTick runs, then the queued Promise reaction, then the timer. An await continuation is queued only once its Promise settles. While awaiting I/O, other timers and callbacks can run first.',
        },
      ],
    },
    {
      id: 'timers-vs-immediate',
      title: 'setTimeout, setImmediate and when each runs',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'setTimeout(fn, 0) means "run in a timers phase once at least 1 ms has passed". setImmediate(fn) means "run in the next check phase, right after the poll phase". Do not memorize "this turn" and "next turn": an immediate scheduled from inside another immediate callback waits for a later loop iteration, and libuv 1.45 and later (shipped in recent Node releases) also process expired timers after the poll phase, so a timer can run earlier than older descriptions say. From the main module the relative order of the two is non-deterministic because it depends on how long process startup took relative to the 1 ms timer threshold. The guarantee worth relying on is the narrow one shown below: inside a readFile callback, you are in the poll phase, the check phase comes next, and the immediate runs before the zero-delay timer.',
        },
        {
          kind: 'code',
          example: {
            title: 'Inside a readFile callback the immediate runs before the timer (phases.mjs)',
            language: 'javascript',
            code: `import { readFile } from 'node:fs';

readFile(import.meta.filename, () => {
  setTimeout(() => console.log('timeout'), 0);
  setImmediate(() => console.log('immediate'));
});

// The file read completes in the poll phase and the check phase (immediate)
// is next, so the immediate is guaranteed to run before this zero-delay timer.`,
            expectedOutput: `immediate
timeout`,
          },
        },
        {
          kind: 'list',
          items: [
            'Use setImmediate to yield to the loop between chunks of heavy synchronous work so I/O callbacks (and other requests) can run. This is "time slicing", the Node analogue of requestIdleCallback or React\'s concurrent rendering yielding to the browser.',
            'Use process.nextTick sparingly. It exists for libraries that must run something after the current operation but before any I/O, such as emitting an event after a constructor returns so the caller can attach listeners. Recursive nextTick calls starve I/O because the nextTick queue is drained completely before the loop moves on.',
            'Use queueMicrotask or Promises for ordinary deferral of small work. Microtasks also run to exhaustion: an infinite chain of promise reactions blocks the loop just as surely as while(true).',
            'Timers are inexact. Under load a setTimeout(fn, 10) may fire after hundreds of milliseconds. Never use timers as a precise clock; measure elapsed time with performance.now() or Date.now() differences.',
          ],
        },
      ],
    },
    {
      id: 'threadpool',
      title: 'The thread pool and OS-level async I/O',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Node does two different things behind "asynchronous I/O". Sockets (TCP, HTTP, UDP, pipes) use the kernel\'s readiness APIs; one thread blocks in epoll_wait or its equivalent until something is ready, which costs almost nothing per connection. Operations that have no portable non-blocking kernel interface are executed as ordinary blocking system calls on a worker thread from libuv\'s thread pool, then the result is posted back to the event loop.',
        },
        {
          kind: 'list',
          items: [
            'Thread pool users: most fs operations (readFile, stat, readdir...), dns.lookup and dns.lookup-based connections, crypto.pbkdf2, crypto.scrypt, crypto.randomBytes, some zlib operations, and any native add-on that uses uv_queue_work.',
            'Default size is 4 threads. Set the UV_THREADPOOL_SIZE environment variable (maximum 1024) before the process starts. If 4 slow password hashes are running, a fifth hash and every file read queue behind them even though the CPU may have spare cores.',
            'Not on the pool: net and http sockets, timers, dns.resolve* (c-ares, network based), process signals. These scale with connections rather than with the pool size.',
            'worker_threads is a different mechanism: it starts additional JavaScript threads with their own event loops and V8 isolates for CPU-bound JavaScript. Use it when you must compute in-process (image resizing, large report generation), and communicate with messages.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Practical example: a login endpoint that uses scrypt with a heavy cost parameter uses the async crypto.scrypt, which runs on the pool. The main thread stays free, but if 50 users log in simultaneously only 4 hashes run at a time, so latency grows with queue length. The fix is rate limiting login attempts, tuning the pool size within CPU limits, or moving hashing to a dedicated service, not changing to the sync version, which would block everything.',
        },
        {
          kind: 'paragraph',
          text:
            'To observe the pool, run the same crypto benchmark with UV_THREADPOOL_SIZE=1 and then =8 on a multi-core machine: the total wall-clock time for eight parallel pbkdf2 calls drops roughly in proportion to the available cores, while the single main thread stayed idle in both cases. Exercise 3 below asks you to do exactly this.',
        },
      ],
    },
    {
      id: 'blocking-the-loop',
      title: 'Blocking the loop: the cardinal sin',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Because callbacks run to completion, any long synchronous computation is a stop-the-world pause for the whole process. Server symptoms are indistinguishable from a crash for the people waiting: requests time out, health checks fail, load balancers mark the instance down, and a restart "fixes" it until the next big payload. The cause is almost always one of the items below.',
        },
        {
          kind: 'list',
          items: [
            'Synchronous APIs in request paths: fs.readFileSync, execSync, crypto.pbkdf2Sync, zlib.gzipSync. Sync calls are fine during startup, never inside a request handler.',
            'CPU-heavy JavaScript: sorting or mapping millions of items, JSON.parse of a 100 MB body, generating a large PDF or CSV in memory, complex template rendering.',
            'Catastrophic regular expressions (ReDoS): nested quantifiers such as /(a+)+$/ can take exponential time on crafted input, an attack vector from user-supplied strings.',
            'Large synchronous loops over user-controlled sizes with no upper bound.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'A synchronous loop delays every timer (blocking.ts)',
            language: 'typescript',
            code: `const start = Date.now();

setTimeout(() => {
  const elapsed = Date.now() - start;
  console.log('timer scheduled for 10ms ran late:', elapsed >= 500);
}, 10);

// Simulates CPU-bound work such as hashing, parsing a huge JSON or a regex backtrack.
const end = Date.now() + 500;
while (Date.now() < end) {
  // busy loop: the event loop cannot run timers or I/O callbacks meanwhile
}
console.log('synchronous work finished');`,
            expectedOutput: `synchronous work finished
timer scheduled for 10ms ran late: true`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Remedies, in order of preference: avoid the work (cache it, push it to the database, paginate), stream it so you process small chunks, do it asynchronously on the thread pool, slice it with setImmediate between batches, move it to a worker thread or job queue, and finally scale out with more processes. You can also detect the problem: perf_hooks.monitorEventLoopDelay() records how late the loop runs; export its p99 as a metric (Day 28; the histogram is in nanoseconds, so convert to milliseconds; exercise 4 shows a measurement) and alert when it exceeds a threshold such as 100 ms.',
        },
        {
          kind: 'paragraph',
          text:
            'Comparison with React: a render function that sorts 100,000 rows makes typing feel laggy because the single main thread is busy. useDeferredValue, virtualization and web workers are the frontend remedies. In Node the equivalents are pagination, streaming and worker threads, but the stakes are higher because the stalled thread belongs to every user at once.',
        },
      ],
    },
    {
      id: 'async-patterns',
      title: 'Promises, async/await and controlling concurrency',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'async/await is syntax over Promises, and Promise reactions are microtasks. An await suspends only the current async function; the thread returns to the event loop, which may run other callbacks, and when the awaited Promise settles the function resumes as a microtask. That is why "await in a for loop" is correct but sequential, while starting all Promises first and awaiting them together is concurrent.',
        },
        {
          kind: 'code',
          example: {
            title: 'Sequential vs concurrent awaiting (concurrency.ts)',
            language: 'typescript',
            code: `import { setTimeout as sleep } from 'node:timers/promises';

interface User {
  id: number;
}

async function fetchUser(id: number): Promise<User> {
  await sleep(100); // stands in for a 100 ms database or HTTP call
  return { id };
}

function roundToHundred(ms: number): number {
  return Math.round(ms / 100) * 100;
}

let t0 = performance.now();
const sequential: User[] = [];
for (const id of [1, 2, 3]) {
  sequential.push(await fetchUser(id));
}
console.log('sequential ~' + roundToHundred(performance.now() - t0) + 'ms', sequential.length);

t0 = performance.now();
const parallel = await Promise.all([1, 2, 3].map((id) => fetchUser(id)));
console.log('parallel   ~' + roundToHundred(performance.now() - t0) + 'ms', parallel.length);`,
            expectedOutput: `sequential ~300ms 3
parallel   ~100ms 3`,
          },
        },
        {
          kind: 'list',
          items: [
            'Promise.all rejects as soon as one input rejects (the others keep running, their results are ignored). Use Promise.allSettled when you want every outcome, for example to report which of five notification providers failed.',
            'Promise.race follows the first settlement, fulfillment or rejection. Promise.any follows the first fulfillment, ignoring earlier rejections; if all inputs reject it rejects with AggregateError. Neither cancels the other operations (see AbortSignal on Day 6).',
            'Unbounded concurrency is a bug at scale. Promise.all(ids.map(fetchOne)) with 50,000 ids opens 50,000 sockets or exhausts a database pool. Process in batches or use a small concurrency limiter (a semaphore, or a library such as p-limit).',
            'Sequential is correct when order or dependency matters: step 2 needs step 1\'s output, or operations must not overlap (writes to the same file, transactions on one connection).',
            'Forgotten await: calling an async function without awaiting it returns a pending Promise, and a rejection becomes an unhandled rejection that may crash the process. Enable the @typescript-eslint/no-floating-promises lint rule.',
            'Async callbacks passed to forEach are not awaited. Use for...of with await, or Promise.all with map.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Race conditions across awaits: JavaScript is single-threaded, but this code is still unsafe: const balance = await db.getBalance(id); await db.setBalance(id, balance - amount). Two requests can both read the old balance before either writes. The event loop interleaves them at the await points. The cure is a database transaction or an atomic update (UPDATE ... SET balance = balance - $1), covered on Days 23 and 42.',
        },
      ],
    },
    {
      id: 'phases-demo',
      title: 'Putting the phases together',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'The following program schedules one of each kind of work from inside an I/O callback, which makes the order deterministic. Trace it using the rules above before reading the answer: the callback itself runs in the poll phase; when it returns, Node drains nextTick then microtasks; the loop then moves on to the check phase (setImmediate); and the zero-delay timer runs after it, because from a poll-phase callback the check phase is the next stop. That ordering is the guarantee; do not read it as a promise about loop iteration numbers.',
        },
        {
          kind: 'code',
          example: {
            title: 'One callback, five kinds of deferred work (all-phases.cjs)',
            language: 'javascript',
            code: `const fs = require('node:fs');

fs.readFile(__filename, () => {
  console.log('1 poll phase callback (readFile finished)');
  setTimeout(() => console.log('5 zero-delay timer (runs after the immediate here)'), 0);
  setImmediate(() => console.log('4 check phase (immediate)'));
  process.nextTick(() => console.log('2 nextTick runs right after this callback'));
  Promise.resolve().then(() => console.log('3 promise microtask'));
});`,
            expectedOutput: `1 poll phase callback (readFile finished)
2 nextTick runs right after this callback
3 promise microtask
4 check phase (immediate)
5 zero-delay timer (runs after the immediate here)`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Real-world scenario: an Express handler awaits a database query, then writes the response. Under load the loop interleaves hundreds of such handlers: each runs a few hundred microseconds of JavaScript, yields at its next await, and resumes when its query completes. Latency of an individual request is its own waiting time plus the time spent queued behind other callbacks. When one handler blocks for 300 ms, the queue time of every other in-flight request grows by up to 300 ms, which shows up as a p99 latency spike across unrelated endpoints.',
        },
        {
          kind: 'list',
          items: [
            'Browser comparison: the browser event loop has tasks and microtasks plus rendering steps and requestAnimationFrame; Node has libuv phases and nextTick. Both run Promise reactions as microtasks and both starve if a microtask loop never ends.',
            'Diagnostics: node --cpu-prof writes a CPU profile you can open in Chrome DevTools; clinic.js and 0x draw flame graphs; monitorEventLoopDelay gives a continuous health signal.',
            'Design heuristic: keep each callback under a few milliseconds of CPU, bound all concurrency, give every external call a timeout, and treat any new sync API in a request path as a code-review red flag.',
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-03-ex1',
      prompt:
        'Predict the output of the CommonJS program below, then explain each line: console.log(1); setTimeout(() => console.log(2), 0); Promise.resolve().then(() => console.log(3)); process.nextTick(() => console.log(4)); (async () => { console.log(5); await null; console.log(6); })(); console.log(7);',
      solution: {
        explanation:
          'Synchronous code runs first, in order: 1, then the async IIFE runs synchronously up to its first await and prints 5, then 7. After the main script finishes Node drains process.nextTick first: 4. Then the microtask queue in insertion order: the .then callback queued earlier prints 3 and then the continuation after await null prints 6. The timer is a macrotask, so 2 comes last. Final order: 1, 5, 7, 4, 3, 6, 2. The key facts are that an async function runs synchronously until its first await, that nextTick beats Promise microtasks in CommonJS, and that every microtask runs before the next timer.',
        example: {
          title: 'Run it to confirm',
          language: 'javascript',
          code: `console.log(1);
setTimeout(() => console.log(2), 0);
Promise.resolve().then(() => console.log(3));
process.nextTick(() => console.log(4));
(async () => {
  console.log(5);
  await null;
  console.log(6);
})();
console.log(7);`,
          expectedOutput: `1
5
7
4
3
6
2`,
        },
      },
    },
    {
      id: 'day-03-ex2',
      prompt:
        'This handler fetches the price of each product id sequentially: for (const id of ids) prices.push(await getPrice(id)). With 20 ids and 100 ms per call it takes 2 seconds. Rewrite it to run concurrently but never more than 5 calls at a time.',
      solution: {
        explanation:
          'Promise.all(ids.map(getPrice)) would start all 20 at once, which is fast here but dangerous for large lists. Process the ids in batches of five with Promise.all per batch (simple, with some idle time between batches), or use a worker-pool pattern where N workers pull from a shared index until the list is exhausted, which keeps exactly N calls in flight. The shared index is safe without locks because only one piece of JavaScript runs at a time and the increment happens synchronously. Results are written by index to preserve input order. With a limit of 5 and 100 ms calls, 20 items take about 400 ms.',
        example: {
          title: 'A small concurrency limiter',
          language: 'typescript',
          code: `import { setTimeout as sleep } from 'node:timers/promises';

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

let active = 0;
let peak = 0;
const ids = Array.from({ length: 20 }, (_, i) => i + 1);
const prices = await mapLimit(ids, 5, async (id) => {
  active++;
  peak = Math.max(peak, active);
  await sleep(100);
  active--;
  return id * 10;
});
console.log('peak concurrency:', peak);
console.log(prices.slice(0, 5));`,
          expectedOutput: `peak concurrency: 5
[ 10, 20, 30, 40, 50 ]`,
        },
      },
    },
    {
      id: 'day-03-ex3',
      prompt:
        'Write a script that calls crypto.pbkdf2 eight times in parallel (async version, 100000 iterations, sha512) and prints the total elapsed milliseconds. Run it with UV_THREADPOOL_SIZE=1 and with UV_THREADPOOL_SIZE=8. What do you expect to see, and what does this tell you about where the work runs?',
      solution: {
        explanation:
          'The async pbkdf2 is executed on the libuv thread pool, not on the JavaScript thread. With a pool of 1 the eight hashes run one after another, so total time is roughly eight times a single hash. With a pool of 8 on a machine with at least 8 available cores they overlap and the total approaches the time of one hash. The default of 4 lands in between. The speedup is conditional on CPU: on a single core, or inside a container with a CPU quota, the pool size changes little because the threads share the same CPU time, so check os.availableParallelism() and the container limit before drawing conclusions. Absolute numbers depend on your CPU, so compare ratios rather than values. This also shows that the pool is a shared, finite resource: while it is saturated, other pool users such as fs.readFile wait in the same queue. Note that setting UV_THREADPOOL_SIZE inside the script after startup is too late for the pool to pick it up reliably; set it in the environment.',
        example: {
          title: 'Benchmark script',
          language: 'javascript',
          code: `import { pbkdf2 } from 'node:crypto';
import { promisify } from 'node:util';

const hash = promisify(pbkdf2);
const start = performance.now();
await Promise.all(
  Array.from({ length: 8 }, (_, i) => hash('password' + i, 'salt', 100000, 64, 'sha512')),
);
console.log('elapsed ms:', Math.round(performance.now() - start));

// UV_THREADPOOL_SIZE=1 node bench.mjs   -> roughly 8x one hash
// UV_THREADPOOL_SIZE=8 node bench.mjs   -> roughly 1x one hash with 8+ cores actually available
// With 1 available core (or a CPU quota) the two runs can look about the same.`,
          expectedOutput: `elapsed ms: <varies by machine; with several available cores the size=1 run is several times larger than the size=8 run; with one core the difference may be small>`,
        },
      },
    },
    {
      id: 'day-03-ex4',
      prompt:
        'You must transform an array of 200,000 records in an HTTP handler, and the synchronous loop takes about 400 ms. Without worker threads, change it so other requests are not starved. What is the trade-off? Prove it with perf_hooks.monitorEventLoopDelay: compare the worst loop delay of the blocking and chunked versions.',
      solution: {
        explanation:
          'Measure first. monitorEventLoopDelay() returns a histogram: call enable(), let it sample for a moment before and after the workload so the stall is captured, then read max or percentile(99). Values are in nanoseconds, so divide by 1e6 for milliseconds. The thresholds below are deliberately generous because absolute numbers depend on the machine. Process the array in chunks (for example 5,000 records) and yield to the event loop between chunks with setImmediate (awaiting a Promise that resolves in a setImmediate callback). Between chunks the loop can run poll-phase I/O callbacks and serve other requests. The trade-off is that the total time for this request becomes slightly longer and the code is more complex, and you must make sure the data is not mutated by someone else while you are in the middle of the job. If the work is routinely this large, a worker thread, a background job or precomputation in the database is the better design, because chunking only improves fairness, it does not use extra CPU cores.',
        example: {
          title: 'Chunked processing with yielding',
          language: 'typescript',
          code: `import { setImmediate as yieldToLoop, setTimeout as sleep } from 'node:timers/promises';
import { monitorEventLoopDelay } from 'node:perf_hooks';

function transformOne(value: number): number {
  let acc = 0;
  for (let k = 0; k < 2000; k++) acc += k & 1; // stands in for real per-record CPU work
  return value * 2 + (acc - 1000); // acc is always 1000, so this is value * 2
}

async function transformAll(records: number[], chunkSize: number): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < records.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, records.length);
    for (let j = i; j < end; j++) out.push(transformOne(records[j]));
    await yieldToLoop(); // let timers and I/O callbacks run between chunks
  }
  return out;
}

// Measure how late the loop runs while some work executes. The histogram records nanoseconds.
async function maxDelayMs(work: () => Promise<unknown>): Promise<number> {
  const histogram = monitorEventLoopDelay({ resolution: 10 });
  histogram.enable();
  await sleep(100); // let samples accumulate before the workload
  await work();
  await sleep(100); // and after it, so the final stall is recorded
  histogram.disable();
  return histogram.max / 1e6; // nanoseconds to milliseconds (use histogram.percentile(99) for p99)
}

const records = Array.from({ length: 200000 }, (_, i) => i);

const blocking = await maxDelayMs(async () => {
  for (const record of records) transformOne(record); // one long synchronous run
});
let result: number[] = [];
const chunked = await maxDelayMs(async () => {
  result = await transformAll(records, 5000);
});

console.log(result.length, result[199999]);
console.log('blocking version stalled the loop for over 100 ms:', blocking > 100);
console.log('chunked version kept every stall under 100 ms:', chunked < 100);`,
          expectedOutput: `200000 399998
blocking version stalled the loop for over 100 ms: true
chunked version kept every stall under 100 ms: true`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake:
        'Using synchronous APIs (readFileSync, execSync, pbkdf2Sync, JSON.parse on huge strings) inside request handlers.',
      correction:
        'Use the asynchronous or streaming versions in request paths and reserve sync calls for startup. Offload unavoidable CPU work to worker_threads or a job queue and watch event-loop delay in production.',
    },
    {
      mistake:
        'Awaiting inside a loop for independent operations (N sequential round trips), or the opposite: Promise.all over an unbounded list.',
      correction:
        'Start independent work together with Promise.all (or allSettled) but limit concurrency to what downstream systems and your pool can handle. Keep sequential awaiting only where order or dependency requires it.',
    },
    {
      mistake:
        'Assuming setTimeout(fn, 0) runs immediately, or relying on the order of setTimeout and setImmediate in the main module.',
      correction:
        'A zero-delay timer runs in a later timers phase, after the current code and all microtasks. The order against setImmediate from the main module is not guaranteed; restructure so correctness does not depend on it, or schedule from an I/O callback where the order is defined.',
    },
    {
      mistake:
        'Calling an async function without await (or passing an async callback to forEach) so errors and completion are silently lost.',
      correction:
        'Await every Promise or attach a .catch handler, use for...of with await for sequential work, and enable lint rules such as no-floating-promises and no-misused-promises.',
    },
    {
      mistake:
        'Recursively scheduling process.nextTick or promise microtasks in a loop, which starves I/O and timers.',
      correction:
        'Use setImmediate (or a timer) to continue long-running iterative work so the loop can process I/O between iterations.',
    },
  ],
  interviewQuestions: [
    {
      id: 'day-03-q1',
      topic: 'node-runtime',
      question: 'Explain the Node.js event loop and its phases.',
      answer:
        'The event loop is the mechanism, implemented in libuv, that lets a single JavaScript thread coordinate many asynchronous operations. It repeatedly cycles through phases, each with a queue of callbacks: timers (setTimeout/setInterval whose time has elapsed), pending callbacks, idle/prepare (internal), poll (retrieve and run I/O callbacks, and block waiting for new events if nothing else is scheduled), check (setImmediate callbacks) and close callbacks. After each callback finishes, Node drains the process.nextTick queue and then the microtask queue (Promise reactions, queueMicrotask) before running the next callback. When no pending work or active handles remain, the loop exits and so does the process. The consequence is that callbacks run to completion without preemption, so long synchronous work delays everything else.',
    },
    {
      id: 'day-03-q2',
      topic: 'node-runtime',
      question:
        'What is the difference between process.nextTick, Promise microtasks, setImmediate and setTimeout(fn, 0)?',
      answer:
        'process.nextTick callbacks run immediately after the current operation completes, before the loop continues and before Promise microtasks (in CommonJS entry code). Promise reactions and queueMicrotask callbacks run next, in the microtask queue, still before the event loop proceeds. setTimeout(fn, 0) schedules a callback for a timers phase once at least 1 ms has passed. setImmediate schedules for the next check phase, right after poll. Avoid claiming which loop iteration either lands in: an immediate scheduled from an immediate callback waits for a later iteration, and newer libuv versions (1.45+) also run expired timers after poll. The dependable guarantee is that from inside an I/O callback such as a readFile callback the immediate runs before a zero-delay timeout; from the main module the order is not deterministic. nextTick and microtasks are drained fully, so recursively scheduling them can starve I/O, while setImmediate and timers let the loop breathe.',
    },
    {
      id: 'day-03-q3',
      topic: 'node-runtime',
      question: 'Which operations use the libuv thread pool, and why does the pool size matter?',
      answer:
        'The pool executes blocking system calls on behalf of the loop: most fs operations, dns.lookup (getaddrinfo), some crypto functions (pbkdf2, scrypt, randomBytes) and zlib, plus native add-ons using uv_queue_work. Network sockets do not use it; they rely on non-blocking OS APIs. The default pool size is four threads (UV_THREADPOOL_SIZE, up to 1024). If slow operations such as password hashes occupy all four threads, other pool work, including unrelated file reads and DNS lookups, queues behind them and latency rises even though the JS thread is idle. Mitigations are rate-limiting expensive operations, increasing the pool size in line with available CPU cores (set before process start), and isolating heavy work in separate processes or services.',
    },
    {
      id: 'day-03-q4',
      topic: 'node-runtime',
      question:
        'A Node API has fine average latency but periodic multi-second stalls affecting all endpoints. How do you diagnose and fix it?',
      answer:
        'Stalls that affect unrelated endpoints suggest the event loop is being blocked. First measure: export event-loop delay using perf_hooks.monitorEventLoopDelay (p99, max) and correlate spikes with requests or jobs; add request timing logs. Then profile: run with node --cpu-prof or attach the inspector and capture a CPU profile or flame graph during a stall to find the hot synchronous function. Typical findings are sync fs/crypto calls, JSON.parse/stringify on very large payloads, an O(n^2) algorithm on user-controlled input, catastrophic regex backtracking, or heavy template/PDF generation. Fixes: use async or streaming APIs, bound input sizes, paginate, chunk with setImmediate, move CPU work to worker threads or a job queue, replace vulnerable regexes, and cache results. Also check GC pauses (--trace-gc) and an exhausted thread pool, since symptoms can look alike. Add an alert on loop delay so regressions are caught early.',
    },
    {
      id: 'day-03-q5',
      topic: 'system-design',
      question:
        'If Node is single-threaded and has no data races, can you still have race conditions in a Node service? Give an example and a fix.',
      answer:
        'Yes. JavaScript does not interleave inside a synchronous run, but at every await other callbacks can run, so read-modify-write sequences across awaits are racy. Example: const stock = await db.getStock(id); if (stock > 0) await db.setStock(id, stock - 1); two concurrent requests can both read 1 and both decrement, overselling. The same applies to in-memory caches (two requests miss and both recompute, a "cache stampede") and to multiple server instances sharing a database. Fixes: make the operation atomic in the datastore (UPDATE stock SET qty = qty - 1 WHERE id = $1 AND qty > 0 and check the affected row count), use transactions with appropriate isolation or row locks, use unique constraints and idempotency keys, and for in-process dedupe share the in-flight Promise in a Map so concurrent callers await the same computation.',
    },
  ],
} satisfies LessonContent;
