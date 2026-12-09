import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain what Express adds on top of node:http (routing, middleware pipeline, request and response helpers) and why app.listen() is just createServer(app).listen().`,
    `Trace one request through the Express lifecycle: socket, HTTP parser, ordered stack of layers, handler, response, finish, and describe what happens when nothing matches.`,
    `Declare routes with app.get/post/put/patch/delete, read params, query strings and headers, and send responses with res.status(), res.json(), res.send() and res.sendStatus().`,
    `Use express.Router and app.use(prefix, router) to split an API into mountable route modules, and explain req.baseUrl, req.originalUrl and req.path.`,
    `Predict how route declaration order affects matching (for example /tasks/stats versus /tasks/:id) and use next() and next("route") to hand control onward.`,
    `Apply Express 5 path syntax (named wildcards such as /files/*path, optional segments such as /users{/:id}) and recognize the Express 4 patterns that no longer work.`,
    `Separate app construction from server startup (app.ts versus server.ts) so the same app can be started on any port and tested without a network port clash.`,
    `Compare Express route matching with React Router and Vue Router, and with the manual routing you wrote on Day 7.`,
  ],
  sections: [
    {
      id: 'what-express-adds',
      title: `What Express is: a thin layer over node:http`,
      blocks: [
        {
          kind: 'paragraph',
          text: `On Day 7 you built an HTTP API with node:http and wrote the routing yourself: split the path into segments, switch on method, throw HttpError for failures, send JSON with Content-Length. Express automates exactly that boilerplate and nothing more. An Express application is a function with the signature (req, res) that you can hand directly to http.createServer. Calling app.listen(port) is shorthand for http.createServer(app).listen(port). The req and res objects are the same IncomingMessage and ServerResponse you already know, with extra properties and methods added to their prototypes. Everything from Days 3 to 7 still applies: handlers run on the single event-loop thread, bodies are streams, and one blocking loop stalls every client.`,
        },
        {
          kind: 'list',
          items: [
            `Routing: declarative method plus path patterns (app.get("/tasks/:id", handler)) with parameter extraction, replacing the manual segment matching and 405 bookkeeping of Day 7.`,
            `A middleware pipeline: an ordered list of functions (req, res, next) that run before and after your handlers. Logging, body parsing, CORS, authentication and error handling are all middleware. Day 9 is entirely about this idea.`,
            `Request helpers: req.params, req.query, req.get(name), req.ip, req.hostname, req.protocol, req.path, req.originalUrl, req.baseUrl. Body parsing is not automatic; it comes from middleware such as express.json().`,
            `Response helpers: res.status(), res.json(), res.send(), res.sendStatus(), res.redirect(), res.set(), res.cookie(), res.type(), res.location(), res.sendFile(), res.download().`,
            `Error handling conventions: an error passed to next(err) skips the remaining normal handlers and reaches error-handling middleware that has four parameters (err, req, res, next).`,
            `What Express deliberately does not give you: validation, an ORM, dependency injection, project structure, or authentication. You assemble those yourself (Days 11, 12 and 16) or adopt a framework such as NestJS (Days 13 to 15) that prescribes them.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Express 5 is the current major version and the one this course targets (it requires Node 18 or newer). It replaced the long-lived Express 4 line, and many tutorials online still show Express 4 idioms. The differences that matter in day-to-day code are called out where they appear: rejected promises and async errors are forwarded to the error handler automatically, route path syntax follows path-to-regexp v8, req.query is a read-only getter parsed with the "simple" query parser by default, and req.body is undefined (not an empty object) until a body parser runs.`,
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: in React Router or Vue Router the router maps a URL to a component, runs in the browser, and a miss renders a NotFound page. Express maps method plus URL to a function that must write a response on the same connection, and a miss falls out of the stack into a default 404 handler. The mental model of nested routes (a parent path with child routes) maps directly to express.Router mounted at a prefix. A major difference: browser routes are navigation state in one tab for one user, whereas a server route handler is invoked concurrently by many clients, so module-level variables are shared state that behaves like a global singleton.`,
        },
      ],
    },
    {
      id: 'first-app',
      title: `Your first Express app`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The program below creates an app, registers two routes, starts listening on port 0 (the operating system picks a free port, as on Day 7), calls itself with fetch and shuts down. Install the dependencies with npm install express and npm install -D @types/express (Express 5 types are published as @types/express version 5). Using "type": "module" in package.json gives you the import syntax from Day 2.`,
        },
        {
          kind: 'code',
          example: {
            title: `Minimal Express app that calls itself (hello-express.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { AddressInfo } from 'node:net';

const app = express();

app.get('/', (_req, res) => {
  res.send('Hello Express');
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const { port } = server.address() as AddressInfo;
  const base = 'http://127.0.0.1:' + port;

  const home = await fetch(base + '/');
  console.log(home.status, home.headers.get('content-type'), await home.text());

  const health = await fetch(base + '/health');
  console.log(health.status, health.headers.get('content-type'), await health.text());

  const missing = await fetch(base + '/nope');
  console.log(missing.status, missing.headers.get('content-type'));

  server.close();
});`,
            expectedOutput: `200 text/html; charset=utf-8 Hello Express
200 application/json; charset=utf-8 {"status":"ok"}
404 text/html; charset=utf-8`,
          },
        },
        {
          kind: 'list',
          items: [
            `res.send(string) sets Content-Type to text/html by default. For APIs, prefer res.json(value): it serializes with JSON.stringify, sets application/json, computes Content-Length and a weak ETag (Day 10).`,
            `The 404 at the end is Express default behavior: when no layer in the stack responds, a built-in final handler replies "Cannot GET /nope" as an HTML page. An API should register its own JSON 404 handler (shown in the lifecycle section) so clients always receive the same error shape.`,
            `Handler parameters named _req are a TypeScript convention for "intentionally unused"; with noUnusedParameters enabled, a leading underscore tells the compiler this is deliberate.`,
            `app.listen returns the underlying http.Server, so everything from Day 7 (timeouts, closeIdleConnections, address()) is available. In Express 5 the optional callback also receives an error argument if the port cannot be bound, for example EADDRINUSE.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Real-world structure: split construction from startup. A file app.ts exports createApp() (or the configured app) and never calls listen. A second file server.ts reads configuration, calls listen, installs signal handlers and graceful shutdown from Day 7. Tests (Day 17) import the app and start it on port 0 without touching the real port, and serverless platforms can wrap the same app without any listen call. Also call app.disable("x-powered-by") in production so responses do not advertise the framework.`,
        },
      ],
    },
    {
      id: 'request-lifecycle',
      title: `The request lifecycle: an ordered stack of layers`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Internally an Express app (and every Router) keeps an array of layers. app.use(fn) adds a layer that matches a path prefix and every method. app.get(path, ...handlers) adds a layer that matches a method and path and holds one or more handlers. When a request arrives, Express walks the array from the top and, for each layer that matches, calls its function. The function either ends the response (and the walk stops), calls next() (continue to the next matching layer), calls next("route") (skip the remaining handlers of this route, continue with the next matching route), or calls next(err) (jump to the first error-handling layer after this point). If the walk reaches the end, Express invokes its final handler, which produces the default 404. Because it is a plain ordered walk, declaration order is behavior.`,
        },
        {
          kind: 'code',
          example: {
            title: `Tracing one request through the stack (lifecycle.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { AddressInfo } from 'node:net';

const app = express();
const trace: string[] = [];

// Layer 1: runs for every method and path
app.use((req, _res, next) => {
  trace.push('1 app.use ' + req.method + ' ' + req.url);
  next();
});

// Layer 2: one route with TWO handlers
app.get(
  '/items/:id',
  (req, _res, next) => {
    trace.push('2 first handler id=' + req.params.id);
    if (req.params.id === '0') {
      next('route'); // skip the second handler, go to the next matching ROUTE
      return;
    }
    next();
  },
  (req, res) => {
    trace.push('3 second handler');
    res.json({ id: req.params.id });
  },
);

// Layer 3: another route for the same path, reachable only via next('route')
app.get('/items/:id', (_req, res) => {
  trace.push('4 fallback route');
  res.status(404).json({ error: 'id 0 is reserved' });
});

// Layer 4: registered last, so it only runs when nothing above responded
app.use((_req, res) => {
  trace.push('5 not-found');
  res.status(404).json({ error: 'Route not found' });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  for (const path of ['/items/7', '/items/0', '/nothing']) {
    const response = await fetch(base + path);
    console.log('GET ' + path + ' -> ' + response.status + ' ' + (await response.text()));
    console.log('  ' + trace.join(' | '));
    trace.length = 0;
  }
  server.close();
});`,
            expectedOutput: `GET /items/7 -> 200 {"id":"7"}
  1 app.use GET /items/7 | 2 first handler id=7 | 3 second handler
GET /items/0 -> 404 {"error":"id 0 is reserved"}
  1 app.use GET /items/0 | 2 first handler id=0 | 4 fallback route
GET /nothing -> 404 {"error":"Route not found"}
  1 app.use GET /nothing | 5 not-found`,
          },
        },
        {
          kind: 'list',
          items: [
            `Note that req.params.id is always a string, even when the URL contains digits. Convert and validate explicitly (Day 11).`,
            `The same path appears twice (layers 2 and 3). Express allows this because matching is per layer; it is how you build fallbacks, but be deliberate since it is easy to shadow a route accidentally.`,
            `A handler that neither responds nor calls next() leaves the client hanging until a timeout. Every code path must do exactly one of: send a response, call next(), or throw/reject (which Express 5 turns into next(err)).`,
            `Sending a response ends the walk only if you do not call next() afterward. A very common bug is writing res.status(404).json(...) without return, letting execution fall through to a second res.json and raising ERR_HTTP_HEADERS_SENT (Day 7). Prefer guard clauses that return immediately after responding.`,
            `Express 5 forwards errors from async handlers: if an async function throws or its promise rejects, Express calls next(err) for you. In Express 4 this silently hung requests or crashed the process unless every handler was wrapped. Do not rely on tutorials that wrap everything in asyncHandler for Express 5.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: this is the same idea as an Express-style chain in Redux middleware or an axios interceptor stack: functions that run in order and may short-circuit. The difference is that exactly one party must finish the response, and nothing finishes it automatically. If you come from Vue Router, next() here resembles navigation guards but the server has no concept of redirect-by-default: you decide what to send.`,
        },
      ],
    },
    {
      id: 'routes-and-routers',
      title: `Routes, parameters, query strings and routers`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A route is app.METHOD(path, ...handlers) where METHOD is get, post, put, patch, delete, head, options or all. Path parameters are written :name and appear in req.params as strings. The query string appears in req.query. With Express 5 the default query parser is "simple" (Node querystring semantics): ?done=true gives { done: "true" }, repeated keys become arrays, and bracket syntax such as ?filter[status]=open is not expanded into nested objects unless you opt into the extended parser with app.set("query parser", "extended"). Either way, treat every value as untrusted input of type string, string array or (extended mode) object, never as the number or boolean you hope for.`,
        },
        {
          kind: 'paragraph',
          text: `As the API grows, one file full of app.get calls becomes unmanageable. express.Router() creates a mini application with its own layer stack, mounted with app.use("/api/tasks", router). Inside the router, paths are relative to the mount point. req.baseUrl is the mount prefix ("/api/tasks"), req.path is the remainder ("/2") and req.originalUrl is the full original target including the query string. A router is the Express equivalent of a nested route group in React Router.`,
        },
        {
          kind: 'code',
          example: {
            title: `A mounted router with params, query and route ordering (tasks-router.ts)`,
            language: 'typescript',
            code: `import express, { Router } from 'express';
import type { AddressInfo } from 'node:net';

interface Task {
  id: number;
  title: string;
  done: boolean;
}

const tasks: Task[] = [
  { id: 1, title: 'Read Express docs', done: true },
  { id: 2, title: 'Mount a router', done: false },
  { id: 3, title: 'Order routes carefully', done: false },
];

const router = Router();

// GET /api/tasks and GET /api/tasks?done=false
router.get('/', (req, res) => {
  const done = req.query.done; // string | string[] | undefined with the simple parser
  const result = done === undefined ? tasks : tasks.filter((task) => String(task.done) === done);
  res.json({ count: result.length, ids: result.map((task) => task.id) });
});

// Static segments must be declared BEFORE '/:id', otherwise 'stats' is captured as an id.
router.get('/stats', (_req, res) => {
  res.json({ total: tasks.length, done: tasks.filter((task) => task.done).length });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'id must be an integer' });
    return;
  }
  const task = tasks.find((candidate) => candidate.id === id);
  if (!task) {
    res.status(404).json({ error: 'Task not found', baseUrl: req.baseUrl, path: req.path });
    return;
  }
  res.json(task);
});

const app = express();
app.use('/api/tasks', router);

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  for (const path of [
    '/api/tasks',
    '/api/tasks?done=false',
    '/api/tasks/stats',
    '/api/tasks/2',
    '/api/tasks/abc',
    '/api/tasks/99',
    '/api/other',
  ]) {
    const response = await fetch(base + path);
    const isJson = (response.headers.get('content-type') ?? '').includes('json');
    const body = await response.text(); // consume each response exactly once, including the HTML 404
    console.log('GET ' + path + ' -> ' + response.status + (isJson ? ' ' + body : ' (default HTML 404)'));
  }
  server.close();
});`,
            expectedOutput: `GET /api/tasks -> 200 {"count":3,"ids":[1,2,3]}
GET /api/tasks?done=false -> 200 {"count":2,"ids":[2,3]}
GET /api/tasks/stats -> 200 {"total":3,"done":1}
GET /api/tasks/2 -> 200 {"id":2,"title":"Mount a router","done":false}
GET /api/tasks/abc -> 400 {"error":"id must be an integer"}
GET /api/tasks/99 -> 404 {"error":"Task not found","baseUrl":"/api/tasks","path":"/99"}
GET /api/other -> 404 (default HTML 404)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Express 5 path syntax comes from path-to-regexp v8. Wildcards must be named: app.get("/files/*path", ...) puts an array of segments in req.params.path. The Express 4 forms "/files/*" and "/users/:id?" no longer work; write "/users{/:id}" for an optional segment and "/{*splat}" for a catch-all that also matches the root. Regular-expression characters inside path strings are no longer supported; use validation inside the handler or a router.param function instead.`,
            `app.route("/tasks").get(list).post(create) chains several methods for one path, which keeps the path string in a single place and is a convenient spot for an .all() handler that returns 405 with an Allow header (see the exercises).`,
            `HEAD requests are answered by the matching GET route automatically (Express strips the body), and OPTIONS requests receive an automatic Allow response when no route handles them, but unsupported methods on a known path simply fall through to 404. If you want the 405 semantics from Day 7, add them explicitly.`,
            `Router options: express.Router({ mergeParams: true }) lets a child router read parameters from the parent mount path (for example /departments/:departmentId/employees). Without it, req.params inside the child contains only its own parameters. Express is case-insensitive and ignores a trailing slash by default; set "case sensitive routing" and "strict routing" if you need otherwise.`,
          ],
        },
      ],
    },
    {
      id: 'req-res-api',
      title: `The request and response API you will use daily`,
      blocks: [
        {
          kind: 'list',
          items: [
            `req.params (path parameters), req.query (query string), req.body (set by a body parser), req.headers (lower-case keys) and req.get("Content-Type") (case-insensitive header lookup). req.is("json") checks the request Content-Type.`,
            `req.ip and req.protocol reflect the socket by default. Behind a reverse proxy or load balancer the socket address belongs to the proxy, so set app.set("trust proxy", 1) (the number of trusted hops) before reading X-Forwarded-For through req.ip. Never trust it blindly: with an unconfigured chain a client can spoof its own address.`,
            `res.status(code) sets the status and returns res, so it chains: res.status(201).json(body). res.sendStatus(204) sets the status and sends its standard text as the body (for 204 the body is omitted). res.end() sends nothing.`,
            `res.json(body) for JSON bodies; res.send(body) guesses the type from a string, Buffer or object; res.sendFile(absolutePath) streams a file with caching headers and range support (use an absolute path and never join untrusted user input into it, Day 4).`,
            `res.set(name, value) or res.header sets headers; res.location(url) sets Location; res.type("json") sets Content-Type; res.redirect(302, url) sends a redirect; res.cookie(name, value, options) sets cookies (Day 16).`,
            `res.locals is a per-request object for passing data from middleware to later handlers and views without mutating req. It is a good home for a request id or the authenticated user in untyped code, although typed augmentation (Day 9) is better in TypeScript.`,
            `Exactly one response per request. After res.json or res.send returns, the response has started; a second send raises ERR_HTTP_HEADERS_SENT. Use the early-return guard-clause style: if (invalid) { res.status(400).json(...); return; }.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Typing handlers in TypeScript: Express types the request as Request<Params, ResBody, ReqBody, Query>. In practice, annotate handlers inline (the contextual type flows from app.get) and do not trust the generics for validation: declaring Request<{ id: string }> only tells the compiler what you hope is true. The real checks happen at runtime (Day 11), after which you can produce a precisely typed value. Treat req.body as unknown until it has been validated.`,
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: on the client you call fetch() or axios and receive a response object. On the server you are on the other side: the request object is your input (like props, but arriving from an untrusted network) and the response object is a writable output channel (like a render target you must close exactly once). The usual client-side hazards invert: instead of worrying about stale state in one tab, you worry about concurrency between thousands of requests sharing process memory, and about malicious input rather than clumsy input.`,
        },
      ],
    },
    {
      id: 'organizing-real-apps',
      title: `Organizing routes in a real application`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A scalable layout groups code by feature (tasks, employees, auth) and keeps three layers distinct, a split Day 12 develops fully: route modules (HTTP concerns only), services (business rules) and repositories (data access). For this lesson, focus on the HTTP layer. Each feature exports a Router factory; app.ts composes them under a versioned prefix and registers the cross-cutting pieces in a deliberate order: security headers and request id first, then parsers, then routes, then the 404 handler and finally the error handler. Why a prefix such as /api/v1? It lets you ship incompatible changes under /api/v2 later while old clients keep working (Day 10).`,
        },
        {
          kind: 'code',
          example: {
            title: `Suggested project layout and app composition (shown as text)`,
            language: 'text',
            code: `src/
  app.ts                   createApp(): builds and returns the Express app, never listens
  server.ts                reads config, calls listen, handles SIGTERM, graceful shutdown
  routes/
    index.ts               mounts feature routers: app.use('/api/v1/tasks', tasksRouter)
    tasks.routes.ts        export const tasksRouter = Router(); ...
    employees.routes.ts
  middleware/              request id, logging, auth, validation (Days 9, 11, 16)
  services/                business rules without req/res (Day 12)
  errors/                  AppError classes and the error-handling middleware (Day 11)

app.ts composition order:
  1. app.disable('x-powered-by'); app.set('trust proxy', ...)
  2. cross-cutting middleware (request id, access log, security headers, CORS)
  3. body parsers with size limits
  4. routers
  5. JSON 404 handler (app.use((req, res) => ...))
  6. error-handling middleware (4 parameters), always last`,
            expectedOutput: `This is a directory and registration plan rather than program output. The routes only translate HTTP to service calls, and the order in app.ts guarantees that parsers run before routes and that the 404 and error handlers see anything the routes did not handle.`,
          },
        },
        {
          kind: 'list',
          items: [
            `Keep route files thin: parse input, call a service, translate the result into a status code and body. If a handler contains business rules or SQL, it cannot be reused or tested without HTTP (Day 12).`,
            `Name routes after resources (nouns) rather than actions: /tasks and /tasks/:id, not /getTasks or /createTask (Day 10). The HTTP method carries the verb.`,
            `Version at the edge: mount routers under /api/v1 so the prefix is defined once. Add a trailing JSON 404 so API clients never receive an HTML error page.`,
            `Never register routes inside other routes or inside request handlers; routes are build-time structure, not runtime state. Registering dynamically per request leaks memory and makes behavior depend on traffic.`,
            `Browsers hit your API from another origin during local development (Vite on 5173, API on 3000). That needs the CORS middleware (Day 9); it is a browser policy, so curl and server-to-server calls ignore it.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-08-ex1',
      prompt: `A teammate registers app.get("/users/:id", ...) above app.get("/users/me", ...). Requests for /users/me return 404 "User not found". Explain what is happening and fix it two ways: by reordering and by tightening the parameter route.`,
      solution: {
        explanation: `Express walks layers in declaration order and picks the first match. The pattern /users/:id matches the path /users/me with id = "me", so that handler runs, looks up a user named "me", and returns 404; the later /users/me route is never reached. Fix one: declare the static route first, so it wins. Fix two: validate in the parameter route and call next("route") when the id is not numeric, which hands control to later routes. Reordering is the simplest and most readable; the next("route") technique helps when several routes share a pattern and the correct one depends on the value. In both cases, add a test for the static path so a future reorder cannot silently break it.`,
        example: {
          title: `Static route first, and next("route") as an alternative`,
          language: 'typescript',
          code: `import express from 'express';
import type { AddressInfo } from 'node:net';

const app = express();

// Fix 1: static path declared first
app.get('/users/me', (_req, res) => {
  res.json({ me: true });
});

// Fix 2 (alternative): the param route declines non-numeric ids
app.get('/users/:id', (req, res, next) => {
  if (!/^\\d+$/.test(req.params.id)) {
    next('route');
    return;
  }
  res.json({ id: req.params.id });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  for (const path of ['/users/me', '/users/5', '/users/abc']) {
    const response = await fetch(base + path);
    console.log(path + ' -> ' + response.status + ' ' + (await response.text()));
  }
  server.close();
});`,
          expectedOutput: `/users/me -> 200 {"me":true}
/users/5 -> 200 {"id":"5"}
/users/abc -> 404 {"error":"Route not found"}`,
        },
      },
    },
    {
      id: 'day-08-ex2',
      prompt: `You inherit Express 4 code with app.get("/files/*", ...) and app.get("/users/:id?", ...). Convert both to Express 5 syntax. The files route should return the joined file path and its depth, and the users route should return id or null.`,
      solution: {
        explanation: `Express 5 uses path-to-regexp v8, which requires wildcards to have a name and replaces the trailing question mark with braces for optional parts. "/files/*" becomes "/files/*path", and the matched value is an array of path segments in req.params.path (join it to rebuild the path, and never pass it to the filesystem without the containment checks from Day 4). "/users/:id?" becomes "/users{/:id}"; when the optional part is absent, req.params.id is undefined, so use ?? null to convert it into an explicit value. Reading the migration guide before upgrading is worthwhile, but writing a tiny route test for each wildcard or optional route is what actually protects you.`,
        example: {
          title: `Express 5 wildcard and optional segment`,
          language: 'typescript',
          code: `import express from 'express';
import type { AddressInfo } from 'node:net';

const app = express();

app.get<{ path: string[] }>('/files/*path', (req, res) => {
  const parts = req.params.path; // a named wildcard captures an array in Express 5
  res.json({ file: parts.join('/'), depth: parts.length });
});

app.get('/users{/:id}', (req, res) => {
  res.json({ id: req.params.id ?? null });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  for (const path of ['/files/a/b.txt', '/users', '/users/7']) {
    const response = await fetch(base + path);
    console.log(path + ' -> ' + (await response.text()));
  }
  server.close();
});`,
          expectedOutput: `/files/a/b.txt -> {"file":"a/b.txt","depth":2}
/users -> {"id":null}
/users/7 -> {"id":"7"}`,
        },
      },
    },
    {
      id: 'day-08-ex3',
      prompt: `Build a notes router mounted at /api/notes with GET / (list), its implicit HEAD, POST / (create with express.json, respond 201 and a Location header) and a 405 response with an Allow header for unsupported methods on /. Use a route chain to keep the path in one place.`,
      solution: {
        explanation: `router.route() returns a chainable route object. Declare get and post first, then .all() last. GET and HEAD use the GET handler, POST uses the POST handler, and unsupported methods reach .all(); the Allow header lists all three supported methods. Inside the router, req.baseUrl is the mount prefix, so the Location header stays correct if you move the router. Register express.json() before the POST handler and validate req.body, which may be undefined (Day 11).`,
        example: {
          title: `Notes router with 201, Location and 405`,
          language: 'typescript',
          code: `import express, { Router } from 'express';
import type { AddressInfo } from 'node:net';

interface Note {
  id: number;
  text: string;
}
const notes: Note[] = [];
let nextId = 1;

const router = Router();
router.use(express.json());
router
  .route('/')
  .get((_req, res) => {
    res.json(notes);
  })
  .post((req, res) => {
    const text = (req.body as { text?: unknown } | undefined)?.text;
    if (typeof text !== 'string' || text.trim() === '') {
      res.status(422).json({ error: 'text must be a non-empty string' });
      return;
    }
    const note: Note = { id: nextId++, text: text.trim() };
    notes.push(note);
    res.status(201).location(req.baseUrl + '/' + note.id).json(note);
  })
  .all((_req, res) => {
    res.set('Allow', 'GET, HEAD, POST').status(405).json({ error: 'Method not allowed' });
  });

const app = express();
app.use('/api/notes', router);

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const create = await fetch(base + '/api/notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'hello' }),
  });
  console.log('POST -> ' + create.status + ' Location=' + create.headers.get('location') + ' ' + (await create.text()));
  const list = await fetch(base + '/api/notes');
  console.log('GET -> ' + list.status + ' ' + (await list.text()));
  const put = await fetch(base + '/api/notes', { method: 'PUT' });
  console.log('PUT -> ' + put.status + ' Allow=' + put.headers.get('allow'));
  await put.body?.cancel();
  server.close();
});`,
          expectedOutput: `POST -> 201 Location=/api/notes/1 {"id":1,"text":"hello"}
GET -> 200 [{"id":1,"text":"hello"}]
PUT -> 405 Allow=GET, HEAD, POST`,
        },
      },
    },
    {
      id: 'day-08-ex4',
      prompt: `Describe, in order, what Express does for the request GET /api/v1/tasks/42?verbose=1 given: app.use(requestLogger); app.use(express.json()); app.use("/api/v1/tasks", tasksRouter) where tasksRouter has router.get("/:id", handler); then app.use(notFound); app.use(errorHandler). What are req.baseUrl, req.path, req.originalUrl, req.params and req.query inside the handler, and what happens if the handler throws?`,
      solution: {
        explanation: `The server parses the request line and headers, creates req and res and invokes the app function. Express walks the layers: requestLogger matches every request and calls next(); express.json() matches every request but sees no JSON body and calls next() (leaving req.body undefined in Express 5); the mounted router layer matches the prefix /api/v1/tasks, strips it, and runs the router stack, where "/:id" matches "/42" with the handler running. Inside the handler req.baseUrl is "/api/v1/tasks", req.path is "/42", req.originalUrl is "/api/v1/tasks/42?verbose=1", req.params is { id: "42" } and req.query is { verbose: "1" } (strings, with the simple parser). The handler sends a response and the walk ends; notFound and errorHandler never run. If the handler throws synchronously, or is async and rejects, Express 5 catches it and calls next(err), which skips notFound (an ordinary layer) and reaches errorHandler, the first layer with four parameters, which should log the real error and send a sanitized 500 (Day 11). If the router had not matched, the walk would continue past the router to notFound and send the JSON 404.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Declaring a parameterized route such as /tasks/:id before a static one such as /tasks/stats, so the static route is never reached.`,
      correction: `Register more specific (static) paths before parameterized ones, or have the parameter route decline non-matching values with next("route"). Add a test per static route so reordering is caught immediately.`,
    },
    {
      mistake: `Responding without returning (for example res.status(404).json(...) followed by more code), causing ERR_HTTP_HEADERS_SENT, or never responding or calling next(), which hangs the client.`,
      correction: `Use guard clauses that return immediately after sending. Every path through a handler must either send exactly one response, call next(), or throw.`,
    },
    {
      mistake: `Copying Express 4 tutorials: using "/files/*" or "/users/:id?" patterns, wrapping every handler in asyncHandler, assuming req.body is {} without a parser, or assigning to req.query.`,
      correction: `Target Express 5: named wildcards (/files/*path), brace-optional segments (/users{/:id}), native async error forwarding, an explicit express.json() for bodies (and check for undefined), and treat req.query as read-only.`,
    },
    {
      mistake: `Treating req.params and req.query values as numbers, booleans or trusted data, or typing them with Request generics and assuming the compiler guarantees them.`,
      correction: `Everything from the network is a string (or an array of strings, or an object in extended query mode). Convert and validate at runtime with explicit checks (Day 11) and only then use the typed result.`,
    },
    {
      mistake: `Calling app.listen inside the same module that defines the app, so tests and tooling cannot import the app without binding a port.`,
      correction: `Export a createApp function from app.ts and call listen only in server.ts (or on port 0 in tests). That also makes graceful shutdown and configuration live in one place.`,
    },
    {
      mistake: `Leaving the default HTML 404 and error pages in place for an API, so clients receive "Cannot GET /x" markup and stack traces in development mode.`,
      correction: `Register a JSON 404 layer and an error-handling middleware after all routes, and set NODE_ENV=production so Express stops sending stack traces.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-08-q1',
      topic: 'express-and-nest',
      question: `What is Express, and how does it relate to Node's built-in http module?`,
      answer: `Express is a minimal web framework built directly on node:http. An Express app is a function (req, res) that you can pass to http.createServer, and app.listen(port) is a convenience for exactly that. Express extends IncomingMessage and ServerResponse with helpers (req.params, req.query, res.json, res.status) and adds three things on top: declarative routing by method and path, an ordered middleware pipeline for cross-cutting concerns, and conventions for error handling. It does not add validation, persistence, authentication or structure. Because it is just a layer, the underlying concerns remain yours: keep-alive and timeouts, graceful shutdown, never blocking the event loop, and sending exactly one response per request. This also explains why Express handlers are cheap: there is no hidden runtime, only a loop over an array of layers.`,
    },
    {
      id: 'day-08-q2',
      topic: 'express-and-nest',
      question: `Walk through what happens when a request arrives in an Express application.`,
      answer: `Node accepts the TCP connection, the HTTP parser builds IncomingMessage and ServerResponse objects and calls the app function. Express iterates through its stack of layers in registration order. A layer created by app.use matches by path prefix for any method; a route layer created by app.get and friends matches method and path. For each matching layer the function runs. If it responds, the iteration stops. If it calls next(), Express moves to the next matching layer; next("route") skips the remaining handlers of the current route; next(err) jumps to the next error-handling layer (a function with four parameters). If no layer responds, a final handler sends the default 404. In Express 5 a synchronous throw or a rejected promise from an async handler is forwarded to next(err) automatically. Mounted routers repeat the same process on their own sub-stack with the mount prefix stripped. Because the order is the order of registration, putting a catch-all or parameterized route too early silently changes behavior.`,
    },
    {
      id: 'day-08-q3',
      topic: 'express-and-nest',
      question: `What is the difference between app.use and app.get, and what does mounting a Router do to req.url, req.baseUrl and req.originalUrl?`,
      answer: `app.use(path, fn) registers middleware that matches any HTTP method and any URL that begins with the path (a prefix match); with no path it matches everything. app.get(path, handler) registers a route that matches only GET (and HEAD) and the full path pattern. When you mount a router with app.use("/api/tasks", router), Express strips the mount prefix before running the router: req.baseUrl becomes "/api/tasks", req.url and req.path become the remainder (for example "/42"), and req.originalUrl keeps the full original target with its query string, which is the one you log. This makes routers relocatable: a router can be mounted at /api/v1/tasks or /admin/tasks without changing any of its internal paths, and a Location header should be built from req.baseUrl rather than a hard-coded string.`,
    },
    {
      id: 'day-08-q4',
      topic: 'express-and-nest',
      question: `Why does route declaration order matter in Express? Give an example and some ways to avoid the problem.`,
      answer: `Matching is a linear walk through the layers, and the first layer that sends a response ends the walk. A parameterized route such as /tasks/:id also matches /tasks/stats, so if it is declared before the static /tasks/stats route, the static handler is unreachable and requests are handled by the wrong function, usually producing a confusing 404 or 400. Avoid it by declaring specific paths before generic ones, by keeping each resource's routes in one router with a consistent order, by validating parameters and calling next("route") for values a route does not own, by constraining paths in the design (for example /tasks/stats lives under /task-stats), and by writing a test per static route. The same logic applies to middleware: body parsers must precede routes, authentication must precede protected routes, and the 404 and error handlers must be last.`,
    },
    {
      id: 'day-08-q5',
      topic: 'express-and-nest',
      question: `What changed in Express 5 that affects routing and request handling code?`,
      answer: `The main changes: rejected promises and exceptions in async handlers are forwarded to the error handler automatically, so asyncHandler wrappers are unnecessary; path matching uses path-to-regexp v8, so wildcards must be named (/files/*path, returned as an array in req.params) and optional segments use braces (/users{/:id}) instead of the trailing question mark, and regular expression characters in route strings are not supported; req.query is a getter that cannot be reassigned and the default query parser is "simple" rather than extended; req.body is undefined unless a body-parsing middleware ran; some deprecated signatures were removed (res.json(obj, status), res.redirect("back"), app.del); and app.listen passes an error to its callback if binding fails. Express 5 requires Node 18 or later. When upgrading a legacy codebase, search for wildcard and optional paths first and add tests for them, since those fail at startup or silently match differently.`,
    },
  ],
} satisfies LessonContent;
