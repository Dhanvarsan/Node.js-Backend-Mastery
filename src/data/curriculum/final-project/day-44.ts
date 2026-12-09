import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Build an end-to-end acceptance suite that boots the app against hr_test with migrations and seed.`,
    `Cover auth, forbidden directory access, leave submit, manager approve, balance deduction and audit presence.`,
    `Use stable seed ids/emails; reset data between tests without cross-talk.`,
    `Assert on HTTP status and error.code, not brittle message substrings alone.`,
    `Add a concurrent approval test that proves used_days increments once.`,
    `Keep tests readable as living documentation of the Day 36 contract.`,
    `Run the suite in CI with npm test and fail the build on regression.`,
  ],
  sections: [
    {
      id: 'test-harness',
      title: `Harness: app + database per suite`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Acceptance tests sit above unit tests: HTTP in, HTTP out, real SQL. Use Supertest (or light-my-request) against the Nest/Express app with DATABASE_URL pointing at hr_test. Global setup runs migrations; beforeEach truncates tables in FK-safe order or wraps each test in a transaction rollback if your stack allows. Prefer truncate + seed for clarity with leave workflows that need committed rows visible to multiple connections (concurrency tests).`,
        },
        {
          kind: 'code',
          example: {
            title: `login helper + expectError`,
            language: 'typescript',
            code: `/** Illustrative helpers — wire to your request client. */
type LoginResult = { status: number; token?: string; code?: string };

async function login(
  request: (path: string, body: unknown) => Promise<{ status: number; body: Record<string, unknown> }>,
  email: string,
  password: string,
): Promise<LoginResult> {
  const res = await request('/auth/login', { email, password });
  if (res.status === 200) {
    return { status: 200, token: (res.body as { accessToken: string }).accessToken };
  }
  const err = res.body.error as { code?: string } | undefined;
  return { status: res.status, code: err?.code };
}

function expectError(body: { error?: { code?: string } }, code: string): boolean {
  return body.error?.code === code;
}

// Pure demo of expectation helpers
const fakeBody = { error: { code: 'FORBIDDEN', message: 'nope', requestId: 'r1' } };
console.log(expectError(fakeBody, 'FORBIDDEN'));
console.log(expectError(fakeBody, 'UNAUTHORIZED'));
login(async () => ({ status: 401, body: { error: { code: 'INVALID_CREDENTIALS' } } }), 'x', 'y').then((r) => {
  console.log(r.status + ' ' + r.code);
});`,
            expectedOutput: `true
false
401 INVALID_CREDENTIALS`,
          },
        },
      ],
    },
    {
      id: 'acceptance-scenarios',
      title: `Core scenarios to automate`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Minimum acceptance matrix (automate all of these — not only the happy path):`,
            `Auth: bad password → 401 INVALID_CREDENTIALS; good seed user → 200 token; employee token on hr_admin route → 403; GET /me returns role.`,
            `Directory: employee GET /employees → self-only 200 (or 403 if you gate list); hr_admin → 200 with pagination fields.`,
            `Leave submit: employee creates pending leave (2 days) with server-computed days; overlap and insufficient remaining (incl. pending reservation) → 422.`,
            `Leave happy path: manager approves → balance used_days += 2 → audit leave.approve exists.`,
            `Concurrent approve: two parallel approve calls → exactly one success / one balance increment (see concurrency section).`,
            `Idempotent approve: double approve with same Idempotency-Key → replayed 200 and one balance increment.`,
            `Ownership: manager of another team cannot approve → 403/404.`,
            `Reports: hr_admin GET /reports/leave-summary → approved-only department aggregates after approvals.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Happy-path acceptance as an ordered script`,
            language: 'typescript',
            code: `type Step = { name: string; status: number };
async function happyPath(run: (step: string) => Promise<number>): Promise<Step[]> {
  const names = ['login_emp', 'create_leave', 'login_mgr', 'approve', 'get_balance', 'get_audit'];
  const out: Step[] = [];
  for (const name of names) out.push({ name, status: await run(name) });
  return out;
}

happyPath(async (step) => (step === 'create_leave' ? 201 : 200)).then((steps) => {
  console.log(steps.map((s) => s.name + ':' + s.status).join(','));
  console.log('all_ok=' + steps.every((s) => s.status < 300));
});`,
            expectedOutput: `login_emp:200,create_leave:201,login_mgr:200,approve:200,get_balance:200,get_audit:200
all_ok=true`,
          },
        },
      ],
    },
    {
      id: 'concurrency-test',
      title: `Concurrent approval test`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Two parallel approves — one winner`,
            language: 'typescript',
            code: `async function parallelApprove(approve: () => Promise<number>): Promise<{ statuses: number[]; successCount: number }> {
  const statuses = await Promise.all([approve(), approve()]);
  return { statuses, successCount: statuses.filter((s) => s === 200).length };
}

// Simulate: first resolve 200, second 409
let calls = 0;
parallelApprove(async () => {
  calls += 1;
  return calls === 1 ? 200 : 409;
}).then((r) => {
  console.log(r.statuses.slice().sort().join(','));
  console.log('successCount=' + r.successCount);
});`,
            expectedOutput: `200,409
successCount=1`,
          },
        },
        {
          kind: 'paragraph',
          text: `In the real test, fire two Supertest POSTs without awaiting the first before starting the second, then assert used_days increased by exactly leave.days once. Flaky timing means you may need a few retries of the test design — locking makes the outcome deterministic; only scheduling varies.`,
        },
      ],
    },
    {
      id: 'ci-and-docs',
      title: `CI wiring and living docs`,
      blocks: [
        {
          kind: 'list',
          items: [
            `package.json: "test:acceptance": "jest --config jest.acceptance.config.js"`,
            `CI service container: postgres, create hr_test, migrate, run acceptance.`,
            `Name tests after Given/When/Then in the description string.`,
            `Do not mark tests skipped to go green — fix flakes with deterministic seeds and locks.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-44-ex1',
      prompt: `Write a Given/When/Then for: employee tries to approve their own leave.`,
      solution: {
        explanation: `Given an employee with a pending leave request and an employee-role token, When POST /leave-requests/:id/approve, Then 403 FORBIDDEN (or 404) and used_days unchanged and no leave.approve audit from that actor.`,
      },
    },
    {
      id: 'day-44-ex2',
      prompt: `Why is truncating all tables + seed in beforeEach safer than "delete leave_requests only"?`,
      solution: {
        explanation: `Leftover users, balances and audit rows cause unique violations and false overlap detections. Full reset restores the known Day 37 seed graph every test.`,
        example: {
          title: `FK-safe truncate order sketch`,
          language: 'sql',
          code: `TRUNCATE audit_events, leave_requests, leave_balances, employees, departments, leave_types, users
RESTART IDENTITY CASCADE;`,
          expectedOutput: `(empty tables ready for seed)`,
        },
      },
    },
    {
      id: 'day-44-ex3',
      prompt: `List three assertions for the approve happy path beyond HTTP 200.`,
      solution: {
        explanation: `(1) leave.status === 'approved'. (2) leave_balances.used_days increased by days. (3) audit_events contains action leave.approve for that entity_id. Optional: Idempotency-Key replay returns same body.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Pointing acceptance tests at the developer hr_dev database with leftover data.`,
      correction: `Dedicated hr_test; migrate + seed in setup; isolate from manual clicking.`,
    },
    {
      mistake: `Asserting only on res.body.message English text.`,
      correction: `Assert status + error.code; messages may change.`,
    },
    {
      mistake: `Sleeping arbitrarily to "wait for" async email side effects in acceptance.`,
      correction: `Assert DB state and outbox rows; test workers separately.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-44-q1',
      topic: 'express-and-nest',
      question: `How do you structure API acceptance tests for a NestJS HR service?`,
      answer: `Boot the app module with a test database, migrate and seed, drive HTTP with Supertest, reset data between cases, and assert status codes, error codes and durable side effects in PostgreSQL.`,
    },
    {
      id: 'day-44-q2',
      topic: 'production',
      question: `What makes an acceptance test suite trustworthy in CI?`,
      answer: `Deterministic seeds, isolated DB, no reliance on wall-clock sleeps, clear assertions on codes and data, and runs on every PR with Postgres service containers.`,
    },
    {
      id: 'day-44-q3',
      topic: 'system-design',
      question: `How would you test concurrent leave approvals?`,
      answer: `Issue parallel approve requests against the same pending leave, assert exactly one success and one conflict, and verify used_days increased once.`,
    },
  ],
} satisfies LessonContent;
