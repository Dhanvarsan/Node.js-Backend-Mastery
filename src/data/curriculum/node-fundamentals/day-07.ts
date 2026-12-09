import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    'Describe what an HTTP/1.1 request and response look like on the wire (request line, headers, body) and how Node parses them into IncomingMessage and ServerResponse.',
    'Create a server with node:http, listen on a port and host, and read method, URL, headers and query parameters safely.',
    'Implement routing by hand (method + path), including path parameters and correct 404 versus 405 responses with an Allow header.',
    'Read a JSON request body from a stream with a size limit, validate it, and return precise status codes (400, 413, 422).',
    'Write responses correctly: status, headers, Content-Type, Content-Length, JSON serialization, 201 with Location, and 204 with no body.',
    'Centralize error handling so expected HTTP errors map to responses and unexpected ones become a generic 500 without crashing the process.',
    'Configure server timeouts and perform a graceful shutdown that drains in-flight requests.',
    'Explain what Express and other frameworks add on top of this API, so Day 8 starts from understanding rather than magic.',
  ],
  sections: [
    {
      id: 'http-on-the-wire',
      title: 'HTTP on the wire: what Node actually receives',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'HTTP/1.1 is a text protocol layered on a TCP connection. A client opens a socket, sends a request, and the server sends a response on the same socket. You use fetch() in the browser without ever seeing this, but the server side has to understand it. A request has three parts: a request line (method, target, version), headers (name: value pairs, one per line), a blank line, and an optional body. A response mirrors it: status line (version, status code, reason), headers, blank line, body.',
        },
        {
          kind: 'code',
          example: {
            title: 'A raw request and response (conceptual, shown as text)',
            language: 'text',
            code: `POST /notes HTTP/1.1
Host: api.example.com
Content-Type: application/json
Content-Length: 26

{"text":"learn node:http"}

HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Content-Length: 33
Location: /notes/1

{"id":1,"text":"learn node:http"}`,
            expectedOutput: `This is the data exchanged between client and server, not program output. Node's HTTP parser (llhttp) turns the first block into an IncomingMessage (method "POST", url "/notes", headers object, and the body as a readable stream) and turns your calls on ServerResponse into the second block.`,
          },
        },
        {
          kind: 'list',
          items: [
            'The server is a TCP server (node:net) plus an HTTP parser. http.createServer(listener) registers a function that is called once per request with two arguments: req and res.',
            'req is an http.IncomingMessage: a Readable stream of the request body, plus req.method, req.url (path and query string only, not the host), req.headers (lower-cased names), req.socket (remote address) and req.httpVersion.',
            'res is an http.ServerResponse: a Writable stream of the response body, plus writeHead, setHeader, statusCode, write and end. Nothing is sent to the client until the headers are flushed (first write or end), after which the status and headers can no longer change.',
            'Keep-alive: HTTP/1.1 connections stay open by default so several requests reuse one socket. The server must delimit each response (Content-Length or chunked transfer encoding) so the client knows where it ends.',
            'Because req and res are streams, everything from Day 5 applies: you can pipeline a file into res, you must honor backpressure, and you must handle the client closing the connection early.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Frontend comparison: in a service worker you write handlers that receive a Request and return a Response (the Fetch API model). Node\'s native API is an older, stream-and-callback design where you mutate res instead of returning a value. Frameworks (Express, Fastify, Hono, NestJS) wrap this into a more convenient shape. Understanding the raw layer means you can debug them, and a small service might need nothing more.',
        },
      ],
    },
    {
      id: 'first-server',
      title: 'Your first server: listen, respond, close',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'The smallest useful server sets a status and headers and ends the response. server.listen(port, host) binds a socket. Use port 0 to let the operating system choose a free port, which is ideal for automated tests; in production the port comes from configuration (process.env.PORT, Day 1). The host matters: 127.0.0.1 accepts only local connections, while 0.0.0.0 accepts connections on every network interface, which is what a container needs to be reachable from outside.',
        },
        {
          kind: 'code',
          example: {
            title: 'Minimal server that calls itself (hello.ts)',
            language: 'typescript',
            code: `import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const server = createServer((req, res) => {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Hello from ' + req.method + ' ' + req.url + '\\n');
});

// Port 0 asks the OS for any free port, which is ideal for tests and demos.
server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address() as AddressInfo;
  const response = await fetch('http://127.0.0.1:' + port + '/hello?name=Ada');
  console.log(response.status, response.headers.get('content-type'));
  console.log((await response.text()).trim());
  server.close();
});

server.on('close', () => console.log('server closed'));`,
            expectedOutput: `200 text/plain; charset=utf-8
Hello from GET /hello?name=Ada
server closed`,
          },
        },
        {
          kind: 'list',
          items: [
            'req.url contains the path and query: "/hello?name=Ada". Parse it with new URL(req.url, "http://localhost") (the base is only needed to satisfy the parser) and read url.pathname and url.searchParams.get("name"). Do not split on "?" by hand.',
            'Header names in req.headers are lower-case. A header can be a string, an array (Set-Cookie) or undefined; handle all of these. Never trust forwarded headers (X-Forwarded-For) unless your own proxy sets them.',
            'server.address() returns the bound { address, family, port }; this is how the example discovers port 0\'s real value.',
            'server.close() stops accepting new connections and fires "close" once existing ones finish. With keep-alive clients that can take a long time, see the shutdown section.',
            'Handle "error" on the server (for example EADDRINUSE when the port is taken) by logging and exiting non-zero: server.on("error", ...) or a once(server, "listening") that rejects.',
          ],
        },
      ],
    },
    {
      id: 'routing-and-bodies',
      title: 'Routing, JSON bodies and status codes',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'There is no router in node:http: every request, every method and every path arrives at the same function. Routing is therefore plain code. The pattern below splits the path into segments, switches on the segment shape and method, and throws a typed HttpError for anything that is not a success. Frameworks such as Express replace the manual switch with app.get("/notes/:id", handler); under the hood they do the same matching.',
        },
        {
          kind: 'paragraph',
          text:
            'Choosing status codes is part of the API contract (Day 10): 200 OK for reads, 201 Created with a Location header after creating, 204 No Content after a delete, 400 Bad Request for malformed input (unparseable JSON), 404 Not Found for unknown resources or routes, 405 Method Not Allowed with an Allow header when the path exists but not for that method, 413 Payload Too Large for oversized bodies, 415 Unsupported Media Type when the body is not the JSON type the endpoint accepts, 422 Unprocessable Content for well-formed JSON that fails validation, and 500 for your own bugs. The example uses all of them in one small notes API.',
        },
        {
          kind: 'code',
          example: {
            title: 'A notes API with node:http only (notes-server.ts)',
            language: 'typescript',
            code: `import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Note {
  id: number;
  text: string;
}

class HttpError extends Error {
  status: number;
  headers: Record<string, string>;
  constructor(status: number, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

const MAX_BODY_BYTES = 1024;
const notes = new Map<number, Note>();
let nextId = 1;

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...headers,
  });
  res.end(payload);
}

// After an error response is written, throw away a bounded amount of any unread body, then give up on the socket.
function discardRest(req: IncomingMessage, cap = 256 * 1024): void {
  let seen = 0;
  req.on('data', (chunk: Buffer) => {
    seen += chunk.length;
    if (seen > cap) req.destroy();
  });
  req.resume();
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Content-Type must be application/json');
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, 'Body too large');
  const chunks: Buffer[] = [];
  let size = 0;
  // destroyOnReturn: false keeps the request (and its socket) alive if we stop early, so the 413 can still be sent.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Body too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) throw new HttpError(400, 'Body required');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const method = req.method ?? 'GET';
  const parts = url.pathname.split('/').filter(Boolean); // '/notes/3' -> ['notes', '3']

  if (parts.length === 1 && parts[0] === 'notes') {
    if (method === 'GET') return sendJson(res, 200, [...notes.values()]);
    if (method === 'POST') {
      const body = await readJson(req);
      const text = (body as { text?: unknown } | null)?.text;
      if (typeof text !== 'string' || text.trim() === '') {
        throw new HttpError(422, 'text must be a non-empty string');
      }
      const note: Note = { id: nextId++, text: text.trim() };
      notes.set(note.id, note);
      return sendJson(res, 201, note, { Location: '/notes/' + note.id });
    }
    throw new HttpError(405, 'Method not allowed', { Allow: 'GET, POST' });
  }

  if (parts.length === 2 && parts[0] === 'notes') {
    const id = Number(parts[1]);
    if (method === 'GET' || method === 'DELETE') {
      const note = Number.isInteger(id) ? notes.get(id) : undefined;
      if (!note) throw new HttpError(404, 'Note not found');
      if (method === 'DELETE') {
        notes.delete(id);
        res.writeHead(204).end();
        return;
      }
      return sendJson(res, 200, note);
    }
    throw new HttpError(405, 'Method not allowed', { Allow: 'GET, DELETE' });
  }

  throw new HttpError(404, 'Route not found');
}

const server = createServer((req, res) => {
  route(req, res).catch((error: unknown) => {
    if (error instanceof HttpError) {
      sendJson(res, error.status, { error: error.message }, error.headers);
    } else {
      console.error(error); // unexpected: log details, reveal nothing
      sendJson(res, 500, { error: 'Internal Server Error' });
    }
    if (!req.readableEnded) discardRest(req); // the error response is written; now drain a bounded amount
  });
});

await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;

async function* oversizeChunks(): AsyncGenerator<Buffer> {
  for (let i = 0; i < 4; i++) yield Buffer.alloc(512, 120); // 2048 bytes, sent chunked with no Content-Length
}

async function call(
  method: string,
  path: string,
  body?: string | AsyncGenerator<Buffer>,
  contentType = 'application/json',
  label = '',
): Promise<void> {
  const response = await fetch(base + path, {
    method,
    body,
    duplex: 'half', // required by fetch when the body is a stream
    headers: body === undefined ? {} : { 'Content-Type': contentType },
  } as RequestInit);
  const text = await response.text();
  const allow = response.headers.get('allow');
  console.log(method + ' ' + path + label + ' -> ' + response.status + (text ? ' ' + text : '') + (allow ? ' [Allow: ' + allow + ']' : ''));
}

await call('POST', '/notes', JSON.stringify({ text: 'learn node:http' }));
await call('POST', '/notes', JSON.stringify({ text: 'build an API' }));
await call('GET', '/notes');
await call('GET', '/notes/2');
await call('DELETE', '/notes/1');
await call('GET', '/notes/1');
await call('POST', '/notes', '{not json');
await call('POST', '/notes', JSON.stringify({ text: '' }));
await call('POST', '/notes', JSON.stringify({ text: 'x'.repeat(2000) }), 'application/json', ' (declared length)');
await call('POST', '/notes', oversizeChunks(), 'application/json', ' (chunked, no length)');
await call('POST', '/notes', 'hello', 'text/plain', ' (text/plain)');
await call('PUT', '/notes');
await call('GET', '/nope');

server.close();
server.closeAllConnections();`,
            expectedOutput: `POST /notes -> 201 {"id":1,"text":"learn node:http"}
POST /notes -> 201 {"id":2,"text":"build an API"}
GET /notes -> 200 [{"id":1,"text":"learn node:http"},{"id":2,"text":"build an API"}]
GET /notes/2 -> 200 {"id":2,"text":"build an API"}
DELETE /notes/1 -> 204
GET /notes/1 -> 404 {"error":"Note not found"}
POST /notes -> 400 {"error":"Invalid JSON"}
POST /notes -> 422 {"error":"text must be a non-empty string"}
POST /notes (declared length) -> 413 {"error":"Body too large"}
POST /notes (chunked, no length) -> 413 {"error":"Body too large"}
POST /notes (text/plain) -> 415 {"error":"Content-Type must be application/json"}
PUT /notes -> 405 {"error":"Method not allowed"} [Allow: GET, POST]
GET /nope -> 404 {"error":"Route not found"}`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Read the design, not just the output. (1) route() is an async function that returns normally on success and throws on any failure; the single .catch in createServer converts thrown errors into responses, which is the same shape as Express error middleware (Day 9) and NestJS exception filters (Day 15). (2) The listener passed to createServer is not async: an async listener whose Promise rejects would produce an unhandled rejection (Day 6), so the Promise is explicitly handled. (3) readJson enforces a byte limit while reading, because Content-Length may be absent or false. An oversized declared length is rejected before any body is read; an oversized chunked body is rejected as soon as the running total crosses the limit. The default for await (const chunk of req) loop would destroy the request, and therefore its socket, when the loop throws, so the client could see a connection reset instead of the 413. Using req.iterator({ destroyOnReturn: false }) keeps the socket alive until the error response is written, and discardRest() then drains a bounded amount of the unread body and destroys the socket if the client keeps sending. Both oversized cases, plus the 415, are exercised at the client in the output above; resetting the connection on purpose is a different, legitimate policy for abusive clients, but it does not deliver a 413. The POST endpoint is JSON-only: a wrong media type is 415, while malformed JSON with the right type is 400. (4) The in-memory Map is module-level state: it vanishes on restart and is not shared by multiple instances, so it is only a placeholder for the database you will add on Day 22.',
        },
      ],
    },
    {
      id: 'responses-and-headers',
      title: 'Writing responses correctly',
      blocks: [
        {
          kind: 'list',
          items: [
            'Always set Content-Type with a charset for text (application/json; charset=utf-8). Clients such as browsers sniff and may misinterpret otherwise; this also matters for security (X-Content-Type-Options: nosniff).',
            'Content-Length must be the byte length, not the string length: use Buffer.byteLength(payload). A wrong length truncates or hangs the response. If you stream and do not know the size, omit it and Node uses chunked transfer encoding.',
            'Headers must be set before the first write. After res.headersSent is true, setHeader and writeHead throw ERR_HTTP_HEADERS_SENT. Assigning res.statusCode after the response has ended does not throw; it silently changes nothing. A second end() or write() with data is a different error (ERR_STREAM_WRITE_AFTER_END). A classic bug is responding in both the error path and the success path.',
            '204 and 304 responses must have no body. HEAD responses have headers but no body; Node suppresses the body for you.',
            'Never reflect raw user input into HTML or headers. Header values containing newlines are rejected by Node (preventing response splitting), but building HTML from input is your responsibility.',
            'CORS is a browser policy enforced by the client. Your server participates by sending Access-Control-Allow-Origin (and answering OPTIONS preflight requests). Tools like curl ignore it, so "it works in curl" says nothing about CORS.',
            'Security headers and compression are typically added by middleware or a reverse proxy (nginx, a CDN) in production; the framework chapters show how.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Streaming a response: because res is a Writable, large or generated content should be piped rather than built in memory: pipeline(createReadStream(file), res) for downloads, or writing a CSV row by row, honoring backpressure. If the client disconnects, res emits "close" before "finish"; abort expensive work then (Day 6) by wiring an AbortController to that event.',
        },
        {
          kind: 'paragraph',
          text:
            'To reproduce the curl commands you need a server that keeps running on port 3000. The program above listens on an ephemeral port, calls itself and shuts down, so make two edits to it: replace server.listen(0, "127.0.0.1", resolve) with server.listen(3000, "127.0.0.1", () => console.log("notes API on http://127.0.0.1:3000")), and delete everything after that listener (the base constant, the call helper, oversizeChunks, all the call(...) lines and the final server.close() and closeAllConnections()). Start it with node --experimental-strip-types notes-server.ts (not needed on Node 22.18+ and 24) in one terminal, then run the commands below from a second terminal against the empty API. The curl line continuations use POSIX shell syntax; in PowerShell use curl.exe (plain curl is an alias for Invoke-WebRequest) and put the command on one line.',
        },
        {
          kind: 'code',
          example: {
            title: 'Try the API from a terminal (curl)',
            language: 'sh',
            code: `# with the server above edited to listen on port 3000 and left running in another terminal
curl -i -X POST http://localhost:3000/notes \\
  -H "Content-Type: application/json" \\
  -d '{"text":"learn node:http"}'

curl -i http://localhost:3000/notes/1
curl -i -X PUT http://localhost:3000/notes`,
            expectedOutput: `First command: "HTTP/1.1 201 Created" with Content-Type, Content-Length and "Location: /notes/1" headers, then the body {"id":1,"text":"learn node:http"}.
Second command: "HTTP/1.1 200 OK" and the same note as JSON.
Third command: "HTTP/1.1 405 Method Not Allowed" with "Allow: GET, POST".`,
          },
        },
      ],
    },
    {
      id: 'timeouts-and-shutdown',
      title: 'Timeouts, limits and graceful shutdown',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'A server exposed to the internet must defend itself against slow or stalled clients. A "slowloris" client opens thousands of connections and dribbles one byte at a time to hold them open. Node\'s server has built-in knobs, and they cover different budgets, so do not tune them as one number. Receiving a request from the client: headersTimeout (time to receive complete headers) and requestTimeout (time to receive the entire request, default 300 s). These do not limit how long your handler runs once the request has arrived; put your own deadline on handler work (for example an AbortSignal.timeout passed to downstream calls, Day 6). Idle connection reuse: keepAliveTimeout (how long an idle keep-alive socket is retained, default 5 s) is the one that should be longer than a proxy or load balancer\'s idle timeout, so the proxy closes idle connections first and never reuses one that Node has just closed. Also set maxHeadersCount, cap body sizes as in readJson, and limit concurrent work with rate limiting and backpressure (Day 32).',
        },
        {
          kind: 'paragraph',
          text:
            'Graceful shutdown: on deploys the orchestrator sends SIGTERM and, after a grace period, SIGKILL. A well-behaved server stops accepting new connections, lets in-flight requests finish, closes idle keep-alive sockets and only then exits. Since Node 19, server.close() also closes idle keep-alive connections itself; the explicit closeIdleConnections() call (added in Node 18.2) is only needed for compatibility with Node 18.x. Connections with a request in flight are not idle, so they still hold the server open until they finish, which is why you need a grace deadline and a final closeAllConnections(). The example below demonstrates the sequence with a request that is still running when shutdown begins.',
        },
        {
          kind: 'code',
          example: {
            title: 'Drain in-flight requests during shutdown (shutdown.ts)',
            language: 'typescript',
            code: `import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

let slowStarted!: () => void;
const slowEntered = new Promise<void>((resolve) => {
  slowStarted = resolve;
});

const server = createServer(async (req, res) => {
  if (req.url === '/slow') {
    slowStarted(); // tell the demo the request has reached the handler
    await sleep(200); // an in-flight request during shutdown
  }
  res.end('done ' + req.url);
});

// Protective timeouts against slow or stalled clients
server.headersTimeout = 10_000; // time allowed to receive the request headers
server.requestTimeout = 30_000; // time allowed to receive the whole request (not a handler deadline)
server.keepAliveTimeout = 5_000; // keep above the proxy's idle timeout in production

function shutdown(target: Server, graceMs: number): Promise<void> {
  return new Promise((resolve) => {
    // 1. stop accepting new connections; on Node 19+ this also closes idle keep-alive sockets
    target.close(() => resolve());
    // 2. Node 18.2-18.x only: target.closeIdleConnections() drops idle sockets explicitly
    // 3. last resort after the grace period for requests that are still running
    setTimeout(() => target.closeAllConnections(), graceMs).unref();
  });
}

server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;

const inFlight = fetch(base + '/slow').then((r) => r.text());
await slowEntered; // wait until the handler is running, then begin shutdown
const stopped = shutdown(server, 2000);

console.log('in-flight request result:', await inFlight);
await stopped;
console.log('server closed cleanly');

try {
  await fetch(base + '/after-shutdown');
} catch (error) {
  console.log('new request refused:', error instanceof TypeError);
}

// In a real service:  process.on('SIGTERM', () => shutdown(server, 10_000).then(() => process.exit(0)));`,
            expectedOutput: `in-flight request result: done /slow
server closed cleanly
new request refused: true`,
          },
        },
        {
          kind: 'list',
          items: [
            'Order of operations in production (Day 33): mark the service "not ready" so the load balancer stops routing, stop accepting connections, wait for in-flight requests (with a deadline), close the database pool and other resources, flush logs, then exit.',
            'Behind a load balancer set keepAliveTimeout higher than the balancer\'s idle timeout, otherwise the balancer may reuse a connection that Node has just closed and users see sporadic 502 errors. Receive-side limits (headersTimeout, requestTimeout) are separate budgets for slow clients, and neither is a deadline for your handler code.',
            'Health endpoints (GET /health returning 200) are routes like any other; keep them cheap and independent of slow dependencies, and add a separate readiness check.',
          ],
        },
      ],
    },
    {
      id: 'what-frameworks-add',
      title: 'What Express, Fastify and NestJS add (and why you learned this first)',
      blocks: [
        {
          kind: 'list',
          items: [
            'Routing: declarative method + path patterns with parameters (/notes/:id) instead of manual segment matching and 405 handling.',
            'Middleware pipeline: reusable functions (logging, authentication, body parsing, CORS, compression) that run in order around handlers. Day 9 builds this idea from the pieces you wrote here.',
            'Conveniences: req.query, req.params, req.body already parsed; res.json(), res.status(), res.redirect().',
            'Error handling conventions: central error middleware or exception filters, so handlers can simply throw.',
            'Ecosystem and structure: validation libraries, OpenAPI generators, dependency injection and modules (NestJS), schema-based serialization and speed (Fastify).',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Real-world scenarios for raw node:http: a tiny health or webhook receiver where a framework dependency is overkill; a reverse proxy or gateway streaming bytes between sockets; internal tooling and test servers (every API test can spin up a real server on port 0); and learning to debug the framework when something below it misbehaves, such as ERR_HTTP_HEADERS_SENT, mysterious 502s from keep-alive mismatch, or memory growth from unbounded bodies. For almost everything else you will use a framework, but you will now read its source and behavior with understanding.',
        },
        {
          kind: 'paragraph',
          text:
            'Module 1 recap: Day 1 gave you the runtime and process model, Day 2 modules and packages, Day 3 the event loop that keeps one thread busy and honest, Day 4 files and paths, Day 5 bytes and streams with backpressure, Day 6 failure and cancellation, and today these combine into a working server. Notice how each earlier lesson appeared again: configuration from process.env, ES modules, never blocking the loop, safe paths for static files, streaming bodies, typed errors and timeouts. Take the module quiz before moving on to Express on Day 8.',
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-07-ex1',
      prompt:
        'Add GET /notes?limit=1 to the notes API so that limit restricts the number of returned notes. Invalid values (non-numeric, zero, negative, greater than 100) must produce a 400 response with a helpful message. Which part of the URL do you parse and with what API?',
      solution: {
        explanation:
          'Query parameters live in req.url after the "?". Parse the whole target with new URL(req.url, "http://localhost") and read url.searchParams.get("limit"), which returns a string or null. Absent means no limit (or a default page size). Convert with Number and validate with Number.isInteger plus a range check; reject anything else with 400 because the input is malformed rather than semantically invalid. Always put an upper bound on limit so a client cannot request an unbounded response. The 400 must come from the same HttpError type the router maps to responses: a generic Error thrown from a helper would fall through to the 500 branch. Finally, the parsed limit has to be applied to the notes returned. Parsing the query by splitting strings by hand fails on encoded characters and repeated keys, which URLSearchParams handles. This is the beginning of pagination (Day 25).',
        example: {
          title: 'GET /notes with a validated limit (inside route())',
          language: 'typescript',
          code: `// HttpError, notes, sendJson and url (new URL(req.url, 'http://localhost')) are in scope inside route()
function parseLimit(search: string): number | null {
  const raw = new URLSearchParams(search).get('limit');
  if (raw === null) return null; // no limit requested
  const limit = Number(raw);
  if (raw.trim() === '' || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, 'limit must be an integer between 1 and 100'); // mapped to a 400 response
  }
  return limit;
}

// Replace the GET branch for /notes with:
if (method === 'GET') {
  const limit = parseLimit(url.search);
  const all = [...notes.values()];
  return sendJson(res, 200, limit === null ? all : all.slice(0, limit));
}`,
          expectedOutput: `With two notes stored: GET /notes?limit=1 returns HTTP 200 and [{"id":1,"text":"learn node:http"}]. GET /notes returns both notes. GET /notes?limit=abc, ?limit=0, ?limit=-1, ?limit=101 and ?limit= each return HTTP 400 {"error":"limit must be an integer between 1 and 100"}.`,
        },
      },
    },
    {
      id: 'day-07-ex2',
      prompt:
        'Add PATCH /notes/:id that updates the text. Decide which status codes to return for: success, unknown id, invalid JSON, missing or empty text, and a body over 1 KB. Write the handler branch for the existing route() function.',
      solution: {
        explanation:
          'Success is 200 with the updated resource (or 204 with no body). An unknown id is 404 and should be checked before reading or validating the body, or after, as long as you are consistent; checking existence first avoids reading large bodies for resources that do not exist. Invalid JSON is 400, a body over the limit is 413, and valid JSON with a missing or empty text is 422. Also update the Allow header of the 405 for /notes/:id to include PATCH. The mutation happens only after every check passes, so a failed request never leaves the note partially modified. Note that in a real service the lookup and the update must be atomic in the database (Day 23) because two concurrent requests could interleave at await points.',
        example: {
          title: 'PATCH branch (inside the /notes/:id route)',
          language: 'typescript',
          code: `// inside route(), where method, id, notes, readJson, sendJson and HttpError are in scope
if (method === 'PATCH') {
  const note = Number.isInteger(id) ? notes.get(id) : undefined;
  if (!note) throw new HttpError(404, 'Note not found');
  const body = await readJson(req);
  const text = (body as { text?: unknown } | null)?.text;
  if (typeof text !== 'string' || text.trim() === '') {
    throw new HttpError(422, 'text must be a non-empty string');
  }
  note.text = text.trim();
  return sendJson(res, 200, note);
}
// ...and change the 405 header to: Allow: 'GET, PATCH, DELETE'`,
          expectedOutput: `With this branch installed and note 1 present, PATCH /notes/1 with {"text":"revised"} returns HTTP 200 and {"id":1,"text":"revised"}. A subsequent GET /notes/1 returns the revised note.`,
        },
      },
    },
    {
      id: 'day-07-ex3',
      prompt:
        'A teammate\'s handler sometimes crashes the process with "Error [ERR_HTTP_HEADERS_SENT]: Cannot set headers after they are sent to the client". Here is the code: server = createServer(async (req, res) => { try { const data = await load(req.url); res.end(JSON.stringify(data)); log(data.id.toString()); } catch (e) { res.writeHead(500, { "Content-Type": "text/plain" }); res.end("error"); } }). Explain exactly how it happens, and say how this differs from the variant whose catch block only does res.statusCode = 500; res.end("error"). Then fix it.',
      solution: {
        explanation:
          'If load succeeds, res.end already sent the response. Then log(data.id.toString()) runs, and if data.id is undefined it throws a TypeError. That exception is caught by the same try/catch, whose handler tries to send a second response. As written, res.writeHead(500, ...) throws ERR_HTTP_HEADERS_SENT because the headers already went out; the listener is async, so that throw becomes an unhandled rejection and, by default, crashes the process. In the variant that only assigns res.statusCode = 500, nothing throws and the status silently does not change, but the second res.end("error") with data emits ERR_STREAM_WRITE_AFTER_END on the response. So a late setHeader or writeHead gives ERR_HTTP_HEADERS_SENT, a late statusCode assignment is ignored, and a late write or end gives write-after-end; every one of them hides the real bug (the logging line). Fix the structure: do all work that can fail before sending, send exactly once, and make the error path check res.headersSent. Also keep post-response work (logging, metrics) outside the response try/catch, or wrap it separately, so it cannot trigger a second response. The central .catch pattern from the lesson makes this easier because there is exactly one place that writes error responses.',
        example: {
          title: 'Send once, guard the error path',
          language: 'typescript',
          code: `import type { ServerResponse } from 'node:http';

export async function handle(res: ServerResponse, load: () => Promise<{ id: number }>): Promise<void> {
  try {
    const data = await load();       // everything that can fail happens before sending
    const payload = JSON.stringify(data);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
    res.end(payload);                // single place that sends the success response
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error as Error);   // too late to change the status; abort the connection
      return;
    }
    res.writeHead(500, { 'Content-Type': 'application/json' }).end('{"error":"Internal Server Error"}');
  }
}
console.log(typeof handle);`,
          expectedOutput: `function`,
        },
      },
    },
    {
      id: 'day-07-ex4',
      prompt:
        'Make the server read its port from the environment as in Day 1 (default 3000, fail fast if invalid), log a single startup line, handle EADDRINUSE with a clear message and a non-zero exit code, and shut down on SIGTERM and SIGINT using the shutdown() function from this lesson.',
      solution: {
        explanation:
          'Validate configuration before creating the server so a bad PORT never results in a half-started process. Attach an "error" listener to the server before calling listen: the error event for EADDRINUSE is emitted asynchronously and, with no listener, becomes an uncaught exception. Use process.exitCode = 1 (or exit after logging if nothing else is running) so supervisors notice the failure. For signals, register handlers that call the graceful shutdown function with a grace period slightly below your orchestrator\'s kill timeout, then set process.exitCode and let the loop drain; guard against being invoked twice (a second Ctrl+C should not start a second shutdown). The pattern ties together Days 1, 6 and 7.',
        example: {
          title: 'Bootstrap sketch',
          language: 'typescript',
          code: `import { createServer } from 'node:http';
import type { Server } from 'node:http';

function readPort(env: NodeJS.ProcessEnv): number {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT: ' + env.PORT);
  return port;
}

function shutdown(target: Server, graceMs: number): Promise<void> {
  return new Promise((resolve) => {
    target.close(() => resolve()); // Node 19+ also closes idle keep-alive sockets here (call closeIdleConnections() on 18.x)
    setTimeout(() => target.closeAllConnections(), graceMs).unref();
  });
}

const port = readPort(process.env);
const server = createServer((_req, res) => res.end('ok'));

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? 'Port ' + port + ' is already in use' : error.message);
  process.exitCode = 1;
});

let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    console.log(signal + ' received, draining connections');
    void shutdown(server, 10_000);
  });
}

server.listen(port, () => {
  console.log('listening on ' + port);
  server.close(); // demo only: stop immediately so this snippet terminates
});`,
          expectedOutput: `listening on 3000`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake:
        'Passing an async function to createServer without handling its rejection, or sending a response in both the success path and the catch block.',
      correction:
        'Wrap the handler so every rejection is caught in one place, send exactly one response per request, and check res.headersSent in the error path.',
    },
    {
      mistake:
        'Reading the request body into memory without a size limit, or trusting Content-Length alone.',
      correction:
        'Count bytes while reading and stop with a 413 once the limit is exceeded (keep the socket alive until the response is written; destroying the request first can reset the connection before the client sees the status); set server timeouts; stream large uploads to disk or object storage instead of buffering.',
    },
    {
      mistake:
        'Returning 200 for everything (including errors) or using the wrong status codes (500 for validation errors, 200 with { error }, 404 for wrong methods).',
      correction:
        'Use status codes deliberately: 400/422 for client errors, 404 for missing resources, 405 with Allow for wrong methods, 409 for conflicts and 5xx only for server faults. Keep the error body shape consistent.',
    },
    {
      mistake:
        'Setting Content-Length from string.length, forgetting Content-Type, or modifying headers after writing the body.',
      correction:
        'Use Buffer.byteLength for Content-Length, always set Content-Type with charset, and finish all header changes before the first write or end.',
    },
    {
      mistake:
        'Calling server.close() on shutdown and assuming the process will exit, while in-flight requests (and, on Node 18.x, idle keep-alive connections) keep it open, or exiting immediately and cutting requests off.',
      correction:
        'Stop accepting connections (close() also reaps idle connections on Node 19+), wait for in-flight requests with a deadline, then force-close stragglers and release other resources before exiting.',
    },
    {
      mistake:
        'Using module-level variables as the data store and expecting them to persist or be shared across restarts or multiple instances.',
      correction:
        'Treat in-memory state as a cache or a prototype. Persist durable data in a database (Module 3) and keep handlers stateless so you can run several instances.',
    },
  ],
  interviewQuestions: [
    {
      id: 'day-07-q1',
      topic: 'http-and-apis',
      question: 'How does a Node.js HTTP server work internally, and what are req and res?',
      answer:
        'http.createServer builds a TCP server (node:net) and attaches an HTTP parser (llhttp). For every complete request head it creates an IncomingMessage (req) and a ServerResponse (res) and calls your listener. req is a Readable stream of the request body with metadata: method, url (path and query), headers (lower-cased) and socket. res is a Writable stream for the response body with status, headers and write/end methods; headers are sent with the first write or end and cannot be changed afterwards. Because both are streams, request bodies are read with events or async iteration and large responses should be piped with backpressure. Connections are keep-alive by default, so one socket can serve many requests, which means responses must be properly delimited by Content-Length or chunked encoding. Everything runs on the single event-loop thread, so handlers must not block.',
    },
    {
      id: 'day-07-q2',
      topic: 'http-and-apis',
      question:
        'What is the difference between 400, 401, 403, 404, 405, 409, 413 and 422, and when would an API return each?',
      answer:
        '400 Bad Request: the request is malformed (invalid JSON, wrong types in the query). 401 Unauthorized: the request lacks valid authentication credentials, and a server that generates a 401 must send a WWW-Authenticate header with at least one challenge (RFC 9110 section 15.5.2). 403 Forbidden: the server understood the request but refuses to fulfil it; authenticating again will not help, and the caller is not necessarily authenticated (RFC 9110 section 15.5.4). Which of the two to use for unauthenticated callers is an API policy choice, but a 401 always comes with a challenge. 404 Not Found: the resource or route does not exist (also used to hide existence of resources from unauthorized users). 405 Method Not Allowed: the path exists but not for that method, with an Allow header listing valid methods. 409 Conflict: the request conflicts with current state, such as a duplicate unique value or an overlapping booking. 413 Payload Too Large: the body exceeds the server\'s limit. 422 Unprocessable Content: the JSON is syntactically valid but fails validation rules. (415 Unsupported Media Type covers a body whose Content-Type the endpoint does not accept.) Consistent use of these codes is part of an API contract and makes client behavior, caching, retries and monitoring predictable. 5xx codes indicate server faults and are retry candidates, 4xx codes usually are not.',
    },
    {
      id: 'day-07-q3',
      topic: 'http-and-apis',
      question: 'How do you safely read a JSON body in a raw Node HTTP server?',
      answer:
        'Treat the body as an untrusted stream. State the endpoint contract and enforce it: if the endpoint is JSON-only, check the Content-Type header and answer 415 for any other media type (malformed JSON with the right type is a 400). Reject a declared Content-Length above your maximum immediately, but do not rely on it because chunked requests have none and a client can lie. Iterate over req (for await or data events), accumulate Buffers while counting bytes, and stop with 413 as soon as the limit is exceeded. Note that the default async iterator destroys the request, and so its socket, when you throw out of the loop, so the client may see a reset instead of the 413; use req.iterator({ destroyOnReturn: false }), write the response, then discard a bounded amount of the unread body. After the stream ends, concatenate, decode as UTF-8 and JSON.parse inside try/catch, mapping syntax errors to 400. Then validate the parsed value against a schema (types, required fields, ranges), returning 422 with field-level details, and never trust fields such as roles or ids supplied by the client. Add server-level timeouts (headersTimeout, requestTimeout) so slow clients cannot hold connections, and stream large uploads to disk or object storage instead of buffering them.',
    },
    {
      id: 'day-07-q4',
      topic: 'http-and-apis',
      question:
        'Why can "Cannot set headers after they are sent to the client" happen, and how do you prevent it?',
      answer:
        'ERR_HTTP_HEADERS_SENT is thrown when code calls setHeader or writeHead after the headers have already been sent. It is related to, but not the same as, other late-write mistakes: assigning res.statusCode after the response ended is silently ignored, and a second write or end with data emits ERR_STREAM_WRITE_AFTER_END. Typical causes: responding in both the success path and a catch block, forgetting to return after sending an error so the next lines send a second response, a callback and a Promise both responding, or an exception thrown after res.end that is caught by an error handler which tries to respond again. Prevent it by having one place that sends the response per request, returning immediately after sending, doing all fallible work before sending, keeping post-response work (logging, metrics) outside the response try/catch, checking res.headersSent in error handlers and destroying the connection if headers already went out, and using a central error handler as frameworks do.',
    },
    {
      id: 'day-07-q5',
      topic: 'http-and-apis',
      question:
        'How do you shut down a Node HTTP server gracefully, and why can server.close() alone leave the process hanging?',
      answer:
        'server.close() stops accepting new connections and invokes its callback when all existing connections end. Since Node 19 it also closes idle keep-alive connections itself (on Node 18.2 to 18.x you must call server.closeIdleConnections(), or idle sockets linger until they time out). It still waits for connections with a request in flight, and a slow or stuck request can keep the process alive indefinitely. A graceful shutdown on SIGTERM should: flip readiness to unhealthy so the load balancer stops sending traffic, call server.close(), let in-flight requests finish within a deadline, then call closeAllConnections() as a last resort, close database pools and other resources, flush logs and exit with the right code. The deadline must be shorter than the orchestrator\'s kill timeout (for example Kubernetes terminationGracePeriodSeconds). Also set keepAliveTimeout above the upstream balancer\'s idle timeout to avoid sporadic 502s and make sure shutdown logic is idempotent so a second signal does not start a second shutdown.',
    },
    {
      id: 'day-07-q6',
      topic: 'http-and-apis',
      question: 'When would you use the native http module instead of Express or Fastify, and what do those frameworks add?',
      answer:
        'The native module is a good fit for very small services (health checks, webhook receivers), for infrastructure code that proxies or streams bytes, for test servers that spin up on port 0, and when you need exact control over the wire behavior or have a strict dependency budget. Frameworks add declarative routing with parameters and method handling, a middleware pipeline for cross-cutting concerns (logging, authentication, CORS, compression, body parsing), parsed request helpers (query, params, body), response helpers (json, status, redirect), central error handling, and an ecosystem for validation, documentation and structure (NestJS adds modules and dependency injection; Fastify adds schema-based serialization and performance). Because frameworks are built directly on node:http, knowing the raw layer helps debug problems such as headers-sent errors, keep-alive issues and unbounded bodies.',
    },
  ],
} satisfies LessonContent;
