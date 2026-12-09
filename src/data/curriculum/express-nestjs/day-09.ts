import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Define middleware precisely: a function (req, res, next) that may read or change the request and response, end the response, or pass control with next() or next(err).`,
    `Predict execution order for application-level, router-level and route-level middleware, and explain why registration order is the pipeline order.`,
    `Use the built-in middleware (express.json, express.urlencoded, express.static) with explicit size limits, and know where helmet, cors, compression, rate limiting and a structured request logger belong in the stack.`,
    `Write configurable middleware using the factory pattern (a function that returns the middleware), including a request-id generator, an access logger that hooks res.on("finish"), an API-key guard and a rate limiter.`,
    `Implement error-handling middleware with four parameters, a JSON 404 handler, and a handler that respects res.headersSent and never leaks internals.`,
    `Extend the Request and Response types safely, and unit-test middleware as plain functions with stubbed req, res and next.`,
    `Compare Express middleware with axios interceptors, Redux middleware, Vue router guards and the onion model used by Koa.`,
  ],
  sections: [
    {
      id: 'what-is-middleware',
      title: `What middleware is and what it can do`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Day 8 showed that an Express app is an ordered array of layers. Middleware is simply the name for a layer function with the signature (req, res, next). When Express calls it, the function has three options: end the response (res.json, res.send, res.end) and stop the pipeline; call next() to continue to the next matching layer; or call next(err) to jump to the error-handling layers. A fourth option is to do nothing, which leaves the client hanging, so it is always a bug. A route handler is also a function of the same shape; by convention we call a function middleware when it is generic and reusable (parse bodies, authenticate, log) and a handler when it produces the final response for a specific route.`,
        },
        {
          kind: 'list',
          items: [
            `Transform: parse the body into req.body, attach a request id or the authenticated user, normalize headers, set response headers.`,
            `Short-circuit: reject unauthenticated callers with 401, over-limit callers with 429, malformed bodies with 400. The later layers never run.`,
            `Observe: record timings and status codes by listening to res.on("finish") (response fully handed to the OS) or res.on("close") (connection ended, possibly early) without altering the result.`,
            `Recover: error-handling middleware turns an exception into a response with a stable shape.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Why this design? Cross-cutting concerns apply to many endpoints. Without middleware you would copy the same authentication check, logging and error translation into every handler, and one forgotten copy becomes a security hole. With middleware each concern is written once, tested once and applied by position. Frameworks in other ecosystems use the same idea under other names: Koa composes middleware as an onion where code after await next() runs on the way back out; NestJS splits the concerns into middleware, guards, interceptors, pipes and filters (Day 15) with a fixed order; Fastify uses hooks and plugins.`,
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: an axios interceptor that adds an Authorization header, a Redux middleware that logs every action, a Vue Router beforeEach guard that redirects to login and a fetch wrapper that retries on 503 are all the same pattern: a chain of functions around a core operation, each able to pass, modify or abort. The server version differs in two respects. First, many requests flow through the chain at the same time in one process, so any state captured in a closure is shared by all of them, and per-request state must live on req or res.locals. Second, middleware sits on the security boundary: a guard that is mounted in the wrong place is not just a visual glitch, it exposes data.`,
        },
      ],
    },
    {
      id: 'mounting-and-order',
      title: `Mounting levels and why order is behavior`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Application level: app.use(fn) runs for every request that reaches it; app.use("/admin", fn) runs for any URL beginning with /admin, with the prefix stripped from req.url inside fn (req.originalUrl keeps it).`,
            `Router level: router.use(fn) works the same way but only for requests that entered that router, so a feature can carry its own authentication and parsers.`,
            `Route level: app.post("/echo", express.json({ limit: "1kb" }), handler) puts middleware directly in the route so only that endpoint pays for it. This is the right place for per-endpoint parsers, validators and authorization checks.`,
            `Error-handling middleware: exactly four parameters (err, req, res, next). Express identifies it by fn.length, so removing the unused next parameter silently turns it into a normal middleware that never receives errors.`,
            `Order: layers run in registration order. A route declared before a guard is not protected by that guard; a parser declared after the routes never runs for them; a 404 handler declared before the routes shadows everything below it.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `The example below demonstrates an ordering mistake on purpose. The route /admin/leak is declared before the guard, so it is publicly reachable, while /admin/stats, declared after, is protected. The guard returns 401 for a missing or invalid key: neither identifies a caller. A valid identity without sufficient permission is a different case (403). The example also shows a constant-time key comparison and how an async handler's error reaches a sanitized 500 response.`,
        },
        {
          kind: 'code',
          example: {
            title: `Guard placement, async errors and the 404 / error tail (order.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { AddressInfo } from 'node:net';

const captured: string[] = [];

// Hash both values so the buffers have equal length, then compare in constant time.
function safeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest();
  const right = createHash('sha256').update(b).digest();
  return timingSafeEqual(left, right);
}

function requireApiKey(expected: string): RequestHandler {
  return (req, res, next) => {
    const supplied = req.get('x-api-key');
    if (!supplied || !safeEqual(supplied, expected)) {
      res.set('WWW-Authenticate', 'ApiKey realm="admin"').status(401).json({ error: 'Valid API key required' });
      return;
    }
    next();
  };
}

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  captured.push(err instanceof Error ? err.message : 'non-error thrown');
  res.status(500).json({ error: 'Internal Server Error' });
};

const app = express();

app.get('/public', (_req, res) => {
  res.json({ public: true });
});

// BUG ON PURPOSE: declared before the guard, so it is not protected.
app.get('/admin/leak', (_req, res) => {
  res.json({ leak: true });
});

app.use('/admin', requireApiKey('s3cret'));

app.get('/admin/stats', (_req, res) => {
  res.json({ users: 42 });
});

app.get('/boom', async () => {
  throw new Error('database unreachable'); // Express 5 forwards this to the error handler
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});
app.use(errorHandler); // last, with four parameters

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const calls: Array<[string, Record<string, string>]> = [
    ['/public', {}],
    ['/admin/leak', {}],
    ['/admin/stats', {}],
    ['/admin/stats', { 'x-api-key': 'wrong' }],
    ['/admin/stats', { 'x-api-key': 's3cret' }],
    ['/boom', {}],
    ['/nothing', {}],
  ];
  for (const [path, headers] of calls) {
    const response = await fetch(base + path, { headers });
    const keyState = headers['x-api-key'] ? 'present' : 'absent';
    console.log('GET ' + path + ' key=' + keyState + ' -> ' + response.status + ' ' + (await response.text()));
  }
  console.log('logged errors: ' + captured.join('; '));
  server.close();
});`,
            expectedOutput: `GET /public key=absent -> 200 {"public":true}
GET /admin/leak key=absent -> 200 {"leak":true}
GET /admin/stats key=absent -> 401 {"error":"Valid API key required"}
GET /admin/stats key=present -> 401 {"error":"Valid API key required"}
GET /admin/stats key=present -> 200 {"users":42}
GET /boom key=absent -> 500 {"error":"Internal Server Error"}
GET /nothing key=absent -> 404 {"error":"Route not found"}
logged errors: database unreachable`,
          },
        },
        {
          kind: 'list',
          items: [
            `Mount security middleware with app.use on the prefix before any route in that prefix is declared, or better, put protected routes in their own router that carries the guard (adminRouter.use(requireAuth)), so the guard and the routes cannot be separated by an edit.`,
            `Return after responding. The guard returns after each res.status().json() call so execution never falls through to next().`,
            `The error handler logs the real message server-side and sends a generic body. Sending err.message or err.stack to clients leaks library names, SQL fragments and file paths (Day 11).`,
            `Never compare secrets with === when timing matters; hash first (to equalize length) then use timingSafeEqual from node:crypto, as above. Even better, keep API keys hashed at rest.`,
          ],
        },
      ],
    },
    {
      id: 'built-in-and-ecosystem',
      title: `Built-in and ecosystem middleware you should know`,
      blocks: [
        {
          kind: 'list',
          items: [
            `express.json({ limit: "100kb" }): parses application/json bodies into req.body. It checks Content-Type, enforces the limit (413 on excess, with error.type "entity.too.large") and reports malformed JSON as a 400-class error with type "entity.parse.failed". Default limit is 100kb. Set it explicitly, and only raise it on the routes that need it.`,
            `express.urlencoded({ extended: false }): parses HTML form posts. Rarely needed for JSON APIs but common for login forms and webhooks.`,
            `express.raw() and express.text(): keep the raw body as a Buffer or string. Payment and Git webhook signatures are computed over the raw bytes, so a webhook route must verify before JSON parsing reshapes the payload.`,
            `express.static(dir): serves files with caching headers and ETags. Use an absolute directory (path.join(import.meta.dirname, "public")), and let a CDN or reverse proxy do this in production for performance.`,
            `helmet(): sets security headers such as X-Content-Type-Options, Strict-Transport-Security and a baseline Content-Security-Policy. Cheap, add it early.`,
            `cors(options): implements the server side of CORS. Configure an explicit allow-list of origins; never reflect any origin together with credentials. CORS is enforced by browsers, so it is not an authentication mechanism and does nothing to stop curl.`,
            `compression(): gzip or brotli for responses. Often done at the proxy instead; avoid compressing already-compressed data.`,
            `Request logging: morgan for simple access logs, or pino-http for structured JSON logs with request ids (Day 27). Log method, path (not secrets in query strings), status, duration and request id.`,
            `Rate limiting: express-rate-limit (or the proxy/WAF) to blunt brute force and abuse on login and expensive endpoints (Day 32). In-memory counters are per process, so a multi-instance deployment needs a shared store such as Redis.`,
            `cookie-parser and session middleware: only if you use cookie-based sessions (Day 16).`,
          ],
        },
        {
          kind: 'paragraph',
          text: `A sensible default stack, outermost to innermost: trust proxy configuration, request id, access logger, security headers (helmet), CORS, rate limiter, body parsers with limits, routers (each with their own auth and validation), JSON 404, error handler. The reasoning: the request id and logger come first so even rejected requests are traceable; CORS precedes anything that can reject so preflight OPTIONS requests succeed and error responses still carry the CORS headers the browser needs; body parsing comes after cheap rejections (rate limits, auth when possible) so attackers cannot force you to parse large bodies for free; and the error handler is last because it can only handle errors raised by layers registered before it.`,
        },
        {
          kind: 'paragraph',
          text: `Third-party middleware is code running on every request with full access to the request and response. Treat each dependency as part of your attack surface: prefer well-maintained packages with few transitive dependencies, pin versions through the lockfile (Day 2), and know exactly what each one mutates. Writing a ten-line middleware yourself is often better than adding a package.`,
        },
      ],
    },
    {
      id: 'writing-middleware',
      title: `Writing your own: request id, access log and the factory pattern`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Most useful middleware is configurable, so the idiom is a factory: a function that takes options and returns the (req, res, next) function. The returned function closes over the options (and possibly state such as counters). The next example combines three real-world pieces. A request-id middleware accepts a well-formed incoming X-Request-Id header (so a gateway can correlate logs across services) or generates one, stores it in res.locals and echoes it in the response. An access logger records one line per request after the response finishes, because only then are the final status code and duration known. Body parsing is attached only to the route that needs it with a deliberately tiny limit so we can trigger the 413 path, and the error handler maps body-parser error types to proper statuses and includes the request id in every error body so a user can quote it to support.`,
        },
        {
          kind: 'code',
          example: {
            title: `Request id, access log, body limits and a typed error handler (pipeline.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

let counter = 0;

function requestId(): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    // Accept only a conservative format: never echo arbitrary header content into logs or responses.
    const id = incoming && /^[\\w-]{1,64}$/.test(incoming) ? incoming : 'req-' + ++counter;
    res.locals.requestId = id;
    res.setHeader('X-Request-Id', id);
    next();
  };
}

function accessLogger(sink: string[]): RequestHandler {
  return (req, res, next) => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      sink.push(req.method + ' ' + req.originalUrl.split('?')[0] + ' ' + res.statusCode + ' id=' + res.locals.requestId + ' measured=' + (ms >= 0));
    });
    next();
  };
}

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err); // too late to send JSON; let Express close the connection
    return;
  }
  const requestId = res.locals.requestId;
  const type = (err as { type?: string }).type;
  if (type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON', requestId });
    return;
  }
  if (type === 'entity.too.large') {
    res.status(413).json({ error: 'Body too large', requestId });
    return;
  }
  res.status(500).json({ error: 'Internal Server Error', requestId });
};

const log: string[] = [];
const app = express();
app.use(requestId());
app.use(accessLogger(log));

app.get('/ping', (_req, res) => {
  res.json({ pong: true, id: res.locals.requestId });
});

app.post('/echo', express.json({ limit: '100b' }), (req, res) => {
  res.json({ received: req.body });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found', requestId: res.locals.requestId });
});
app.use(errorHandler);

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const json = { 'Content-Type': 'application/json' };
  const calls: Array<[string, string, RequestInit]> = [
    ['GET', '/ping', {}],
    ['GET', '/ping', { headers: { 'X-Request-Id': 'abc-123' } }],
    ['POST', '/echo', { headers: json, body: '{"a":1}' }],
    ['POST', '/echo', { headers: json, body: '{oops' }],
    ['POST', '/echo', { headers: json, body: JSON.stringify({ text: 'x'.repeat(300) }) }],
    ['GET', '/missing', {}],
  ];
  for (const [method, path, init] of calls) {
    const response = await fetch(base + path, { method, ...init });
    console.log(method + ' ' + path + ' -> ' + response.status + ' ' + (await response.text()));
  }
  await sleep(20); // finish events fire slightly after the client has read the body
  console.log('--- access log ---');
  for (const line of log) console.log(line);
  server.close();
});`,
            expectedOutput: `GET /ping -> 200 {"pong":true,"id":"req-1"}
GET /ping -> 200 {"pong":true,"id":"abc-123"}
POST /echo -> 200 {"received":{"a":1}}
POST /echo -> 400 {"error":"Invalid JSON","requestId":"req-3"}
POST /echo -> 413 {"error":"Body too large","requestId":"req-4"}
GET /missing -> 404 {"error":"Route not found","requestId":"req-5"}
--- access log ---
GET /ping 200 id=req-1 measured=true
GET /ping 200 id=abc-123 measured=true
POST /echo 200 id=req-2 measured=true
POST /echo 400 id=req-3 measured=true
POST /echo 413 id=req-4 measured=true
GET /missing 404 id=req-5 measured=true`,
          },
        },
        {
          kind: 'list',
          items: [
            `The counter in this demo is module-level state shared by all requests. Production code uses crypto.randomUUID() so ids are unique across processes and restarts. The incoming header is validated against a strict pattern so an attacker cannot inject newlines or megabytes of text into your logs.`,
            `res.on("finish") fires once the response has been handed to the operating system, the correct moment to read res.statusCode. Use res.on("close") as well if you also want to detect clients that disconnected before the response completed (it fires in both cases).`,
            `The body parser is route-level on /echo only. A global express.json() with a large limit would let any endpoint, including unauthenticated ones, buffer large bodies in memory.`,
            `Because the error handler adds requestId to every error, a user report ("it failed, id req-4") leads directly to the log line, which is far faster than searching by timestamp. Day 27 extends this into structured logs and correlation across services.`,
            `Error handlers can be chained: call next(err) to pass the error on to the next error handler, for example one that logs and another that formats the response.`,
          ],
        },
      ],
    },
    {
      id: 'composition-and-types',
      title: `Composition, state, TypeScript and testing`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A second factory example with real state: a fixed-window rate limiter. Each key (here, the client address) gets a counter and a reset time. Requests beyond the limit receive 429 with a Retry-After header. The clock is an injectable option, defaulting to Date.now, so tests can advance time deterministically rather than sleeping. Injecting the clock (and later repositories and services) is the same dependency-injection idea that Day 12 and Day 14 generalize. Note the limits of this implementation: counters live in process memory, so each instance counts separately and a restart resets them; for several instances you need a shared store such as Redis, and behind a proxy the key must be derived from a trusted client address (trust proxy, Day 8), otherwise every client shares the proxy address.`,
        },
        {
          kind: 'code',
          example: {
            title: `A configurable rate limiter with an injectable clock (rate-limit.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { Request, RequestHandler } from 'express';
import type { AddressInfo } from 'node:net';

interface RateLimitOptions {
  limit: number;
  windowMs: number;
  now?: () => number;
  key?: (req: Request) => string;
}

function rateLimit(options: RateLimitOptions): RequestHandler {
  const { limit, windowMs, now = Date.now, key = (req) => req.ip ?? 'unknown' } = options;
  const windows = new Map<string, { count: number; resetAt: number }>();

  return (req, res, next) => {
    const current = now();
    const clientKey = key(req);
    let entry = windows.get(clientKey);
    if (!entry || current >= entry.resetAt) {
      entry = { count: 0, resetAt: current + windowMs };
      windows.set(clientKey, entry);
    }
    entry.count += 1;
    res.setHeader('RateLimit-Remaining', String(Math.max(0, limit - entry.count)));
    if (entry.count > limit) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - current) / 1000)));
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    next();
  };
}

const clock = { value: 0 };
const app = express();
app.use(rateLimit({ limit: 2, windowMs: 1000, now: () => clock.value }));
app.get('/work', (_req, res) => {
  res.json({ ok: true });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  async function hit(label: string): Promise<void> {
    const response = await fetch(base + '/work');
    const retry = response.headers.get('retry-after');
    console.log(label + ' -> ' + response.status + ' remaining=' + response.headers.get('ratelimit-remaining') + (retry ? ' retry-after=' + retry : ''));
    await response.body?.cancel();
  }
  await hit('request 1');
  await hit('request 2');
  await hit('request 3');
  clock.value = 1000; // advance the fake clock past the window
  await hit('after window');
  server.close();
});`,
            expectedOutput: `request 1 -> 200 remaining=1
request 2 -> 200 remaining=0
request 3 -> 429 remaining=0 retry-after=1
after window -> 200 remaining=1`,
          },
        },
        {
          kind: 'paragraph',
          text: `TypeScript and per-request data. res.locals is typed as Record<string, any> by default, which is convenient but unchecked. To attach a typed value to the request (for example the authenticated user from Day 16), augment Express global types once in a declaration file included by tsconfig, and mark it optional because middleware may not have run. Then a handler can read req.user with compiler support, and a function like requireUser can narrow it. Keep the augmentation small: it is a global contract, and every unvalidated assumption you encode there will be repeated everywhere.`,
        },
        {
          kind: 'code',
          example: {
            title: `Augmenting Express types (src/types/express.d.ts)`,
            language: 'typescript',
            code: `// Any .d.ts file under the tsconfig "include" paths works. The import makes this file a module,
// which is required for the global augmentation to be merged rather than redeclared.
import 'express';

declare global {
  namespace Express {
    interface Request {
      /** Set by authentication middleware; undefined on public routes. */
      user?: { id: string; role: 'employee' | 'manager' | 'admin' };
      /** Set by the requestId middleware on every request. */
      id?: string;
    }
  }
}

export {};`,
            expectedOutput: `No runtime output. After adding this file, req.user is typed as { id: string; role: "employee" | "manager" | "admin" } | undefined in every handler, and tsc reports an error if you read req.user.id without first narrowing the optional value.`,
          },
        },
        {
          kind: 'list',
          items: [
            `Testing: middleware is a plain function, so the cheapest test calls it with stub objects: a fake res that records status and body, and a next that flips a boolean. The exercises show this. Integration tests (Day 17) then verify the order and wiring over real HTTP, which catches ordering mistakes that unit tests cannot.`,
            `Per-request state belongs in req or res.locals, never in module variables. A module-level "currentUser" assigned by an auth middleware is a data leak waiting to happen, because another request interleaves at the next await. (Node offers AsyncLocalStorage for ambient request context, Day 27.)`,
            `Performance: every middleware runs on the event loop for every matching request. Keep them synchronous and cheap, avoid parsing the same body twice, and never do CPU-heavy work (password hashing, large JSON) inline without offloading (Day 3).`,
            `Streaming and ordering: once a response has started, headers cannot change. A middleware that wants to add headers after the handler runs must hook the moment before the first write (for example by wrapping res.writeHead), which is why most frameworks provide dedicated interceptors for that.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-09-ex1',
      prompt: `Write requireRole(...allowed) middleware that expects the role in res.locals.role. It must respond 401 when no role is set, 403 when the role is not allowed, and call next() otherwise. Test it without starting a server by passing stub req, res and next objects.`,
      solution: {
        explanation: `Because middleware is just a function, the test needs a minimal fake of the parts of res that the middleware touches: status(), json() and locals. The fake records what was sent, and a next callback sets a flag. This tests the decision logic quickly and deterministically; a separate integration test should confirm that the middleware is mounted before the protected routes. Note the 401 versus 403 distinction: 401 means "I do not know who you are" (authentication missing or invalid), 403 means "I know who you are and you may not do this". Returning after each response is what prevents the middleware from also calling next().`,
        example: {
          title: `requireRole tested with stubs`,
          language: 'typescript',
          code: `import type { NextFunction, Request, Response } from 'express';

function requireRole(...allowed: string[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const role = res.locals.role as string | undefined;
    if (!role) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowed.includes(role)) {
      res.status(403).json({ error: 'Insufficient role' });
      return;
    }
    next();
  };
}

function fakeResponse(role?: string) {
  const out = { status: 200, body: undefined as unknown };
  const res = {
    locals: { role } as Record<string, unknown>,
    status(code: number) {
      out.status = code;
      return res;
    },
    json(body: unknown) {
      out.body = body;
      return res;
    },
  };
  return { res: res as unknown as Response, out };
}

function run(role?: string): void {
  const { res, out } = fakeResponse(role);
  let nextCalled = false;
  requireRole('admin', 'manager')({} as Request, res, () => {
    nextCalled = true;
  });
  console.log((role ?? 'anonymous') + ' -> ' + (nextCalled ? 'next()' : out.status + ' ' + JSON.stringify(out.body)));
}

run();
run('employee');
run('manager');
run('admin');`,
          expectedOutput: `anonymous -> 401 {"error":"Authentication required"}
employee -> 403 {"error":"Insufficient role"}
manager -> next()
admin -> next()`,
        },
      },
    },
    {
      id: 'day-09-ex2',
      prompt: `A service registers its pipeline in this order: errorHandler, notFound, routers, express.json(), helmet(), cors(). Browsers report CORS errors, req.body is undefined in handlers, errors return the default HTML page, and every unknown URL returns the JSON 404. Explain each symptom and give the corrected order.`,
      solution: {
        explanation: `Each symptom follows from registration order. express.json() sits after the routers, so it never runs before a route handler and req.body is undefined. cors() is last, so it never sets the Access-Control-Allow-Origin header on routed responses, and a browser preflight (OPTIONS) either 404s or returns no CORS headers: the browser then blocks the call. helmet() is also too late to add its headers to responses already sent. notFound is registered before the routers and, because it has no path and does not call next(), it answers every request before any router is reached: unknown URLs and known URLs both return the JSON 404. errorHandler is first, but Express calls an error handler only for errors raised by layers registered before it, so nothing ever reaches it and the default HTML error page is used. The corrected order is: helmet, cors, request id and logger (if any), express.json with a limit, routers, notFound, errorHandler. The general rule is "setup before routes, fallbacks after routes, error handler last".`,
        example: {
          title: `Corrected registration order (shown as comments)`,
          language: 'typescript',
          code: `const order = [
  'trust proxy / disable x-powered-by',
  'requestId()',
  'accessLogger()',
  'helmet()',
  'cors({ origin: allowList })',
  'rateLimit()',
  'express.json({ limit: "100kb" })',
  'routers (each with its own auth and validation)',
  'notFound',
  'errorHandler (four parameters, always last)',
];
order.forEach((step, index) => console.log(index + 1 + '. ' + step));`,
          expectedOutput: `1. trust proxy / disable x-powered-by
2. requestId()
3. accessLogger()
4. helmet()
5. cors({ origin: allowList })
6. rateLimit()
7. express.json({ limit: "100kb" })
8. routers (each with its own auth and validation)
9. notFound
10. errorHandler (four parameters, always last)`,
        },
      },
    },
    {
      id: 'day-09-ex3',
      prompt: `Implement a minimal CORS middleware factory cors(allowedOrigins) without any package. It should echo the Origin only when it is in the allow-list, set Vary: Origin, and answer preflight OPTIONS requests (those with an Access-Control-Request-Method header) with 204 and the allowed methods, headers and max age, without calling next(). Test it with stubs for an allowed origin, a disallowed origin and a preflight.`,
      solution: {
        explanation: `CORS is a browser-enforced policy: the browser sends an Origin header and refuses to expose the response to the page unless the server echoes that origin (or *) in Access-Control-Allow-Origin. For "non-simple" requests (JSON content type, Authorization header, methods other than GET, HEAD or POST) the browser first sends a preflight OPTIONS request carrying Access-Control-Request-Method and Access-Control-Request-Headers; the server must answer it with 2xx and the Allow-* headers, and the real request follows only if allowed. Echo the origin only from an allow-list (never reflect arbitrary origins when credentials are involved) and add Vary: Origin so caches do not serve one origin's headers to another. A disallowed origin simply gets no CORS headers; the server still handles the request, which is why CORS does not protect your API from non-browser clients. In production use the maintained cors package, which handles more edge cases, with the same explicit allow-list.`,
        example: {
          title: `Hand-written allow-list CORS tested with stubs`,
          language: 'typescript',
          code: `import type { Request, RequestHandler, Response } from 'express';

function cors(allowed: readonly string[]): RequestHandler {
  return (req, res, next) => {
    const origin = req.get('origin');
    if (origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.vary('Origin');
      if (req.method === 'OPTIONS' && req.get('access-control-request-method')) {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
        res.setHeader('Access-Control-Allow-Headers', req.get('access-control-request-headers') ?? 'Content-Type, Authorization');
        res.setHeader('Access-Control-Max-Age', '600');
        res.status(204).end();
        return;
      }
    }
    next();
  };
}

function simulate(label: string, method: string, headers: Record<string, string>): void {
  const sent: Record<string, string> = {};
  const out = { status: 0, nextCalled: false };
  const req = { method, get: (name: string) => headers[name.toLowerCase()] } as unknown as Request;
  const res = {
    setHeader(name: string, value: string) {
      sent[name] = value;
    },
    vary(field: string) {
      sent['Vary'] = field;
    },
    status(code: number) {
      out.status = code;
      return res;
    },
    end() {},
  } as unknown as Response;
  cors(['https://app.example.com'])(req, res, () => {
    out.nextCalled = true;
  });
  console.log(label + ' -> next=' + out.nextCalled + (out.status ? ' status=' + out.status : '') + ' headers=' + JSON.stringify(sent));
}

simulate('allowed GET', 'GET', { origin: 'https://app.example.com' });
simulate('blocked GET', 'GET', { origin: 'https://evil.example' });
simulate('preflight', 'OPTIONS', { origin: 'https://app.example.com', 'access-control-request-method': 'PATCH' });`,
          expectedOutput: `allowed GET -> next=true headers={"Access-Control-Allow-Origin":"https://app.example.com","Vary":"Origin"}
blocked GET -> next=true headers={}
preflight -> next=false status=204 headers={"Access-Control-Allow-Origin":"https://app.example.com","Vary":"Origin","Access-Control-Allow-Methods":"GET, POST, PUT, PATCH, DELETE","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Max-Age":"600"}`,
        },
      },
    },
    {
      id: 'day-09-ex4',
      prompt: `A legacy Express 4 codebase wraps every handler in asyncHandler(fn) = (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next). Explain why it exists, whether you still need it on Express 5, and show an async handler with a typed NotFoundError that the error middleware converts into a 404.`,
      solution: {
        explanation: `Express 4 only caught synchronous exceptions. An async function returns a promise, so a throw inside it became a rejected promise that Express never observed: the request hung and Node later reported an unhandled rejection. asyncHandler attached a catch that forwarded the error to next(). Express 5 does this natively: if a handler or middleware returns a rejected promise, or throws, Express calls next(err), so the wrapper is unnecessary (and harmless to leave while migrating). The remaining discipline is to funnel all failures into one error middleware: throw typed domain errors in handlers and services, and map them to statuses in a single place (Day 11). Note that this only covers the request handler: work started without being awaited (a floating promise, a timer callback, an event listener) still produces an unhandled rejection that Express cannot see.`,
        example: {
          title: `Native async error forwarding with a typed error`,
          language: 'typescript',
          code: `import express from 'express';
import type { ErrorRequestHandler } from 'express';
import type { AddressInfo } from 'node:net';

class NotFoundError extends Error {
  status = 404;
}

async function findUser(id: string): Promise<{ id: string; name: string }> {
  if (id !== '1') throw new NotFoundError('User ' + id + ' not found');
  return { id, name: 'Ada' };
}

const app = express();

app.get('/users/:id', async (req, res) => {
  const user = await findUser(req.params.id); // a rejection here is forwarded automatically in Express 5
  res.json(user);
});

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof NotFoundError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Internal Server Error' });
};
app.use(errorHandler);

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  for (const id of ['1', '2']) {
    const response = await fetch(base + '/users/' + id);
    console.log('/users/' + id + ' -> ' + response.status + ' ' + (await response.text()));
  }
  server.close();
});`,
          expectedOutput: `/users/1 -> 200 {"id":"1","name":"Ada"}
/users/2 -> 404 {"error":"User 2 not found"}`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Registering a guard after the routes it is supposed to protect (or authenticating at the app level but mounting a public router first), so protected endpoints are reachable without credentials.`,
      correction: `Put protected routes in a router that carries its own guard (router.use(requireAuth)), or mount the guard before the routes with app.use(prefix, guard). Add an integration test that calls each protected route without credentials and expects 401.`,
    },
    {
      mistake: `Forgetting to call next() or to send a response in some branch, or calling next() after already responding.`,
      correction: `Every path must do exactly one of: respond, call next(), or throw. Use early returns directly after res.json or next(), and add tests that cover every branch of the middleware.`,
    },
    {
      mistake: `Writing an error handler with three parameters (omitting next because it is unused), or registering it before the routes.`,
      correction: `Keep all four parameters (name the last one _next if it is unused) because Express identifies error handlers by function length, and register error handlers after every route and router.`,
    },
    {
      mistake: `Keeping per-request data in module-level variables (current user, request id) because "the middleware sets it right before the handler".`,
      correction: `Store it on req or res.locals (or AsyncLocalStorage). Module variables are shared by every concurrent request and will mix users up whenever a handler awaits.`,
    },
    {
      mistake: `Applying one huge express.json() globally (or the default 100kb limit everywhere) and trusting req.body to exist and be valid.`,
      correction: `Set explicit limits, attach large-body parsers only to routes that need them, treat req.body as unknown (it is undefined if no JSON arrived) and validate it (Day 11).`,
    },
    {
      mistake: `Treating CORS as access control, or reflecting any Origin header with credentials enabled.`,
      correction: `CORS only tells browsers what pages may read responses. Enforce authentication and authorization on the server, and keep an explicit allow-list of origins.`,
    },
    {
      mistake: `Sending err.message or err.stack to clients from the error handler, or logging nothing so failures are invisible.`,
      correction: `Log the full error with the request id on the server; return a stable generic body for 5xx and a deliberate message for expected 4xx errors.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-09-q1',
      topic: 'express-and-nest',
      question: `What is middleware in Express and what can a middleware function do?`,
      answer: `Middleware is a function with the signature (req, res, next) that Express calls in registration order for matching requests. It can read or modify req and res (parse a body, attach a user, set headers), end the request-response cycle by sending a response, call next() to pass control to the next layer, or call next(err) to jump to error-handling middleware. Error-handling middleware has four parameters (err, req, res, next). Route handlers have the same shape, so a pipeline is just an ordered array of such functions that can be mounted at application, router or individual route level. Typical uses are logging, authentication, authorization, parsing, validation, CORS, rate limiting and compression. Middleware that neither responds nor calls next() causes the request to hang, and calling next() after sending a response risks sending twice.`,
    },
    {
      id: 'day-09-q2',
      topic: 'express-and-nest',
      question: `Why does the order of middleware registration matter? Give a security-related example.`,
      answer: `Express runs layers in the order they were registered, so order defines the pipeline. Body parsers must come before routes that read req.body; CORS and request-id middleware before anything that can reject, so error responses still carry the headers; the 404 handler after all routes; and error handlers last, since they only receive errors from earlier layers. The most important example is authorization: if a route is declared before app.use("/admin", requireAuth), requests to that route are served without the check and the endpoint is effectively public, even though it looks protected by the later code. The safe pattern is to group protected routes in a router that has the guard installed at its top, so the guard and the routes cannot drift apart, and to add integration tests that call every protected path without credentials and expect 401.`,
    },
    {
      id: 'day-09-q3',
      topic: 'express-and-nest',
      question: `How does error handling work in Express, and what changed in Express 5 for async handlers?`,
      answer: `An error is handled by passing it to next(err), or in synchronous code by throwing. Express then skips normal layers and calls the next error-handling middleware, identified by having exactly four parameters (err, req, res, next). A typical application registers one at the end that logs the error, maps known error classes to status codes, hides details for unexpected errors and returns a consistent JSON body; if res.headersSent is already true it calls next(err) so the default handler closes the connection. In Express 4 a rejected promise from an async handler was never seen by Express, so requests hung and the process could report an unhandled rejection unless each handler was wrapped. Express 5 forwards rejected promises and thrown errors to next(err) automatically. Errors outside the request promise chain (timers, event emitters, floating promises) still need their own handling.`,
    },
    {
      id: 'day-09-q4',
      topic: 'http-and-apis',
      question: `What is CORS, how does a preflight request work, and does CORS secure your API?`,
      answer: `CORS (Cross-Origin Resource Sharing) is a browser mechanism that relaxes the same-origin policy. When a page at one origin calls an API at another, the browser sends an Origin header and only exposes the response to the page if the server replies with a matching Access-Control-Allow-Origin. For requests that are not "simple" (for example JSON bodies, an Authorization header or methods such as PUT, PATCH and DELETE) the browser first sends a preflight OPTIONS request with Access-Control-Request-Method and Access-Control-Request-Headers; the server must answer with a 2xx and Access-Control-Allow-Methods, Access-Control-Allow-Headers and optionally Access-Control-Max-Age. Use an explicit allow-list, add Vary: Origin, and never combine a reflected wildcard origin with credentials. CORS does not secure the API: it is enforced by browsers only, so curl, scripts and other servers ignore it. Authentication, authorization, validation and rate limiting must still be done server-side.`,
    },
    {
      id: 'day-09-q5',
      topic: 'production',
      question: `How would you add request IDs and access logging to an Express service, and why are they useful?`,
      answer: `Register early middleware that accepts a well-formed incoming X-Request-Id (from a gateway) or generates a new one with crypto.randomUUID(), stores it in res.locals (or AsyncLocalStorage so deeper code can log it too) and echoes it as a response header. A second middleware records the start time and listens for res.on("finish") to log method, original URL without secrets, status code, duration and the request id as one structured JSON line; add "close" handling to detect early client disconnects. Include the id in error response bodies. This makes every failure traceable: a user quotes the id, support finds the log line, and in a multi-service system the same id propagated on outgoing calls ties logs together across services. Pre-built options are pino-http or morgan with a custom token, and the logger should be placed before authentication and rate limiting so rejected requests are logged as well.`,
    },
  ],
} satisfies LessonContent;
