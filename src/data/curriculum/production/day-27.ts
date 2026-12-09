import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Replace ad hoc console.log with structured JSON logs that machines and humans can both use.`,
    `Attach a request id (correlation id) to every log line for a request, and return it on error responses.`,
    `Choose log levels (debug, info, warn, error) deliberately and avoid logging secrets, tokens and PII.`,
    `Propagate context across async boundaries with AsyncLocalStorage (or nestjs-cls) so deep code can log without threading req through every call.`,
    `Configure log redaction for Authorization headers, cookies and password fields.`,
    `Relate frontend console debugging to server logging: the server log is the source of truth for production incidents.`,
    `Know what to send to a log aggregator (stdout JSON) versus what belongs in metrics or traces (Day 28).`,
  ],
  sections: [
    {
      id: 'structured-logs',
      title: `Structured logs, not string soup`,
      blocks: [
        {
          kind: 'paragraph',
          text: `In production, logs are queried. A free-form sentence "User ada failed" cannot be filtered by userId or status efficiently. Emit one JSON object per line with stable field names: time, level, msg, requestId, and allow-listed context. Ship stdout to your platform's collector (CloudWatch, Datadog, Loki). Libraries such as pino are built for this; the examples below show the same ideas with a tiny logger so the mechanics are visible.`,
        },
        {
          kind: 'code',
          example: {
            title: `Minimal JSON logger (logger.ts + logger-demo.ts)`,
            language: 'typescript',
            code: `/* ========== logger.ts ========== */
export type Level = 'debug' | 'info' | 'warn' | 'error';

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export function createLogger(min: Level = 'info', now: () => string = () => new Date().toISOString()) {
  function write(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
    if (order[level] < order[min]) return;
    const line = JSON.stringify({
      time: now(),
      level,
      msg,
      ...fields,
    });
    if (level === 'error') console.error(line);
    else console.log(line);
  }
  return {
    debug: (msg: string, fields?: Record<string, unknown>) => write('debug', msg, fields),
    info: (msg: string, fields?: Record<string, unknown>) => write('info', msg, fields),
    warn: (msg: string, fields?: Record<string, unknown>) => write('warn', msg, fields),
    error: (msg: string, fields?: Record<string, unknown>) => write('error', msg, fields),
    child: (bindings: Record<string, unknown>) => ({
      info: (msg: string, fields?: Record<string, unknown>) => write('info', msg, { ...bindings, ...fields }),
      error: (msg: string, fields?: Record<string, unknown>) => write('error', msg, { ...bindings, ...fields }),
    }),
  };
}

/* ========== logger-demo.ts ========== */
import { createLogger } from './logger.js';
const log = createLogger('info', () => '2026-03-01T10:00:00.000Z');
log.debug('skipped');
log.info('server listening', { port: 3000 });
log.child({ requestId: 'req-1' }).error('handler failed', { route: 'POST /leave-requests', code: 'INSUFFICIENT_BALANCE' });`,
            expectedOutput: `{"time":"2026-03-01T10:00:00.000Z","level":"info","msg":"server listening","port":3000}
{"time":"2026-03-01T10:00:00.000Z","level":"error","msg":"handler failed","requestId":"req-1","route":"POST /leave-requests","code":"INSUFFICIENT_BALANCE"}`,
          },
        },
      ],
    },
    {
      id: 'request-correlation',
      title: `Request ids and AsyncLocalStorage`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A single user action may touch many log lines and services. Generate or accept an X-Request-Id (or traceparent) at the edge, store it in AsyncLocalStorage, and include it on every log and on problem+json responses. Support engineers paste one id and see the whole story.`,
        },
        {
          kind: 'code',
          example: {
            title: `Request-id middleware with AsyncLocalStorage`,
            language: 'typescript',
            code: `import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import express from 'express';
import type { RequestHandler } from 'express';

type Store = { requestId: string };
export const requestContext = new AsyncLocalStorage<Store>();

export const withRequestId: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  const requestId = incoming && incoming.trim() ? incoming.trim().slice(0, 64) : randomUUID();
  res.setHeader('x-request-id', requestId);
  requestContext.run({ requestId }, () => next());
};

export function currentRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

const app = express();
app.use(withRequestId);
app.get('/whoami', (_req, res) => {
  res.json({ requestId: currentRequestId() });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  const a = await fetch('http://127.0.0.1:' + port + '/whoami', { headers: { 'x-request-id': 'client-42' } });
  const b = await fetch('http://127.0.0.1:' + port + '/whoami');
  console.log('echo: ' + (await a.json()).requestId);
  console.log('generated length: ' + (await b.json()).requestId.length);
  console.log('response header: ' + a.headers.get('x-request-id'));
  server.close();
});`,
            expectedOutput: `echo: client-42
generated length: 36
response header: client-42`,
          },
        },
        {
          kind: 'list',
          items: [
            `Trust but bound incoming ids (length, charset) so clients cannot blow up log indexes with megabyte ids.`,
            `Never log Authorization, Cookie, or password fields. Redact at the logger, not by hoping callers remember.`,
            `info for successful requests (or sample them), warn for expected client errors you care about, error for 5xx with stack. debug only in non-prod or temporarily.`,
          ],
        },
      ],
    },
    {
      id: 'what-not-to-log',
      title: `Redaction and noise control`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Redact sensitive keys before stringify`,
            language: 'typescript',
            code: `const SENSITIVE = /password|secret|authorization|cookie|token/i;

export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE.test(k) ? '[Redacted]' : redact(v);
    }
    return out;
  }
  return value;
}

console.log(JSON.stringify(redact({
  user: 'ada',
  password: 'hunter2',
  headers: { authorization: 'Bearer abc', 'content-type': 'application/json' },
})));`,
            expectedOutput: `{"user":"ada","password":"[Redacted]","headers":{"authorization":"[Redacted]","content-type":"application/json"}}`,
          },
        },
        {
          kind: 'paragraph',
          text: `Access logs (method, path, status, duration_ms, requestId) are high volume; keep them structured and sample if cost demands. Application logs describe decisions and failures. Do not duplicate entire request bodies into logs by default.`,
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-27-ex1',
      prompt: `Write a child logger helper that always merges { service: 'hr-api', requestId } from AsyncLocalStorage when present.`,
      solution: {
        explanation: `Read the store inside each log method (not once at child creation) so the bindings stay correct per request even if the child object is reused on a singleton service.`,
        example: {
          title: `ALS-aware child fields`,
          language: 'typescript',
          code: `import { AsyncLocalStorage } from 'node:async_hooks';
const als = new AsyncLocalStorage<{ requestId: string }>();
function fields(): Record<string, string> {
  const id = als.getStore()?.requestId;
  return id ? { service: 'hr-api', requestId: id } : { service: 'hr-api' };
}
als.run({ requestId: 'r1' }, () => console.log(JSON.stringify(fields())));`,
          expectedOutput: `{"service":"hr-api","requestId":"r1"}`,
        },
      },
    },
    {
      id: 'day-27-ex2',
      prompt: `A handler logs JSON.stringify(req.body) on every POST. Why is that dangerous, and what would you log instead?`,
      solution: {
        explanation: `Bodies may contain passwords, personal data and huge payloads that inflate cost and leak secrets. Prefer logging route, status, validation error codes, resource ids and duration—not raw bodies. If you must log payloads for a short debug window, redact and truncate.`,
      },
    },
    {
      id: 'day-27-ex3',
      prompt: `Show how to include requestId on a problem+json 500 without importing Express types into the domain layer.`,
      solution: {
        explanation: `The HTTP error middleware reads currentRequestId() from ALS and adds requestId to the problem body. Domain code only throws; it never touches ALS or Express.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Logging tokens, passwords or full Authorization headers.`,
      correction: `Redact by key name at the logger boundary; add tests that fail if samples contain Bearer prefixes.`,
    },
    {
      mistake: `Using console.log with interpolated strings only, so fields cannot be queried.`,
      correction: `Emit JSON with stable keys; keep msg human-readable and put dimensions in fields.`,
    },
    {
      mistake: `Creating a new logger instance that captures requestId once in a singleton constructor.`,
      correction: `Read ALS (or pass context) per log call so concurrent requests do not share the wrong id.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-27-q1',
      topic: 'production',
      question: `What is structured logging and why does it matter in production?`,
      answer: `Structured logging emits machine-parseable records (usually JSON) with consistent field names so you can filter, aggregate and alert. Free-text logs are hard to query under load. Pair them with a request/correlation id so one incident is one search.`,
    },
    {
      id: 'day-27-q2',
      topic: 'production',
      question: `How do you correlate logs across middleware, services and a background job for one user action?`,
      answer: `Assign a request id at the edge, store it in AsyncLocalStorage (or equivalent), include it on every log line and outbound header, and propagate it into job payloads when enqueueing work. Distributed tracing (Day 28) complements this with parent/child spans.`,
    },
    {
      id: 'day-27-q3',
      topic: 'http-and-apis',
      question: `Should 4xx responses be logged at error level?`,
      answer: `Usually no. Expected client mistakes are operational noise at error level and drown real failures. Log 5xx at error with stack; count 4xx in metrics; log specific 4xx (auth spikes, validation floods) at warn or via metrics alerts.`,
    },
  ],
} satisfies LessonContent;
