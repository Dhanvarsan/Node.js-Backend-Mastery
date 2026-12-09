import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Design a PostgreSQL schema for users, employees, departments, leave_types, leave_balances, leave_requests and audit_events that matches the Day 36 contracts.`,
    `Choose primary keys, foreign keys, unique constraints and check constraints that encode HR invariants in the database.`,
    `Write forward-only migrations (expand-friendly) and a deterministic seed script for local and test environments.`,
    `Model leave balances per employee per leave type per year, and overlapping-request prevention strategy at the schema or application layer.`,
    `Add indexes that support directory search, manager team lists and pending approval queues.`,
    `Seed at least one hr_admin, one manager with reports, and employees with known leave balances for later acceptance tests.`,
    `Document migration run order and how tests reset to seed without flaking.`,
  ],
  sections: [
    {
      id: 'schema-overview',
      title: `Relational model for the HR API`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Day 37 turns the contract into tables. Prefer UUID primary keys for public ids (or bigserial if you want simpler demos — pick one and stay consistent). Timestamps are timestamptz. Soft-delete employees and departments with deactivated_at rather than DELETE. Leave requests keep an immutable history of status changes via audit_events; the leave_requests.status column is the current state for queries.`,
        },
        {
          kind: 'code',
          example: {
            title: `Core tables (migration sketch)`,
            language: 'sql',
            code: `CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('employee', 'manager', 'hr_admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  parent_department_id uuid REFERENCES departments(id),
  deactivated_at timestamptz
);

CREATE TABLE employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES users(id),
  department_id uuid REFERENCES departments(id),
  manager_id uuid REFERENCES employees(id),
  full_name text NOT NULL,
  job_title text NOT NULL,
  hire_date date NOT NULL,
  deactivated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (manager_id IS DISTINCT FROM id)
);

CREATE TABLE leave_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  is_paid boolean NOT NULL DEFAULT true
);

CREATE TABLE leave_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id),
  leave_type_id uuid NOT NULL REFERENCES leave_types(id),
  year int NOT NULL CHECK (year >= 2000),
  entitled_days numeric(5,1) NOT NULL CHECK (entitled_days >= 0),
  used_days numeric(5,1) NOT NULL DEFAULT 0 CHECK (used_days >= 0),
  UNIQUE (employee_id, leave_type_id, year),
  CHECK (used_days <= entitled_days)
);

CREATE TABLE leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES employees(id),
  leave_type_id uuid NOT NULL REFERENCES leave_types(id),
  start_date date NOT NULL,
  end_date date NOT NULL,
  days numeric(5,1) NOT NULL CHECK (days > 0),
  status text NOT NULL CHECK (status IN ('draft','pending','approved','rejected','cancelled')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE TABLE audit_events (
  id bigserial PRIMARY KEY,
  actor_user_id uuid REFERENCES users(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

SELECT 'schema_ok' AS status;`,
            expectedOutput: ` status
-----------
 schema_ok`,
          },
        },
        {
          kind: 'list',
          items: [
            `citext (or lower(email) unique index) prevents Case@Mail duplicates. If citext is unavailable, use text + UNIQUE (lower(email)).`,
            `leave_balances.used_days stores approved usage only (incremented on approve, Day 42). Pending requests never bump used_days — they are reserved via a SUM of pending rows (Day 41). The CHECK (used_days <= entitled_days) therefore guards approved usage only and does not conflict with pending reservations.`,
            `audit_events is append-only. No updates/deletes from application roles.`,
            `entity_id is uuid because every public entity in this schema uses UUID primary keys. If any table stayed bigserial, store entity ids as text (or cast consistently) so audit rows can reference them.`,
          ],
        },
      ],
    },
    {
      id: 'indexes-and-invariants',
      title: `Indexes and cross-row invariants`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Foreign keys enforce presence; indexes make directory and inbox queries cheap. Overlapping leave for the same employee is a cross-row rule: PostgreSQL exclusion constraints with daterange work well if you enable btree_gist. If that feels heavy for the course, enforce overlap checks in the service with SELECT ... FOR UPDATE on the employee and a query for conflicting pending/approved rows — document the choice.`,
        },
        {
          kind: 'code',
          example: {
            title: `Supporting indexes + optional overlap exclusion`,
            language: 'sql',
            code: `CREATE INDEX employees_department_idx ON employees (department_id) WHERE deactivated_at IS NULL;
CREATE INDEX employees_manager_idx ON employees (manager_id) WHERE deactivated_at IS NULL;
CREATE INDEX leave_requests_pending_idx ON leave_requests (employee_id, status) WHERE status = 'pending';
CREATE INDEX audit_entity_idx ON audit_events (entity_type, entity_id, created_at DESC);

-- Optional hardening (requires btree_gist):
-- ALTER TABLE leave_requests
--   ADD COLUMN period daterange GENERATED ALWAYS AS (daterange(start_date, end_date, '[]')) STORED;
-- ALTER TABLE leave_requests
--   ADD CONSTRAINT leave_no_overlap EXCLUDE USING gist (
--     employee_id WITH =, period WITH &&
--   ) WHERE (status IN ('pending', 'approved'));

EXPLAIN (COSTS OFF)
SELECT id FROM leave_requests WHERE status = 'pending' AND employee_id = '00000000-0000-0000-0000-000000000001';`,
            expectedOutput: `(plan uses leave_requests_pending_idx when statistics exist; without rows the planner may still sequential-scan a tiny table)`,
          },
        },
      ],
    },
    {
      id: 'migrations-and-seed',
      title: `Migrations and deterministic seed`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Use numbered SQL migrations or a migration tool (node-pg-migrate, Prisma migrate, Knex, TypeORM). Migrations are forward-only in production mindset (Day 35). Seeds are separate: idempotent upserts keyed by email/code so re-running seed in development does not duplicate. Tests use a dedicated database or transactions with rollback; never point Jest at a shared laptop DB with leftover rows.`,
        },
        {
          kind: 'code',
          example: {
            title: `seed.ts — fixed ids for stable tests`,
            language: 'typescript',
            code: `/** Fixed UUIDs so Day 44 tests can reference known entities. */
export const SEED = {
  users: {
    hr: '11111111-1111-1111-1111-111111111111',
    mgr: '22222222-2222-2222-2222-222222222222',
    emp: '33333333-3333-3333-3333-333333333333',
  },
  employees: {
    hr: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    mgr: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    emp: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
  },
  leaveTypes: { annual: 'dddddddd-dddd-dddd-dddd-dddddddddddd' },
} as const;

async function seed(query: (sql: string, params?: unknown[]) => Promise<unknown>) {
  await query(
    \`INSERT INTO users (id, email, password_hash, role) VALUES
      ($1,'hr@acme.test','hash_hr','hr_admin'),
      ($2,'mgr@acme.test','hash_mgr','manager'),
      ($3,'emp@acme.test','hash_emp','employee')
     ON CONFLICT (email) DO NOTHING\`,
    [SEED.users.hr, SEED.users.mgr, SEED.users.emp],
  );
  await query(
    \`INSERT INTO leave_types (id, code, name) VALUES ($1,'ANNUAL','Annual Leave')
     ON CONFLICT (code) DO NOTHING\`,
    [SEED.leaveTypes.annual],
  );
  console.log('seeded users=' + Object.keys(SEED.users).length);
}

seed(async () => ({})).catch(() => undefined);
console.log(SEED.employees.emp);`,
            expectedOutput: `seeded users=3
cccccccc-cccc-cccc-cccc-cccccccccccc`,
          },
        },
        {
          kind: 'list',
          items: [
            `Password hashes in seed must be real bcrypt/argon2 hashes of documented passwords (e.g. Password123!) so login tests work — never store plaintext.`,
            `Create leave_balances for the employee: entitled_days 20, used_days 0, year = current UTC year.`,
            `Wire manager_id of the employee to the manager employee id; department Engineering with the manager as a member.`,
          ],
        },
      ],
    },
    {
      id: 'migration-checklist',
      title: `Local bring-up checklist`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Create database hr_dev and hr_test.`,
            `Run migrations against both.`,
            `Run seed against hr_dev; tests migrate + seed (or factory) on hr_test.`,
            `Verify: SELECT role, count(*) FROM users GROUP BY role; balances exist; FK from employees.manager_id works.`,
            `Commit migration files; never invent columns in application code that are missing from migrations.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Smoke query after seed`,
            language: 'sql',
            code: `-- After seed, this shape should return one row for the demo employee
SELECT e.full_name, u.role, d.name AS department, lb.entitled_days - lb.used_days AS remaining
FROM employees e
JOIN users u ON u.id = e.user_id
LEFT JOIN departments d ON d.id = e.department_id
JOIN leave_balances lb ON lb.employee_id = e.id
JOIN leave_types lt ON lt.id = lb.leave_type_id
WHERE u.email = 'emp@acme.test' AND lt.code = 'ANNUAL';`,
            expectedOutput: ` full_name | role     | department  | remaining
-----------+----------+-------------+-----------
 Emp User  | employee | Engineering |      20.0`,
          },
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-37-ex1',
      prompt: `Add a CHECK or constraint idea that prevents an employee from being their own manager, and explain why a simple FOREIGN KEY to employees(id) is not enough.`,
      solution: {
        explanation: `FK only ensures manager_id points at some employee row. CHECK (manager_id IS DISTINCT FROM id) blocks the self-loop. Deeper cycles (A→B→A) need application validation or a recursive CTE guard on write — mention that as a follow-up.`,
      },
    },
    {
      id: 'day-37-ex2',
      prompt: `Why is UNIQUE (employee_id, leave_type_id, year) on leave_balances important for approvals?`,
      solution: {
        explanation: `Approvals update one deterministic balance row per type/year. Without uniqueness, concurrent creates could insert two balance rows and under-count usage. Upserts and FOR UPDATE locks target a single row.`,
        example: {
          title: `Upsert balance shell`,
          language: 'sql',
          code: `INSERT INTO leave_balances (employee_id, leave_type_id, year, entitled_days, used_days)
VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc',
        'dddddddd-dddd-dddd-dddd-dddddddddddd',
        2026, 20, 0)
ON CONFLICT (employee_id, leave_type_id, year) DO NOTHING
RETURNING employee_id, entitled_days;`,
          expectedOutput: `(one row on first run; no row on conflict when DO NOTHING)`,
        },
      },
    },
    {
      id: 'day-37-ex3',
      prompt: `Write the SQL to list all pending leave requests for employees managed by manager id bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.`,
      solution: {
        explanation: `Join leave_requests to employees filtered by manager_id and status pending.`,
        example: {
          title: `Manager approval inbox query`,
          language: 'sql',
          code: `SELECT lr.id, e.full_name, lr.start_date, lr.end_date, lr.days
FROM leave_requests lr
JOIN employees e ON e.id = lr.employee_id
WHERE e.manager_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
  AND lr.status = 'pending'
ORDER BY lr.created_at;`,
          expectedOutput: `(0..n pending rows for that manager's reports)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Storing role only on employees and not on users, then failing authz before the profile is loaded.`,
      correction: `Keep role on the auth principal (users) so guards work even when employee linkage is pending.`,
    },
    {
      mistake: `Seed that uses random UUIDs every run, breaking hard-coded test ids.`,
      correction: `Fix seed primary keys (or look up by email) so acceptance tests stay stable.`,
    },
    {
      mistake: `ON DELETE CASCADE from employees to leave_requests in a system that needs history.`,
      correction: `Restrict deletes; soft-deactivate employees; keep leave and audit rows.`,
    },
    {
      mistake: `No CHECK on end_date >= start_date, relying only on Zod.`,
      correction: `Validate in both API and database; DB constraints catch buggy clients and raw SQL.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-37-q1',
      topic: 'sql-and-data',
      question: `How do you model leave balances so approvals stay correct under concurrency?`,
      answer: `One row per employee/type/year with a uniqueness constraint; update used_days inside a transaction with row locks; enforce used_days <= entitled_days with CHECK plus application pre-checks for clear 422 errors.`,
    },
    {
      id: 'day-37-q2',
      topic: 'sql-and-data',
      question: `What belongs in migrations vs seed data?`,
      answer: `Migrations define schema and non-data structural changes for all environments. Seeds load reference/demo rows for local and test; production may get minimal reference data via controlled seeds or admin tooling, not developer demo users.`,
    },
    {
      id: 'day-37-q3',
      topic: 'sql-and-data',
      question: `How would you prevent overlapping leave requests in PostgreSQL?`,
      answer: `Use an exclusion constraint on (employee_id, daterange) for active statuses with gist, or serialize checks in a transaction with SELECT FOR UPDATE and a conflict query. Prefer DB enforcement when overlaps are critical.`,
    },
    {
      id: 'day-37-q4',
      topic: 'system-design',
      question: `Why keep audit_events append-only?`,
      answer: `Audit is evidence. Updates/deletes undermine trust and compliance. Store actor, action, entity, payload and timestamp; correct mistakes with compensating events, not edits.`,
    },
  ],
} satisfies LessonContent;
