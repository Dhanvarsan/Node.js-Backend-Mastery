import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Use NOT NULL, DEFAULT, UNIQUE, CHECK and foreign key constraints to encode business rules in the schema, and explain why database constraints complement (never replace) application validation.`,
    `Name constraints explicitly and read PostgreSQL constraint-violation errors, including SQLSTATE codes such as 23505, 23503, 23502 and 23514.`,
    `Choose ON DELETE and ON UPDATE behavior (RESTRICT, NO ACTION, CASCADE, SET NULL) from the business meaning of a relationship, and recognize the risk of cascading deletes.`,
    `Create partial and expression-based unique indexes to enforce rules such as "one pending request per day" and case-insensitive email uniqueness.`,
    `Describe schema migrations as ordered, versioned, immutable scripts tracked in a table, and run a forward-only migration workflow safely.`,
    `Use PostgreSQL's transactional DDL to make a migration atomic, and apply the expand, backfill, contract pattern to add a NOT NULL column to a populated table.`,
    `Translate database constraint errors into stable HTTP responses (409, 422) in the repository or error handler without leaking SQL details.`,
    `Judge which migration operations lock tables or rewrite data, and plan a deploy order in which old and new application versions both work.`,
  ],
  sections: [
    {
      id: 'why-constraints',
      title: `Constraints: rules the database enforces for everyone`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Validation in your API (Day 11) checks the data that arrives through that API. A constraint checks the data that arrives through every path: a second service, a nightly import, a migration, an engineer running UPDATE in a console, or a bug in a refactored handler. It is also the only mechanism that is correct under concurrency. Two requests that both check "is this email free?" and then insert will both pass the application check and create a duplicate; a UNIQUE constraint makes exactly one of them fail, no matter how the interleaving happens. The practical rule is layered defence: validate in the application to give friendly, field-level errors quickly, and declare the same invariants as constraints so that the data cannot become wrong even when the code is.`,
        },
        {
          kind: 'list',
          items: [
            `NOT NULL: the column must have a value. Add it to every column that the business always requires. Retrofitting it later means backfilling existing rows, so decide early.`,
            `DEFAULT: the value used when an INSERT omits the column (now(), 'pending', 0). Defaults make inserts shorter and migrations safer, because old code that does not know about a new column keeps working.`,
            `UNIQUE: no two rows share the same value (or the same combination of values). NULL values do not conflict with each other unless you say otherwise.`,
            `CHECK: an arbitrary boolean expression over the columns of one row, for example days > 0 or end_date >= start_date. A row is accepted when the expression is true or NULL (unknown), so combine CHECK with NOT NULL when NULL must be rejected.`,
            `PRIMARY KEY: UNIQUE plus NOT NULL, one per table. FOREIGN KEY: the value must exist in the referenced table's key, or be NULL if the column allows it.`,
            `Constraint names: PostgreSQL generates names such as employees_email_key and leave_requests_days_check. Give important constraints explicit names (CONSTRAINT leave_requests_days_positive CHECK ...) so that errors, migrations and your error-mapping code can refer to them reliably.`,
            `Constraints cannot see other rows or tables (except foreign keys and exclusion constraints). A rule such as "an employee cannot exceed their leave balance" depends on aggregates and needs a transaction with locking (Day 23), a trigger or application logic, not a CHECK.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `A table that defends itself: CHECK, UNIQUE, a partial unique index and foreign keys`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  full_name text NOT NULL
);
CREATE UNIQUE INDEX employees_email_lower_idx ON employees (lower(email));

CREATE TABLE leave_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id integer NOT NULL REFERENCES employees (id),
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  CONSTRAINT leave_requests_status_valid CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  CONSTRAINT leave_requests_dates_ordered CHECK (end_date >= start_date)
);
CREATE UNIQUE INDEX leave_requests_one_pending_per_start
  ON leave_requests (employee_id, start_date) WHERE status = 'pending';

INSERT INTO employees (email, full_name) VALUES ('ada@example.com', 'Ada Lovelace');

INSERT INTO leave_requests (employee_id, start_date, end_date) VALUES (1, '2026-03-10', '2026-03-13');

INSERT INTO employees (email, full_name) VALUES ('ADA@example.com', 'Another Ada');

INSERT INTO leave_requests (employee_id, start_date, end_date, status) VALUES (1, '2026-03-10', '2026-03-12', 'on_holiday');

INSERT INTO leave_requests (employee_id, start_date, end_date) VALUES (1, '2026-04-10', '2026-04-01');

INSERT INTO leave_requests (employee_id, start_date, end_date) VALUES (1, '2026-03-10', '2026-03-11');

INSERT INTO leave_requests (employee_id, start_date, end_date, status) VALUES (1, '2026-03-10', '2026-03-11', 'rejected');

SELECT id, start_date, end_date, status FROM leave_requests ORDER BY id;`,
            expectedOutput: `INSERT 0 1
INSERT 0 1
ERROR:  duplicate key value violates unique constraint "employees_email_lower_idx"
DETAIL:  Key (lower(email))=(ada@example.com) already exists.
ERROR:  new row for relation "leave_requests" violates check constraint "leave_requests_status_valid"
DETAIL:  Failing row contains (2, 1, 2026-03-10, 2026-03-12, on_holiday).
ERROR:  new row for relation "leave_requests" violates check constraint "leave_requests_dates_ordered"
DETAIL:  Failing row contains (3, 1, 2026-04-10, 2026-04-01, pending).
ERROR:  duplicate key value violates unique constraint "leave_requests_one_pending_per_start"
DETAIL:  Key (employee_id, start_date)=(1, 2026-03-10) already exists.
INSERT 0 1
 id | start_date |  end_date  |  status
----+------------+------------+----------
  1 | 2026-03-10 | 2026-03-13 | pending
  5 | 2026-03-10 | 2026-03-11 | rejected
(2 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Each failure is a different class of rule, and each message names the constraint, which is why explicit names are valuable: an error handler can map leave_requests_dates_ordered to a specific message.`,
            `The expression index on lower(email) makes uniqueness case-insensitive without changing the stored value. The application must still query with lower(email) = lower($1) for the index to be used (Day 24).`,
            `The partial unique index (WHERE status = 'pending') allows many historical rows for the same start date but only one that is currently pending, which models "one open request per day" without a lookup-then-insert race.`,
            `Rejected requests did not conflict with the pending one, because the partial index only covers rows that satisfy its WHERE clause.`,
            `Look at the ids in the final table: 1 and 5. The four failed inserts still consumed identity values 2 to 4, which is the "sequences have gaps" rule from Day 18 in action.`,
          ],
        },
      ],
    },
    {
      id: 'referential-actions',
      title: `Foreign key actions: what happens when a parent row goes away`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A foreign key protects references while the parent exists, but what should happen when someone deletes (or changes the key of) the parent? PostgreSQL lets you choose per foreign key with ON DELETE and ON UPDATE. The default is NO ACTION, which behaves like RESTRICT for practical purposes: the delete fails if any row still refers to it (RESTRICT checks immediately; NO ACTION can be deferred to the end of the transaction). CASCADE deletes the referring rows as well. SET NULL clears the referring column (it must be nullable), and SET DEFAULT replaces it with its default. The right answer comes from what the child row means without its parent. An attachment to a leave request has no meaning on its own, so CASCADE is natural. An employee's leave history is an audit-relevant record, so deleting the employee should be blocked (RESTRICT) and replaced by a soft delete, an is_active flag or a terminated status. An employee's manager_id should become NULL when the manager row is removed, which is SET NULL.`,
        },
        {
          kind: 'paragraph',
          text: `Be careful with CASCADE. It is convenient for tests and for true parent-owned data, but one DELETE can silently remove thousands of rows through several levels, and the deletion bypasses your application's audit logging. Many teams use CASCADE only for child rows that are an implementation detail of the parent (line items of an order, attachments), and RESTRICT everywhere else, combined with soft deletion (a deleted_at timestamp and a partial index such as WHERE deleted_at IS NULL) when records must remain for history or legal reasons. Remember too that deleting parents with many children is only fast if the child's foreign key column is indexed: PostgreSQL does not create that index for you, and without it each parent delete scans the child table (Day 24).`,
        },
        {
          kind: 'code',
          example: {
            title: `RESTRICT, CASCADE and SET NULL in one schema`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  manager_id integer REFERENCES employees (id) ON DELETE SET NULL
);
CREATE TABLE leave_requests (
  id integer PRIMARY KEY,
  employee_id integer NOT NULL REFERENCES employees (id) ON DELETE RESTRICT
);
CREATE TABLE leave_attachments (
  id integer PRIMARY KEY,
  leave_request_id integer NOT NULL REFERENCES leave_requests (id) ON DELETE CASCADE,
  file_name text NOT NULL
);

INSERT INTO employees VALUES (1, 'Grace Hopper', NULL), (2, 'Ada Lovelace', 1);
INSERT INTO leave_requests VALUES (10, 2);
INSERT INTO leave_attachments VALUES (100, 10, 'doctor-note.pdf'), (101, 10, 'plan.pdf');

DELETE FROM employees WHERE id = 2;

DELETE FROM leave_requests WHERE id = 10;
SELECT count(*) AS attachments_left FROM leave_attachments;

DELETE FROM employees WHERE id = 1;
SELECT id, full_name, manager_id FROM employees;`,
            expectedOutput: `INSERT 0 2
INSERT 0 1
INSERT 0 2
ERROR:  update or delete on table "employees" violates RESTRICT setting of foreign key constraint "leave_requests_employee_id_fkey" on table "leave_requests"
DETAIL:  Key (id)=(2) is referenced from table "leave_requests".
DELETE 1
 attachments_left
------------------
                0
(1 row)

DELETE 1
 id |  full_name   | manager_id
----+--------------+------------
  2 | Ada Lovelace |
(1 row)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Deleting Ada is refused while her leave request exists: RESTRICT protects history from an accidental delete.`,
            `Deleting the request removes its two attachments in the same statement: they cannot exist without it.`,
            `Deleting the manager does not remove Ada, but clears her manager_id: the relationship ends, the person stays. Without ON DELETE SET NULL the delete would fail with a foreign key error.`,
            `Whatever you choose, write it in the schema and in the API documentation: what does DELETE /employees/2 return when RESTRICT blocks it? A 409 Conflict is the usual answer (see the mapping section below).`,
          ],
        },
      ],
    },
    {
      id: 'migrations',
      title: `Migrations: versioned, ordered and never edited after release`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A schema is code that changes over time, and it must change identically on every machine: your laptop, CI, staging and production. A migration is a small, ordered script that moves the schema from one version to the next, committed to the repository next to the application code that needs it. A migration tool (node-pg-migrate, Knex, Prisma Migrate, Flyway or a few dozen lines of your own) does three things: it keeps a table (commonly schema_migrations) recording which versions have been applied, applies the pending scripts in version order, and refuses to proceed if something looks wrong, for example a previously applied file whose content has changed. The rule that follows is simple and strict: once a migration has run anywhere beyond your own machine, treat it as immutable. To change the schema further, add a new migration. Editing history makes databases diverge silently and the next deploy fails only on the environments that ran the old version.`,
        },
        {
          kind: 'list',
          items: [
            `Number migrations so that order is unambiguous (001_create_employees.sql, 002_add_status.sql, or a timestamp prefix to avoid merge conflicts between branches). Applying them is a deterministic function of the list.`,
            `Prefer forward-only migrations. "Down" scripts are rarely exercised, cannot restore dropped data, and encourage false confidence. The safer rollback is a new forward migration, plus designing each change to be compatible with the previous application version.`,
            `PostgreSQL supports transactional DDL: CREATE TABLE, ALTER TABLE and DROP INDEX can run inside BEGIN ... COMMIT and be rolled back entirely. Wrap each migration (and its schema_migrations insert) in one transaction so a failure leaves no half-applied state. The exceptions are CREATE INDEX CONCURRENTLY and a few other commands that cannot run in a transaction block; those need their own migration file.`,
            `Separate schema changes from data changes where practical, and make data backfills idempotent so a retry is harmless. Large backfills should run in batches outside the migration transaction so they do not hold locks and bloat the table.`,
            `Seed data (departments, roles, lookup values) belongs in migrations when the application cannot function without it, and in separate seed scripts when it is sample or development data.`,
            `Run migrations as a deploy step before the new application version starts (or from a single dedicated job), never from every replica at startup racing each other. Use an advisory lock (pg_advisory_lock) so that concurrent runners take turns.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Migration bookkeeping, a safe NOT NULL column and an atomic rollback`,
            language: 'sql',
            code: `CREATE TABLE schema_migrations (version integer PRIMARY KEY, name text NOT NULL);

-- migration 001
BEGIN;
CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  full_name text NOT NULL
);
INSERT INTO schema_migrations VALUES (1, 'create_employees');
COMMIT;

INSERT INTO employees (email, full_name) VALUES ('ada@example.com', 'Ada Lovelace'), ('grace@example.com', 'Grace Hopper');

-- migration 002: expand, backfill, then contract
BEGIN;
ALTER TABLE employees ADD COLUMN status text;
UPDATE employees SET status = 'active' WHERE status IS NULL;
ALTER TABLE employees ALTER COLUMN status SET DEFAULT 'active';
ALTER TABLE employees ALTER COLUMN status SET NOT NULL;
ALTER TABLE employees ADD CONSTRAINT employees_status_valid CHECK (status IN ('active', 'on_leave', 'terminated'));
INSERT INTO schema_migrations VALUES (2, 'add_employee_status');
COMMIT;

-- migration 003 contains a mistake: the whole transaction is undone
BEGIN;
ALTER TABLE employees ADD COLUMN phone text;
ALTER TABLE employees ADD COLUMN nickname text NOT NULL;
ROLLBACK;

SELECT column_name FROM information_schema.columns WHERE table_name = 'employees' ORDER BY ordinal_position;
SELECT version, name FROM schema_migrations ORDER BY version;`,
            expectedOutput: `INSERT 0 1
INSERT 0 2
UPDATE 2
INSERT 0 1
ERROR:  column "nickname" of relation "employees" contains null values
 column_name
-------------
 id
 email
 full_name
 status
(4 rows)

 version |        name
---------+---------------------
       1 | create_employees
       2 | add_employee_status
(2 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Migration 002 is the standard shape of a safe change to a populated table: add the column as nullable (cheap), backfill existing rows, set the default so new inserts keep working, and only then tighten with NOT NULL and a CHECK. Doing it in one ALTER with NOT NULL and no default would fail immediately, as migration 003 shows.`,
            `Because migration 003 ran in a transaction, the successful phone column was undone together with the failed one: the table is exactly as version 2 left it, and schema_migrations does not claim a version that did not happen.`,
            `On very large tables the individual steps matter: ADD COLUMN with a constant default is fast in PostgreSQL 11 and later (no rewrite), but SET NOT NULL scans the whole table under an ACCESS EXCLUSIVE lock. A common mitigation is to add a CHECK (status IS NOT NULL) constraint as NOT VALID, validate it separately (VALIDATE CONSTRAINT takes a weaker lock), and then SET NOT NULL, which can skip the scan.`,
            `Zero-downtime deploys use the expand and contract pattern across releases: release A adds the new column and writes both; a backfill fills history; release B reads only the new column; a later migration drops the old one. At every moment the schema works with both the old and the new application version, because during a rolling deploy both are running.`,
          ],
        },
      ],
    },
    {
      id: 'migration-runner-and-errors',
      title: `A migration runner and mapping constraint errors to HTTP`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Understanding how a runner works demystifies the tools. The essential algorithm is short: sort migrations by version, reject duplicate versions, compare checksums for those already applied, and for each pending one run the script and record the version in the same transaction. The sketch below uses an in-memory fake database so you can run it without PostgreSQL; a real runner replaces the fake with a pg client, BEGIN and COMMIT, and takes an advisory lock first. The checksum is what turns "never edit an applied migration" from a convention into a guard.`,
        },
        {
          kind: 'code',
          example: {
            title: `A minimal migration runner with ordering and checksum protection (migrate.ts)`,
            language: 'typescript',
            code: `import { createHash } from 'node:crypto';

interface Migration {
  version: number;
  name: string;
  sql: string;
}

class FakeDb {
  applied = new Map<number, string>(); // version -> checksum
  async transaction(work: () => void): Promise<void> {
    work(); // a real database would BEGIN / COMMIT / ROLLBACK here
  }
}

function checksum(migration: Migration): string {
  return createHash('sha256').update(migration.sql).digest('hex').slice(0, 8);
}

async function migrate(db: FakeDb, migrations: Migration[]): Promise<void> {
  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i].version === ordered[i - 1].version) throw new Error('duplicate version ' + ordered[i].version);
  }
  for (const migration of ordered) {
    const recorded = db.applied.get(migration.version);
    if (recorded !== undefined) {
      if (recorded !== checksum(migration)) {
        throw new Error('migration ' + migration.version + ' (' + migration.name + ') was edited after it was applied');
      }
      console.log('skip  ' + migration.version + ' ' + migration.name);
      continue;
    }
    await db.transaction(() => {
      console.log('apply ' + migration.version + ' ' + migration.name + ': ' + migration.sql);
      db.applied.set(migration.version, checksum(migration));
    });
  }
}

const db = new FakeDb();
const files: Migration[] = [
  { version: 2, name: 'add_status', sql: 'ALTER TABLE employees ADD COLUMN status text' },
  { version: 1, name: 'create_employees', sql: 'CREATE TABLE employees (id integer PRIMARY KEY)' },
];

await migrate(db, files);
console.log('-- second deploy, nothing new --');
await migrate(db, files);

files[0] = { ...files[0], sql: 'ALTER TABLE employees ADD COLUMN status varchar(10)' };
try {
  await migrate(db, files);
} catch (error) {
  console.log('refused: ' + (error as Error).message);
}`,
            expectedOutput: `apply 1 create_employees: CREATE TABLE employees (id integer PRIMARY KEY)
apply 2 add_status: ALTER TABLE employees ADD COLUMN status text
-- second deploy, nothing new --
skip  1 create_employees
skip  2 add_status
skip  1 create_employees
refused: migration 2 (add_status) was edited after it was applied`,
          },
        },
        {
          kind: 'paragraph',
          text: `The second half of the lesson is the boundary between SQL and HTTP. When a constraint rejects a write, node-postgres throws an error object with the SQLSTATE in error.code and the constraint name in error.constraint. Your repository (or one central error handler) should translate the handful of codes you expect into domain errors (Day 12), and let everything else become a 500 with a logged detail. Never forward the raw message to clients: it can include column values (error.detail contains the conflicting email) and table or constraint names that describe your schema.`,
        },
        {
          kind: 'code',
          example: {
            title: `Mapping SQLSTATE codes and constraint names to API errors`,
            language: 'typescript',
            code: `interface PgLikeError {
  code?: string;
  constraint?: string;
}

interface ApiError {
  status: number;
  code: string;
  message: string;
}

const messageByConstraint: Record<string, string> = {
  employees_email_lower_idx: 'An employee with this email already exists',
  leave_requests_dates_ordered: 'endDate must not be before startDate',
  leave_requests_one_pending_per_start: 'A pending request for that start date already exists',
};

function toApiError(error: PgLikeError): ApiError {
  const specific = error.constraint ? messageByConstraint[error.constraint] : undefined;
  switch (error.code) {
    case '23505': // unique_violation
      return { status: 409, code: 'CONFLICT', message: specific ?? 'The resource already exists' };
    case '23503': // foreign_key_violation
      return { status: 409, code: 'REFERENCE_CONFLICT', message: specific ?? 'The resource is referenced by, or refers to, a missing resource' };
    case '23514': // check_violation
      return { status: 422, code: 'INVALID_VALUE', message: specific ?? 'A value violates a business rule' };
    case '23502': // not_null_violation: a missing value the API should have validated
    default:
      return { status: 500, code: 'INTERNAL', message: 'Internal Server Error' };
  }
}

const samples: PgLikeError[] = [
  { code: '23505', constraint: 'employees_email_lower_idx' },
  { code: '23505' },
  { code: '23514', constraint: 'leave_requests_dates_ordered' },
  { code: '23503', constraint: 'leave_requests_employee_id_fkey' },
  { code: '23502' },
  { code: '57014' },
];
for (const sample of samples) {
  const api = toApiError(sample);
  console.log((sample.code ?? '?') + ' -> ' + api.status + ' ' + api.code + ': ' + api.message);
}`,
            expectedOutput: `23505 -> 409 CONFLICT: An employee with this email already exists
23505 -> 409 CONFLICT: The resource already exists
23514 -> 422 INVALID_VALUE: endDate must not be before startDate
23503 -> 409 REFERENCE_CONFLICT: The resource is referenced by, or refers to, a missing resource
23502 -> 500 INTERNAL: Internal Server Error
57014 -> 500 INTERNAL: Internal Server Error`,
          },
        },
        {
          kind: 'list',
          items: [
            `Unique and foreign key violations are conflicts with the current state of the data (409). A check violation is a semantically invalid value (422), ideally already caught by the validation layer, so the constraint acts as a backstop.`,
            `A not-null violation that reaches the database means that validation missed a required field: that is a programming error and a 500 is honest, with a server-side log.`,
            `Because the lookup is by constraint name, renaming a constraint in a migration is an API-affecting change: keep names stable and cover the mapping in a test against a real database.`,
            `Do not implement uniqueness as "SELECT first, then INSERT". Insert and handle the 23505, or use INSERT ... ON CONFLICT DO NOTHING / DO UPDATE when an idempotent upsert is what you want (Day 31).`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-19-ex1',
      prompt: `Add constraints to a leave_requests table so that days must be between 1 and 30, status can only be one of pending, approved, rejected or cancelled, and a reason is required (non-empty after trimming) when status is rejected. Demonstrate one accepted and two rejected inserts.`,
      solution: {
        explanation: `Row-level rules belong in CHECK constraints. The range uses BETWEEN (inclusive on both ends). The status list uses IN. The conditional rule is an implication, which SQL writes as NOT (premise) OR conclusion: either the status is not rejected, or a non-blank reason exists. Remember that CHECK accepts a row when the expression is NULL, so the reason test must handle NULL explicitly: coalesce(btrim(reason), '') <> '' turns a NULL or blank reason into an empty string and therefore false. Give each constraint a name so that error handlers and logs can identify the broken rule. These checks do not replace API validation (users deserve field-level messages), but they hold even for rows inserted by scripts and future services.`,
        example: {
          title: `Named CHECK constraints, including a conditional rule`,
          language: 'sql',
          code: `CREATE TABLE leave_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  days integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  reason text,
  CONSTRAINT leave_requests_days_range CHECK (days BETWEEN 1 AND 30),
  CONSTRAINT leave_requests_status_valid CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  CONSTRAINT leave_requests_rejection_needs_reason CHECK (status <> 'rejected' OR coalesce(btrim(reason), '') <> '')
);

INSERT INTO leave_requests (days) VALUES (5);
INSERT INTO leave_requests (days) VALUES (45);
INSERT INTO leave_requests (days, status, reason) VALUES (3, 'rejected', '   ');
INSERT INTO leave_requests (days, status, reason) VALUES (3, 'rejected', 'Overlaps the release freeze');
SELECT id, days, status FROM leave_requests ORDER BY id;`,
          expectedOutput: `INSERT 0 1
ERROR:  new row for relation "leave_requests" violates check constraint "leave_requests_days_range"
DETAIL:  Failing row contains (2, 45, pending, null).
ERROR:  new row for relation "leave_requests" violates check constraint "leave_requests_rejection_needs_reason"
DETAIL:  Failing row contains (3, 3, rejected,    ).
INSERT 0 1
 id | days |  status
----+------+----------
  1 |    5 | pending
  4 |    3 | rejected
(2 rows)`,
        },
      },
    },
    {
      id: 'day-19-ex2',
      prompt: `For each relationship choose RESTRICT, CASCADE or SET NULL and justify it: departments to employees, employees to leave_requests, leave_requests to leave_attachments, employees.manager_id to employees, and projects to assignments.`,
      solution: {
        explanation: `departments to employees: RESTRICT. A department that still has people must not disappear; the caller must reassign or archive first, and the API reports 409. employees to leave_requests: RESTRICT, because leave records are historical evidence for payroll and audits; offboard employees by setting a terminated status or deleted_at rather than deleting rows. leave_requests to leave_attachments: CASCADE, because an attachment is part of its request and meaningless alone; deleting the request should clean up its files' metadata (and a background job should remove the stored files). employees.manager_id: SET NULL, so that removing a manager leaves their reports in place with no manager, which the UI can then flag for reassignment; CASCADE here would delete whole subtrees of the organization. projects to assignments: CASCADE is reasonable because an assignment only describes membership in a project, but if assignments carry hours that feed payroll, RESTRICT plus archiving the project is safer. The consistent principle: cascade only for data owned by the parent, restrict for data with independent value, set null for optional references.`,
      },
    },
    {
      id: 'day-19-ex3',
      prompt: `A table employees already has 3 rows and no phone column. The product team wants phone to be required for new employees. Write the migration steps that add a NOT NULL phone column without breaking existing rows or the currently deployed application, and show that a new insert without a phone is rejected afterwards.`,
      solution: {
        explanation: `Adding NOT NULL in a single step fails because existing rows would violate it, and adding it before old application instances have been replaced would make their inserts fail. The safe sequence has three parts. Expand: add the column as nullable (instant) so both application versions work. Backfill: set a placeholder (or real data from another source) for existing rows, in batches on large tables. Contract: once every row has a value and the new application version always supplies one, add NOT NULL (and a CHECK that rejects the placeholder style of blank values if relevant). A DEFAULT would make old code succeed, but it would also hide missing input on new code paths, so here no default is set: the API must validate phone and the database backs it up. On a very large table, add the constraint as NOT VALID and validate it separately to avoid a long exclusive lock.`,
        example: {
          title: `Expand, backfill, contract for a required column`,
          language: 'sql',
          code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name text NOT NULL
);
INSERT INTO employees (full_name) VALUES ('Ada Lovelace'), ('Grace Hopper'), ('Sam Okafor');

BEGIN;
ALTER TABLE employees ADD COLUMN phone text;
UPDATE employees SET phone = 'unknown' WHERE phone IS NULL;
ALTER TABLE employees ALTER COLUMN phone SET NOT NULL;
COMMIT;

INSERT INTO employees (full_name) VALUES ('Alan Turing');
INSERT INTO employees (full_name, phone) VALUES ('Alan Turing', '+44 20 7946 0000');
SELECT id, full_name, phone FROM employees ORDER BY id;`,
          expectedOutput: `INSERT 0 3
UPDATE 3
ERROR:  null value in column "phone" of relation "employees" violates not-null constraint
DETAIL:  Failing row contains (4, Alan Turing, null).
INSERT 0 1
 id |  full_name   |      phone
----+--------------+------------------
  1 | Ada Lovelace | unknown
  2 | Grace Hopper | unknown
  3 | Sam Okafor   | unknown
  5 | Alan Turing  | +44 20 7946 0000
(4 rows)`,
        },
      },
    },
    {
      id: 'day-19-ex4',
      prompt: `Make employee emails unique regardless of case, but allow an email to be reused after an employee is soft-deleted (deleted_at is not NULL). Show that a duplicate active email fails and a reuse after soft deletion succeeds.`,
      solution: {
        explanation: `A plain UNIQUE (email) constraint is case-sensitive and also counts soft-deleted rows, so neither requirement is met. A unique index on lower(email) restricted with WHERE deleted_at IS NULL solves both: it normalizes case in the index expression and only covers active rows, so a former employee's address can be assigned to a new person. This is possible with a unique index but not with a table-level UNIQUE constraint, which does not accept expressions or predicates. Queries that look people up by email must use the same expression (lower(email) = lower($1)) so the planner can use this index. The violation is reported as 23505 with the index name, which you can map to a 409 exactly like a constraint.`,
        example: {
          title: `A case-insensitive partial unique index`,
          language: 'sql',
          code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  deleted_at timestamptz
);
CREATE UNIQUE INDEX employees_active_email_idx ON employees (lower(email)) WHERE deleted_at IS NULL;

INSERT INTO employees (email) VALUES ('ada@example.com');
INSERT INTO employees (email) VALUES ('Ada@Example.com');
UPDATE employees SET deleted_at = '2026-01-31T00:00:00Z' WHERE id = 1;
INSERT INTO employees (email) VALUES ('Ada@Example.com');
SELECT id, email, deleted_at IS NOT NULL AS deleted FROM employees ORDER BY id;`,
          expectedOutput: `INSERT 0 1
ERROR:  duplicate key value violates unique constraint "employees_active_email_idx"
DETAIL:  Key (lower(email))=(ada@example.com) already exists.
UPDATE 1
INSERT 0 1
 id |      email      | deleted
----+-----------------+---------
  1 | ada@example.com | t
  3 | Ada@Example.com | f
(2 rows)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Checking uniqueness with SELECT before INSERT and assuming that makes duplicates impossible.`,
      correction: `Two concurrent requests both pass the check. Declare a UNIQUE constraint or unique index, insert directly, and translate SQLSTATE 23505 into a 409 response (or use ON CONFLICT).`,
    },
    {
      mistake: `Editing a migration file that has already been applied in another environment.`,
      correction: `Treat applied migrations as immutable and record a checksum. Fix forward with a new migration so every database reaches the same schema through the same history.`,
    },
    {
      mistake: `Adding a NOT NULL column without a default to a populated table in one statement, or tightening constraints while old application versions are still running.`,
      correction: `Use expand, backfill, contract across deploys: add nullable, backfill, ship code that writes the column, then add NOT NULL (validating large tables with NOT VALID then VALIDATE CONSTRAINT).`,
    },
    {
      mistake: `Using ON DELETE CASCADE everywhere because it makes deletes "just work", including on employees or financial records.`,
      correction: `Cascade only data owned by the parent. Use RESTRICT (the default) or soft deletion for records with independent or audit value, and SET NULL for optional references.`,
    },
    {
      mistake: `Forwarding PostgreSQL error messages to API clients, which exposes table names, constraint names and the conflicting values.`,
      correction: `Map SQLSTATE codes and constraint names to stable API error codes and messages; log the original error with the request id on the server.`,
    },
    {
      mistake: `Assuming a CHECK constraint rejects NULL: a row is accepted when the expression evaluates to NULL.`,
      correction: `Pair CHECK with NOT NULL for required columns, or write the expression so that NULL yields false, for example with coalesce.`,
    },
    {
      mistake: `Running migrations automatically from every application instance at startup.`,
      correction: `Run migrations once per deploy from a dedicated step, guarded by an advisory lock, before the new application version takes traffic.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-19-q1',
      topic: 'sql-and-data',
      question: `Why define constraints in the database when you already validate input in the application?`,
      answer: `Application validation protects one entry point and cannot enforce rules that depend on concurrent state. Constraints are enforced by the database on every write from every path: other services, imports, migrations, manual fixes and future code. They are also the only reliable way to enforce uniqueness and referential integrity under concurrency, because two simultaneous requests can both pass an application-level "does it exist?" check and then both insert. The two layers have different jobs. The application validates early, returns field-level messages and handles business flows; the database is the last line of defence that guarantees that stored data is valid. I declare the same invariants in both places (NOT NULL, UNIQUE, CHECK, foreign keys), name the constraints, and translate violations to 409 or 422 responses, so the user experience stays friendly while the data stays trustworthy. Rules that need other rows (balances, overlapping ranges) need transactions with locking, exclusion constraints or serializable isolation instead.`,
    },
    {
      id: 'day-19-q2',
      topic: 'sql-and-data',
      question: `Explain ON DELETE CASCADE, SET NULL and RESTRICT, and how you decide between them.`,
      answer: `They define what happens to child rows when the referenced parent row is deleted. RESTRICT (and the default NO ACTION) blocks the delete while children exist; CASCADE deletes the children too; SET NULL clears the child's foreign key column, which must be nullable; SET DEFAULT assigns its default value. I decide from the meaning of the child without the parent. Data owned by the parent (line items, attachments) can cascade. Records with independent or legal value (leave history, invoices, audit logs) should be restricted and the parent soft-deleted or archived instead. Optional references such as manager_id should be SET NULL. CASCADE needs care: a single delete can remove many rows across several tables without passing through application logging, and it can take long locks. Also, PostgreSQL does not index the referencing column automatically, so add an index on foreign key columns, otherwise parent deletes and cascades scan the child table.`,
    },
    {
      id: 'day-19-q3',
      topic: 'production',
      question: `How do you change the schema of a large production table without downtime?`,
      answer: `I use backward-compatible, incremental steps (expand and contract) so that old and new application versions both work during a rolling deploy. For a new required column: add it as nullable (a metadata-only change; with a constant default it is also instant in PostgreSQL 11+), deploy code that writes it, backfill existing rows in small batches outside a long transaction, then add the constraint, using ADD CONSTRAINT ... NOT VALID followed by VALIDATE CONSTRAINT (which takes a weaker lock), and finally SET NOT NULL. For indexes I use CREATE INDEX CONCURRENTLY in its own non-transactional migration. For renames or type changes I add a new column, dual-write, backfill, switch reads and drop the old column in a later release, rather than ALTER ... RENAME or a type rewrite that locks the table. I set lock_timeout and statement_timeout in migrations so a blocked ALTER fails fast instead of queueing behind a long query and blocking all traffic behind it, and I test migrations against a production-sized copy.`,
    },
    {
      id: 'day-19-q4',
      topic: 'http-and-apis',
      question: `A POST /employees request violates a UNIQUE constraint on email. What does your API return, and how does the error get there?`,
      answer: `It returns 409 Conflict with a stable machine-readable code (for example EMAIL_ALREADY_EXISTS) and a safe message, because the request is well-formed but conflicts with the current state of the resource. Flow: the repository executes the INSERT; PostgreSQL raises SQLSTATE 23505 and node-postgres rejects with an error that has code and constraint properties; the repository (or a central error mapper) recognizes that code and the constraint name and throws a domain error such as DuplicateEmailError; the HTTP layer maps it to 409 through its single status table. I do not pre-check with a SELECT, since that is racy, and I do not forward error.detail, which contains the offending value. The same pattern handles foreign key violations (409 or 422 depending on the contract) and check violations (422), while unexpected codes become 500 with the full error logged along with a request id.`,
    },
  ],
} satisfies LessonContent;
