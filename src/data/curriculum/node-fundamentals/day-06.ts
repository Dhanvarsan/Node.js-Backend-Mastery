import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    'Classify failures as operational errors (expected at runtime) versus programmer errors (bugs) and choose the correct response to each.',
    'Handle errors correctly in the four Node styles: try/catch with await, Promise .catch, error-first callbacks and EventEmitter "error" events.',
    'Create custom Error subclasses with stable codes, preserve root causes with the cause option, and avoid leaking internals.',
    'Explain what unhandledRejection and uncaughtException mean, why the default is to crash, and how a process-level handler should (and should not) be used.',
    'Use AbortController and AbortSignal to cancel work, apply deadlines with AbortSignal.timeout, and combine signals with AbortSignal.any.',
    'Pass signals through fs/promises, timers/promises, fetch, streams and your own functions, and know that Promise.race does not cancel the loser.',
    'Implement bounded retries with exponential backoff that respect cancellation and never retry non-transient errors.',
    'Design timeouts at every boundary (client, server, database, downstream calls) so one slow dependency cannot exhaust the process.',
  ],
  sections: [
    {
      id: 'error-taxonomy',
      title: 'Two kinds of failure: operational errors and bugs',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'A backend is a long-running process that handles thousands of unrelated requests. How it treats failure decides whether one bad request is a 400 response or a global outage. The first distinction to internalize comes from the Node community\'s error-handling guide: operational errors versus programmer errors.',
        },
        {
          kind: 'list',
          items: [
            'Operational errors are failures of a correctly written program interacting with the world: the database is unreachable, a file is missing (ENOENT), a client sent invalid JSON, a downstream API timed out, the disk is full. They are expected, you can anticipate them, and the right reaction is to handle them: return an error response, retry, degrade gracefully or log and alert.',
            'Programmer errors are bugs: reading a property of undefined (TypeError), calling a function with the wrong arguments, a failed assertion, a forgotten await. The program is in a state its author did not anticipate. You cannot "handle" them meaningfully at the point of failure; fix the code. A process that hits one may have corrupted in-memory state, so the safest response is often to log, finish in-flight work if possible and restart.',
            'Make the distinction explicit in code: operational errors are instances of your own AppError subclasses (NotFoundError, ValidationError, DependencyTimeoutError) carrying a machine-readable code and HTTP status mapping. Anything else that reaches your top-level handler is by definition unexpected: log it with the stack and return a generic 500.',
            'Never throw non-Error values (throw "oops", throw { code: 1 }). They have no stack trace, break instanceof checks and make logs useless. Always throw Error instances.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Frontend comparison: in React you wrap subtrees in error boundaries and show a fallback UI, because the page must stay usable. The server-side equivalent is a single central error handler (Express error middleware on Day 9, Nest exception filters on Day 15) that turns known errors into well-formed responses and unknown ones into a generic 500 with a correlation ID, while the process itself keeps serving other requests. Unlike a browser tab, though, a crashed server process affects all users at once, which is why supervision and restarts (Day 33) matter.',
        },
      ],
    },
    {
      id: 'error-objects',
      title: 'Error objects: codes, causes and custom classes',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'An Error has a message, a name, a captured stack and, since ES2022, an optional cause. Node adds a code property to its own errors (ENOENT, ECONNREFUSED, ERR_INVALID_ARG_TYPE...). Callers should branch on stable codes or classes, never on message text. When your function catches a low-level error and throws a higher-level one, pass the original as cause so the chain of reasons survives into the logs, as the example shows.',
        },
        {
          kind: 'code',
          example: {
            title: 'A domain error with a code and a preserved cause (app-error.ts)',
            language: 'typescript',
            code: `import { readFile } from 'node:fs/promises';

class AppError extends Error {
  code: string;
  constructor(message: string, code: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AppError';
    this.code = code;
  }
}

async function loadConfig(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    // Wrap, don't swallow: keep the original failure as "cause"
    throw new AppError('Cannot load config ' + file, 'CONFIG_UNREADABLE', { cause: error });
  }
}

try {
  await loadConfig('/definitely/missing.json');
} catch (error) {
  if (error instanceof AppError) {
    console.log(error.name, error.code, '-', error.message);
    console.log('cause code:', (error.cause as NodeJS.ErrnoException).code);
    console.log(error instanceof Error, Object.prototype.toString.call(error));
  }
}`,
            expectedOutput: `AppError CONFIG_UNREADABLE - Cannot load config /definitely/missing.json
cause code: ENOENT
true [object Error]`,
          },
        },
        {
          kind: 'list',
          items: [
            'The class declares the code field explicitly instead of using a constructor parameter property (constructor(readonly code: string)). Parameter properties are not "erasable" syntax, so they do not run under Node\'s type-stripping mode; the explicit field works everywhere.',
            'In TypeScript the variable in catch is unknown (with strict). Narrow it with instanceof, a type guard, or a deliberate assertion, as above, rather than assuming it is an Error.',
            'Do not put secrets or personal data in error messages. Messages end up in logs and sometimes responses. Put detail in structured fields (a code, a resource id) and log those.',
            'Errors crossing process boundaries (HTTP, queues) lose their class. Convert to a serializable shape ({ code, message, details }) at the boundary and rebuild a typed error on the other side if needed.',
          ],
        },
      ],
    },
    {
      id: 'four-styles',
      title: 'Where errors surface: callbacks, promises and events',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Node accumulated several error-reporting conventions. You will meet all of them, and mixing them up is the source of most "why did my server crash" incidents.',
        },
        {
          kind: 'list',
          items: [
            'Synchronous code: throw and try/catch. Straightforward.',
            'async/await and Promises: a rejection is the asynchronous equivalent of a throw. try/catch around an await catches it. Forgetting to await means the rejection escapes your try/catch entirely.',
            'Error-first callbacks (the original Node style): fn(args, (err, result) => {...}). Always check err first. A throw inside a callback is NOT caught by a try/catch around the original call, because by then the stack has unwound.',
            'EventEmitter "error" events: streams, sockets, servers and child processes report failures as events. By convention, emitting "error" with no listener throws the error, which becomes an uncaught exception and terminates the process. Always attach an error listener (or use pipeline, which does so for you).',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'EventEmitter errors and process-level hooks (surfaces.ts)',
            language: 'typescript',
            code: `import { EventEmitter } from 'node:events';

const emitter = new EventEmitter();

// 1. An 'error' event with no listener is thrown, like an uncaught exception
try {
  emitter.emit('error', new Error('boom'));
} catch (error) {
  console.log('thrown:', (error as Error).message);
}

// 2. With a listener it is just an event
emitter.on('error', (error: Error) => console.log('handled:', error.message));
emitter.emit('error', new Error('boom 2'));

// 3. A rejected promise nobody handles is process-level
process.on('unhandledRejection', (reason) => {
  console.log('unhandledRejection:', (reason as Error).message);
});
Promise.reject(new Error('forgotten await'));

// 4. try/catch does not see errors from callbacks scheduled for later
try {
  setTimeout(() => {
    console.log('timer ran; a throw here would NOT be caught by the surrounding try/catch');
  }, 0);
} catch {
  console.log('never reached');
}`,
            expectedOutput: `thrown: boom
handled: boom 2
unhandledRejection: forgotten await
timer ran; a throw here would NOT be caught by the surrounding try/catch`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Converting old callback APIs: util.promisify(fn) turns an error-first callback function into one returning a Promise, and most core modules now ship a Promise flavor directly (fs/promises, timers/promises, dns/promises, stream/promises). Use those in new code so that every failure path is a rejection that await can catch. Wrapping an event-based operation by hand: new Promise((resolve, reject) => { emitter.once("done", resolve); emitter.once("error", reject); }), or events.once(emitter, "done"), which rejects automatically if "error" fires first.',
        },
      ],
    },
    {
      id: 'process-level',
      title: 'Process-level failure: unhandledRejection and uncaughtException',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Two process events are the safety net of last resort. unhandledRejection fires when a Promise is rejected and nobody attaches a handler within the same turn of the event loop. Since Node 15 the default behavior is to raise it as an uncaught exception and exit with a non-zero code, because a silently ignored rejection usually hides a bug. uncaughtException fires when a thrown error reaches the top of the event loop with nothing to catch it.',
        },
        {
          kind: 'list',
          items: [
            'These handlers are for diagnostics and synchronous last-resort cleanup, not for recovery. After an uncaught exception the process may hold inconsistent state (half-updated objects, leaked locks, open handles), so Node documents the safe use of uncaughtException as: perform synchronous cleanup (write the error and flush logs synchronously, remove temp files) and then exit with a non-zero code so the supervisor (systemd, Docker, Kubernetes) restarts a clean process. Do not resume normal work, and do not start asynchronous recovery there (awaiting in-flight requests, awaiting pool shutdown, sending alerts over the network): the process is already in an unknown state and may never get to finish it.',
            'Do not confuse this with graceful shutdown on SIGTERM. A planned shutdown starts from a healthy process, so draining in-flight requests, closing the server and awaiting the pool is appropriate there (Day 33). A crash after an uncaught exception is a different situation: log synchronously, exit non-zero, and rely on replicas and the supervisor for availability.',
            'To observe crashes without changing what happens, use process.on("uncaughtExceptionMonitor", ...): it receives the error, then the default behavior (print the trace, exit non-zero) still occurs. Installing an ordinary uncaughtException listener replaces that default, so the process will keep running unless your listener exits it. Likewise, since Node 15 an unhandled rejection is raised as an uncaught exception only if no unhandledRejection listener is installed; a listener that only logs turns the crash off.',
            'Do not swallow them to "keep the server alive". That turns a visible crash into silent data corruption and mysterious behavior.',
            'Prevent them in the first place: await or return every Promise, add a .catch to deliberate fire-and-forget calls (void doWork().catch(logError)), and lint for floating promises.',
            'Signals are the other process-level input: SIGTERM (polite shutdown, sent by orchestrators on deploy) and SIGINT (Ctrl+C). Handle them by closing the server and pools (Day 33). SIGKILL cannot be caught, so shutdown logic must be fast.',
            'Exit codes matter: process.exitCode = 1 after a failure lets the supervisor see the crash. Exiting 0 after an error tells the platform everything is fine.',
          ],
        },
      ],
    },
    {
      id: 'abort-signal',
      title: 'Cancellation with AbortController and AbortSignal',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'JavaScript Promises cannot be cancelled. Once started, the underlying work continues. The platform solution, shared by browsers and Node, is a pair of objects: an AbortController (the cancel button) and its AbortSignal (the read-only notification you pass to operations). Calling controller.abort(reason) flips signal.aborted to true, stores signal.reason and fires an "abort" event. Any operation that accepts a signal listens for that event, stops its work and rejects. You already know this from the frontend: fetch(url, { signal }) and cleanup of React effects when a component unmounts use exactly this API.',
        },
        {
          kind: 'list',
          items: [
            'AbortSignal.timeout(ms) returns a signal that aborts itself after ms with a TimeoutError reason. It is the simplest way to apply a deadline.',
            'AbortSignal.any([a, b]) returns a signal that aborts when any input aborts. Use it to combine "client disconnected" with "deadline reached".',
            'AbortSignal.abort(reason) returns an already-aborted signal; signal.throwIfAborted() throws the reason if aborted, which is how you check cancellation inside your own loops.',
            'Supported by: fs/promises (readFile, writeFile...), timers/promises, fetch, http/https requests, child_process, events.once, stream.pipeline and Readable/Writable constructors, readline. Third-party database drivers and ORMs vary: some accept a signal, some offer a separate query-cancel call or statement timeout, and some support neither. Read the driver\'s documentation for the specific operation.',
            'Name caveat: operations typically reject with an error named AbortError, but fetch rejects with signal.reason itself (so TimeoutError for AbortSignal.timeout), while timers/promises wraps it in an AbortError with the reason as cause. Do not branch on the name alone: check signal.aborted and signal.reason.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'Timeout, manual abort, pre-aborted and combined signals (abort.ts)',
            language: 'typescript',
            code: `import { setTimeout as sleep } from 'node:timers/promises';

async function slowQuery(signal: AbortSignal): Promise<string> {
  await sleep(2000, undefined, { signal }); // rejects early when the signal aborts
  return 'rows';
}

// 1. Timeout: the signal aborts itself after 50 ms
try {
  await slowQuery(AbortSignal.timeout(50));
} catch (error) {
  console.log('timeout ->', (error as Error).name);
}

// 2. Manual cancellation, e.g. the client disconnected
const controller = new AbortController();
setTimeout(() => controller.abort(new Error('client went away')), 20);
try {
  await slowQuery(controller.signal);
} catch (error) {
  console.log('manual abort ->', (error as Error).name, '/ reason:', (controller.signal.reason as Error).message);
}

// 3. Already aborted: fails immediately without starting work
try {
  await slowQuery(AbortSignal.abort());
} catch (error) {
  console.log('pre-aborted ->', (error as Error).name);
}

// 4. Combine a caller signal with a deadline
const caller = new AbortController();
const combined = AbortSignal.any([caller.signal, AbortSignal.timeout(30)]);
try {
  await slowQuery(combined);
} catch (error) {
  console.log('combined ->', (error as Error).name, '/', (combined.reason as Error).name);
}`,
            expectedOutput: `timeout -> AbortError
manual abort -> AbortError / reason: client went away
pre-aborted -> AbortError
combined -> AbortError / TimeoutError`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Why not just Promise.race([work, timeout])? Because race only stops waiting; it does not stop the work. The slow query keeps running, holding a database connection and CPU, and may even complete and apply side effects after you told the client it timed out. Under load that is how timeouts make an outage worse: abandoned work accumulates. Pass a signal to the work so it actually stops, and clear any timer you create (clearTimeout in finally) so a lost race does not keep the process alive.',
        },
        {
          kind: 'paragraph',
          text:
            'Writing cancellable functions of your own: accept an optional signal parameter, call signal?.throwIfAborted() before starting expensive steps, pass the signal to every inner call, and register cleanup with signal.addEventListener("abort", handler, { once: true }). Treat cancellation as a normal outcome, not an error to log at error level: a client that closed the tab is not an incident.',
        },
      ],
    },
    {
      id: 'timeouts-retries',
      title: 'Timeouts and retries with backoff',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Every call that leaves your process needs a deadline. Sockets and Promises wait forever by default. If a downstream service hangs, each request that touches it holds memory, a connection and maybe a database transaction; under steady traffic these pile up until your own service stops answering (cascading failure). Set timeouts at each layer, tuned so that inner timeouts are shorter than outer ones: database query (for example 2 s), downstream HTTP call (3 s), the whole request (5 s), the load balancer (30 s).',
        },
        {
          kind: 'paragraph',
          text:
            'Retries convert transient failures (a connection reset, a 503, a deadlock victim) into successes, but done naively they amplify outages: 1000 clients retrying immediately triple the load on a struggling service. Good retry logic has five properties: it only retries errors known to be transient and operations that are safe to repeat (idempotent, Day 31), so the caller must state that policy explicitly (the helper below has no default and will not guess); it limits attempts; it waits with exponential backoff plus jitter so clients spread out; it respects cancellation so a retry loop stops when the caller gives up; and it passes the signal into every attempt. Checking the signal only before attempts and during the sleep is not enough, because a hung attempt would ignore the deadline until it finishes on its own. The example checks one permanent failure (thrown once, not retried) and one cancellation while an attempt is in flight (the abort reason, here a TimeoutError, reaches the caller).',
        },
        {
          kind: 'code',
          example: {
            title: 'Bounded retry with exponential backoff and cancellation (retry.ts)',
            language: 'typescript',
            code: `import { setTimeout as sleep } from 'node:timers/promises';

interface RetryOptions {
  attempts: number;
  baseDelayMs: number;
  shouldRetry: (error: unknown) => boolean; // required: say which failures are transient
  signal?: AbortSignal;
}

async function retry<T>(
  task: (attempt: number, signal?: AbortSignal) => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const { attempts, baseDelayMs, shouldRetry, signal } = options;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    signal?.throwIfAborted();
    try {
      return await task(attempt, signal); // the task must pass the signal on, or a hung attempt ignores the deadline
    } catch (error) {
      if (signal?.aborted) throw signal.reason; // cancelled: surface the abort reason, do not retry or wrap it
      if (!shouldRetry(error)) throw error; // permanent failure: do not retry
      lastError = error;
      if (attempt === attempts) break;
      const delay = baseDelayMs * 2 ** (attempt - 1); // 10, 20, 40...
      console.log('attempt ' + attempt + ' failed, retrying in ' + delay + 'ms');
      try {
        await sleep(delay, undefined, { signal }); // add random jitter in production
      } catch {
        throw signal?.reason; // aborted while waiting
      }
    }
  }
  throw new Error('Gave up after ' + attempts + ' attempts', { cause: lastError });
}

class TransientError extends Error {}
const isTransient = (error: unknown): boolean => error instanceof TransientError;

// A flaky dependency: fails twice, then succeeds
let calls = 0;
async function flaky(): Promise<string> {
  calls++;
  if (calls < 3) throw new TransientError('temporary failure #' + calls);
  return 'ok after ' + calls + ' calls';
}
console.log(await retry(flaky, { attempts: 5, baseDelayMs: 10, shouldRetry: isTransient }));

// A permanent failure is thrown on the first attempt, not retried
let permanentCalls = 0;
try {
  await retry(
    async () => {
      permanentCalls++;
      throw new Error('bad input');
    },
    { attempts: 5, baseDelayMs: 10, shouldRetry: isTransient },
  );
} catch (error) {
  console.log('permanent:', (error as Error).message, '| calls:', permanentCalls);
}

// Cancellation during an in-flight attempt: the task hands the signal to the operation that hangs
let hungCalls = 0;
try {
  await retry(
    (_attempt, signal) => {
      hungCalls++;
      return sleep(10_000, 'never', { signal }); // stands in for a hung request
    },
    { attempts: 3, baseDelayMs: 10, shouldRetry: () => true, signal: AbortSignal.timeout(50) },
  );
} catch (error) {
  console.log('cancelled:', (error as Error).name, '| calls:', hungCalls);
}`,
            expectedOutput: `attempt 1 failed, retrying in 10ms
attempt 2 failed, retrying in 20ms
ok after 3 calls
permanent: bad input | calls: 1
cancelled: TimeoutError | calls: 1`,
          },
        },
        {
          kind: 'list',
          items: [
            'Jitter: multiply the delay by a random factor (for example full jitter: random between 0 and the computed delay). Without it, synchronized clients retry in lockstep.',
            'Circuit breakers (Day 31) stop calling a dependency that is clearly down, failing fast instead of burning a timeout per request.',
            'Retry budgets: cap retries as a fraction of total traffic so retries cannot overwhelm a dependency that is merely slow.',
            'Never retry non-idempotent operations such as "charge card" blindly; use an idempotency key so a repeat is safe.',
            'HTTP semantics: 408, 429, 502, 503 and 504 are retry candidates; 400, 401, 403, 404 and 422 are not. Honor a Retry-After header when present.',
          ],
        },
      ],
    },
    {
      id: 'cancellation-in-http',
      title: 'Real-world: cancelling on client disconnect and graceful degradation',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Consider an endpoint that runs an expensive report query. The user closes the tab; without cancellation your server finishes the query, serializes megabytes of JSON and writes it to a dead socket. At scale, abandoned work is a major source of wasted capacity. Wire the request lifecycle into an AbortController: on the response "close" event (when it closes before finishing) call abort. Pass the signal to fetch and to any operation that documents signal support. For a database query, use whatever your driver documents (a signal option, an explicit cancel call or a server-side statement timeout); cancellation semantics are driver- and operation-specific. A caller that timed out is not proof that the query stopped, and the connection should only be released or reused in cleanup once the driver says it is safe.',
        },
        {
          kind: 'list',
          items: [
            'Combine deadlines: const signal = AbortSignal.any([clientGone.signal, AbortSignal.timeout(5000)]) gives one object that encodes both reasons to stop.',
            'Map outcomes to HTTP: deadline exceeded -> 504 Gateway Timeout (or 503 with Retry-After); client aborted -> nothing to send, just clean up (nginx logs 499); validation failure -> 400; unexpected bug -> 500 with a correlation ID.',
            'Streams: pipeline(source, transform, destination, { signal }) tears the whole chain down on abort and destroys file handles (Day 5).',
            'Clean up in finally: clear timers, close file handles, release database clients back to the pool, delete temp files. Cancellation paths are exactly where leaks hide.',
            'Graceful degradation: when an optional dependency fails or times out (recommendations, avatar service), catch the error, log it, and return the primary data with that part omitted instead of failing the whole request.',
            'Observability: log error code, request ID, duration and whether it was cancelled or timed out. Metrics on timeout and cancellation counts (Day 28) are early warnings of capacity problems.',
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-06-ex1',
      prompt:
        'The following code is meant to return a 500 for any failure, but the process sometimes crashes instead. Find all the places where an error can escape and fix them: app.get("/report", (req, res) => { try { fs.readFile(path, (err, data) => { res.json(JSON.parse(data)); }); } catch (e) { res.status(500).end(); } });',
      solution: {
        explanation:
          'The try/catch only surrounds the call that schedules the readFile; the callback runs later with an empty stack, so a throw in it (JSON.parse of invalid data, or data being undefined when err is set) is not caught and becomes an uncaught exception that kills the process. The callback also ignores err, so a missing file crashes instead of answering. Use fs/promises with async/await so that every failure becomes a rejection inside the try block, and make sure the framework catches rejections from async handlers (Express 5 does; in Express 4 wrap the handler). Separate expected failures (ENOENT maps to 404) from unexpected ones (500).',
        example: {
          title: 'Promise-based handler logic',
          language: 'typescript',
          code: `import { readFile } from 'node:fs/promises';

async function loadReport(file: string): Promise<{ status: number; body: unknown }> {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    return { status: 200, body: data };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return { status: 404, body: { error: 'REPORT_NOT_FOUND' } };
    if (error instanceof SyntaxError) return { status: 500, body: { error: 'REPORT_CORRUPT' } };
    throw error; // unknown: let the central handler log it and return a generic 500
  }
}

console.log(await loadReport('/no/such/report.json'));`,
          expectedOutput: `{ status: 404, body: { error: 'REPORT_NOT_FOUND' } }`,
        },
      },
    },
    {
      id: 'day-06-ex2',
      prompt:
        'Write withTimeout(promise, ms) using Promise.race and demonstrate why it is not real cancellation. Then rewrite the slow operation so the timeout actually stops it using AbortSignal.timeout.',
      solution: {
        explanation:
          'Promise.race rejects after ms, but the original operation keeps running and may finish later, consuming resources and applying side effects. In the demo the counter keeps increasing after the race has already failed. The correct design passes a signal into the operation and hands it to the APIs that accept it, here the sleep, so the pending wait rejects at the abort instead of finishing one more tick. The demo records the counter inside the signal\'s abort event, so the comparison is against the abort boundary rather than a value read after the rejection propagated, and no tick can slip in after it. Always clear timers created for a race (in finally), otherwise a pending setTimeout can keep the process alive or leak.',
        example: {
          title: 'Race versus signal',
          language: 'typescript',
          code: `import { setTimeout as sleep } from 'node:timers/promises';

let ticks = 0;
async function worker(signal?: AbortSignal): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await sleep(20, undefined, { signal }); // rejects as soon as the signal aborts
    ticks++;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

try { await withTimeout(worker(), 50); } catch (e) { console.log((e as Error).message); }
const atTimeout = ticks;
await sleep(300);
console.log('race: work kept going after the timeout:', ticks > atTimeout);

ticks = 0;
const signal = AbortSignal.timeout(50);
let atAbort = -1;
signal.addEventListener('abort', () => { atAbort = ticks; }, { once: true }); // count at the abort boundary
try { await worker(signal); } catch { /* aborted */ }
await sleep(300);
console.log('signal: work stopped with the timeout:', atAbort >= 0 && ticks === atAbort);`,
          expectedOutput: `timed out
race: work kept going after the timeout: true
signal: work stopped with the timeout: true`,
        },
      },
    },
    {
      id: 'day-06-ex3',
      prompt:
        'Design the error taxonomy for a small HR API: list three operational error classes with HTTP statuses and codes, state what a top-level handler should do with an unknown error, and explain what you would log versus return to the client.',
      solution: {
        explanation:
          'Example classes: NotFoundError (404, EMPLOYEE_NOT_FOUND), ValidationError (400 or 422, VALIDATION_FAILED with a list of field problems), ConflictError (409, LEAVE_OVERLAP), and DependencyTimeoutError (504, DB_TIMEOUT). Each extends AppError with code, status and optional details safe to expose. The top-level handler checks instanceof AppError and responds with { error: { code, message, details } } and the mapped status. For anything else it logs the full error including stack, cause chain and request ID, increments an error metric and returns a generic 500 { error: { code: "INTERNAL", message: "Unexpected error", requestId } } without revealing internals. The client gets enough to act (code, field problems, correlation ID); the log gets everything needed to debug. If the unknown error looks like a programmer bug in a critical area, consider alerting and, after repeated occurrences, restarting.',
        example: {
          title: 'A tiny hierarchy',
          language: 'typescript',
          code: `class AppError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
  }
}
class NotFoundError extends AppError {
  constructor(what: string, id: string) {
    super(what + ' ' + id + ' not found', what.toUpperCase() + '_NOT_FOUND', 404);
  }
}

function toResponse(error: unknown): { status: number; body: unknown } {
  if (error instanceof AppError) {
    return { status: error.status, body: { error: { code: error.code, message: error.message } } };
  }
  return { status: 500, body: { error: { code: 'INTERNAL', message: 'Unexpected error' } } };
}

console.log(toResponse(new NotFoundError('employee', '42')));
console.log(toResponse(new TypeError('x is undefined')));`,
          expectedOutput: `{
  status: 404,
  body: {
    error: { code: 'EMPLOYEE_NOT_FOUND', message: 'employee 42 not found' }
  }
}
{
  status: 500,
  body: { error: { code: 'INTERNAL', message: 'Unexpected error' } }
}`,
        },
      },
    },
    {
      id: 'day-06-ex4',
      prompt:
        'Explain what is wrong with this retry: for (let i = 0; i < 10; i++) { try { return await charge(card, amount); } catch {} } and rewrite its policy in prose (not code): what is retried, how many times, how long to wait, and how do you avoid double-charging?',
      solution: {
        explanation:
          'Problems: it retries every error including permanent ones (declined card, validation failure), swallows the error type so nothing is logged, retries ten times immediately with no delay (a retry storm), has no overall deadline or cancellation, and, worst, retrying a non-idempotent charge after a timeout can charge the customer twice because the first attempt may have succeeded. A sound policy: retry only transient failures (network resets, 5xx, timeouts) at most 3 times with exponential backoff and jitter (for example 200 ms, 400 ms, 800 ms), within an overall deadline derived from the caller\'s signal, log each attempt, and send a stable idempotency key with every attempt so the payment provider returns the original result instead of charging again. After the final failure, surface a clear error and record the state for reconciliation.',
      },
    },
  ],
  commonMistakes: [
    {
      mistake:
        'Forgetting await (or return) on a Promise, or using async callbacks in forEach, so failures become unhandled rejections and try/catch never sees them.',
      correction:
        'Await every Promise you care about, use for...of or Promise.all, mark deliberate fire-and-forget with void and a .catch handler, and enable no-floating-promises in lint.',
    },
    {
      mistake:
        'Swallowing errors with empty catch blocks, or catching and rethrowing a new Error without the cause so the root problem is lost.',
      correction:
        'Handle only what you can meaningfully handle, rethrow everything else, wrap with { cause } to preserve the chain, and log once at the boundary with context rather than at every layer.',
    },
    {
      mistake:
        'Using Promise.race as a timeout and assuming the slow operation was cancelled, or leaving the timeout timer running.',
      correction:
        'Pass an AbortSignal (AbortSignal.timeout or a controller) to the operation so it actually stops, and clear any timers in finally.',
    },
    {
      mistake:
        'Registering process.on("uncaughtException") or "unhandledRejection" to log and keep serving as if nothing happened.',
      correction:
        'Use these hooks only for diagnostics and synchronous last-resort cleanup (uncaughtExceptionMonitor to observe without changing behavior), then exit non-zero so the supervisor restarts a clean process. Reserve asynchronous draining for planned shutdown such as SIGTERM. Fix the root cause that produced the error.',
    },
    {
      mistake:
        'Retrying every failure immediately and indefinitely, including non-transient errors and non-idempotent operations.',
      correction:
        'Retry only transient errors, bound attempts and total time, use exponential backoff with jitter, honor cancellation and make the operation idempotent (idempotency keys) before retrying it.',
    },
  ],
  interviewQuestions: [
    {
      id: 'day-06-q1',
      topic: 'node-runtime',
      question: 'What is the difference between operational errors and programmer errors, and how should a Node service treat each?',
      answer:
        'Operational errors are runtime problems in a correct program: unreachable database, ENOENT, invalid user input, timeouts, full disk. They are anticipated, so you handle them: map to an HTTP status and error code, retry if transient, degrade gracefully, log and alert. Programmer errors are bugs, such as TypeError from undefined values, wrong arguments or a violated invariant. The program state may be inconsistent, so you do not try to continue as normal; you log with the stack, fail the request with a generic 500 and, if the error escapes as an uncaught exception, do only synchronous last-resort cleanup, exit non-zero and let the supervisor restart the process. Asynchronous draining belongs to planned shutdown (SIGTERM), not to the aftermath of an uncaught exception. In code, operational failures are modeled as your own Error subclasses with codes and statuses; anything else reaching the top-level handler is treated as unexpected.',
    },
    {
      id: 'day-06-q2',
      topic: 'node-runtime',
      question:
        'What happens when a Promise rejects with no handler, or an EventEmitter emits "error" with no listener? How should you deal with these?',
      answer:
        'A rejected Promise with no handler triggers the process "unhandledRejection" event, and since Node 15 the default is to treat it as an uncaught exception: print the error and exit with a non-zero code. An EventEmitter "error" event with no listener is thrown by emit(), which, if nothing catches it, becomes an uncaughtException and terminates the process. These defaults exist because silently continuing hides bugs and leaves inconsistent state. The remedy is to prevent them: await or return Promises, attach .catch to fire-and-forget work, attach "error" listeners to streams, sockets and servers (or use pipeline and events.once), and lint for floating promises. Process-level handlers are for diagnostics and synchronous last-resort cleanup before exiting non-zero (uncaughtExceptionMonitor observes without suppressing the default exit); they are not a place to resume work or to drain requests asynchronously.',
    },
    {
      id: 'day-06-q3',
      topic: 'node-runtime',
      question: 'How do AbortController and AbortSignal work, and where are they used in Node?',
      answer:
        'AbortController creates a signal and an abort(reason) method. When abort is called the signal\'s aborted flag becomes true, signal.reason is set and an "abort" event fires. Operations that accept a signal register for that event, stop work, release resources and reject. In Node the signal option is supported by fetch, fs/promises, timers/promises, http requests, child processes, events.once, readline and stream.pipeline; database drivers differ, so check each driver\'s documented cancellation or statement-timeout support. Helpers include AbortSignal.timeout(ms) for deadlines, AbortSignal.any to combine signals and signal.throwIfAborted() for checks in your own code. Typical backend uses: cancel upstream calls (and queries, where the driver supports cancellation) when the client disconnects, enforce per-request deadlines and tear down a stream pipeline. Promises themselves are not cancellable, so cancellation is cooperative: the operation must observe the signal.',
    },
    {
      id: 'day-06-q4',
      topic: 'node-runtime',
      question:
        'Why is Promise.race with a timer a poor way to implement a timeout, and what do you do instead?',
      answer:
        'Promise.race settles when the first promise settles, but it does not affect the losing promise. If the slow operation loses to the timer it still runs to completion, keeping its database connection, memory and CPU and potentially performing side effects after the caller was told it failed. The timer also needs clearing or it leaks. Under load, abandoned work accumulates and worsens the incident. The right approach is to pass an AbortSignal (AbortSignal.timeout(ms), or a controller combined with the client-disconnect signal) into the operation so that it stops and releases resources, to treat the abort reason as a timeout error (for example 504), and to set timeouts at multiple layers: driver query timeout, outbound HTTP timeout, overall request deadline and server-level timeouts.',
    },
    {
      id: 'day-06-q5',
      topic: 'production',
      question:
        'How would you design retry logic for calls to a flaky downstream service, and what are the dangers of retries?',
      answer:
        'Retry only errors known to be transient (network resets, timeouts, HTTP 502/503/504, 429 honoring Retry-After) and only for operations that are idempotent or protected with an idempotency key. Use a small, bounded number of attempts within an overall deadline derived from the caller\'s signal, exponential backoff with jitter to avoid synchronized retry waves, and stop immediately on cancellation. Log each attempt and expose retry and failure metrics. Dangers: retry storms that multiply load on an already struggling dependency (mitigate with backoff, retry budgets and circuit breakers), duplicated side effects for non-idempotent operations such as payments, retries hidden at several layers that multiply (a client retrying 3 times through a service that retries 3 times causes 9 calls), and increased latency that causes upstream timeouts. Prefer failing fast with a clear error plus fallback behavior when the dependency is clearly down.',
    },
  ],
} satisfies LessonContent;
