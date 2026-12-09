import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain why every value that crosses the network boundary is untrusted, why TypeScript types alone do not validate runtime data, and where validation belongs in the request pipeline.`,
    `Validate request bodies, query strings and path parameters with explicit checks and with a schema library (Zod), including coercion of query strings, trimming, normalization and stripping of unknown fields.`,
    `Distinguish syntactic validation (shape and types) from semantic validation (cross-field and business rules) and uniqueness checks that must be enforced by the database.`,
    `Build a reusable validation middleware that stores parsed, typed data without mutating read-only request properties in Express 5.`,
    `Design an error taxonomy (AppError subclasses) and one central error-handling middleware that returns a consistent problem+json contract, maps framework and database errors, and hides internals for unexpected failures.`,
    `Return field-level errors that a frontend form library can map back to inputs, and keep request ids in every error for support.`,
    `Separate operational errors (expected, recoverable) from programmer errors (bugs) and decide what to log, what to return and when to let the process restart.`,
  ],
  sections: [
    {
      id: 'trust-boundary',
      title: `The trust boundary: why the server must validate`,
      blocks: [
        {
          kind: 'paragraph',
          text: `In frontend code you validate forms to help users: the goal is a good experience, and the browser is a cooperative environment. On the server the goal is different. Anyone can send any bytes to your endpoint with curl, a script or a modified client, so nothing about the request can be trusted: not the JSON structure, not the types, not the lengths, not the headers, not the ids in the path, and certainly not a client-side validation having run. Validation at the edge is the mechanism that converts untrusted input into values your code can rely on. It is also a security control: unvalidated input leads to injection (Day 22 covers SQL parameters), mass assignment (a client sets role: "admin" in a body that you spread into an update), resource exhaustion (a 50 MB string, a limit of 10 billion) and crashes from unexpected types (calling .trim() on a number).`,
        },
        {
          kind: 'paragraph',
          text: `TypeScript does not help at runtime. The compiler erases types, and req.body is typed any or unknown at the boundary. Writing (req.body as CreateEmployee) is a lie to the compiler, not a check. The robust approach is "parse, do not validate": a parsing function takes unknown input and returns either a precisely typed value or a list of problems. After that point the type is true, and the rest of the program never has to re-check. Schema libraries (Zod, Valibot, ArkType, class-validator in NestJS on Day 15) provide this with the schema as the single source for both the runtime check and the static type (z.infer).`,
        },
        {
          kind: 'list',
          items: [
            `What to validate: body (shape, types, ranges, lengths, enums, formats), query string (pagination, filters, sorts, all strings that need coercion and bounds), path parameters (ids), and sometimes headers (Content-Type, Idempotency-Key, Authorization format).`,
            `What to do with unknown fields: reject them (strict) or strip them (default in Zod). Either way never spread a request body into a database update or object, which is how mass-assignment vulnerabilities happen.`,
            `Normalize while parsing: trim whitespace, lower-case emails, coerce "20" to 20 for query values, convert date strings to a canonical form. The normalized value is what you store and compare.`,
            `Bound everything: maximum string lengths, array sizes, nesting depth (the JSON parser enforces the total byte limit, Day 9), numeric ranges and page sizes.`,
            `Fail early and completely: collect all field errors in one response so the client can show them together, instead of revealing one problem per round trip.`,
            `Validation is not authorization. A syntactically valid id might refer to a resource the caller must not touch; that check is separate (Day 16).`,
            `Syntactic checks cannot guarantee uniqueness or existence. "Email not taken" or "department exists" are race-prone if checked in code and must be enforced by database constraints (Day 19), translating their violations into 409 or 422.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: you may use React Hook Form with a Zod resolver, or Vee-Validate with Yup. The same schema libraries run on the server, and in a TypeScript monorepo you can share a schema between client and server so both enforce the same rules. The difference in intent remains: client validation is a convenience that the user may bypass, server validation is the contract that is always enforced. Even with a shared schema, never skip the server check.`,
        },
      ],
    },
    {
      id: 'handwritten-validation',
      title: `Validation by hand: understanding what a schema library does`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Before reaching for a library, write one parser manually. The function below returns a discriminated union (a Result), never throws for bad input, accumulates every issue, normalizes accepted values and rejects unknown fields. Notice how much code a handful of rules need: every field repeats the same pattern of type check, range check, message and normalization. That repetition is what schema libraries remove, and understanding the manual version explains their behavior (why order of issues follows field order, why unknown keys are handled explicitly, and why results are new objects rather than the input).`,
        },
        {
          kind: 'code',
          example: {
            title: `A hand-written parser returning a typed Result (parse-employee.ts)`,
            language: 'typescript',
            code: `interface Issue {
  path: string;
  message: string;
}
type Result<T> = { ok: true; value: T } | { ok: false; issues: Issue[] };

interface CreateEmployeeInput {
  name: string;
  email: string;
  age?: number;
}

function parseCreateEmployee(input: unknown): Result<CreateEmployeeInput> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, issues: [{ path: '', message: 'body must be a JSON object' }] };
  }
  const record = input as Record<string, unknown>;
  const issues: Issue[] = [];

  const name = typeof record.name === 'string' ? record.name.trim() : '';
  if (!name) issues.push({ path: 'name', message: 'name is required' });
  else if (name.length > 80) issues.push({ path: 'name', message: 'name must be at most 80 characters' });

  const email = typeof record.email === 'string' ? record.email.trim().toLowerCase() : '';
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) issues.push({ path: 'email', message: 'email must be a valid address' });

  let age: number | undefined;
  if (record.age !== undefined) {
    if (typeof record.age !== 'number' || !Number.isInteger(record.age) || record.age < 18 || record.age > 100) {
      issues.push({ path: 'age', message: 'age must be an integer between 18 and 100' });
    } else {
      age = record.age;
    }
  }

  for (const key of Object.keys(record)) {
    if (!['name', 'email', 'age'].includes(key)) issues.push({ path: key, message: 'unknown field' });
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, value: { name, email, ...(age !== undefined ? { age } : {}) } };
}

const cases: Array<[string, unknown]> = [
  ['case 1', { name: ' Ada ', email: 'ADA@Example.com', age: 36 }],
  ['case 2', { name: '', email: 'nope', age: 12, role: 'admin' }],
  ['case 3', 'just a string'],
  ['case 4', { name: 'Ada', email: 'a@b.co', age: '36' }],
];

for (const [label, input] of cases) {
  const result = parseCreateEmployee(input);
  if (result.ok) {
    console.log(label + ': ok ' + JSON.stringify(result.value));
  } else {
    console.log(label + ': invalid (' + result.issues.length + ' issues)');
    for (const issue of result.issues) console.log('  ' + (issue.path || '(body)') + ': ' + issue.message);
  }
}`,
            expectedOutput: `case 1: ok {"name":"Ada","email":"ada@example.com","age":36}
case 2: invalid (4 issues)
  name: name is required
  email: email must be a valid address
  age: age must be an integer between 18 and 100
  role: unknown field
case 3: invalid (1 issues)
  (body): body must be a JSON object
case 4: invalid (1 issues)
  age: age must be an integer between 18 and 100`,
          },
        },
        {
          kind: 'list',
          items: [
            `The email regular expression is deliberately simple. Fully validating an email address by regex is a known rabbit hole; check for a plausible shape, then verify ownership by sending a confirmation message (the only real validation).`,
            `Case 4 shows why the typeof check matters: the JSON value "36" is a string, and "36" < 18 is false in JavaScript because of coercion, so a loose range check alone would have accepted it. Always check the type before the range.`,
            `Returning a Result instead of throwing keeps validation failures in the normal control flow, with no stack trace built for each bad request. The caller decides how to translate issues into an HTTP response.`,
            `Runtime parsing is also a good moment to enforce invariants that types cannot express, such as "name is non-empty and at most 80 characters", sometimes called a branded or refined type.`,
          ],
        },
      ],
    },
    {
      id: 'schema-validation-middleware',
      title: `Schema validation middleware with Zod in Express`,
      blocks: [
        {
          kind: 'paragraph',
          text: `With a schema library the rules become declarative. The example uses Zod: z.object defines the shape, z.string().trim().min(1) chains rules with custom messages, .optional() marks absent values acceptable, z.coerce.number() converts a query-string value into a number before checking it, and .default(20) supplies a value when it is absent. safeParse returns { success, data } or { success: false, error } with an issues array whose entries carry a path (an array of keys) and message. By default Zod strips unknown keys from the parsed output, which neutralizes mass assignment as long as handlers use the parsed value rather than req.body.`,
        },
        {
          kind: 'paragraph',
          text: `The middleware factory validate(source, schema) is the bridge to Express. It parses req[source], and on failure forwards a ValidationError to the central error handler with next(err), so the handler can stay a single place for the response format. On success it stores the parsed value on res.locals.validated. In Express 5, req.query is a read-only getter, so do not write the parsed value back to req.query (the assignment throws); and keep req.body for the raw value. Typing the result: read it as z.infer<typeof schema> in the handler, a local cast that is safe because the middleware guaranteed it. Install with npm install zod; the example uses features common to Zod 3 and 4.`,
        },
        {
          kind: 'code',
          example: {
            title: `A reusable validate() middleware with Zod (validate.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';
import type { ZodType } from 'zod';
import type { AddressInfo } from 'node:net';

type Source = 'body' | 'query' | 'params';

class ValidationError extends Error {
  issues: Array<{ field: string; message: string }>;
  constructor(issues: Array<{ field: string; message: string }>) {
    super('Validation failed');
    this.issues = issues;
  }
}

function validate<T>(source: Source, schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      next(
        new ValidationError(
          result.error.issues.map((issue) => ({
            field: [source, ...issue.path.map(String)].join('.'),
            message: issue.message,
          })),
        ),
      );
      return;
    }
    res.locals.validated = { ...res.locals.validated, [source]: result.data };
    next();
  };
}

const createEmployee = z.object({
  name: z.string().trim().min(1, 'name is required').max(80, 'name must be at most 80 characters'),
  email: z.string().trim().toLowerCase().email('email must be a valid address'),
  age: z.number().int('age must be an integer').min(18, 'age must be at least 18').optional(),
});

const listQuery = z.object({
  limit: z.coerce.number().int().min(1, 'limit must be at least 1').max(100, 'limit must be at most 100').default(20),
});

const employees: Array<{ id: number; name: string; email: string }> = [];
const PROBLEM = 'application/problem+json';

const app = express();
app.use(express.json({ limit: '1kb' }));

app.post('/employees', validate('body', createEmployee), (_req, res) => {
  const input = res.locals.validated.body as z.infer<typeof createEmployee>;
  const employee = { id: employees.length + 1, name: input.name, email: input.email }; // role etc. never reach this object
  employees.push(employee);
  res.status(201).json(employee);
});

app.get('/employees', validate('query', listQuery), (_req, res) => {
  const { limit } = res.locals.validated.query as z.infer<typeof listQuery>;
  res.json({ limit, type: typeof limit, count: employees.length });
});

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof ValidationError) {
    res.status(422).type(PROBLEM).json({
      type: 'https://api.example.com/problems/validation-failed',
      title: 'Validation failed',
      status: 422,
      errors: err.issues,
    });
    return;
  }
  const type = (err as { type?: string }).type;
  if (type === 'entity.parse.failed') {
    res.status(400).type(PROBLEM).json({
      type: 'https://api.example.com/problems/malformed-json',
      title: 'Malformed JSON body',
      status: 400,
      detail: 'The request body is not valid JSON',
    });
    return;
  }
  if (type === 'entity.too.large') {
    res.status(413).type(PROBLEM).json({
      type: 'https://api.example.com/problems/body-too-large',
      title: 'Content too large',
      status: 413,
      detail: 'The request body exceeds the allowed size',
    });
    return;
  }
  res.status(500).type(PROBLEM).json({
    type: 'https://api.example.com/problems/internal-error',
    title: 'Internal Server Error',
    status: 500,
  });
};
app.use(errorHandler);

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  async function call(method: string, path: string, body?: string | unknown): Promise<void> {
    const response = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const media = (response.headers.get('content-type') ?? '').split(';')[0];
    console.log(method + ' ' + path + ' -> ' + response.status + ' [' + media + '] ' + (await response.text()));
  }
  await call('POST', '/employees', { name: ' Ada ', email: 'ADA@Example.com' });
  await call('POST', '/employees', { name: 'Grace', email: 'grace@example.com', role: 'admin' });
  await call('POST', '/employees', { name: '', email: 'nope', age: 12 });
  await call('POST', '/employees', '{bad');
  await call('POST', '/employees', '{"name":"Huge","email":"huge@example.com","pad":"' + 'x'.repeat(2048) + '"}');
  await call('GET', '/employees');
  await call('GET', '/employees?limit=5');
  await call('GET', '/employees?limit=500');
  server.close();
});`,
            expectedOutput: `POST /employees -> 201 [application/json] {"id":1,"name":"Ada","email":"ada@example.com"}
POST /employees -> 201 [application/json] {"id":2,"name":"Grace","email":"grace@example.com"}
POST /employees -> 422 [application/problem+json] {"type":"https://api.example.com/problems/validation-failed","title":"Validation failed","status":422,"errors":[{"field":"body.name","message":"name is required"},{"field":"body.email","message":"email must be a valid address"},{"field":"body.age","message":"age must be at least 18"}]}
POST /employees -> 400 [application/problem+json] {"type":"https://api.example.com/problems/malformed-json","title":"Malformed JSON body","status":400,"detail":"The request body is not valid JSON"}
POST /employees -> 413 [application/problem+json] {"type":"https://api.example.com/problems/body-too-large","title":"Content too large","status":413,"detail":"The request body exceeds the allowed size"}
GET /employees -> 200 [application/json] {"limit":20,"type":"number","count":2}
GET /employees?limit=5 -> 200 [application/json] {"limit":5,"type":"number","count":2}
GET /employees?limit=500 -> 422 [application/problem+json] {"type":"https://api.example.com/problems/validation-failed","title":"Validation failed","status":422,"errors":[{"field":"query.limit","message":"limit must be at most 100"}]}`,
          },
        },
        {
          kind: 'list',
          items: [
            `Second call: the client sent role: "admin"; the schema does not mention it, so Zod removes it and the handler never sees it. Use .strict() on the schema if you prefer rejecting unknown keys with an error, which helps API consumers notice typos in optional field names.`,
            `Field names are prefixed with the source ("body.name", "query.limit") so a client can tell a bad query parameter from a bad body field. Frontends usually strip the prefix and map the remainder to form inputs (Exercise 3).`,
            `The trimmed, lower-cased email is what gets stored. Normalizing in the schema means uniqueness checks and lookups all compare the same canonical form.`,
            `Typing: the cast res.locals.validated.body as z.infer<...> is the one acceptable cast, because the middleware just proved it. Frameworks such as NestJS (ValidationPipe, Day 15) and libraries such as ts-rest or tRPC remove even that cast by tying schema and handler types together.`,
            `Performance: schemas should be created once at module load (as above), not inside the handler. Parsing small bodies is cheap; the dominant cost in practice is accepting huge bodies, which the body-parser limit prevents.`,
            `Path parameters deserve the same treatment: z.coerce.number().int().positive() accepts "42" and also "1e9" (the positive integer 1000000000). If IDs must be positive decimal digits only, validate the string with /^[1-9][0-9]*$/ before converting it, then check Number.isSafeInteger and your application's upper bound.`,
          ],
        },
      ],
    },
    {
      id: 'error-taxonomy',
      title: `Error taxonomy and one central error handler`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Errors come from many places: your own checks, the body parser, validation, the database driver, an upstream HTTP call, and plain bugs. If each handler formats its own error response, the shapes drift apart, internals leak, and nobody knows where to log. The solution has two parts. First, a small set of error classes that carry the HTTP meaning (AppError with a status, a stable type slug, a title and a safe detail; subclasses such as NotFoundError and ConflictError). Domain and handler code simply throws them. Second, a single error-handling middleware registered last that converts any error into the contract from Day 10, including the foreign errors it recognizes (body-parser type "entity.parse.failed" → 400, "entity.too.large" → 413, PostgreSQL code "23505" for unique violations), and falls back to a generic 500 for everything else while logging the real error with the request id.`,
        },
        {
          kind: 'paragraph',
          text: `The distinction behind this design is operational versus programmer errors. Operational errors are expected runtime conditions: invalid input, a missing record, a conflicting state, an unavailable dependency. They are not bugs; the right response is a deliberate 4xx or 503 and no alarm. Programmer errors are bugs: a TypeError from reading a property of undefined, an assertion failure, a wrong SQL statement. The right response is a generic 500, a loud log and a fix. In the handler this appears as "instanceof AppError means expected; everything else is unexpected". For truly corrupted process state (an uncaught exception outside a request, Day 6) the safest response is to log and exit so the supervisor restarts a clean process.`,
        },
        {
          kind: 'code',
          example: {
            title: `AppError hierarchy and a central handler (errors.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { AddressInfo } from 'node:net';

const BASE = 'https://api.example.com/problems/';

class AppError extends Error {
  status: number;
  slug: string;
  title: string;
  constructor(status: number, slug: string, title: string, detail?: string) {
    super(detail ?? title);
    this.status = status;
    this.slug = slug;
    this.title = title;
  }
}
class NotFoundError extends AppError {
  constructor(what: string) {
    super(404, 'not-found', 'Resource not found', what + ' was not found');
  }
}
class ConflictError extends AppError {
  constructor(detail: string) {
    super(409, 'conflict', 'Conflict', detail);
  }
}

const serverLog: string[] = [];
let counter = 0;

const requestId: RequestHandler = (_req, res, next) => {
  res.locals.requestId = 'req-' + ++counter;
  next();
};

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const id = res.locals.requestId as string;
  const code = (err as { code?: string }).code;
  const type = (err as { type?: string }).type;

  let status = 500;
  let slug = 'internal-error';
  let title = 'Internal Server Error';
  let detail: string | undefined;

  if (err instanceof AppError) {
    ({ status, slug, title } = err);
    detail = err.message;
  } else if (type === 'entity.parse.failed') {
    status = 400;
    slug = 'malformed-json';
    title = 'Malformed JSON body';
    detail = 'The request body is not valid JSON';
  } else if (type === 'entity.too.large') {
    status = 413;
    slug = 'body-too-large';
    title = 'Content too large';
    detail = 'The request body exceeds the allowed size';
  } else if (code === '23505') {
    // PostgreSQL unique_violation: translate, but never forward the constraint name or SQL
    status = 409;
    slug = 'conflict';
    title = 'Conflict';
    detail = 'A record with the same unique value already exists';
  } else {
    serverLog.push(id + ' unexpected request error'); // allow-listed fields; messages can contain credentials
  }

  res
    .status(status)
    .type('application/problem+json')
    .json({ type: BASE + slug, title, status, ...(detail ? { detail } : {}), requestId: id });
};

const app = express();
app.use(requestId);

app.get('/missing', () => {
  throw new NotFoundError('Employee 7');
});
app.get('/conflict', () => {
  throw new ConflictError('Employee with this email already exists');
});
app.get('/db', () => {
  throw Object.assign(new Error('duplicate key value violates unique constraint "employees_email_key"'), { code: '23505' });
});
app.get('/crash', () => {
  throw new Error('boom: cannot connect to postgres://user:secret@db.internal');
});
app.get('/async', async () => {
  await Promise.reject(new Error('async failure'));
});
app.post('/parse', express.json({ limit: '8b' }), (_req, res) => {
  res.json({ ok: true });
});
app.use((req) => {
  throw new NotFoundError('Route ' + req.method + ' ' + req.path);
});
app.use(errorHandler);

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const calls: Array<[string, string, RequestInit]> = [
    ['GET', '/missing', {}],
    ['GET', '/conflict', {}],
    ['GET', '/db', {}],
    ['GET', '/crash', {}],
    ['GET', '/async', {}],
    ['POST', '/parse', { headers: { 'Content-Type': 'application/json' }, body: '{bad' }],
    ['POST', '/parse', { headers: { 'Content-Type': 'application/json' }, body: '{"x":"12345"}' }],
    ['GET', '/nope', {}],
  ];
  for (const [method, path, init] of calls) {
    const response = await fetch(base + path, { method, ...init });
    const media = (response.headers.get('content-type') ?? '').split(';')[0];
    console.log(method + ' ' + path + ' -> ' + response.status + ' [' + media + '] ' + (await response.text()));
  }
  console.log('server log: ' + JSON.stringify(serverLog));
  server.close();
});`,
            expectedOutput: `GET /missing -> 404 [application/problem+json] {"type":"https://api.example.com/problems/not-found","title":"Resource not found","status":404,"detail":"Employee 7 was not found","requestId":"req-1"}
GET /conflict -> 409 [application/problem+json] {"type":"https://api.example.com/problems/conflict","title":"Conflict","status":409,"detail":"Employee with this email already exists","requestId":"req-2"}
GET /db -> 409 [application/problem+json] {"type":"https://api.example.com/problems/conflict","title":"Conflict","status":409,"detail":"A record with the same unique value already exists","requestId":"req-3"}
GET /crash -> 500 [application/problem+json] {"type":"https://api.example.com/problems/internal-error","title":"Internal Server Error","status":500,"requestId":"req-4"}
GET /async -> 500 [application/problem+json] {"type":"https://api.example.com/problems/internal-error","title":"Internal Server Error","status":500,"requestId":"req-5"}
POST /parse -> 400 [application/problem+json] {"type":"https://api.example.com/problems/malformed-json","title":"Malformed JSON body","status":400,"detail":"The request body is not valid JSON","requestId":"req-6"}
POST /parse -> 413 [application/problem+json] {"type":"https://api.example.com/problems/body-too-large","title":"Content too large","status":413,"detail":"The request body exceeds the allowed size","requestId":"req-7"}
GET /nope -> 404 [application/problem+json] {"type":"https://api.example.com/problems/not-found","title":"Resource not found","status":404,"detail":"Route GET /nope was not found","requestId":"req-8"}
server log: ["req-4 unexpected request error","req-5 unexpected request error"]`,
          },
        },
        {
          kind: 'list',
          items: [
            `The connection string and password appear in neither output. The log records a safe event and request id; a production logger can include redacted diagnostic details, but should never store raw credentials, even in an internal log.`,
            `The route-not-found case is treated as an error too (thrown from a catch-all middleware), so every failure leaves through the same door and has the same shape and request id.`,
            `Subclasses carry meaning, not behavior. Resist creating dozens of classes; a handful (validation, not found, conflict, unauthorized, forbidden) covers most services. Day 12 shows services throwing domain errors that know nothing about HTTP, with the HTTP layer translating them.`,
            `Keep the log decision in one place too: log 5xx at error level with the stack trace and the request id; log expected 4xx at info or not at all, so noise does not drown real incidents. Metrics counters per status class (Day 28) alert you to rate changes.`,
            `Logging the stack trace needs care. Stack traces in logs are fine and essential; in responses they are an information leak. Express sends stack traces in its default error page unless NODE_ENV is production, another reason to install your own handler.`,
            `Outside the request pipeline, treat an uncaught exception as fatal. If needed, use uncaughtExceptionMonitor for a synchronous, redacted diagnostic; leave the default nonzero exit intact so the supervisor can restart. Reserve asynchronous draining for a normal shutdown signal such as SIGTERM (Day 33).`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-11-ex1',
      prompt: `Write a Zod schema for creating a leave request with startDate and endDate (YYYY-MM-DD strings) and an optional reason of at most 200 characters. Dates must be real calendar dates, and endDate must not be before startDate. Report each failure with a useful message and path.`,
      solution: {
        explanation: `Validate each field first (format, then calendar reality), and add a cross-field rule on the object. A regular expression checks the shape; a refinement then confirms the date exists, because "2026-02-30" has the right shape but is not a day (the check parses it as UTC and compares the round-tripped ISO string). Because ISO date strings sort lexicographically, comparing two valid YYYY-MM-DD strings with >= is a correct date comparison without time-zone surprises, which is another reason to keep calendar dates as plain strings rather than instants (Day 10). The cross-field refinement attaches its issue to the endDate path so a form can highlight the right input. Semantic rules that depend on stored data (enough balance, overlapping requests) are not schema concerns; they run in the service layer (Day 12) and report 409 or 422.`,
        example: {
          title: `Date format, calendar and cross-field rules`,
          language: 'typescript',
          code: `import { z } from 'zod';

const isRealDate = (value: string): boolean => {
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
};

const dateString = (name: string) =>
  z
    .string()
    .regex(/^\\d{4}-\\d{2}-\\d{2}$/, name + ' must be YYYY-MM-DD')
    .refine(isRealDate, name + ' must be a real calendar date');

const createLeaveRequest = z
  .object({
    startDate: dateString('startDate'),
    endDate: dateString('endDate'),
    reason: z.string().max(200, 'reason must be at most 200 characters').optional(),
  })
  .refine((value) => value.endDate >= value.startDate, {
    message: 'endDate must not be before startDate',
    path: ['endDate'],
  });

const inputs: Array<[string, unknown]> = [
  ['valid', { startDate: '2026-03-02', endDate: '2026-03-04', reason: 'Conference' }],
  ['reversed', { startDate: '2026-03-04', endDate: '2026-03-02' }],
  ['impossible date', { startDate: '2026-02-30', endDate: '2026-03-01' }],
];

for (const [label, input] of inputs) {
  const result = createLeaveRequest.safeParse(input);
  if (result.success) {
    console.log(label + ': ok');
  } else {
    for (const issue of result.error.issues) console.log(label + ': ' + issue.path.join('.') + ': ' + issue.message);
  }
}`,
          expectedOutput: `valid: ok
reversed: endDate: endDate must not be before startDate
impossible date: startDate: startDate must be a real calendar date`,
        },
      },
    },
    {
      id: 'day-11-ex2',
      prompt: `A teammate writes a validation middleware that finishes with req.query = parsed. It works in Express 4 but crashes with a TypeError in Express 5. Explain why, show the failure, and show the corrected approach that gives handlers typed, coerced query values.`,
      solution: {
        explanation: `In Express 5, req.query is defined as a getter on the request prototype that re-parses the URL query string on access; there is no setter, so assignment in strict mode (and all ES modules are strict) throws a TypeError. The change prevents middleware from silently replacing what later code believes is the parsed query string, and avoids stale values. The fix is not to mutate the request at all: store validated results in a place designed for it. res.locals is the idiomatic per-request bag in Express; a typed property via declaration merging (Day 9) such as req.validated is also fine. Handlers then read the coerced, defaulted, bounded values from there. The same reasoning applies to req.params and req.body: keep the raw request raw, and produce a separate parsed value.`,
        example: {
          title: `Assigning to req.query fails; res.locals works`,
          language: 'typescript',
          code: `import express from 'express';
import type { AddressInfo } from 'node:net';

const app = express();

app.get('/broken', (req, res) => {
  try {
    (req as { query: unknown }).query = { limit: 5 }; // throws in Express 5
    res.json({ assigned: true });
  } catch (error) {
    res.json({ 'assignment threw TypeError': error instanceof TypeError });
  }
});

app.get('/fixed', (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 20), 100);
  res.locals.validated = { query: { limit } };
  res.json({ limit: res.locals.validated.query.limit, type: typeof limit });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  for (const path of ['/broken', '/fixed?limit=5']) {
    const response = await fetch(base + path);
    console.log(path + ' -> ' + (await response.text()));
  }
  server.close();
});`,
          expectedOutput: `/broken -> {"assignment threw TypeError":true}
/fixed?limit=5 -> {"limit":5,"type":"number"}`,
        },
      },
    },
    {
      id: 'day-11-ex3',
      prompt: `The frontend uses a form library that wants a flat object like { name: "name is required", email: "..." } and shows the message under each input. Write the function that converts the API's errors array (fields prefixed by their source, for example body.name) into that object, keeping the first message when a field has several.`,
      solution: {
        explanation: `The contract design pays off here: because each error carries a stable field path, the client needs a tiny, generic adapter instead of per-endpoint parsing. Strip the "body." prefix (query and params errors usually do not map to form fields, so keep their prefix or show them as a banner), keep the first message per field because the first rule violated is the most actionable, and treat anything without a field (for example a conflict) as a form-level error. With React Hook Form you would loop over the result and call setError(field, { message }); with Vue, assign the object to the errors ref. Server messages are for developers and fallback display; user-facing, localized copy should be derived from a stable error code rather than raw English strings, which is another argument for including a machine-readable code per issue.`,
        example: {
          title: `Mapping server errors to form errors`,
          language: 'typescript',
          code: `interface ApiFieldError {
  field: string;
  message: string;
}

function toFormErrors(errors: readonly ApiFieldError[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const { field, message } of errors) {
    const key = field.startsWith('body.') ? field.slice('body.'.length) : field;
    if (!(key in result)) result[key] = message; // keep the first message per field
  }
  return result;
}

const serverErrors: ApiFieldError[] = [
  { field: 'body.name', message: 'name is required' },
  { field: 'body.email', message: 'email must be a valid address' },
  { field: 'body.email', message: 'email must be shorter than 255 characters' },
  { field: 'query.limit', message: 'limit must be at most 100' },
];
console.log(JSON.stringify(toFormErrors(serverErrors)));`,
          expectedOutput: `{"name":"name is required","email":"email must be a valid address","query.limit":"limit must be at most 100"}`,
        },
      },
    },
    {
      id: 'day-11-ex4',
      prompt: `For each situation decide whether it is an operational error or a programmer error and say what to return and what to log: (a) the client sends a 3 MB JSON body when the limit is 100 KB; (b) a handler reads user.profile.name where profile is undefined; (c) the database rejects an insert because of a unique constraint; (d) the database connection pool is exhausted under load; (e) a request fails Zod validation.`,
      solution: {
        explanation: `(a) Operational. Return 413 with a problem body; log at info or not at all (count it in a metric). (b) Programmer error: a bug (a TypeError). Return a generic 500 with the request id, log the full error and stack at error level, and fix the code; adding a defensive check is better than catching and ignoring, because the real bug is the missing profile invariant. (c) Operational: map the constraint violation to 409 (or 422 with the field), return a safe detail and do not leak the constraint name; no error-level log. (d) Operational but severe: return 503 with Retry-After (the service is temporarily unable to serve), log at error or warn level, and alert on the rate since it indicates capacity or a leak in connection handling (Day 22). (e) Operational: 422 with field-level issues, no error log. The test is whether the condition can happen in a correct program because of input or environment; if yes, it is an operational error with a deliberate response, if it means the code is wrong, it is a bug that must be visible to engineers.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Casting req.body as a TypeScript interface and assuming the compiler has validated it.`,
      correction: `Types are erased at runtime. Parse unknown input with a schema (or explicit checks) at the boundary and use the parsed result, so the static type is true.`,
    },
    {
      mistake: `Spreading req.body into an ORM create/update call (mass assignment), letting clients set role, id, isAdmin or salary.`,
      correction: `Validate with an allow-list schema that strips or rejects unknown fields, and build the persisted object from named parsed fields only.`,
    },
    {
      mistake: `Trusting query-string and path values as numbers and booleans: Number(req.query.limit) with no bounds, or "false" being truthy.`,
      correction: `Coerce explicitly, check integer-ness and ranges, set defaults and maximums, and reject invalid values with 400 or 422 instead of silently correcting them.`,
    },
    {
      mistake: `Checking uniqueness or existence in application code (SELECT then INSERT) and treating that as a guarantee.`,
      correction: `Enforce uniqueness and foreign keys with database constraints (Day 19). Keep the pre-check for friendly errors if you like, but map constraint violations to 409/422 as the source of truth.`,
    },
    {
      mistake: `Returning err.message, err.stack or driver errors to clients, or letting each handler format its own error JSON.`,
      correction: `Throw typed errors and handle them centrally. Return stable problem+json bodies, hide unexpected failures behind a generic 500 with a request id, and log the real error on the server.`,
    },
    {
      mistake: `Using Express 4 habits in Express 5, such as assigning to req.query or relying on req.body being {}.`,
      correction: `Store parsed values in res.locals or a typed request property, and treat req.body as possibly undefined until validated.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-11-q1',
      topic: 'http-and-apis',
      question: `Why must an API validate input on the server even if the frontend already validates, and how do you do it in a TypeScript service?`,
      answer: `Client-side validation is a user-experience feature: any caller can bypass it with curl, a script or a modified client. Server-side validation is the actual security and integrity boundary. Without it you risk injection, mass assignment, crashes from unexpected types, data corruption and resource exhaustion from unbounded inputs. In TypeScript, types vanish at runtime, so req.body: CreateEmployee is only a claim. The robust approach is to treat input as unknown and parse it with a schema library (Zod, Valibot, class-validator) or explicit checks that return either a typed value or a list of issues, for the body, the query string and path parameters. Normalize (trim, lower-case, coerce), bound sizes and ranges, strip or reject unknown fields, collect all errors, and use the parsed value rather than req.body afterwards. Business invariants that depend on data, such as uniqueness, must also be enforced by the database, since application-level checks are racy.`,
    },
    {
      id: 'day-11-q2',
      topic: 'http-and-apis',
      question: `Should validation failures return 400 or 422? How do you shape the response?`,
      answer: `Both are used and the key is to choose one convention and document it. 400 Bad Request is the broad "I cannot process this because it is malformed" code and is correct for unparseable JSON, wrong content type or invalid query syntax. 422 Unprocessable Content means the request is syntactically valid and understood but semantically invalid (a negative quantity, an end date before the start date), and many APIs use it for schema and business-rule violations, keeping 400 for malformed syntax. For the body, use a consistent error contract, preferably RFC 9457 problem+json: type, title, status, detail, plus an errors array of { field, message } (and ideally a machine code) so clients can map each issue to a form input, and a requestId. Return all issues at once, never include the rejected secret values, and keep the shape identical for every endpoint so the frontend needs a single error handler.`,
    },
    {
      id: 'day-11-q3',
      topic: 'express-and-nest',
      question: `How would you structure error handling in an Express application?`,
      answer: `Define typed errors with a status or domain code and a safe message. Register a JSON 404 layer after the routes, then a four-parameter error middleware. If res.headersSent, delegate with next(err); otherwise map known errors, including parser and database constraint errors, to your problem contract. Return a generic 500 with a request id for an unexpected error and keep redacted diagnostics server-side. Express 5 forwards thrown errors and rejections from returned handler promises. An uncaught process exception is different: do not resume request handling or attempt asynchronous recovery. Test the HTTP status and body for each expected error class.`,
    },
    {
      id: 'day-11-q4',
      topic: 'production',
      question: `What is the difference between operational errors and programmer errors, and why does it matter for handling?`,
      answer: `Operational errors can happen in correct code because of input or the environment: invalid input, missing records, conflicts, timeouts or an unreachable dependency. Return a deliberate 4xx or 503, and alert on operational impact, not on each bad input. Programmer errors are bugs, such as reading a property of undefined. Inside a request, return a generic 500, log redacted diagnostics and fix the bug. If an exception escapes to the process, state may no longer be consistent. Limit last-resort diagnostics to synchronous work and let the process exit unsuccessfully so the supervisor can restart it; that is not the graceful draining used for SIGTERM.`,
    },
    {
      id: 'day-11-q5',
      topic: 'http-and-apis',
      question: `What is mass assignment and how do you prevent it in an API?`,
      answer: `Mass assignment occurs when server code copies client-supplied fields wholesale into an internal object or database update, for example User.update(id, req.body). An attacker adds fields the form never exposed (role: "admin", isVerified: true, balance, ownerId) and the server obeys. Prevention is an allow-list at the boundary: validate with a schema that names the accepted fields and either strips or rejects the rest (Zod object schemas strip by default; .strict() rejects; class-validator uses whitelist and forbidNonWhitelisted in NestJS), then build the persisted object from specific parsed properties rather than spreading the request. Use different input schemas for different actors (an admin DTO may accept role, a user DTO may not), keep entity-to-DTO mappers on the way out, and back it up with authorization checks (Day 16) and database permissions. Tests should send extra privileged fields and verify they are ignored or rejected.`,
    },
  ],
} satisfies LessonContent;
