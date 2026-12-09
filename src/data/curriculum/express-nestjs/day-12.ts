import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Identify the distinct responsibilities hiding inside a "fat" Express handler (transport, validation, business rules, persistence, response formatting) and explain why mixing them hurts testing, reuse and change.`,
    `Structure an Express service in layers: routes/controllers translate HTTP, services implement business rules and orchestration, repositories hide persistence, and none of the inner layers import req, res or Express.`,
    `Write a service as a class or function over explicit dependencies (a repository interface and a clock), use constructor injection by hand, and keep the composition root in one place.`,
    `Throw domain errors that carry a code instead of HTTP statuses, and map them to HTTP responses in a single adapter using an exhaustive lookup table.`,
    `Use the createApp(deps) pattern to build an Express app from injected services so tests can substitute fakes and start the app on port 0.`,
    `Unit-test business rules with fake repositories and an injected clock, without starting HTTP, and recognize the cases that still require integration tests.`,
    `Explain why multi-step writes need a transaction boundary owned by the service layer (or unit of work), and where this design stops being worth its cost.`,
    `Compare this layering with frontend separation (components, hooks, API clients, state) and with NestJS controllers, providers and modules, which formalize the same ideas.`,
  ],
  sections: [
    {
      id: 'fat-handlers',
      title: `The problem: handlers that do everything`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The first version of almost every Express route looks like this: parse the body, check it, query the database, apply a rule or two, write to the database again, build a JSON response, and handle every error inline. It works, and it is the easiest thing to write. The cost appears later. The business rule ("an employee cannot request more leave days than they have left") exists only inside one HTTP route, so a CSV import, a background job or a second endpoint must copy it, and the copies drift. To test the rule you must start a server or fake req and res objects, and set up a database. A change in transport (adding a GraphQL layer, a queue consumer or a CLI command) means rewriting logic rather than adding an adapter. And because HTTP details (status codes, headers, JSON shapes) are interleaved with decisions, nobody can read the rule without reading the plumbing.`,
        },
        {
          kind: 'code',
          example: {
            title: `A fat handler (anti-pattern, shown as text)`,
            language: 'text',
            code: `app.post('/leave-requests', async (req, res) => {
  const { employeeId, startDate, days } = req.body;                    // 1. transport + trust
  if (!employeeId || !days) return res.status(400).json({ ... });      // 2. validation
  const result = await pool.query('SELECT ... FROM employees ...');    // 3. persistence
  if (!result.rows[0]) return res.status(404).json({ ... });           // 4. HTTP mapping
  if (result.rows[0].balance < days) return res.status(409).json(...); // 5. business rule
  await pool.query('UPDATE employees SET balance = balance - $1 ...'); // 6. persistence again
  const r = await pool.query('INSERT INTO leave_requests ...');        // 7. persistence again
  res.status(201).json(r.rows[0]);                                     // 8. response shape + leak of columns
});`,
            expectedOutput: `This sketch has eight responsibilities in one function. The rule on line 5 cannot be reused outside this route or tested without HTTP and a database, the two writes are not atomic, and the response exposes whatever columns the table has.`,
          },
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: you already separate concerns in React or Vue: components render, hooks or composables hold behavior, an API client talks to the network, a store holds state. Nobody puts fetch calls, validation, business rules and JSX in one component once an app grows. The backend equivalent is the same refactoring: the route is like the component (a thin adapter to the outside world), the service is like the hook or domain module (rules and orchestration, no UI), and the repository is like the API client (the only code that knows how data is stored). The deciding principle is the same too: depend on stable abstractions, and keep framework code at the edge.`,
        },
      ],
    },
    {
      id: 'layers-and-rules',
      title: `Layers, dependency direction and what goes where`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Route or controller layer (HTTP adapter): knows Express. It extracts values from the request, validates and parses them (Day 11), calls exactly one service method, and translates the result or error into a status code and a DTO (Day 10). It contains no business decisions and no SQL.`,
            `Service layer (application and domain logic): knows the business. It enforces rules (balance, state transitions, ownership), coordinates repositories and other services, decides transaction boundaries, throws domain errors, and returns domain objects. It does not import express, req or res, and does not know about status codes.`,
            `Repository layer (persistence): knows the database. It exposes domain-oriented methods (findEmployee, insertRequest) and hides SQL, ORM details and driver errors. Its interface is defined by what the service needs, not by tables.`,
            `Dependency direction: routes depend on services, services depend on repository interfaces, and implementations of those interfaces depend on the database driver. Inner layers never import outer ones. This is the dependency inversion principle in practice: the service owns the interface, and the database adapter conforms to it.`,
            `Cross-cutting pieces such as the clock (new Date), random ids, email senders and loggers are dependencies too. Inject them, so a test can freeze time or capture sent emails.`,
            `Domain errors (DomainError with a code like INSUFFICIENT_BALANCE) are part of the service contract. The HTTP layer maps codes to statuses in one table; a queue worker would map the same codes to retry or dead-letter decisions.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `How much structure do you need? Layering has a cost: more files, more indirection, more names. A 200-line internal tool does not benefit from repository interfaces. Apply the layering when at least one of these is true: the logic has real rules beyond CRUD, more than one entry point calls it (HTTP plus jobs plus CLI), the team needs fast tests of the rules, or the persistence technology might change or be faked. The HR system in Module 5 qualifies on all four. Start with the service boundary (the most valuable seam), and add repository interfaces where tests or multiple implementations need them. Avoid "pass-through" services that only call the repository, and avoid generic base classes with CRUD methods for everything, which tend to hide differences between resources.`,
        },
      ],
    },
    {
      id: 'service-with-injected-deps',
      title: `A domain service with injected dependencies`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The service below manages leave requests. It depends on two things passed through the constructor: a LeaveRepository interface and a clock function. Neither is imported as a concrete module inside the class, which is what makes the service testable with an in-memory repository and a fixed date. The interface lives next to the service because the service defines what it needs. The in-memory implementation returns copies of stored records rather than the stored objects, mimicking a real database where mutating a returned row does not change the stored data until you save it; forgetting that difference is a classic source of tests that pass with fakes and fail against Postgres.`,
        },
        {
          kind: 'code',
          example: {
            title: `leave-service.ts (library) + leave-service-demo.ts (entry)`,
            language: 'typescript',
            code: `/* ========== leave-service.ts (exports only; importing this file prints nothing) ========== */
export type DomainErrorCode =
  | 'EMPLOYEE_NOT_FOUND'
  | 'REQUEST_NOT_FOUND'
  | 'INVALID_DATES'
  | 'INSUFFICIENT_BALANCE'
  | 'INVALID_STATE';

export class DomainError extends Error {
  code: DomainErrorCode;
  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}

export interface Employee {
  id: number;
  name: string;
  leaveBalanceDays: number;
}
export interface LeaveRequest {
  id: number;
  employeeId: number;
  startDate: string;
  days: number;
  status: 'pending' | 'cancelled';
}

export interface LeaveRepository {
  findEmployee(id: number): Promise<Employee | undefined>;
  saveEmployee(employee: Employee): Promise<void>;
  insertRequest(data: Omit<LeaveRequest, 'id'>): Promise<LeaveRequest>;
  findRequest(id: number): Promise<LeaveRequest | undefined>;
  saveRequest(request: LeaveRequest): Promise<void>;
}

export class InMemoryLeaveRepository implements LeaveRepository {
  private employees = new Map<number, Employee>();
  private requests = new Map<number, LeaveRequest>();
  private nextRequestId = 1;

  constructor(seed: Employee[]) {
    for (const employee of seed) this.employees.set(employee.id, { ...employee });
  }
  async findEmployee(id: number) {
    const found = this.employees.get(id);
    return found ? { ...found } : undefined; // copy, like a database row
  }
  async saveEmployee(employee: Employee) {
    this.employees.set(employee.id, { ...employee });
  }
  async insertRequest(data: Omit<LeaveRequest, 'id'>) {
    const request: LeaveRequest = { id: this.nextRequestId++, ...data };
    this.requests.set(request.id, { ...request });
    return request;
  }
  async findRequest(id: number) {
    const found = this.requests.get(id);
    return found ? { ...found } : undefined;
  }
  async saveRequest(request: LeaveRequest) {
    this.requests.set(request.id, { ...request });
  }
}

export class LeaveService {
  private repo: LeaveRepository;
  private now: () => Date;

  constructor(deps: { repo: LeaveRepository; now: () => Date }) {
    this.repo = deps.repo;
    this.now = deps.now;
  }

  async requestLeave(input: { employeeId: number; startDate: string; days: number }): Promise<LeaveRequest> {
    const employee = await this.repo.findEmployee(input.employeeId);
    if (!employee) throw new DomainError('EMPLOYEE_NOT_FOUND', 'Employee ' + input.employeeId + ' does not exist');

    const today = this.now().toISOString().slice(0, 10);
    if (input.startDate < today) throw new DomainError('INVALID_DATES', 'startDate must not be in the past');

    if (employee.leaveBalanceDays < input.days) {
      throw new DomainError('INSUFFICIENT_BALANCE', 'Requested ' + input.days + ' days but only ' + employee.leaveBalanceDays + ' remain');
    }

    employee.leaveBalanceDays -= input.days;
    await this.repo.saveEmployee(employee); // NOTE: two writes; see the transaction exercise
    return this.repo.insertRequest({ employeeId: employee.id, startDate: input.startDate, days: input.days, status: 'pending' });
  }

  async cancel(requestId: number): Promise<LeaveRequest> {
    const request = await this.repo.findRequest(requestId);
    if (!request) throw new DomainError('REQUEST_NOT_FOUND', 'Leave request ' + requestId + ' does not exist');
    if (request.status !== 'pending') throw new DomainError('INVALID_STATE', 'Only pending requests can be cancelled');

    const employee = await this.repo.findEmployee(request.employeeId);
    if (!employee) throw new DomainError('EMPLOYEE_NOT_FOUND', 'Employee ' + request.employeeId + ' does not exist');
    employee.leaveBalanceDays += request.days;
    await this.repo.saveEmployee(employee);
    request.status = 'cancelled';
    await this.repo.saveRequest(request);
    return request;
  }
}

/* ========== leave-service-demo.ts (run this file; importing leave-service.ts prints nothing) ========== */
import { DomainError, InMemoryLeaveRepository, LeaveService } from './leave-service.js';

const repo = new InMemoryLeaveRepository([{ id: 1, name: 'Ada Lovelace', leaveBalanceDays: 10 }]);
const service = new LeaveService({ repo, now: () => new Date('2026-03-01T10:00:00Z') });

async function attempt(label: string, work: () => Promise<unknown>): Promise<void> {
  try {
    const value = (await work()) as { id?: number; status?: string };
    console.log(label + ': ' + (value.id !== undefined ? '#' + value.id + ' ' : '') + value.status);
  } catch (error) {
    console.log(label + ': ' + (error instanceof DomainError ? error.code + ': ' + error.message : 'unexpected'));
  }
}

await attempt('request 4 days', () => service.requestLeave({ employeeId: 1, startDate: '2026-03-10', days: 4 }));
console.log('balance now: ' + (await repo.findEmployee(1))?.leaveBalanceDays);
await attempt('request 8 days', () => service.requestLeave({ employeeId: 1, startDate: '2026-03-12', days: 8 }));
await attempt('past start', () => service.requestLeave({ employeeId: 1, startDate: '2026-02-01', days: 1 }));
await attempt('unknown employee', () => service.requestLeave({ employeeId: 9, startDate: '2026-03-12', days: 1 }));
await attempt('cancel #1', () => service.cancel(1));
console.log('balance now: ' + (await repo.findEmployee(1))?.leaveBalanceDays);
await attempt('cancel again', () => service.cancel(1));`,
            expectedOutput: `request 4 days: #1 pending
balance now: 6
request 8 days: INSUFFICIENT_BALANCE: Requested 8 days but only 6 remain
past start: INVALID_DATES: startDate must not be in the past
unknown employee: EMPLOYEE_NOT_FOUND: Employee 9 does not exist
cancel #1: #1 cancelled
balance now: 10
cancel again: INVALID_STATE: Only pending requests can be cancelled`,
          },
        },
        {
          kind: 'list',
          items: [
            `leave-service.ts exports types, the repository and LeaveService only. Importing it produces no stdout. leave-service-demo.ts (and leave-service.test.ts) are the explicit entry points that exercise the rules. That is the practical test of whether the layering is real: if you can call the business logic from a script, you can also call it from a route, a job and a test.`,
            `Domain errors carry a stable code and a human message, and no HTTP semantics. "Insufficient balance" is a business fact; whether it becomes 409, 422 or a retry is the adapter's decision.`,
            `The clock is a constructor dependency. A test passes () => new Date("2026-03-01T10:00:00Z") and the rule about past dates becomes deterministic. Any hidden call to new Date() or Math.random() inside a service makes tests flaky.`,
            `Parameter properties and TypeScript enums are avoided in these examples (explicit fields, string unions) so the files also run under Node type stripping; NestJS code on Day 13 onwards uses decorators and needs a compile step.`,
            `The service reads, decides and writes in several steps with awaits in between. Two concurrent requests could both read the same balance and both succeed. Correctness under concurrency needs a transaction and a locking or constraint strategy (Day 23); the service boundary is where that transaction starts.`,
          ],
        },
      ],
    },
    {
      id: 'http-adapter',
      title: `The thin HTTP adapter and createApp(deps)`,
      blocks: [
        {
          kind: 'paragraph',
          text: `With the service in place, the Express layer shrinks to translation. The createApp function takes already-built dependencies and returns a configured Express app; it does not read the environment, open connections, or call listen. That makes it reusable: server.ts builds real dependencies and listens; a test builds fakes and starts the app on port 0. The error handler holds the single mapping from domain error code to HTTP status. Declaring that table with the satisfies Record<DomainErrorCode, number> operator makes the compiler fail the build if someone adds a new error code without deciding its status, an exhaustiveness check that prevents forgotten cases.`,
        },
        {
          kind: 'code',
          example: {
            title: `leave-app.ts (library) + leave-app-demo.ts (entry)`,
            language: 'typescript',
            code: `/* ========== leave-app.ts (createApp only; importing this file starts no server) ========== */
import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { DomainError, LeaveService } from './leave-service.js';
import type { DomainErrorCode } from './leave-service.js';

const PROBLEM = 'application/problem+json';
const BASE = 'https://api.example.com/problems/';

const statusByCode = {
  EMPLOYEE_NOT_FOUND: 404,
  REQUEST_NOT_FOUND: 404,
  INVALID_DATES: 422,
  INSUFFICIENT_BALANCE: 409,
  INVALID_STATE: 409,
} satisfies Record<DomainErrorCode, number>;

const createBody = z.object({
  employeeId: z.number().int().positive(),
  startDate: z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/, 'startDate must be YYYY-MM-DD'),
  days: z.number().int().min(1, 'days must be at least 1').max(30, 'days must be at most 30'),
});

function sendProblem(
  res: express.Response,
  status: number,
  code: string,
  message: string,
  errors?: readonly string[],
): void {
  res.status(status).type(PROBLEM).json({
    type: BASE + code.toLowerCase().replace(/_/g, '-'),
    title: code,
    status,
    detail: message,
    code,
    ...(errors ? { errors } : {}),
  });
}

export function createApp(deps: { leave: LeaveService }) {
  const app = express();
  app.use(express.json({ limit: '1kb' }));

  app.post('/leave-requests', async (req, res, next) => {
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) {
      sendProblem(
        res,
        422,
        'VALIDATION_FAILED',
        'Request body failed validation',
        parsed.error.issues.map((issue) => issue.path.join('.') + ': ' + issue.message),
      );
      return;
    }
    try {
      const created = await deps.leave.requestLeave(parsed.data);
      res.status(201).location('/leave-requests/' + created.id).json(created);
    } catch (error) {
      next(error);
    }
  });

  app.post('/leave-requests/:id/cancellation', async (req, res, next) => {
    try {
      res.json(await deps.leave.cancel(Number(req.params.id)));
    } catch (error) {
      next(error);
    }
  });

  app.use((_req, res) => {
    sendProblem(res, 404, 'NOT_FOUND', 'No route matched this request');
  });

  const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof DomainError) {
      sendProblem(res, statusByCode[err.code], err.code, err.message);
      return;
    }
    const type = (err as { type?: string }).type;
    if (type === 'entity.parse.failed') {
      sendProblem(res, 400, 'MALFORMED_JSON', 'The request body is not valid JSON');
      return;
    }
    if (type === 'entity.too.large') {
      sendProblem(res, 413, 'BODY_TOO_LARGE', 'The request body exceeds the allowed size');
      return;
    }
    console.error(err);
    sendProblem(res, 500, 'INTERNAL', 'Internal Server Error');
  };
  app.use(errorHandler);
  return app;
}

/* ========== leave-app-demo.ts (composition root + HTTP probe; run this file) ========== */
import type { AddressInfo } from 'node:net';
import { InMemoryLeaveRepository, LeaveService } from './leave-service.js';
import { createApp } from './leave-app.js';

const repo = new InMemoryLeaveRepository([{ id: 1, name: 'Ada Lovelace', leaveBalanceDays: 10 }]);
const leave = new LeaveService({ repo, now: () => new Date('2026-03-01T10:00:00Z') });
const server = createApp({ leave }).listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  async function post(path: string, body?: string | unknown, contentType = 'application/json'): Promise<void> {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: body === undefined ? {} : { 'Content-Type': contentType },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const location = response.headers.get('location');
    const media = response.headers.get('content-type') ?? '';
    console.log(
      'POST ' + path + ' -> ' + response.status +
      (location ? ' Location=' + location : '') +
      ' [' + media.split(';')[0] + '] ' + (await response.text()),
    );
  }
  await post('/leave-requests', { employeeId: 1, startDate: '2026-03-10', days: 4 });
  await post('/leave-requests', { employeeId: 1, startDate: '2026-03-12', days: 8 });
  await post('/leave-requests', { employeeId: 1, startDate: '2026-03-12', days: 0 });
  await post('/leave-requests', { employeeId: 9, startDate: '2026-03-12', days: 1 });
  await post('/leave-requests', '{bad');
  await post('/leave-requests', '{"employeeId":1,"startDate":"2026-03-12","days":1,"pad":"' + 'x'.repeat(2048) + '"}');
  await post('/leave-requests/1/cancellation');
  await post('/leave-requests/1/cancellation');
  await post('/leave-requests/42/cancellation');
  await post('/missing');
  server.close();
});`,
            expectedOutput: `POST /leave-requests -> 201 Location=/leave-requests/1 [application/json] {"id":1,"employeeId":1,"startDate":"2026-03-10","days":4,"status":"pending"}
POST /leave-requests -> 409 [application/problem+json] {"type":"https://api.example.com/problems/insufficient-balance","title":"INSUFFICIENT_BALANCE","status":409,"detail":"Requested 8 days but only 6 remain","code":"INSUFFICIENT_BALANCE"}
POST /leave-requests -> 422 [application/problem+json] {"type":"https://api.example.com/problems/validation-failed","title":"VALIDATION_FAILED","status":422,"detail":"Request body failed validation","code":"VALIDATION_FAILED","errors":["days: days must be at least 1"]}
POST /leave-requests -> 404 [application/problem+json] {"type":"https://api.example.com/problems/employee-not-found","title":"EMPLOYEE_NOT_FOUND","status":404,"detail":"Employee 9 does not exist","code":"EMPLOYEE_NOT_FOUND"}
POST /leave-requests -> 400 [application/problem+json] {"type":"https://api.example.com/problems/malformed-json","title":"MALFORMED_JSON","status":400,"detail":"The request body is not valid JSON","code":"MALFORMED_JSON"}
POST /leave-requests -> 413 [application/problem+json] {"type":"https://api.example.com/problems/body-too-large","title":"BODY_TOO_LARGE","status":413,"detail":"The request body exceeds the allowed size","code":"BODY_TOO_LARGE"}
POST /leave-requests/1/cancellation -> 200 [application/json] {"id":1,"employeeId":1,"startDate":"2026-03-10","days":4,"status":"cancelled"}
POST /leave-requests/1/cancellation -> 409 [application/problem+json] {"type":"https://api.example.com/problems/invalid-state","title":"INVALID_STATE","status":409,"detail":"Only pending requests can be cancelled","code":"INVALID_STATE"}
POST /leave-requests/42/cancellation -> 404 [application/problem+json] {"type":"https://api.example.com/problems/request-not-found","title":"REQUEST_NOT_FOUND","status":404,"detail":"Leave request 42 does not exist","code":"REQUEST_NOT_FOUND"}
POST /missing -> 404 [application/problem+json] {"type":"https://api.example.com/problems/not-found","title":"NOT_FOUND","status":404,"detail":"No route matched this request","code":"NOT_FOUND"}`,
          },
        },
        {
          kind: 'list',
          items: [
            `Each handler is two to four lines: parse, call, respond. Anything that looks like an if-statement about the business belongs in the service.`,
            `One adapter owns every failure shape: Zod validation, DomainError codes, body-parser failures (malformed JSON → 400, entity.too.large → 413), unknown routes and unexpected exceptions all leave as application/problem+json. A client never has to parse HTML from this app.`,
            `leave-app.ts exports createApp only. The listen loop and probe requests live in leave-app-demo.ts, so importing the library (from tests or another module) starts no server and prints nothing.`,
            `Return domain data through the adapter's mapper, not raw. Here the domain objects happen to match the public contract, but as soon as they diverge (database columns, internal flags), add the DTO mapping from Day 10 in the route layer.`,
            `The composition root (leave-app-demo.ts / server.ts) is the only place that chooses concrete implementations: a Postgres repository in production, the in-memory one in tests, a fixed clock or the real one. NestJS automates that with a container (Day 14).`,
            `A service that accepts req or res, or throws an HTTP error with a status code, has leaked the adapter into the core. If a unit test of a service needs an Express mock, the layering is broken.`,
          ],
        },
      ],
    },
    {
      id: 'testing-and-boundaries',
      title: `Testing the seams, transactions and where layering ends`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The payoff arrives in tests. The business rules run in milliseconds with a fake repository and a fixed clock, so you can cover every branch (including the awkward ones such as cancelling twice) without a server or database. A test can also assert what did not happen, for example that a rejected request wrote nothing, by wrapping the fake repository with a counter. The HTTP layer then needs only a few integration tests (Day 17) to prove that routes call the right service methods, parse input, and map errors, and the repository implementation gets its own tests against a real database (Day 22). This is the test pyramid by construction: many fast service tests, fewer adapter tests, a handful of end-to-end tests.`,
        },
        {
          kind: 'code',
          example: {
            title: `Unit tests for the service with fakes and a spy (leave-service.test.ts)`,
            language: 'typescript',
            code: `import assert from 'node:assert/strict';
import { DomainError, InMemoryLeaveRepository, LeaveService } from './leave-service.js';

async function test(name: string, body: () => Promise<void>): Promise<void> {
  try {
    await body();
    console.log('PASS ' + name);
  } catch (error) {
    console.log('FAIL ' + name + ': ' + (error as Error).message);
    process.exitCode = 1; // finish the remaining cases, but fail the test command
  }
}

function setup(now: string, balance: number) {
  const repo = new InMemoryLeaveRepository([{ id: 1, name: 'Ada', leaveBalanceDays: balance }]);
  const writes = { count: 0 };
  const originalSave = repo.saveEmployee.bind(repo);
  repo.saveEmployee = async (employee) => {
    writes.count += 1; // spy: count persistence writes
    return originalSave(employee);
  };
  const service = new LeaveService({ repo, now: () => new Date(now) });
  return { repo, service, writes };
}

await test('rejects insufficient balance without writing', async () => {
  const { service, writes } = setup('2026-03-01T10:00:00Z', 2);
  await assert.rejects(
    service.requestLeave({ employeeId: 1, startDate: '2026-03-10', days: 3 }),
    (error: unknown) => error instanceof DomainError && error.code === 'INSUFFICIENT_BALANCE',
  );
  assert.equal(writes.count, 0);
});

await test('cancel restores the balance', async () => {
  const { repo, service } = setup('2026-03-01T10:00:00Z', 5);
  const request = await service.requestLeave({ employeeId: 1, startDate: '2026-03-10', days: 3 });
  assert.equal((await repo.findEmployee(1))?.leaveBalanceDays, 2);
  await service.cancel(request.id);
  assert.equal((await repo.findEmployee(1))?.leaveBalanceDays, 5);
});

await test('the injected clock decides what counts as the past', async () => {
  const early = setup('2026-03-01T10:00:00Z', 5);
  await early.service.requestLeave({ employeeId: 1, startDate: '2026-03-05', days: 1 }); // allowed
  const late = setup('2026-03-20T10:00:00Z', 5);
  await assert.rejects(
    late.service.requestLeave({ employeeId: 1, startDate: '2026-03-05', days: 1 }),
    (error: unknown) => error instanceof DomainError && error.code === 'INVALID_DATES',
  );
});`,
            expectedOutput: `PASS rejects insufficient balance without writing
PASS cancel restores the balance
PASS the injected clock decides what counts as the past`,
          },
        },
        {
          kind: 'list',
          items: [
            `Transactions: requestLeave debits the balance and inserts the request as two separate writes. If the process crashes or the insert fails between them, the employee loses days without a request. A transaction makes both writes succeed or fail together. Because the service decides what "one business operation" is, the service layer owns the boundary: it calls repo.transaction(async (tx) => { ... }) (or a unit-of-work object), and the repository implementation maps that to BEGIN and COMMIT on one connection (Day 23). Exercise 4 demonstrates the idea with an in-memory store.`,
            `Fakes versus mocks: prefer a hand-written in-memory fake that behaves like the real dependency over a mocking library that scripts return values. Fakes survive refactoring because they test behavior, not call sequences. Keep a contract test that runs against both the fake and the real repository, so the fake cannot drift.`,
            `Do not over-abstract: one implementation of an interface with no test double and no foreseeable second implementation is ceremony. Introduce the seam when you feel the pain (slow tests, duplicated rules, a second entry point), not before.`,
            `Domain objects versus DTOs: services return domain types; the adapter maps them to public DTOs. The inbound side is similar: parsed request objects become service input types, so a change to the JSON contract does not ripple into the rules.`,
            `NestJS makes this the default architecture: controllers are the HTTP adapter, providers are services and repositories, modules group them and the framework builds the dependency graph that you wire by hand in the composition root today. The next three lessons show what that automation buys and what it costs.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-12-ex1',
      prompt: `You inherit a handler that validates the body, queries the database, checks that a department has capacity, inserts an employee, sends a welcome email and formats the response. List the responsibilities, and propose which layer owns each. What interfaces would you extract to make the capacity rule unit-testable?`,
      solution: {
        explanation: `Body validation and response formatting belong to the route layer (HTTP adapter), including mapping domain errors to statuses. The capacity rule ("a department may not exceed its headcount") is a business rule and belongs in an EmployeeService method, for example hire(input). Reading the department's headcount and inserting the employee are persistence concerns behind an EmployeeRepository (findDepartment, countEmployees, insertEmployee) whose interface the service defines. Sending the welcome email is a side effect that should go behind a small Notifier (or an outbox, Day 30) interface so the service can trigger it without knowing SMTP. The service also owns the transaction boundary around count-and-insert, because two concurrent hires could otherwise both pass the capacity check. To unit-test the capacity rule you need only the repository interface and, if the rule depends on time or randomness, a clock. A fake repository returning a department at capacity makes the test a handful of lines, and a fake notifier lets you assert that no email was sent for a rejected hire.`,
      },
    },
    {
      id: 'day-12-ex2',
      prompt: `Model the leave request lifecycle as a pure function. Allowed transitions: pending to approved, rejected or cancelled; approved to cancelled; rejected and cancelled are terminal. Implement nextStatus(current, action) that throws a DomainError-like error for illegal transitions, and print a few results.`,
      solution: {
        explanation: `A state machine written as data (a transition table) is easy to read, review and test, and it centralizes rules that otherwise scatter across if statements in several handlers. The function is pure: no I/O, no clock, no repository, so a table-driven test covers every pair. The service calls it inside a transaction after loading the request, persists the result and records an audit entry (Day 43). The HTTP layer maps the thrown error to 409 Conflict, because the request is valid but conflicts with the current state of the resource. The same table can generate the "allowed actions" list that a frontend uses to enable or disable buttons, so the UI and the server agree on one definition.`,
        example: {
          title: `Leave status transitions as a table`,
          language: 'typescript',
          code: `type Status = 'pending' | 'approved' | 'rejected' | 'cancelled';
type Action = 'approve' | 'reject' | 'cancel';

const transitions: Record<Status, Partial<Record<Action, Status>>> = {
  pending: { approve: 'approved', reject: 'rejected', cancel: 'cancelled' },
  approved: { cancel: 'cancelled' },
  rejected: {},
  cancelled: {},
};

function nextStatus(current: Status, action: Action): Status {
  const next = transitions[current][action];
  if (!next) throw new Error('Cannot ' + action + ' a ' + current + ' request');
  return next;
}

const attempts: Array<[Status, Action]> = [
  ['pending', 'approve'],
  ['approved', 'cancel'],
  ['approved', 'reject'],
  ['cancelled', 'approve'],
];
for (const [status, action] of attempts) {
  try {
    console.log(status + ' + ' + action + ' -> ' + nextStatus(status, action));
  } catch (error) {
    console.log(status + ' + ' + action + ' -> ' + (error as Error).message);
  }
}`,
          expectedOutput: `pending + approve -> approved
approved + cancel -> cancelled
approved + reject -> Cannot reject a approved request
cancelled + approve -> Cannot approve a cancelled request`,
        },
      },
    },
    {
      id: 'day-12-ex3',
      prompt: `Make the domain-error-to-HTTP mapping exhaustive at compile time. Write the table so adding a new DomainErrorCode without a status produces a TypeScript error, and write a helper that resolves a status and prints all the mappings.`,
      solution: {
        explanation: `Declare the codes as a string-literal union and the table with satisfies Record<Code, number>. Record over a union requires one property per member, so a missing key is a compile error at the table definition; satisfies (unlike a type annotation) keeps the literal types of the values. A second defense is an assertNever helper used in a switch default: if a new union member is not handled, the argument no longer has type never and the code does not compile. Prefer the table when the mapping is data, and the switch when handling involves behavior. Exhaustiveness checks turn "I forgot to update the error handler" from a production 500 into a failed build, which is the cheapest place to find the bug.`,
        example: {
          title: `Exhaustive mapping with satisfies Record`,
          language: 'typescript',
          code: `type DomainErrorCode = 'EMPLOYEE_NOT_FOUND' | 'INVALID_DATES' | 'INSUFFICIENT_BALANCE' | 'INVALID_STATE';

const statusByCode = {
  EMPLOYEE_NOT_FOUND: 404,
  INVALID_DATES: 422,
  INSUFFICIENT_BALANCE: 409,
  INVALID_STATE: 409,
} satisfies Record<DomainErrorCode, number>;

function statusFor(code: DomainErrorCode): number {
  return statusByCode[code];
}

for (const code of Object.keys(statusByCode) as DomainErrorCode[]) {
  console.log(code + ' -> ' + statusFor(code));
}
// Remove one line from statusByCode and tsc reports: Property 'INVALID_STATE' is missing in type ...`,
          expectedOutput: `EMPLOYEE_NOT_FOUND -> 404
INVALID_DATES -> 422
INSUFFICIENT_BALANCE -> 409
INVALID_STATE -> 409`,
        },
      },
    },
    {
      id: 'day-12-ex4',
      prompt: `requestLeave debits the balance and then inserts the request. Demonstrate with a small in-memory store what happens if the insert fails after the debit, and add a transaction helper that restores state on failure so both writes are atomic.`,
      solution: {
        explanation: `Without a transaction the failure leaves a half-applied operation: the balance has been reduced, but no request exists, so the employee loses days permanently. A transaction groups the writes: on error, everything since BEGIN is rolled back. The in-memory version snapshots state and restores it in a catch block; a real database does this with BEGIN, COMMIT and ROLLBACK on a single connection, and also isolates concurrent transactions from each other (Day 23), which a snapshot cannot do. The key design point is who decides the boundary: the service, because it knows which writes form one business operation. The repository exposes a transaction method (or a unit-of-work), and repository calls inside the callback share the same connection. Do not wrap each repository call in its own transaction; that would restore the atomicity problem.`,
        example: {
          title: `Half-applied writes versus a transaction`,
          language: 'typescript',
          code: `class Store {
  balance = 10;
  requests: number[] = [];

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    const snapshot = { balance: this.balance, requests: [...this.requests] };
    try {
      return await work();
    } catch (error) {
      this.balance = snapshot.balance; // ROLLBACK
      this.requests = snapshot.requests;
      throw error;
    }
  }
}

async function bookLeave(store: Store, days: number): Promise<void> {
  store.balance -= days; // write 1
  throw new Error('insert failed'); // write 2 never happens
}

const plain = new Store();
await bookLeave(plain, 4).catch(() => undefined);
console.log('without transaction: balance=' + plain.balance + ' requests=' + plain.requests.length);

const safe = new Store();
await safe.transaction(() => bookLeave(safe, 4)).catch(() => undefined);
console.log('with transaction: balance=' + safe.balance + ' requests=' + safe.requests.length);`,
          expectedOutput: `without transaction: balance=6 requests=0
with transaction: balance=10 requests=0`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Passing req and res (or Express-specific types) into services, or throwing HTTP-flavored errors with status codes from the service layer.`,
      correction: `Services take plain inputs and return plain results; they throw domain errors with codes. The HTTP adapter owns statuses and response shapes.`,
    },
    {
      mistake: `Creating dependencies inside the service (new Pool(), new Date(), imported singletons), which makes rules untestable without a database or real time.`,
      correction: `Inject repositories, clocks, id generators and notifiers through the constructor, and build the real ones in a single composition root.`,
    },
    {
      mistake: `Pass-through layers: a service that only forwards to the repository, plus generic CRUD base classes that hide differences between resources.`,
      correction: `Add a layer only when it holds real behavior or a seam you need. Write services around business operations (requestLeave, approveLeave), not tables.`,
    },
    {
      mistake: `Calling app.listen at import time, reading process.env inside route modules, or exporting a ready-made singleton app, so tests cannot build isolated instances.`,
      correction: `Export createApp(deps), keep configuration in the composition root, and start the listener only in server.ts (or on port 0 in tests).`,
    },
    {
      mistake: `Spreading a multi-step operation across several repository calls without a transaction, trusting that "it usually works".`,
      correction: `Let the service define the unit of work and run the writes in one transaction (Day 23). Test the failure path by making the second write throw.`,
    },
    {
      mistake: `Mocking everything with call-sequence assertions so that tests break on every refactor but still miss real persistence bugs.`,
      correction: `Use in-memory fakes that behave like the real repository for service tests, and run repository tests against a real database. Reserve mocks for outbound side effects such as email.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-12-q1',
      topic: 'express-and-nest',
      question: `How would you structure a larger Express application, and why separate routes, services and repositories?`,
      answer: `Organize by feature and keep three kinds of code distinct. Routes (controllers) are the HTTP adapter: they extract and validate input, call one service method, and translate results and errors into status codes and DTOs. Services hold business rules and orchestration (state transitions, balance checks, transactions) and know nothing about req, res or status codes; they throw domain errors with codes. Repositories hide persistence behind domain-oriented methods so SQL or the ORM stays in one layer. Dependencies point inward: routes depend on services, services on repository interfaces, implementations on the database driver. The separation enables reuse (a job or CLI calls the same service), fast unit tests of rules with fake repositories and a fixed clock, replaceable infrastructure, and clearer code review. A composition root builds the real objects and passes them to createApp(deps). The layering should be proportionate: for a tiny CRUD service a single file may be fine, and unnecessary pass-through layers are a cost.`,
    },
    {
      id: 'day-12-q2',
      topic: 'express-and-nest',
      question: `What is dependency injection, and how do you do it without a framework in Node?`,
      answer: `Dependency injection means a component receives its collaborators from the outside instead of creating or importing concrete ones itself, so implementations can be swapped (a fake repository in tests, a Postgres one in production). Without a framework you use constructor injection or factory functions: class LeaveService takes { repo, now } in its constructor, createApp(deps) takes the services it needs, and a composition root (usually server.ts) constructs the whole graph once: pool, repositories, services, app. Interfaces describe what a dependency must do, and TypeScript checks conformance structurally. Time, randomness and I/O are dependencies too, so inject a clock and an id generator. The cost is writing the wiring by hand, which grows with the application; DI containers such as NestJS or tsyringe automate construction and lifetime management but add decorators, metadata and indirection, so the value depends on application size and team conventions.`,
    },
    {
      id: 'day-12-q3',
      topic: 'express-and-nest',
      question: `Where should validation, authorization and business rules live in a layered API?`,
      answer: `Input shape validation (types, formats, ranges, normalization) belongs at the edge in the route or middleware layer, using a schema, so inner layers receive typed, trusted values. Authentication (who is the caller) is also an edge concern, performed in middleware or guards that attach an identity. Authorization has two parts: coarse checks (role required for this route) fit in middleware or guards, while checks that depend on data (is this manager the approver for this employee, does this resource belong to the caller) belong in the service, because they require loading the entity and apply no matter which entry point calls the service. Business rules and invariants (enough balance, legal state transitions) live in services or domain functions, and database constraints back them up for uniqueness and referential integrity. Anything enforced only in the HTTP layer is bypassed by the next entry point, which is why rules should live where all callers pass through.`,
    },
    {
      id: 'day-12-q4',
      topic: 'express-and-nest',
      question: `How do you test an Express API built in layers?`,
      answer: `Test each layer at the cheapest level that proves it. Services get fast unit tests with in-memory fake repositories and an injected clock, covering every rule branch and asserting side effects such as writes that must not happen. Repository implementations get integration tests against a real database (often a disposable container) to verify SQL, constraints and mapping, ideally sharing a contract test suite with the fake. The HTTP layer gets a smaller set of integration tests that start createApp(fakes) on port 0 (or use supertest) and assert status codes, headers, the error contract, validation behavior and that auth middleware is wired in front of protected routes. A few end-to-end tests exercise the whole stack with the real database. Avoid mocking the framework itself; because the app is built from injected dependencies you can replace the edges instead.`,
    },
    {
      id: 'day-12-q5',
      topic: 'production',
      question: `Where should a database transaction begin and end in a layered application, and what goes wrong if it is placed in the repository per call?`,
      answer: `The transaction boundary should match a business operation, so the service layer (or a unit-of-work abstraction used by it) defines it: for example requestLeave debits a balance and inserts a request in one transaction. The service calls something like repo.transaction(async (tx) => { ... }), and the repository implementation obtains one connection from the pool, issues BEGIN, passes a transaction-bound repository to the callback, and COMMITs or ROLLBACKs on error, releasing the connection in finally. If each repository method opens its own transaction (or runs on a different pooled connection), a multi-step operation is no longer atomic: a failure between steps leaves partial state, and concurrent requests can interleave between reads and writes. Related concerns: keep transactions short (no network calls inside), choose an isolation level or locking strategy for races (Day 23), and make retries safe by using idempotency keys (Day 31).`,
    },
  ],
} satisfies LessonContent;
