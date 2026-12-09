import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Assemble a release checklist covering schema, secrets, tests, observability and rollback for the HR API.`,
    `Prepare a 10–15 minute project demo script that walks auth → leave → approve → audit → report.`,
    `Verify expand-only migrations and seed strategy for staging vs production.`,
    `Confirm production config: JWT secret, DATABASE_URL, CORS, rate limits, logging and health endpoints.`,
    `Document known limitations (direct-report approvals only, calendar days, no SSO) for stakeholders.`,
    `Define smoke tests to run immediately after deploy.`,
    `Reflect on how Module 1–4 skills map onto the finished system.`,
  ],
  sections: [
    {
      id: 'release-checklist',
      title: `HR API release checklist`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Day 45 closes the course by shipping the HR system like a real service. You are not adding major features — you are proving the vertical slice is operable. Reuse Production Concepts (Days 26–35): validated config, structured logs with request ids, health/readiness, CI image digest, expand/contract-safe migrations, rollback digest known.`,
        },
        {
          kind: 'code',
          example: {
            title: `Checklist as gated data`,
            language: 'typescript',
            code: `type Gate = { id: string; ok: boolean; note: string };

const gates: Gate[] = [
  { id: 'ci', ok: true, note: 'unit + acceptance green on release commit' },
  { id: 'migrations', ok: true, note: 'forward migrations applied on staging clone' },
  { id: 'secrets', ok: true, note: 'JWT_SECRET and DATABASE_URL from secret manager' },
  { id: 'seed', ok: true, note: 'production has leave_types only; no demo passwords' },
  { id: 'observability', ok: true, note: 'request logs, error rate, latency dashboards' },
  { id: 'health', ok: true, note: '/health/live and /health/ready with DB check' },
  { id: 'rollback', ok: true, note: 'previous image digest recorded' },
  { id: 'smoke', ok: false, note: 'post-deploy smoke pending' },
];

const blocked = gates.filter((g) => !g.ok);
console.log('total=' + gates.length + ' blocked=' + blocked.length);
console.log(blocked[0]?.id + ': ' + blocked[0]?.note);`,
            expectedOutput: `total=8 blocked=1
smoke: post-deploy smoke pending`,
          },
        },
        {
          kind: 'list',
          items: [
            `Config: NODE_ENV=production, no default JWT secret, TLS at the proxy.`,
            `Auth: login rate limit enabled; CORS allowlist = real admin origins only.`,
            `Data: backup verified; migration is additive; seed does not create Password123! users in prod.`,
            `Access: hr_admin bootstrap via break-glass runbook, not committed credentials.`,
          ],
        },
      ],
    },
    {
      id: 'demo-script',
      title: `Project demo script (12 minutes)`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Stakeholders remember a story, not a folder of controllers. Practice this script against staging with seed data. Keep Network tab or HTTP files ready; narrate permissions and transactions explicitly — that is what you learned.`,
        },
        {
          kind: 'code',
          example: {
            title: `Demo beat sheet`,
            language: 'text',
            code: `1. Architecture slide (90s): roles, resources, leave state machine.
2. Login as emp@acme.test → GET /me (60s).
3. Submit leave 2 days → show pending + balance reservation (120s).
4. Login as mgr → approve with Idempotency-Key → show used_days (150s).
5. Retry approve → 409 or idempotent replay (45s).
6. Login as hr_admin → GET audit-events + leave-summary report (120s).
7. Show acceptance test output or CI badge (60s).
8. Limitations + next steps: SSO, business days, skip-level approve (60s).`,
            expectedOutput: `(spoken demo; keep under 12–15 minutes including questions buffer)`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `Post-deploy smoke sequence`,
            language: 'typescript',
            code: `const smoke = [
  { method: 'GET', path: '/health/ready', expect: 200 },
  { method: 'POST', path: '/auth/login', expect: 200 },
  { method: 'GET', path: '/me', expect: 200 },
  { method: 'GET', path: '/leave-types', expect: 200 },
];

function ready(results: number[]): boolean {
  return results.length === smoke.length && results.every((s, i) => s === smoke[i]!.expect);
}

console.log(ready([200, 200, 200, 200]));
console.log(ready([200, 500, 200, 200]));`,
            expectedOutput: `true
false`,
          },
        },
      ],
    },
    {
      id: 'limitations-and-map',
      title: `Known limitations and skills map`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Approvals: direct reports only — no skip-level or department-head routing.`,
            `Days: inclusive calendar days — no holiday calendar.`,
            `Auth: password + JWT — no SSO/SAML/OIDC.`,
            `Notifications: queue stub — no real email provider.`,
            `Multi-tenant: single company schema.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Skills map: Node runtime and HTTP (Mod 1) → Express/Nest modules, validation, guards (Mod 2) → schema, joins, transactions, pagination (Mod 3) → config, logs, idempotency, health, CI, release (Mod 4) → one coherent HR API (Mod 5). The platform courseware stays static; your HR repo is the portfolio artifact.`,
        },
        {
          kind: 'code',
          example: {
            title: `Limitations object returned from GET /meta/capabilities (optional)`,
            language: 'json',
            code: `{
  "product": "hr-api",
  "version": "1.0.0",
  "capabilities": {
    "approvalScope": "direct_reports_and_hr_admin",
    "dayCounting": "inclusive_calendar_days",
    "auth": ["password_jwt"],
    "audit": true,
    "reports": ["leave_summary"]
  }
}`,
            expectedOutput: `(document capabilities so clients do not assume SSO or business-day math)`,
          },
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-45-ex1',
      prompt: `Write a one-paragraph README "Production notes" covering secrets, migrations and how to bootstrap the first hr_admin.`,
      solution: {
        explanation: `Example: Set DATABASE_URL and JWT_SECRET via the environment; run migrations before opening traffic; create the first hr_admin with a one-off CLI that hashes a password from a prompt; never commit seed demo users to production; verify /health/ready after deploy; roll back by redeploying the previous image digest if smoke fails.`,
      },
    },
    {
      id: 'day-45-ex2',
      prompt: `Your demo approve step fails with 403. List three checks in order.`,
      solution: {
        explanation: `(1) Token role is manager or hr_admin. (2) JWT employeeId matches the subject's manager_id. (3) Leave status is still pending and ids match seed. Also verify Authorization header formatting.`,
      },
    },
    {
      id: 'day-45-ex3',
      prompt: `Map each demo beat to a module skill (one line each for beats 2–6).`,
      solution: {
        explanation: `Login/me → identity & JWT (Days 16/38). Submit leave → validation & domain services (11/12/41). Approve → transactions & isolation (23/42). Idempotent retry → production idempotency (31). Audit/report → SQL aggregates & append-only design (20/43).`,
        example: {
          title: `Beat → skill tags`,
          language: 'typescript',
          code: `const map = [
  ['login', 'jwt-auth'],
  ['submit', 'validation+domain'],
  ['approve', 'transactions'],
  ['retry', 'idempotency'],
  ['audit', 'sql+audit'],
] as const;
console.log(map.length);
console.log(map[2]![1]);`,
          expectedOutput: `5
transactions`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Demoing against a laptop database with leftover rejected leave that blocks overlaps.`,
      correction: `Reset staging seed before the presentation; script the demo data.`,
    },
    {
      mistake: `Shipping demo passwords and hr@acme.test into production seed.`,
      correction: `Environment-specific seeds; production bootstrap via secure runbook.`,
    },
    {
      mistake: `Calling the project "done" with no acceptance tests in CI.`,
      correction: `Day 44 suite is a release gate; keep it green.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-45-q1',
      topic: 'production',
      question: `What is on your go-live checklist for a new HR leave API?`,
      answer: `Green CI including acceptance tests, applied forward migrations, secrets from a manager, health endpoints, dashboards/alerts, rate-limited login, documented rollback digest, production-safe seed/bootstrap, and post-deploy smoke covering login and a read path.`,
    },
    {
      id: 'day-45-q2',
      topic: 'system-design',
      question: `How do you present an MVP backend demo to non-engineers?`,
      answer: `Tell a user story: employee requests leave, manager approves, HR audits. Show permissions failing when appropriate, highlight transactional safety in plain language, and state limitations clearly.`,
    },
    {
      id: 'day-45-q3',
      topic: 'production',
      question: `What smoke tests run after deploying the HR API?`,
      answer: `Readiness with DB, login with a controlled synthetic user or health credential path, GET /me, and a critical read such as leave types or directories — abort rollback if any fail.`,
    },
    {
      id: 'day-45-q4',
      topic: 'system-design',
      question: `How does this final project demonstrate production-ready backend skills?`,
      answer: `It combines authz, relational modeling, transactional workflows, auditability, automated acceptance tests and a release checklist — the same concerns hiring managers probe for API roles.`,
    },
  ],
} satisfies LessonContent;
