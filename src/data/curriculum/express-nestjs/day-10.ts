import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Model an API around resources (nouns, collections and items) and derive URLs, methods and status codes from the model instead of inventing action-style endpoints.`,
    `Choose correctly between GET, POST, PUT, PATCH and DELETE using the properties safe, idempotent and cacheable, and implement merge-patch style partial updates.`,
    `Select precise status codes for success and failure (200, 201, 204, 304, 400, 401, 403, 404, 409, 422, 429) and attach the headers that belong with them (Location, Allow, Retry-After, ETag).`,
    `Separate stored records from public DTOs so secrets and internal fields never leak, and design stable JSON conventions for dates, money, ids and null values.`,
    `Shape list endpoints with pagination metadata, filtering and sorting parameters, and explain offset versus cursor pagination trade-offs.`,
    `Design a consistent error contract using RFC 9457 problem details (application/problem+json) with a stable type, title, status and detail.`,
    `Use ETag and conditional requests (If-None-Match, 304) and describe how API evolution and versioning keep existing clients working.`,
    `Relate the contract to the frontend: typed API clients, data-fetching cache keys, optimistic updates and generated types.`,
  ],
  sections: [
    {
      id: 'resources-not-actions',
      title: `Resources, not actions: designing URLs`,
      blocks: [
        {
          kind: 'paragraph',
          text: `REST (Representational State Transfer) describes an architectural style where the server exposes resources, things with identity such as an employee or a leave request, and clients manipulate representations of them using a small, uniform set of operations (the HTTP methods). Few APIs satisfy every REST constraint (hypermedia, for instance, is rare), but the practical core is widely used: resource-oriented URLs, standard methods and status codes, stateless requests, and cacheable responses. A resource-oriented design makes the API predictable: once you know /employees and /employees/:id, you can guess how /departments and /leave-requests behave, and so can every client library, proxy and cache in between.`,
        },
        {
          kind: 'list',
          items: [
            `Use plural nouns for collections: /employees, /departments, /leave-requests. The item is addressed by id: /employees/42. The method supplies the verb: POST /employees creates, not POST /createEmployee.`,
            `Use lowercase kebab-case in paths, and keep identifiers opaque. Do not expose database auto-increment ids if enumeration is a concern; UUIDs or prefixed ids (emp_01H...) avoid guessable URLs, but authorization (Day 16) is what truly protects a resource.`,
            `Nest only to express ownership and keep depth at two or less: /departments/7/employees lists the employees of department 7. Prefer filtering a top-level collection (/employees?departmentId=7) when the child is also addressable on its own.`,
            `Use query parameters for filtering, sorting, paging and field selection (/employees?status=active&sort=-createdAt&limit=20), never for identity. Identity belongs in the path, representation choices in query or headers.`,
            `Model state transitions as resources or fields rather than verbs when possible: PATCH /leave-requests/9 with { "status": "approved" } or POST /leave-requests/9/approval. A short verb sub-resource is acceptable when the operation is not simple field update (it triggers workflows, notifications and a transaction, Day 42); document it clearly instead of pretending it is CRUD.`,
            `Keep URLs stable. A URL is part of your public contract, and a renamed path breaks every client, bookmark and cached link, so decide names carefully and keep old routes working (or redirect with 301/308) when you must change them.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: you already consume REST contracts when you write fetch calls, React Query keys such as ["employees", id] or Vue composables for resources. The key naming in your cache mirrors the URL structure, and invalidating ["employees"] after a POST mirrors the server-side truth that the collection changed. Designing the server side means you now own the contract those hooks depend on. A stable, consistent contract lets the frontend generate types, write a single typed client and rely on uniform error handling in one interceptor, rather than special-casing every endpoint.`,
        },
      ],
    },
    {
      id: 'methods-and-semantics',
      title: `HTTP method semantics: safe, idempotent, cacheable`,
      blocks: [
        {
          kind: 'list',
          items: [
            `GET: retrieve a representation. Safe (no state change on the server) and idempotent. Responses can be cached. Never use GET for operations with side effects; crawlers, link prefetchers and proxies will happily call them.`,
            `POST: create a subordinate resource in a collection (server chooses the id) or trigger a processing operation. Neither safe nor idempotent: sending it twice usually creates two resources. Respond 201 Created with a Location header for creation.`,
            `PUT: replace the target resource entirely with the supplied representation. Idempotent: repeating it leaves the same final state. Can create when the client chooses the URL (then 201 on create, 200 or 204 on replace). Missing fields mean "set to default or null", which is why PUT is risky for clients that only know part of the resource.`,
            `PATCH: apply a partial update. Not guaranteed idempotent in general (an "increment" patch is not), but a field-merge patch ({ "name": "Ada" }) is. The common JSON convention is JSON Merge Patch (RFC 7396): present fields overwrite, null deletes, absent fields are untouched. JSON Patch (RFC 6902, an array of operations) is more precise and more complex.`,
            `DELETE: remove the resource. Idempotent in effect: after the first call the resource is gone. Whether the second call returns 404 (it is gone) or 204 (the desired state holds) is a documented choice; many APIs use 204 on first success and 404 afterwards.`,
            `HEAD and OPTIONS: HEAD returns GET headers without a body (Express handles it from your GET route); OPTIONS reports capabilities and powers CORS preflight (Day 9).`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Idempotency matters operationally. Networks fail and clients (and gateways) retry. If a request is idempotent, a retry after a timeout cannot do additional harm; if it is not (POST creating a payment), a retry can double-charge. Retry logic, proxies and browsers rely on these semantics, which is why you must not "break the contract" by implementing a state-changing GET or a counter-incrementing PUT. For non-idempotent operations that clients must retry, accept an Idempotency-Key header and store the first result (Day 31).`,
        },
        {
          kind: 'paragraph',
          text: `The JSON merge patch algorithm is only a few lines, and writing it once clarifies what PATCH means (Exercise 2 implements it). The algorithm applies a patch recursively: objects merge, null removes a key, every other value replaces. (Arrays are replaced wholesale, which is precisely what the RFC specifies.) A real service must also validate the patched result against the same schema as a full update (Day 11), because a patch can produce an invalid combination of fields even though each field was individually valid.`,
        },
      ],
    },
    {
      id: 'status-codes',
      title: `Choosing status codes deliberately`,
      blocks: [
        {
          kind: 'list',
          items: [
            `200 OK: successful read or update that returns a body. 201 Created: a new resource was created; include Location and usually the representation. 202 Accepted: the work was queued, not finished (Day 30); return a status URL. 204 No Content: success with no body (DELETE, or a PUT/PATCH where you choose not to echo).`,
            `304 Not Modified: a conditional GET found the client copy still current; the response has no body.`,
            `400 Bad Request: the request cannot be understood (malformed JSON, wrong type in a query parameter). 422 Unprocessable Content: understood and well-formed but violates validation or business rules. Some teams use 400 for both; pick one convention and document it, because clients branch on it.`,
            `401 Unauthorized: authentication missing or invalid (send a WWW-Authenticate header). 403 Forbidden: authenticated but not permitted. 404 Not Found: no such resource, which may also deliberately hide the existence of resources the caller may not know about.`,
            `405 Method Not Allowed with Allow. 406 Not Acceptable and 415 Unsupported Media Type for content negotiation failures (for example a POST that is not application/json). 409 Conflict: the request conflicts with current state (duplicate unique value, version mismatch, overlapping leave dates). 412 Precondition Failed for failed If-Match checks (optimistic concurrency). 413 Content Too Large. 429 Too Many Requests with Retry-After.`,
            `500 Internal Server Error: a bug or unexpected failure. 502 and 504: an upstream dependency failed or timed out. 503 Service Unavailable with Retry-After: overloaded or shutting down. Clients may retry 5xx (carefully), but should not retry most 4xx.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Never return 200 with an error in the body ({ "success": false }). Monitoring, caches, retries, SDKs and browsers all read the status line; hiding failure inside a 200 makes every error invisible to them and forces every client to parse bodies to detect success. Conversely, do not return 404 for a validation problem or 500 for a client mistake, since a rising 5xx rate pages the on-call engineer while a rising 4xx rate often does not.`,
        },
      ],
    },
    {
      id: 'dtos-and-shapes',
      title: `Records versus DTOs, and stable JSON conventions`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The shape you store (a database row or an ORM entity) is not the shape you publish. A stored employee has a password hash, internal flags and a salary the caller may not be allowed to see; its column names follow database style (snake_case); its dates are Date objects; its ids may be BigInt, which JSON.stringify cannot serialize. A Data Transfer Object (DTO) is the explicit, versioned public representation. Mapping through a function such as toDto is a deliberate allow-list: a field reaches the client only because someone wrote it down. Serializing an entity directly is a deny-list approach, and the next column added to the table leaks automatically. This single habit prevents a whole category of security bugs (excessive data exposure).`,
        },
        {
          kind: 'code',
          example: {
            title: `Record to DTO mapping and a typed page envelope (dto.ts)`,
            language: 'typescript',
            code: `interface EmployeeRecord {
  id: number;
  fullName: string;
  email: string;
  salaryCents: number;
  passwordHash: string;
  managerId: number | null;
  createdAt: Date;
}

interface EmployeeDto {
  id: number;
  name: string;
  email: string;
  managerId: number | null;
  createdAt: string; // ISO 8601 in UTC
}

interface Page<T> {
  data: T[];
  meta: { total: number; limit: number; offset: number };
}

function toDto(record: EmployeeRecord): EmployeeDto {
  return {
    id: record.id,
    name: record.fullName,
    email: record.email,
    managerId: record.managerId,
    createdAt: record.createdAt.toISOString(),
  };
}

function paginate<T>(items: readonly T[], limit: number, offset: number): Page<T> {
  return { data: items.slice(offset, offset + limit), meta: { total: items.length, limit, offset } };
}

const records: EmployeeRecord[] = [
  { id: 1, fullName: 'Ada Lovelace', email: 'ada@example.com', salaryCents: 9_500_000, passwordHash: 'scrypt$aaaa', managerId: null, createdAt: new Date('2026-01-15T09:00:00Z') },
  { id: 2, fullName: 'Grace Hopper', email: 'grace@example.com', salaryCents: 9_000_000, passwordHash: 'scrypt$bbbb', managerId: 1, createdAt: new Date('2026-02-01T09:00:00Z') },
  { id: 3, fullName: 'Alan Turing', email: 'alan@example.com', salaryCents: 8_800_000, passwordHash: 'scrypt$cccc', managerId: 1, createdAt: new Date('2026-02-10T09:00:00Z') },
];

const page = paginate(records.map(toDto), 2, 0);
console.log(JSON.stringify(page));
console.log('fields: ' + Object.keys(page.data[0]).join(','));
console.log('naive serialization leaks passwordHash: ' + JSON.stringify(records[0]).includes('passwordHash'));
console.log('DTO leaks passwordHash: ' + JSON.stringify(page).includes('passwordHash'));`,
            expectedOutput: `{"data":[{"id":1,"name":"Ada Lovelace","email":"ada@example.com","managerId":null,"createdAt":"2026-01-15T09:00:00.000Z"},{"id":2,"name":"Grace Hopper","email":"grace@example.com","managerId":1,"createdAt":"2026-02-01T09:00:00.000Z"}],"meta":{"total":3,"limit":2,"offset":0}}
fields: id,name,email,managerId,createdAt
naive serialization leaks passwordHash: true
DTO leaks passwordHash: false`,
          },
        },
        {
          kind: 'list',
          items: [
            `Pick one naming convention for JSON (camelCase is the JavaScript norm) and use it everywhere. Rename database columns inside the mapper, not in clients.`,
            `Dates and times: ISO 8601 strings in UTC with a Z or offset ("2026-01-15T09:00:00.000Z"). Date-only values (a leave start day) are plain "2026-03-02" strings with no time zone, because a calendar date is not an instant. Never send local-time strings without an offset.`,
            `Money: integer minor units (cents) plus a currency code, not floating-point numbers, since 0.1 + 0.2 is not 0.3 (Day 1). Large identifiers beyond 2^53 (BigInt, 64-bit ids) must travel as strings, since JSON numbers become IEEE 754 doubles in JavaScript clients.`,
            `null versus omitted: pick a rule. A common one is "all documented fields are always present; unknown values are null", so clients can rely on the shape. TypeScript clients benefit because the type is exactly { managerId: number | null } instead of optional keys that behave differently.`,
            `Envelope or bare array? A top-level array cannot carry metadata and is awkward to evolve; a { data, meta } envelope leaves room for pagination, warnings and links. Choose one convention for all collections and document it; single resources are usually returned bare.`,
            `Enumerations are lowercase strings ("pending", "approved"), not numeric codes. Adding a new value later is a compatible change only if clients treat unknown values defensively, so tell them in the docs.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: this mirrors the "API model versus view model" split in a React or Vue application. You would not render the raw backend payload directly in a component; you map it to what the view needs. The server does the same mapping in the opposite direction, from internal model to public contract. In TypeScript monorepos some teams share types between server and client; that is convenient, but it couples release cycles, so many teams publish an OpenAPI document and generate the client types instead.`,
        },
      ],
    },
    {
      id: 'collections-and-errors',
      title: `Collections, errors and a working contract`,
      blocks: [
        {
          kind: 'paragraph',
          text: `List endpoints are where APIs quietly hurt performance. Always bound the result size: define a default limit and a maximum, reject larger values, and return pagination metadata. Offset pagination (limit and offset, or page and pageSize) is easy and allows jumping to a page, but cost grows with the offset and rows inserted between requests shift the pages, producing duplicates or gaps. Cursor (keyset) pagination returns an opaque cursor for "after this item", stays fast on large tables and is stable under inserts; it cannot jump to page 50. Day 25 implements keyset pagination in SQL; today the contract only needs to reserve the structure.`,
        },
        {
          kind: 'paragraph',
          text: `For errors, RFC 9457 (which replaced RFC 7807) defines "problem details": a JSON body with Content-Type application/problem+json and the members type (a URI identifying the kind of problem), title (short human summary, stable for the type), status (the HTTP status, repeated for convenience), detail (this occurrence) and optional extension members (a field-level errors array, a requestId). Clients branch on the stable type string, not on the localized text. The complete API below combines everything so far: DTOs, pagination, 201 with Location, 204, 404, 409, 422 and problem+json errors — including framework failures such as malformed JSON (400) and bodies over the limit (413). Without a final error middleware, Express would answer those with HTML; the contract only holds if every exit path uses the same helper. Study how each decision shows up in the output.`,
        },
        {
          kind: 'code',
          example: {
            title: `A resource API with a consistent contract (employees-api.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { Response } from 'express';
import type { AddressInfo } from 'node:net';

interface Employee {
  id: number;
  name: string;
  email: string;
  salaryCents: number; // internal: never exposed by the DTO
}
interface EmployeeDto {
  id: number;
  name: string;
  email: string;
}

const toDto = (employee: Employee): EmployeeDto => ({ id: employee.id, name: employee.name, email: employee.email });

const db = new Map<number, Employee>();
let nextId = 1;
function insert(name: string, email: string): Employee {
  const employee: Employee = { id: nextId++, name, email, salaryCents: 0 };
  db.set(employee.id, employee);
  return employee;
}
insert('Ada Lovelace', 'ada@example.com');
insert('Grace Hopper', 'grace@example.com');
insert('Alan Turing', 'alan@example.com');

function problem(res: Response, status: number, slug: string, title: string, detail?: string): void {
  res
    .status(status)
    .type('application/problem+json')
    .json({ type: 'https://api.example.com/problems/' + slug, title, status, ...(detail ? { detail } : {}) });
}

function intParam(value: unknown, fallback: number, min: number, max: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\\d+$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= min && parsed <= max ? parsed : null;
}

const app = express();
app.use(express.json({ limit: '1kb' }));

app.get('/employees', (req, res) => {
  const limit = intParam(req.query.limit, 2, 1, 100);
  const offset = intParam(req.query.offset, 0, 0, 1_000_000);
  if (limit === null || offset === null) {
    problem(res, 400, 'invalid-query', 'Invalid query parameter', 'limit must be 1-100 and offset must be 0 or more');
    return;
  }
  const all = [...db.values()].sort((a, b) => a.id - b.id);
  res.json({ data: all.slice(offset, offset + limit).map(toDto), meta: { total: all.length, limit, offset } });
});

app.post('/employees', (req, res) => {
  const body = req.body as { name?: unknown; email?: unknown } | undefined;
  if (typeof body?.name !== 'string' || typeof body?.email !== 'string' || !body.name.trim() || !body.email.trim()) {
    problem(res, 422, 'validation-failed', 'Validation failed', 'name and email must be non-empty strings');
    return;
  }
  const email = body.email.trim().toLowerCase();
  if ([...db.values()].some((existing) => existing.email === email)) {
    problem(res, 409, 'duplicate-email', 'Email already in use', email + ' belongs to another employee');
    return;
  }
  const created = insert(body.name.trim(), email);
  res.status(201).location('/employees/' + created.id).json(toDto(created));
});

app.get('/employees/:id', (req, res) => {
  const employee = db.get(Number(req.params.id));
  if (!employee) {
    problem(res, 404, 'not-found', 'Employee not found', 'No employee with id ' + req.params.id);
    return;
  }
  res.json(toDto(employee));
});

app.patch('/employees/:id', (req, res) => {
  const employee = db.get(Number(req.params.id));
  if (!employee) {
    problem(res, 404, 'not-found', 'Employee not found', 'No employee with id ' + req.params.id);
    return;
  }
  const name = (req.body as { name?: unknown } | undefined)?.name;
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) {
      problem(res, 422, 'validation-failed', 'Validation failed', 'name must be a non-empty string');
      return;
    }
    employee.name = name.trim();
  }
  res.json(toDto(employee));
});

app.delete('/employees/:id', (req, res) => {
  if (!db.delete(Number(req.params.id))) {
    problem(res, 404, 'not-found', 'Employee not found', 'No employee with id ' + req.params.id);
    return;
  }
  res.status(204).end();
});

app.use((_req, res) => {
  problem(res, 404, 'not-found', 'Route not found', 'No route matched this request');
});

// Framework failures (malformed JSON, oversized body) must use the same problem contract, not HTML
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const type = (err as { type?: string }).type;
  if (type === 'entity.parse.failed') {
    problem(res, 400, 'malformed-json', 'Malformed JSON body', 'The request body is not valid JSON');
    return;
  }
  if (type === 'entity.too.large') {
    problem(res, 413, 'body-too-large', 'Content too large', 'The request body exceeds the allowed size');
    return;
  }
  problem(res, 500, 'internal-error', 'Internal Server Error');
});

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  async function call(method: string, path: string, body?: string | unknown): Promise<void> {
    const response = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const location = response.headers.get('location');
    const media = (response.headers.get('content-type') ?? '').split(';')[0];
    const text = await response.text();
    console.log(
      method + ' ' + path + ' -> ' + response.status +
      (location ? ' Location=' + location : '') +
      (media ? ' [' + media + ']' : '') +
      (text ? ' ' + text : ''),
    );
  }
  await call('GET', '/employees');
  await call('GET', '/employees?limit=2&offset=2');
  await call('GET', '/employees?limit=0');
  await call('POST', '/employees', { name: 'Katherine Johnson', email: 'katherine@example.com' });
  await call('POST', '/employees', { name: 'Imposter', email: 'ADA@example.com' });
  await call('POST', '/employees', { name: '' });
  await call('POST', '/employees', '{bad');
  await call('POST', '/employees', '{"name":"Huge","email":"huge@example.com","pad":"' + 'x'.repeat(2048) + '"}');
  await call('GET', '/employees/99');
  await call('PATCH', '/employees/4', { name: 'Katherine G. Johnson' });
  await call('DELETE', '/employees/4');
  await call('DELETE', '/employees/4');
  await call('GET', '/nope');
  server.close();
});`,
            expectedOutput: `GET /employees -> 200 [application/json] {"data":[{"id":1,"name":"Ada Lovelace","email":"ada@example.com"},{"id":2,"name":"Grace Hopper","email":"grace@example.com"}],"meta":{"total":3,"limit":2,"offset":0}}
GET /employees?limit=2&offset=2 -> 200 [application/json] {"data":[{"id":3,"name":"Alan Turing","email":"alan@example.com"}],"meta":{"total":3,"limit":2,"offset":2}}
GET /employees?limit=0 -> 400 [application/problem+json] {"type":"https://api.example.com/problems/invalid-query","title":"Invalid query parameter","status":400,"detail":"limit must be 1-100 and offset must be 0 or more"}
POST /employees -> 201 Location=/employees/4 [application/json] {"id":4,"name":"Katherine Johnson","email":"katherine@example.com"}
POST /employees -> 409 [application/problem+json] {"type":"https://api.example.com/problems/duplicate-email","title":"Email already in use","status":409,"detail":"ada@example.com belongs to another employee"}
POST /employees -> 422 [application/problem+json] {"type":"https://api.example.com/problems/validation-failed","title":"Validation failed","status":422,"detail":"name and email must be non-empty strings"}
POST /employees -> 400 [application/problem+json] {"type":"https://api.example.com/problems/malformed-json","title":"Malformed JSON body","status":400,"detail":"The request body is not valid JSON"}
POST /employees -> 413 [application/problem+json] {"type":"https://api.example.com/problems/body-too-large","title":"Content too large","status":413,"detail":"The request body exceeds the allowed size"}
GET /employees/99 -> 404 [application/problem+json] {"type":"https://api.example.com/problems/not-found","title":"Employee not found","status":404,"detail":"No employee with id 99"}
PATCH /employees/4 -> 200 [application/json] {"id":4,"name":"Katherine G. Johnson","email":"katherine@example.com"}
DELETE /employees/4 -> 204
DELETE /employees/4 -> 404 [application/problem+json] {"type":"https://api.example.com/problems/not-found","title":"Employee not found","status":404,"detail":"No employee with id 4"}
GET /nope -> 404 [application/problem+json] {"type":"https://api.example.com/problems/not-found","title":"Route not found","status":404,"detail":"No route matched this request"}`,
          },
        },
        {
          kind: 'list',
          items: [
            `The toDto allow-list means salaryCents never appears in any response, even though the record holds it.`,
            `The collection returns { data, meta }; the single resource is bare. limit has a default and a maximum, and invalid values are rejected rather than silently clamped, so a client bug is visible.`,
            `The duplicate email returns 409 and carries a stable problem type the client can switch on, while the validation failure returns 422. The email is normalized (trimmed, lower-cased) before comparison. Normalization is part of the contract; document it. Note that the uniqueness check here is a race: two concurrent POSTs could both pass the check, so production code relies on a UNIQUE constraint in the database and maps its violation to 409 (Days 19 and 23).`,
            `Every error response shares one shape produced by one helper, which is the seed of the central error handler you will build on Day 11. The helper also centralizes the Content-Type, which Express would otherwise label application/json.`,
            `Malformed JSON and entity.too.large are mapped in the final error middleware to 400 and 413 problem+json responses. Assert both the status and the Content-Type; never teach a client to JSON.parse arbitrary HTML.`,
            `Express 5 note: when no JSON body was sent, req.body is undefined, so the handlers read it through optional chaining instead of assuming an object.`,
          ],
        },
      ],
    },
    {
      id: 'caching-and-evolution',
      title: `Conditional requests, caching and evolving the contract`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Express computes a weak ETag (a hash of the response body) for res.json and res.send by default. When the client repeats the request with If-None-Match: <etag> and the representation has not changed, Express answers 304 Not Modified with no body, saving bandwidth and parse time while still hitting your handler (the server still does the work to produce the body, so this saves transfer, not computation; use a Cache-Control max-age or a shared cache to avoid the request entirely). Cache-Control: private prevents shared caches from storing user-specific data; no-store prevents any storage for sensitive responses. The example demonstrates the full cycle.`,
        },
        {
          kind: 'code',
          example: {
            title: `ETag and conditional GET (etag.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { AddressInfo } from 'node:net';

const employee = { id: 1, name: 'Ada Lovelace' };

const app = express();
app.use(express.json());

app.get('/employees/1', (_req, res) => {
  res.set('Cache-Control', 'private, max-age=0, must-revalidate');
  res.json(employee); // Express adds a weak ETag automatically
});

app.patch('/employees/1', (req, res) => {
  employee.name = String((req.body as { name?: unknown }).name ?? employee.name);
  res.json(employee);
});

const server = app.listen(0, '127.0.0.1', async () => {
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/employees/1';

  const first = await fetch(url);
  const etag = first.headers.get('etag') ?? '';
  await first.text();
  console.log('first GET -> ' + first.status + ' etag=' + etag.startsWith('W/') + ' cache-control=' + first.headers.get('cache-control'));

  // Node fetch otherwise adds "no-cache" for this manual conditional request,
  // which makes Express treat the response as stale even when the ETag matches.
  const headers = { 'If-None-Match': etag, 'Cache-Control': 'max-age=0' };
  const second = await fetch(url, { headers });
  console.log('revalidate with If-None-Match -> ' + second.status + ' body=' + JSON.stringify(await second.text()));

  await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Ada King' }) });
  const third = await fetch(url, { headers });
  console.log('after update, revalidate -> ' + third.status + ' body=' + (await third.text()));
  server.close();
});`,
            expectedOutput: `first GET -> 200 etag=true cache-control=private, max-age=0, must-revalidate
revalidate with If-None-Match -> 304 body=""
after update, revalidate -> 200 body={"id":1,"name":"Ada King"}`,
          },
        },
        {
          kind: 'list',
          items: [
            `Optimistic concurrency: the weak ETag above is fine for If-None-Match on reads, but cannot satisfy If-Match, which uses strong comparison. For writes, issue a strong ETag and check it atomically during the update; if the precondition fails, return 412. A separate application version field in the body can instead use 409 for a conflict. Think of two browser tabs editing the same record.`,
            `Compatible changes (adding a response field, adding an optional request field, adding an endpoint) are safe if clients ignore unknown fields. Breaking changes (removing or renaming a field, changing a type or meaning, tightening validation, changing status codes) need a new version or a deprecation window. Treat error shapes and status codes as part of the contract too.`,
            `Version at the boundary: /api/v1 in the path is the most visible and easiest to route; headers (Accept: application/vnd.example.v2+json) are cleaner but harder to test in a browser. Support old versions through the same service layer with different mappers (Day 12), not by copying business logic.`,
            `Deprecation signals: a Deprecation or Sunset header, documentation and metrics on which clients still use the old version, so you can remove it based on data.`,
            `Document the contract in an OpenAPI description. Tools can generate typed clients, mock servers, documentation and contract tests (Day 17) from one source. NestJS can derive the OpenAPI document from decorators (Day 13), and in Express libraries such as zod-to-openapi derive it from your validation schemas (Day 11).`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-10-ex1',
      prompt: `Design the REST surface for leave requests in the HR system: employees create requests for a date range, managers approve or reject them, employees can cancel while pending, HR lists everything with filters. Give method, path, success status and failure statuses for each operation.`,
      solution: {
        explanation: `Model leave requests as a top-level collection because HR queries across employees, and nest creation or listing under the employee only as a convenience alias. Creation is POST /leave-requests (201 with Location). Listing is GET /leave-requests with filters (status, employeeId, from, to), bounded pagination and sort. Reading one is GET /leave-requests/:id. Approval changes state with business rules (balance check, audit entry, transaction, Day 42), so a dedicated sub-resource such as POST /leave-requests/:id/decision with { "decision": "approved" } is clearer than a free-form PATCH of status; it returns 200 with the updated request, 409 when the request is not pending anymore, 403 when the caller is not the employee's manager (Day 16), and 422 when the body is invalid. Cancel could be DELETE (soft-delete semantic) or POST /leave-requests/:id/cancellation; choose one, and keep the 409 for non-pending states. The key idea: nouns in the path, state transitions made explicit, conflicts expressed as 409 and permission problems as 403.`,
        example: {
          title: `The contract as a route table`,
          language: 'typescript',
          code: `const routes: Array<[string, string, string]> = [
  ['POST', '/leave-requests', '201 Created (Location) | 422 invalid | 409 overlapping dates | 403 not your request'],
  ['GET', '/leave-requests?status=pending&employeeId=7&limit=20', '200 (paged list) | 400 bad query'],
  ['GET', '/leave-requests/:id', '200 | 404 | 403'],
  ['POST', '/leave-requests/:id/decision', '200 | 409 not pending | 403 not the manager | 422 invalid decision'],
  ['POST', '/leave-requests/:id/cancellation', '200 | 409 not pending | 403 not the owner'],
];
for (const [method, path, outcomes] of routes) {
  console.log(method.padEnd(5) + path + '  =>  ' + outcomes);
}`,
          expectedOutput: `POST /leave-requests  =>  201 Created (Location) | 422 invalid | 409 overlapping dates | 403 not your request
GET  /leave-requests?status=pending&employeeId=7&limit=20  =>  200 (paged list) | 400 bad query
GET  /leave-requests/:id  =>  200 | 404 | 403
POST /leave-requests/:id/decision  =>  200 | 409 not pending | 403 not the manager | 422 invalid decision
POST /leave-requests/:id/cancellation  =>  200 | 409 not pending | 403 not the owner`,
        },
      },
    },
    {
      id: 'day-10-ex2',
      prompt: `Implement mergePatch(target, patch) following JSON Merge Patch (RFC 7396): object members merge recursively, null deletes a key, any other value (including arrays) replaces the target value. Show that patching { a: 1, b: { c: 2, d: 3 } } with { b: { c: null }, e: 5 } gives { a: 1, b: { d: 3 }, e: 5 }, and explain why the patched result must still be validated.`,
      solution: {
        explanation: `The algorithm walks the patch: if the patch value is a plain object, recurse into the target (starting from an empty object when the target is not an object); if it is null, delete the key; otherwise assign the value. Never mutate the stored object in place before validation; build a new object, validate the result with the same schema as a full update, and only then persist, otherwise a rejected patch leaves partial changes. Merge patch cannot express "set this field to null" for nullable fields (null means delete) and replaces arrays wholesale; if you need those, use JSON Patch operations or a dedicated field. Validation of the merged document matters because each field may be valid on its own while the combination is not (start date after end date after patching only one of them).`,
        example: {
          title: `mergePatch`,
          language: 'typescript',
          code: `type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function isObject(value: unknown): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergePatch(target: Json, patch: Json): Json {
  if (!isObject(patch)) return patch; // scalars, arrays and null replace the target
  // JSON member names are data: none should resolve to inherited JS properties.
  const result: { [key: string]: Json } = Object.assign(Object.create(null), isObject(target) ? target : {});
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else result[key] = mergePatch(result[key] ?? null, value);
  }
  return result;
}

const original: Json = { a: 1, b: { c: 2, d: 3 } };
const patched = mergePatch(original, { b: { c: null }, e: 5 });
console.log(JSON.stringify(patched));
console.log('original untouched: ' + JSON.stringify(original));`,
          expectedOutput: `{"a":1,"b":{"d":3},"e":5}
original untouched: {"a":1,"b":{"c":2,"d":3}}`,
        },
      },
    },
    {
      id: 'day-10-ex3',
      prompt: `A teammate returns database rows straight from handlers with res.json(rows). The table has a BigInt id, a Date and a password_hash column. Name three concrete problems this causes and write a mapper that fixes them.`,
      solution: {
        explanation: `First, JSON.stringify throws a TypeError when it meets a BigInt, so the endpoint crashes (or returns 500) for rows with 64-bit ids; ids beyond 2^53 must be sent as strings. Second, Date objects serialize through toJSON, which happens to produce ISO strings, but nested or custom types may not, and implicit conversion hides the contract; convert explicitly and document the format. Third, password_hash (and any other column such as salary or internal flags) is serialized because there is no allow-list: a data exposure vulnerability that gets worse every time a column is added. A mapper that selects and renames fields, converts the id to a string and the date to ISO 8601 solves all three, and it gives one place to change when the contract evolves.`,
        example: {
          title: `Fixing BigInt, Date and leaking columns`,
          language: 'typescript',
          code: `interface Row {
  id: bigint;
  full_name: string;
  password_hash: string;
  created_at: Date;
}
interface Dto {
  id: string;
  name: string;
  createdAt: string;
}

const row: Row = { id: 9007199254740993n, full_name: 'Ada Lovelace', password_hash: 'scrypt$x', created_at: new Date('2026-03-01T12:00:00Z') };

try {
  JSON.stringify(row);
} catch (error) {
  console.log('naive: ' + (error as Error).message);
}

const toDto = (source: Row): Dto => ({
  id: source.id.toString(),
  name: source.full_name,
  createdAt: source.created_at.toISOString(),
});

console.log(JSON.stringify(toDto(row)));`,
          expectedOutput: `naive: Do not know how to serialize a BigInt
{"id":"9007199254740993","name":"Ada Lovelace","createdAt":"2026-03-01T12:00:00.000Z"}`,
        },
      },
    },
    {
      id: 'day-10-ex4',
      prompt: `Pick the status code and any required header for each scenario: (a) POST creates an employee; (b) DELETE succeeds; (c) a client sends a PUT to a read-only collection; (d) the same email is registered twice; (e) JSON body is syntactically broken; (f) a valid JSON body has a negative leave length; (g) a caller is logged in but is not the manager; (h) a client exceeds its rate limit; (i) a request is queued for background processing; (j) the database is down.`,
      solution: {
        explanation: `(a) 201 Created with a Location header pointing at the new resource. (b) 204 No Content, with no body. (c) 405 Method Not Allowed with an Allow header listing supported methods. (d) 409 Conflict (map the unique-constraint violation). (e) 400 Bad Request because the body cannot be parsed. (f) 422 Unprocessable Content (or 400 if your convention merges them), because the JSON is well-formed but violates a rule; include field-level details in the error body. (g) 403 Forbidden; 401 would be wrong because the identity is known. (h) 429 Too Many Requests with Retry-After. (i) 202 Accepted, ideally with a Location pointing at a status resource the client can poll. (j) 503 Service Unavailable (or 500 if it is unexpected), with Retry-After when you can estimate recovery, and no internal detail in the body. Consistency matters more than any particular choice: document the convention and apply it everywhere, because clients, SDKs and monitoring build behavior on it.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Verb-based, inconsistent URLs (/getEmployee, /employees/delete/42, /employee/list) and state-changing GET requests.`,
      correction: `Use plural nouns with the HTTP method as the verb (GET /employees, DELETE /employees/42). Reserve verb-like sub-resources for genuine workflow operations, and never perform side effects in GET.`,
    },
    {
      mistake: `Returning 200 with { "success": false, "error": ... } or 500 for client mistakes, or 404 for every error.`,
      correction: `Return the status that matches the outcome (400/422/401/403/404/409/429 for the client, 5xx only for server faults) and a consistent error body. Monitoring, retries and SDKs depend on the status line.`,
    },
    {
      mistake: `Serializing database entities directly, exposing password hashes, internal ids, salaries or soft-delete flags, and breaking when the schema changes.`,
      correction: `Map records to explicit DTOs with an allow-list of fields, in one place. Treat the DTO as a versioned public contract, separate from table structure.`,
    },
    {
      mistake: `Unbounded list endpoints with no limit, no maximum and no total, or silently clamping bad limits.`,
      correction: `Define default and maximum page sizes, reject invalid values with 400, return pagination metadata, and plan for cursor pagination when data is large or changes frequently.`,
    },
    {
      mistake: `Using floating-point numbers for money, local-time date strings, or numeric ids that exceed 2^53 in JSON.`,
      correction: `Send money as integer minor units with a currency code, timestamps as ISO 8601 UTC, calendar dates as YYYY-MM-DD strings and large ids as strings.`,
    },
    {
      mistake: `Making breaking changes in place (renaming fields, changing types or status codes) because "the frontend is ours".`,
      correction: `Add fields instead of changing them, keep old behavior behind a version or deprecation period, and publish an OpenAPI description so the change is visible and testable.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-10-q1',
      topic: 'http-and-apis',
      question: `What makes an API RESTful in practice, and how do you design resource URLs?`,
      answer: `In practice a RESTful API exposes resources identified by URLs, manipulates them through the standard HTTP methods with uniform semantics, is stateless (each request carries what the server needs, such as an authentication token), uses status codes and headers meaningfully, and supports caching. URLs are plural nouns for collections (/employees) and identifiers for items (/employees/42), with shallow nesting only to express ownership; filtering, sorting and pagination go in the query string. The method carries the verb, so POST /employees creates and DELETE /employees/42 removes. Genuine workflow operations that are not simple CRUD can be modeled as a sub-resource (POST /leave-requests/9/decision) and documented. Full REST also includes hypermedia links (HATEOAS), which most real APIs skip. The benefit of resource-oriented design is predictability: clients, caches, proxies and tooling can reason about the API without custom knowledge of each endpoint.`,
    },
    {
      id: 'day-10-q2',
      topic: 'http-and-apis',
      question: `Explain the difference between PUT, PATCH and POST, and what idempotency means for an API.`,
      answer: `POST creates a subordinate resource in a collection (the server picks the id) or triggers a processing action; it is neither safe nor idempotent, so repeating it can create duplicates. PUT replaces the target resource entirely with the supplied representation; repeating the same PUT yields the same final state, so it is idempotent, and it may create the resource if the client chooses the URL. PATCH applies a partial change; with merge-patch semantics ({ "name": "x" }) it is effectively idempotent, but patches such as "increment by one" are not. Idempotency means that making the same request multiple times has the same effect on server state as making it once. It matters because networks fail and clients, load balancers and SDKs retry on timeouts: idempotent operations can be retried blindly, whereas non-idempotent ones (creating a payment) need an Idempotency-Key header and server-side deduplication.`,
    },
    {
      id: 'day-10-q3',
      topic: 'http-and-apis',
      question: `How should an API report errors? What would you include in the error body?`,
      answer: `Use the HTTP status code to classify the outcome (4xx for the caller, 5xx for the server) and a consistent machine-readable body for every error. A good standard is RFC 9457 problem details with Content-Type application/problem+json and members type (a stable URI identifying the kind of problem), title (short, stable summary), status, detail (specific to this occurrence), and extensions such as an errors array with field names and messages for validation failures and a requestId for support. Clients should switch on the stable type or code, not on message text, so wording can change and be localized. Never include stack traces, SQL or internal hostnames; log the details server-side with the same request id. 5xx responses should be generic. Keep the shape identical across all endpoints (and across the framework-generated errors such as 404 and body-parser failures) so the frontend needs only one error handler.`,
    },
    {
      id: 'day-10-q4',
      topic: 'http-and-apis',
      question: `Compare offset and cursor pagination. When would you choose each?`,
      answer: `Offset pagination (limit and offset or page numbers) is simple, supports jumping to any page and total counts, and suits small admin tables. Its cost grows with the offset because the database still has to skip rows, and when rows are inserted or deleted between requests the window shifts, producing duplicates or missing items. Cursor (keyset) pagination returns an opaque token that encodes the last item's sort key, and the next query asks for rows after that key (WHERE (created_at, id) > (...) ORDER BY created_at, id LIMIT n). It performs consistently on large tables when backed by an index and is stable under concurrent inserts, but it cannot jump to an arbitrary page and needs a deterministic, unique sort order. Choose offset for small, mostly static data with page navigation; choose cursor for feeds, large or fast-changing tables and infinite scroll. In both cases cap the page size and return metadata or a next cursor.`,
    },
    {
      id: 'day-10-q5',
      topic: 'http-and-apis',
      question: `How do ETags and conditional requests work, and how can they support optimistic concurrency?`,
      answer: `An ETag is an opaque validator for a representation. For reads, the client can send a weak or strong ETag in If-None-Match; if it matches, a conditional GET can receive 304 with no body. For writes, If-Match uses strong comparison: Express's default weak ETag for res.json cannot satisfy it. Issue a strong ETag that changes when the representation changes, for example one based on a version, and check that version atomically when updating the database. A stale precondition returns 412 instead of overwriting another user's edit. Alternatively design a version field in the request body and use 409 for an application-level version conflict (Day 23).`,
    },
  ],
} satisfies LessonContent;
