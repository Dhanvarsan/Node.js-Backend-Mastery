import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Describe a test strategy for an API in layers (unit tests of services, integration tests of the HTTP surface, repository tests against a real database, a few end-to-end checks) and say what each layer is responsible for catching.`,
    `Write unit tests with Node's built-in test runner (node:test, node:assert, mock.fn) for a service with injected fakes, including failure paths and "must not happen" assertions.`,
    `Write HTTP integration tests that start the Express app on port 0 with a fresh instance per test, assert status codes, headers, response shape and error contract, and always close the server.`,
    `Test NestJS with Test.createTestingModule, overrideProvider, a shared configureApp(app) function and supertest, so pipes, guards and filters are exercised exactly as in production.`,
    `Define and enforce a response contract (a schema applied to responses) to catch leaked fields, renamed properties and type changes, and know how this relates to OpenAPI and consumer-driven contract tests.`,
    `Make tests deterministic and isolated: inject clocks and id generators, avoid shared module state, give each test its own app and data, and strategies for database tests (transaction rollback, truncation, disposable containers).`,
    `Cover authorization with a role-by-endpoint matrix and deny-path tests, and recognize flaky-test causes (shared state, time, ports, ordering, real network) and their fixes.`,
    `Relate API testing to frontend practice (React Testing Library, MSW, Playwright) and to the CI pipeline you will build on Day 34.`,
  ],
  sections: [
    {
      id: 'strategy',
      title: `What to test, and at which level`,
      blocks: [
        {
          kind: 'paragraph',
          text: `You have written an API in layers. Testing mirrors the layers, because each level catches a different class of bug at a different cost. Unit tests exercise a service with fake repositories: they are fast (milliseconds), precise, and the right place for business rules, state transitions and failure branches. Integration tests send real HTTP requests to the application assembled in memory: they verify routing, parsing, validation, authentication, serialization, status codes, headers and the error contract, the things a client actually depends on. Repository tests run against a real database to verify SQL, constraints, transactions and mapping (Day 22). A few end-to-end tests exercise a deployed or containerized stack with all pieces, catching configuration and wiring mistakes that nothing else will. The proportions matter: many unit tests, fewer integration tests, very few end-to-end tests, the familiar pyramid, because lower levels run faster and fail with clearer messages.`,
        },
        {
          kind: 'list',
          items: [
            `Test behavior through the public interface: for HTTP, that is the request and response, not which internal function was called. Tests that assert on internals break on every refactor yet miss real defects.`,
            `Assert the contract, not just the status: status code, relevant headers (Location, Content-Type, Allow, Retry-After, WWW-Authenticate), the body shape, and the absence of fields that must never appear (passwordHash, internal ids). A test that checks only "201" will pass when the body leaks a secret.`,
            `Test the unhappy paths as thoroughly as the happy ones: validation errors (each field), not found, conflict, unauthenticated, forbidden, malformed JSON, oversized body, wrong method. Most production incidents and security issues live there.`,
            `Authorization deserves a matrix: for every protected endpoint and every role (including anonymous), assert the expected status. A forgotten guard shows up as a failing row. Add object-level cases (another user's resource) separately.`,
            `Test what must not happen: a rejected request wrote nothing to the repository, an unauthorized call sent no email, a failed transaction left the balance unchanged.`,
            `Do not test the framework or libraries. You do not need to prove that Express routes /employees or that Zod rejects a string; test that your routes and schemas do what your contract says.`,
            `Coverage percentages are a smell detector, not a goal. A service with 100% line coverage and no failure-path assertions is weakly tested; a thin controller with 60% may be fine if integration tests cover its behavior.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: this is the same philosophy as React Testing Library ("test the way users use it") applied to a different user: the API client. Your unit tests resemble hook and utility tests; HTTP integration tests resemble rendering a component tree with mocked network (MSW), except here the server is real and the network is in-process; end-to-end tests resemble Playwright or Cypress runs. You already know the failure modes (flaky timing, shared state between tests, over-mocking); they are the same on the server, with the addition of databases and ports.`,
        },
      ],
    },
    {
      id: 'tooling-and-determinism',
      title: `Tooling and making tests deterministic`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Test runner: Node ships node:test (describe, it, before, after, beforeEach, afterEach, mock) and node:assert/strict, so a TypeScript or JavaScript API can be tested with no dependency, run with node --test (recent Node versions run erasable TypeScript directly through built-in type stripping; otherwise run with tsx). Vitest and Jest remain popular for their watch mode, snapshot features and ecosystem; NestJS projects default to Jest (@nestjs/testing works with any runner). The concepts below are runner-independent.`,
            `HTTP assertions: because the app is a function (Day 8), you can start it on port 0 and call it with fetch (as in earlier lessons), or use supertest, which binds an ephemeral port for you, sends the request and offers chainable expectations (request(app).get("/x").expect(200)). Either approach exercises the full middleware stack over a real socket.`,
            `One app per test (or per suite with state reset): build the app from a factory so module-level state cannot leak between tests. Tests that depend on execution order or on data created by earlier tests are the main source of flakiness.`,
            `Control time and randomness by injection (Day 12): a clock function, an id generator, a seeded random source. For code that uses timers directly, node:test offers mock.timers; never rely on real sleeps of "long enough".`,
            `Ports and processes: listen on port 0, read the assigned port from server.address(), and close the server in a finally or afterEach hook (call closeAllConnections to drop keep-alive sockets). Leaked servers keep the test process alive and produce "did not exit" hangs in CI.`,
            `Fixtures and factories: create test data with small builder functions (makeEmployee({ role: "manager" })) that set valid defaults and let each test override only what it cares about, so the test reads as intent rather than a wall of JSON.`,
            `Database tests: use a real PostgreSQL (a disposable container through Testcontainers or a CI service), apply migrations (Day 19), and isolate tests either by wrapping each test in a transaction that is rolled back, or by truncating tables between tests. Avoid mocking the database client for repository tests, since it proves nothing about SQL.`,
            `External services: replace outbound HTTP (payment, email) with fakes at your own boundary (an interface you own), and use a local stub server for adapter-level tests. Tests must not depend on the internet or on shared staging systems.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `The first example is a unit test of a small notification service using the built-in runner. The service sends an email when a leave request is decided. The tests use a spy created with mock.fn to assert calls and arguments, test the case where nothing should be sent, and test that a mail failure is recorded rather than thrown. Run it with node --test notification.test.ts. The reported output below uses the default "spec" reporter; timings are shown as (Xms) and vary per run.`,
        },
        {
          kind: 'code',
          example: {
            title: `Unit tests with node:test and mock.fn (notification.test.ts)`,
            language: 'typescript',
            code: `import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

interface Mailer {
  send(to: string, subject: string): Promise<void>;
}

class NotificationService {
  private mailer: Mailer;
  private logs: string[];

  constructor(deps: { mailer: Mailer; logs: string[] }) {
    this.mailer = deps.mailer;
    this.logs = deps.logs;
  }

  async notifyDecision(input: { employeeEmail: string; approverEmail: string; decision: 'approved' | 'rejected' }): Promise<void> {
    if (input.employeeEmail === input.approverEmail) {
      this.logs.push('skipped self decision');
      return;
    }
    try {
      await this.mailer.send(input.employeeEmail, 'Your leave request was ' + input.decision);
    } catch (error) {
      this.logs.push('mail failed: ' + (error as Error).message); // a mail problem must not fail the approval
    }
  }
}

describe('NotificationService', () => {
  it('sends one email describing the decision', async () => {
    const send = mock.fn(async (_to: string, _subject: string): Promise<void> => {});
    const service = new NotificationService({ mailer: { send }, logs: [] });

    await service.notifyDecision({ employeeEmail: 'ada@example.com', approverEmail: 'grace@example.com', decision: 'approved' });

    assert.equal(send.mock.callCount(), 1);
    assert.deepEqual(send.mock.calls[0]?.arguments, ['ada@example.com', 'Your leave request was approved']);
  });

  it('does not email when someone decides their own request', async () => {
    const send = mock.fn(async (_to: string, _subject: string): Promise<void> => {});
    const logs: string[] = [];
    const service = new NotificationService({ mailer: { send }, logs });

    await service.notifyDecision({ employeeEmail: 'ada@example.com', approverEmail: 'ada@example.com', decision: 'approved' });

    assert.equal(send.mock.callCount(), 0); // assert what must NOT happen
    assert.deepEqual(logs, ['skipped self decision']);
  });

  it('records a failure instead of throwing when the mailer is down', async () => {
    const logs: string[] = [];
    const send = mock.fn(async (_to: string, _subject: string): Promise<void> => {
      throw new Error('smtp down');
    });
    const service = new NotificationService({ mailer: { send }, logs });

    await assert.doesNotReject(service.notifyDecision({ employeeEmail: 'ada@example.com', approverEmail: 'grace@example.com', decision: 'rejected' }));
    assert.deepEqual(logs, ['mail failed: smtp down']);
  });
});`,
            expectedOutput: `▶ NotificationService
  ✔ sends one email describing the decision (1.2ms)
  ✔ does not email when someone decides their own request (0.4ms)
  ✔ records a failure instead of throwing when the mailer is down (0.5ms)
▶ NotificationService (3.1ms)

ℹ tests 3
ℹ suites 1
ℹ pass 3
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0`,
          },
        },
        {
          kind: 'list',
          items: [
            `Each test builds its own service and spy, so nothing leaks between tests and the order of execution is irrelevant. This is why the dependencies come in through the constructor (Day 12).`,
            `mock.fn wraps a function and records calls (callCount(), calls[i].arguments, results). Prefer fakes that behave like the real dependency for repositories, and use spies for outbound side effects such as email, where "was it called, with what" is the behavior.`,
            `The third test encodes a business decision: failure to send an email must not fail the approval. Writing it as a test turns a vague intention into a checked requirement.`,
          ],
        },
      ],
    },
    {
      id: 'express-integration',
      title: `Integration tests for an Express API`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The Express app below is built by a factory, which is what makes this style cheap. Every test gets a fresh application with an empty store, starts it on port 0 and closes it afterwards. The assertions check the contract defined on Days 10 and 11: status codes, the Location header, DTO shape with normalization (the email is lower-cased) and no secret fields, problem+json errors with a correct content type (including malformed JSON → 400 and oversized bodies → 413), unknown routes, and authentication before anything else. The JSON helper refuses to parse non-JSON bodies so an accidental HTML error page fails the test loudly instead of hiding behind a SyntaxError. A later test proves isolation: data created in an earlier case must not exist in a fresh app. In a layered app (Day 12) you would build the app with createApp({ fakes }) instead of embedding the store.`,
        },
        {
          kind: 'code',
          example: {
            title: `HTTP integration tests with a fresh app per test (employees.api.test.ts)`,
            language: 'typescript',
            code: `import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, it } from 'node:test';
import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';

interface EmployeeRecord {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
}

function buildApp(): Express {
  const employees = new Map<number, EmployeeRecord>(); // fresh state for every app instance
  let nextId = 1;
  const problemType = 'application/problem+json';
  const sendProblem = (res: Response, status: number, title: string, detail?: string) => {
    res.status(status).type(problemType).json({
      type: 'https://api.example.com/problems/' + title.toLowerCase().replace(/\\s+/g, '-'),
      title,
      status,
      ...(detail ? { detail } : {}),
    });
  };

  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.use((req, res, next) => {
    if (req.get('x-api-key') !== 'test-key') {
      sendProblem(res, 401, 'Unauthorized');
      return;
    }
    next();
  });

  app.post('/employees', (req, res) => {
    const body = req.body as { name?: unknown; email?: unknown } | undefined;
    if (typeof body?.name !== 'string' || !body.name.trim() || typeof body.email !== 'string') {
      sendProblem(res, 422, 'Validation failed');
      return;
    }
    const record: EmployeeRecord = { id: nextId++, name: body.name.trim(), email: body.email.toLowerCase(), passwordHash: 'scrypt$secret' };
    employees.set(record.id, record);
    res.status(201).location('/employees/' + record.id).json({ id: record.id, name: record.name, email: record.email });
  });

  app.get('/employees/:id', (req, res) => {
    const record = employees.get(Number(req.params.id));
    if (!record) {
      sendProblem(res, 404, 'Not Found');
      return;
    }
    res.json({ id: record.id, name: record.name, email: record.email });
  });

  app.use((_req, res) => {
    sendProblem(res, 404, 'Not Found', 'No route matched this request');
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const type = (err as { type?: string }).type;
    if (type === 'entity.parse.failed') {
      sendProblem(res, 400, 'Malformed JSON body', 'The request body is not valid JSON');
      return;
    }
    if (type === 'entity.too.large') {
      sendProblem(res, 413, 'Content too large', 'The request body exceeds the allowed size');
      return;
    }
    sendProblem(res, 500, 'Internal Server Error');
  });

  return app;
}

describe('employees API', () => {
  let server: Server;
  let base: string;

  beforeEach(async () => {
    server = buildApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    server.closeAllConnections(); // drop keep-alive sockets so close() can finish
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function api(method: string, path: string, body?: string | unknown, key: string | null = 'test-key') {
    const response = await fetch(base + path, {
      method,
      headers: { ...(key ? { 'x-api-key': key } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    const contentType = response.headers.get('content-type') ?? '';
    let json: Record<string, unknown> | undefined;
    if (text) {
      assert.ok(
        contentType.includes('json'),
        'refusing to parse non-JSON error body as JSON; got ' + contentType + ': ' + text.slice(0, 80),
      );
      json = JSON.parse(text) as Record<string, unknown>;
    }
    return { status: response.status, headers: response.headers, contentType, json };
  }

  it('POST /employees creates a resource with Location and a safe DTO', async () => {
    const res = await api('POST', '/employees', { name: ' Ada ', email: 'ADA@Example.com' });
    assert.equal(res.status, 201);
    assert.equal(res.headers.get('location'), '/employees/1');
    assert.deepEqual(res.json, { id: 1, name: 'Ada', email: 'ada@example.com' }); // normalized
    assert.ok(!('passwordHash' in (res.json ?? {})), 'secrets must never be serialized');
  });

  it('POST /employees rejects invalid input with the problem contract', async () => {
    const res = await api('POST', '/employees', { name: '' });
    assert.equal(res.status, 422);
    assert.ok(res.contentType.startsWith('application/problem+json'));
    assert.equal(res.json?.title, 'Validation failed');
    assert.equal(res.json?.status, 422);
  });

  it('malformed JSON returns 400 problem+json, not HTML', async () => {
    const res = await api('POST', '/employees', '{bad');
    assert.equal(res.status, 400);
    assert.ok(res.contentType.startsWith('application/problem+json'));
    assert.equal(res.json?.status, 400);
    assert.equal(res.json?.title, 'Malformed JSON body');
  });

  it('oversized JSON returns 413 problem+json', async () => {
    const res = await api('POST', '/employees', '{"name":"Huge","email":"huge@example.com","pad":"' + 'x'.repeat(2048) + '"}');
    assert.equal(res.status, 413);
    assert.ok(res.contentType.startsWith('application/problem+json'));
    assert.equal(res.json?.status, 413);
  });

  it('GET /employees/:id returns a 404 problem for unknown ids', async () => {
    const res = await api('GET', '/employees/99');
    assert.equal(res.status, 404);
    assert.equal(res.json?.title, 'Not Found');
  });

  it('requests without an API key are rejected with 401', async () => {
    const res = await api('GET', '/employees/1', undefined, null);
    assert.equal(res.status, 401);
    assert.ok(res.contentType.startsWith('application/problem+json'));
  });

  it('each test starts from a clean app (no leaked state)', async () => {
    const created = await api('POST', '/employees', { name: 'Grace', email: 'grace@example.com' });
    assert.equal(created.json?.id, 1); // ids restart at 1 because nothing leaked from the earlier tests
    const res = await api('GET', '/employees/2'); // only one employee exists in THIS app
    assert.equal(res.status, 404);
  });
});`,
            expectedOutput: `▶ employees API
  ✔ POST /employees creates a resource with Location and a safe DTO (14.8ms)
  ✔ POST /employees rejects invalid input with the problem contract (3.2ms)
  ✔ malformed JSON returns 400 problem+json, not HTML (3.0ms)
  ✔ oversized JSON returns 413 problem+json (2.9ms)
  ✔ GET /employees/:id returns a 404 problem for unknown ids (2.7ms)
  ✔ requests without an API key are rejected with 401 (2.4ms)
  ✔ each test starts from a clean app (no leaked state) (4.1ms)
▶ employees API (38.2ms)

ℹ tests 7
ℹ suites 1
ℹ pass 7
ℹ fail 0`,
          },
        },
        {
          kind: 'list',
          items: [
            `Start the server in beforeEach and close it in afterEach (using closeAllConnections() as on Day 7). A forgotten close keeps the process alive and, with a fixed port, makes the next test file fail with EADDRINUSE. Port 0 avoids both conflicts and enables parallel test files.`,
            `Authentication is tested at the HTTP level because the order matters: the 401 test proves the guard sits in front of the routes, something a unit test of a route handler can never show.`,
            `Contract assertions are explicit: deepEqual on the whole body (not just one field) catches leaks and renames. For large responses, validate with a schema (next section) instead of writing fields by hand.`,
            `Notice what is not tested: that Express can parse JSON or that fetch works. The tests verify your decisions: normalization, status codes, headers and error shapes.`,
            `Speed: building and starting an app takes a few milliseconds, so one app per test is practical. For expensive setup (a real database), start the container once per suite and reset data between tests.`,
          ],
        },
      ],
    },
    {
      id: 'nest-and-contracts',
      title: `Testing NestJS with supertest, and contract checks`,
      blocks: [
        {
          kind: 'paragraph',
          text: `NestJS integration tests build the same module graph the application uses through Test.createTestingModule, replace the providers that are slow or nondeterministic with overrideProvider, create a Nest application from the compiled module, and call it with supertest. The crucial detail from Day 15 is that global pipes, filters and guards registered in main.ts are not applied automatically in a test, so both main.ts and the test call one shared configureApp(app) function. Otherwise the test proves the controller works without validation, while production runs with it. The example overrides the clock so that createdAt is stable, then checks the successful path, the validation pipe (message list), the whitelist rule for unknown fields and the not-found exception format. Install with npm install -D @nestjs/testing supertest @types/supertest.`,
        },
        {
          kind: 'code',
          example: {
            title: `NestJS end-to-end style test with overrideProvider and supertest (employees.e2e.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Body, Controller, Get, Inject, Injectable, Module, NotFoundException, Param, ParseIntPipe, Post, ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Matches } from 'class-validator';
import request from 'supertest';

const CLOCK = 'CLOCK';

class CreateEmployeeDto {
  @Matches(/\\S/, { message: 'name must be a non-blank string' })
  name!: string;
}

@Injectable()
class EmployeesService {
  private employees: Array<{ id: number; name: string; createdAt: string }> = [];

  constructor(@Inject(CLOCK) private readonly now: () => Date) {}

  create(name: string) {
    const employee = { id: this.employees.length + 1, name, createdAt: this.now().toISOString() };
    this.employees.push(employee);
    return employee;
  }

  find(id: number) {
    const employee = this.employees.find((candidate) => candidate.id === id);
    if (!employee) throw new NotFoundException('Employee ' + id + ' not found');
    return employee;
  }
}

@Controller('employees')
class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Post()
  create(@Body() dto: CreateEmployeeDto) {
    return this.employees.create(dto.name);
  }

  @Get(':id')
  one(@Param('id', ParseIntPipe) id: number) {
    return this.employees.find(id);
  }
}

@Module({
  controllers: [EmployeesController],
  providers: [EmployeesService, { provide: CLOCK, useValue: () => new Date() }],
})
class EmployeesModule {}

// Shared by main.ts and by tests, so the pipeline in tests equals the pipeline in production
function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
}

const moduleRef = await Test.createTestingModule({ imports: [EmployeesModule] })
  .overrideProvider(CLOCK)
  .useValue(() => new Date('2030-01-01T00:00:00Z'))
  .compile();

const app = moduleRef.createNestApplication();
configureApp(app);
await app.init();
const http = app.getHttpServer(); // supertest starts it on an ephemeral port itself

try {
  const created = await request(http).post('/employees').send({ name: 'Ada' })
    .expect(201, { id: 1, name: 'Ada', createdAt: '2030-01-01T00:00:00.000Z' });
  console.log('POST /employees -> ' + created.status + ' ' + created.text);

  const invalid = await request(http).post('/employees').send({ name: '' })
    .expect(400, { message: ['name must be a non-blank string'], error: 'Bad Request', statusCode: 400 });
  console.log('POST /employees (invalid) -> ' + invalid.status + ' ' + invalid.text);

  const extra = await request(http).post('/employees').send({ name: 'Eve', admin: true })
    .expect(400, { message: ['property admin should not exist'], error: 'Bad Request', statusCode: 400 });
  console.log('POST /employees (unknown field) -> ' + extra.status + ' ' + extra.text);

  const missing = await request(http).get('/employees/99')
    .expect(404, { message: 'Employee 99 not found', error: 'Not Found', statusCode: 404 });
  console.log('GET /employees/99 -> ' + missing.status + ' ' + missing.text);
} finally {
  await app.close();
}`,
            expectedOutput: `POST /employees -> 201 {"id":1,"name":"Ada","createdAt":"2030-01-01T00:00:00.000Z"}
POST /employees (invalid) -> 400 {"message":["name must be a non-blank string"],"error":"Bad Request","statusCode":400}
POST /employees (unknown field) -> 400 {"message":["property admin should not exist"],"error":"Bad Request","statusCode":400}
GET /employees/99 -> 404 {"message":"Employee 99 not found","error":"Not Found","statusCode":404}`,
          },
        },
        {
          kind: 'paragraph',
          text: `Contract testing goes one step further than hand-written assertions: it applies a schema to every response. The schema (a Zod object here, or an OpenAPI response schema) is the written contract, and a test fails if the response drifts from it: a leaked field, a renamed property, a changed type or a missing value. Using .strict() on object schemas makes unknown fields an error, which is exactly how an accidental passwordHash in a list response gets caught. Because the checker is a plain function it also runs against recorded sample responses, which makes the next demo deterministic. In larger organizations the same idea becomes consumer-driven contracts (Pact), where each frontend or service publishes the response shape it relies on and the provider's CI verifies it, or OpenAPI-based tools that generate tests and fuzz inputs from the specification.`,
        },
        {
          kind: 'code',
          example: {
            title: `A response contract checked with a strict schema (contract.ts)`,
            language: 'typescript',
            code: `import { z } from 'zod';

const EmployeeContract = z
  .object({
    id: z.number().int(),
    name: z.string(),
    email: z.string().includes('@'),
    createdAt: z.string(),
  })
  .strict();

const PageContract = z
  .object({
    data: z.array(EmployeeContract),
    meta: z.object({ total: z.number().int().min(0), limit: z.number().int().min(1), offset: z.number().int().min(0) }).strict(),
  })
  .strict();

const good = {
  data: [{ id: 1, name: 'Ada', email: 'ada@example.com', createdAt: '2026-01-15T09:00:00.000Z' }],
  meta: { total: 1, limit: 20, offset: 0 },
};

const samples: Array<[string, unknown]> = [
  ['good', good],
  ['leaks passwordHash', { ...good, data: [{ ...good.data[0], passwordHash: 'scrypt$x' }] }],
  ['missing email', { ...good, data: [{ id: 1, name: 'Ada', createdAt: '2026-01-15T09:00:00.000Z' }] }],
  ['id became a string', { ...good, data: [{ ...good.data[0], id: '1' }] }],
];

for (const [label, sample] of samples) {
  const result = PageContract.safeParse(sample);
  if (result.success) {
    console.log(label + ': contract satisfied');
  } else {
    const issue = result.error.issues[0]!;
    console.log(label + ': ' + issue.path.join('.') + ' -> ' + issue.code);
  }
}`,
            expectedOutput: `good: contract satisfied
leaks passwordHash: data.0 -> unrecognized_keys
missing email: data.0.email -> invalid_type
id became a string: data.0.id -> invalid_type`,
          },
        },
        {
          kind: 'list',
          items: [
            `Run the contract check inside integration tests: parse the JSON body of every list and detail endpoint with its schema. If the same Zod schemas generate your OpenAPI document (zod-to-openapi) or validate responses at runtime in development, the contract has one source of truth.`,
            `Snapshot tests of whole responses are tempting but brittle: ids, timestamps and ordering change, and people approve snapshot diffs without reading them. Prefer explicit assertions and schema checks, and use snapshots sparingly for stable pure output.`,
            `Error contract tests are as important as success tests, since your frontend has a single error handler: assert type, title, status and the errors array for validation failures on each public endpoint family.`,
            `Security tests belong here too: unauthenticated requests get 401, wrong roles get 403, another user's object is denied, mass-assignment fields are rejected or ignored, oversized bodies get 413 (Days 9, 11 and 16).`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-17-ex1',
      prompt: `Write a role-by-endpoint authorization matrix test. Given a policy function decide(role, method, path) that your API uses, assert the expected status (200, 401 or 403) for anonymous, employee, manager and admin against GET /me, GET /leave-requests, POST /leave-requests/:id/decision and GET /admin/users. Print a PASS or FAIL line per row.`,
      solution: {
        explanation: `A matrix makes the security policy visible and reviewable: each row is a statement about who may do what, and adding an endpoint without a row is an obvious gap in review. Table-driven tests are also cheap to extend, so every new role or route adds data rather than code. In a real suite the table drives HTTP requests against the real app with a token per role, so the test covers the middleware or guards that implement the policy, not only the policy function. Keep expectations explicit (do not compute them with the same logic being tested) and add object-level cases separately, since a role matrix cannot express "another employee's request".`,
        example: {
          title: `Table-driven authorization matrix`,
          language: 'typescript',
          code: `type Role = 'anonymous' | 'employee' | 'manager' | 'admin';

// Stand-in for the real guard logic under test
function decide(role: Role, endpoint: string): 200 | 401 | 403 {
  if (role === 'anonymous') return 401;
  const allowed: Record<string, Role[]> = {
    'GET /me': ['employee', 'manager', 'admin'],
    'GET /leave-requests': ['employee', 'manager', 'admin'],
    'POST /leave-requests/:id/decision': ['manager', 'admin'],
    'GET /admin/users': ['admin'],
  };
  return allowed[endpoint]?.includes(role) ? 200 : 403;
}

const matrix: Array<[string, Role, number]> = [
  ['GET /me', 'anonymous', 401],
  ['GET /me', 'employee', 200],
  ['GET /leave-requests', 'employee', 200],
  ['POST /leave-requests/:id/decision', 'employee', 403],
  ['POST /leave-requests/:id/decision', 'manager', 200],
  ['GET /admin/users', 'manager', 403],
  ['GET /admin/users', 'admin', 200],
];

for (const [endpoint, role, expected] of matrix) {
  const actual = decide(role, endpoint);
  console.log((actual === expected ? 'PASS' : 'FAIL') + ' ' + role + ' ' + endpoint + ' expected ' + expected + ' got ' + actual);
  if (actual !== expected) process.exitCode = 1;
}`,
          expectedOutput: `PASS anonymous GET /me expected 401 got 401
PASS employee GET /me expected 200 got 200
PASS employee GET /leave-requests expected 200 got 200
PASS employee POST /leave-requests/:id/decision expected 403 got 403
PASS manager POST /leave-requests/:id/decision expected 200 got 200
PASS manager GET /admin/users expected 403 got 403
PASS admin GET /admin/users expected 200 got 200`,
        },
      },
    },
    {
      id: 'day-17-ex2',
      prompt: `A test suite passes locally but fails randomly in CI: tests share a module-level array of employees, one test asserts createdAt equals the current minute, another listens on port 3000, and a third calls a real third-party API. Diagnose each cause and describe the fix.`,
      solution: {
        explanation: `Shared module-level state means test results depend on execution order and on parallel files; fix it by building the app and its stores from a factory per test (or resetting state in beforeEach) so every test starts from a known state. Asserting "the current minute" races with the clock: when the test runs across a minute boundary it fails, so inject a clock and assert the injected value, or use mock.timers. A fixed port makes parallel files (and leftover processes) collide with EADDRINUSE; listen on port 0 and read the assigned port, closing the server in afterEach. A real third-party API makes the suite slow and dependent on the network, rate limits and the provider's uptime; put the integration behind an interface you own and substitute a fake or a local stub server in tests, and keep a few clearly separated contract or smoke tests against the real service, run in a scheduled job rather than in every pull request. Fix flakiness at the root: quarantining or retrying hides real defects, and retries should be a last resort tracked with a ticket.`,
      },
    },
    {
      id: 'day-17-ex3',
      prompt: `Write a startTestServer(app) helper that listens on port 0, returns the base URL and a close() function that closes keep-alive connections and resolves when the server has stopped. Show that the port is dynamic and that close() releases it.`,
      solution: {
        explanation: `Hiding the listen-and-close boilerplate in one helper keeps tests readable and ensures the cleanup is never forgotten. Wait for the "listening" event before reading the address, because server.address() is null until the socket is bound. close() combines three things from Day 7: stop accepting connections, drop idle keep-alive sockets with closeIdleConnections or closeAllConnections (otherwise close can hang for the keep-alive timeout), and wait for the close callback so that the next test cannot observe the old server. Tests then use try/finally or afterEach to guarantee that close runs even when an assertion fails.`,
        example: {
          title: `A reusable test server helper`,
          language: 'typescript',
          code: `import { once } from 'node:events';
import type { Server } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

async function startTestServer(listener: Parameters<typeof createServer>[1]): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer(listener);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return {
    url: 'http://127.0.0.1:' + port,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

const first = await startTestServer((_req, res) => res.end('first'));
const second = await startTestServer((_req, res) => res.end('second'));

console.log('ports differ: ' + (first.url !== second.url));
console.log('first responds: ' + (await (await fetch(first.url)).text()));
await first.close();
await second.close();

try {
  await fetch(first.url);
} catch {
  console.log('after close the port is released: connection refused');
}`,
          expectedOutput: `ports differ: true
first responds: first
after close the port is released: connection refused`,
        },
      },
    },
    {
      id: 'day-17-ex4',
      prompt: `List the tests you would write for POST /leave-requests/:id/decision (a manager approves or rejects a pending leave request, which updates the balance and records an audit entry). Assign each test to the right level (unit, integration, repository, end-to-end).`,
      solution: {
        explanation: `Unit (service with fake repository and clock): approving a pending request changes status and deducts or keeps the balance according to the rule; rejecting a pending request restores reserved days; deciding an already decided request throws INVALID_STATE; a manager who is not the employee's manager is denied; a manager cannot decide their own request; an unknown request id throws REQUEST_NOT_FOUND; the audit entry contains actor, action, target and timestamp from the injected clock; nothing is written when a rule fails. Integration (HTTP, fresh app per test with fakes): 401 without a token, 403 for an employee role, 404 for an unknown id, 409 when not pending, 422 for an invalid decision value, 200 with the documented response shape and no internal fields, and consistent problem+json bodies; a role matrix row for this route. Repository (real database): the approval updates status, balance and the audit row in one transaction (rolls back if the audit insert fails), and concurrent decisions on the same request produce exactly one success (Day 23 locking). End-to-end (few): login as a manager, approve a request created by an employee, and confirm both users see the new state through the public API in a deployed or containerized environment. Keeping most cases at the unit level keeps the suite fast; the higher levels prove the wiring and contracts.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Asserting only the status code (or only that the call did not throw), so leaked fields, wrong headers and broken error shapes pass unnoticed.`,
      correction: `Assert the full contract: status, Location or Content-Type headers, the exact body (deepEqual or a strict schema) and the absence of secrets, for success and for each error type.`,
    },
    {
      mistake: `Sharing mutable state between tests (module-level arrays, one global app) so results depend on order and on parallel execution.`,
      correction: `Build the app and its stores from a factory for each test or suite, reset databases between tests, and never let a test rely on data created by another.`,
    },
    {
      mistake: `Hard-coding ports, sleeping for fixed times and using real clocks, causing EADDRINUSE and timing flakes.`,
      correction: `Listen on port 0, inject clocks and id generators, use fake timers or explicit signals instead of sleeps, and close servers in afterEach.`,
    },
    {
      mistake: `Testing NestJS without the global pipes, guards and filters that main.ts registers, so validation and authorization are never exercised.`,
      correction: `Move that setup into a shared configureApp(app) (or APP_* providers) used by both main.ts and the tests, and include at least one invalid-body and one unauthorized test.`,
    },
    {
      mistake: `Mocking the database client for repository tests, or over-mocking services with call-sequence assertions.`,
      correction: `Run repository tests against a real PostgreSQL with migrations, use in-memory fakes for service tests, and mock only outbound side effects such as email or payment calls.`,
    },
    {
      mistake: `Chasing coverage percentages or snapshotting entire responses, then approving diffs without reading them.`,
      correction: `Prioritize failure paths, authorization and contract checks; use schemas and targeted assertions instead of large snapshots, and treat coverage as a hint about untested code, not a goal.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-17-q1',
      topic: 'production',
      question: `How would you structure the test strategy for a REST API built with Express or NestJS?`,
      answer: `Use layers mirroring the architecture. Unit tests cover services and domain rules with in-memory fakes for repositories and injected clocks and id generators; they are numerous and fast and focus on branches and failure cases, including assertions that nothing was written when a rule rejects the request. Integration tests start the app (a factory in Express, Test.createTestingModule in Nest) on an ephemeral port or with supertest and verify routing, parsing, validation, authentication and authorization, status codes, headers, the response and error contracts, and security cases such as 401, 403, mass assignment and oversized bodies. Repository tests use a real PostgreSQL (a container) with migrations to verify SQL, constraints, transactions and mappings, isolating tests with transaction rollback or truncation. A small number of end-to-end or smoke tests exercise a deployed or containerized environment. The suite runs in CI on every pull request, with fast tests first, and flaky tests are fixed at the root rather than retried indefinitely.`,
    },
    {
      id: 'day-17-q2',
      topic: 'production',
      question: `How do you make API tests deterministic and independent of each other?`,
      answer: `Eliminate shared mutable state and uncontrolled inputs. Build the application from a factory so each test (or suite) gets fresh state, and reset databases between tests by rolling back a wrapping transaction or truncating tables. Inject time and randomness: a clock function, an id generator, seeded random sources, and use fake timers instead of real sleeps. Listen on port 0 and close servers in afterEach so tests can run in parallel without port conflicts. Replace network dependencies with fakes or local stubs behind interfaces you own. Create data with small factory functions that set valid defaults so each test states only what matters, and avoid depending on test order or on data from earlier tests. Ensure async work is awaited (no floating promises that finish after the test ends). When a test is flaky, find the shared resource or race and remove it, rather than adding retries that mask real concurrency bugs.`,
    },
    {
      id: 'day-17-q3',
      topic: 'express-and-nest',
      question: `How do you write an end-to-end style test in NestJS, and why must main.ts configuration be shared with tests?`,
      answer: `Create a testing module with Test.createTestingModule({ imports: [AppModule] }), optionally call overrideProvider(TOKEN).useValue(fake) for external dependencies such as the database, clock or mailer, compile it, then create the Nest application with moduleRef.createNestApplication(), run init(), and use supertest against app.getHttpServer() to send requests and assert status, body and headers; close the app afterwards. Global pipes, guards, interceptors and filters registered with app.useGlobal* in main.ts are not applied automatically because main.ts does not run in tests, so the test would exercise controllers without validation or the error format. Extract them into configureApp(app) and call it from both main.ts and the test bootstrap, or register them as APP_PIPE, APP_GUARD and APP_FILTER providers inside modules so every compiled module graph includes them. Include invalid-body, unauthorized and not-found cases so the whole pipeline is verified.`,
    },
    {
      id: 'day-17-q4',
      topic: 'http-and-apis',
      question: `What is contract testing for APIs, and how does it relate to OpenAPI and consumer-driven contracts?`,
      answer: `Contract testing verifies that the interface between a provider and its consumers (the shape of requests and responses, status codes, headers and errors) stays compatible, independent of internal implementation. In its simplest form, tests validate real responses against a schema (a Zod schema, JSON Schema or the OpenAPI response definition), using strict object schemas so unexpected, missing or retyped fields fail the build. With an OpenAPI description as the single source of truth, tools can generate clients, validate responses and fuzz inputs from the specification. Consumer-driven contract testing (for example Pact) inverts ownership: each consumer records the interactions and fields it relies on, publishes them, and the provider's pipeline verifies it still satisfies every consumer before deploying. This catches breaking changes such as renamed fields or tightened validation before they reach production, which is particularly valuable when many frontends and services depend on one API.`,
    },
    {
      id: 'day-17-q5',
      topic: 'production',
      question: `What should you mock in backend tests and what should you avoid mocking?`,
      answer: `Replace dependencies that are slow, nondeterministic, expensive or outside your control: the system clock and random id generators (inject them), outbound HTTP calls to third parties, email and SMS senders, payment gateways, and message brokers, usually at an interface you own so that the fake stays simple. For persistence in service-level unit tests, prefer a hand-written in-memory fake that behaves like the real repository over scripted return values. Avoid mocking the code under test, pure functions, the framework (Express or Nest internals) and, in repository tests, the database itself, because SQL, constraints, transactions and type mappings can only be verified against the real engine. Avoid asserting call sequences on collaborators unless the interaction itself is the behavior (an email must be sent exactly once); otherwise assert on outputs and state. Over-mocked suites are brittle during refactoring and give false confidence because they only prove that the code matches the test author's assumptions.`,
    },
  ],
} satisfies LessonContent;
