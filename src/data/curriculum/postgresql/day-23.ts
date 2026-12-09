import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Define a transaction and the ACID properties, and use BEGIN, COMMIT, ROLLBACK and SAVEPOINT to make multi-statement operations all-or-nothing.`,
    `Explain what happens to a PostgreSQL transaction after an error (aborted state) and how savepoints allow partial recovery.`,
    `Describe MVCC at a practical level, and state which anomalies (non-repeatable read, phantom, lost update, write skew) each isolation level (READ COMMITTED, REPEATABLE READ, SERIALIZABLE) allows.`,
    `Demonstrate a lost-update race in a read-modify-write service method and fix it with an atomic conditional UPDATE, SELECT ... FOR UPDATE, an optimistic version column or SERIALIZABLE with retries.`,
    `Use FOR UPDATE SKIP LOCKED to build a safe work queue, and apply consistent lock ordering to avoid deadlocks.`,
    `Implement a withTransaction helper for node-postgres that checks out one client, commits or rolls back, always releases, and retries on serialization failures and deadlocks.`,
    `Keep transactions short and free of network calls, and recognize idle-in-transaction connections as an operational hazard.`,
    `Decide where the transaction boundary belongs in a layered application (the service operation) and how repositories participate in it.`,
  ],
  sections: [
    {
      id: 'acid-and-transaction-basics',
      title: `Transactions: all or nothing`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A transaction groups several statements into one unit of work that either takes effect completely or not at all. The classic acronym ACID describes what the database promises. Atomicity: the statements commit together or are all undone. Consistency: a committed transaction moves the database from one state satisfying all constraints to another (constraints are checked, and violating one aborts the transaction). Isolation: concurrent transactions do not see each other's half-finished work, to a degree set by the isolation level. Durability: once COMMIT returns, the data survives a crash, because it has been written to the write-ahead log. Every statement already runs in its own implicit transaction; you open an explicit one with BEGIN when a business operation needs several statements, such as debiting a leave balance and inserting the request that justifies the debit (Day 12 left exactly this gap open).`,
        },
        {
          kind: 'list',
          items: [
            `BEGIN starts the transaction, COMMIT makes its changes permanent and visible to others, ROLLBACK discards them. If the connection drops before COMMIT, the server rolls back automatically.`,
            `In PostgreSQL any error inside a transaction puts it into an aborted state: every later statement fails with "current transaction is aborted, commands ignored until end of transaction block" until you ROLLBACK. There is no "continue after a failed statement" mode by default, which prevents committing a half-applied unit.`,
            `SAVEPOINT name marks a point inside the transaction, and ROLLBACK TO SAVEPOINT name undoes only the work after it and makes the transaction usable again. Use them for optional steps whose failure should not abort the whole operation (and note that a driver or ORM may use savepoints to emulate nested transactions).`,
            `DDL is transactional in PostgreSQL (Day 19), and so are sequences' effects on data but not on the sequence values themselves: a rolled-back insert still consumes an identity value.`,
            `Side effects outside the database do not roll back. If you send an email or publish a message and then the transaction fails, the message is already gone. Perform external effects after COMMIT, or record them in an outbox table in the same transaction and let a worker deliver them (Day 30).`,
            `SHOW transaction_isolation reports the current level. BEGIN ISOLATION LEVEL REPEATABLE READ (or SERIALIZABLE) sets it for one transaction.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Commit, abort, rollback and savepoint on a leave balance`,
            language: 'sql',
            code: `CREATE TABLE leave_balances (employee_id integer PRIMARY KEY, days integer NOT NULL CHECK (days >= 0));
CREATE TABLE leave_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id integer NOT NULL REFERENCES leave_balances (employee_id),
  days integer NOT NULL
);
INSERT INTO leave_balances VALUES (1, 10);

SHOW transaction_isolation;

BEGIN;
UPDATE leave_balances SET days = days - 4 WHERE employee_id = 1;
INSERT INTO leave_requests (employee_id, days) VALUES (1, 4);
COMMIT;
SELECT days FROM leave_balances WHERE employee_id = 1;

BEGIN;
INSERT INTO leave_requests (employee_id, days) VALUES (1, 9);
UPDATE leave_balances SET days = days - 9 WHERE employee_id = 1;
SELECT 1 AS still_running;
ROLLBACK;
SELECT (SELECT count(*) FROM leave_requests) AS requests, (SELECT days FROM leave_balances WHERE employee_id = 1) AS days_left;

BEGIN;
INSERT INTO leave_requests (employee_id, days) VALUES (1, 1);
SAVEPOINT optional_step;
UPDATE leave_balances SET days = days - 100 WHERE employee_id = 1;
ROLLBACK TO SAVEPOINT optional_step;
UPDATE leave_balances SET days = days - 1 WHERE employee_id = 1;
COMMIT;
SELECT (SELECT count(*) FROM leave_requests) AS requests, (SELECT days FROM leave_balances WHERE employee_id = 1) AS days_left;

BEGIN ISOLATION LEVEL SERIALIZABLE;
SHOW transaction_isolation;
ROLLBACK;`,
            expectedOutput: `INSERT 0 1
 transaction_isolation
-----------------------
 read committed
(1 row)

UPDATE 1
INSERT 0 1
 days
------
    6
(1 row)

INSERT 0 1
ERROR:  new row for relation "leave_balances" violates check constraint "leave_balances_days_check"
DETAIL:  Failing row contains (1, -3).
ERROR:  current transaction is aborted, commands ignored until end of transaction block
 requests | days_left
----------+-----------
        1 |         6
(1 row)

INSERT 0 1
ERROR:  new row for relation "leave_balances" violates check constraint "leave_balances_days_check"
DETAIL:  Failing row contains (1, -94).
UPDATE 1
 requests | days_left
----------+-----------
        2 |         5
(1 row)

 transaction_isolation
-----------------------
 serializable
(1 row)`,
          },
        },
        {
          kind: 'list',
          items: [
            `The first transaction applies both writes together. The second one fails on the CHECK constraint when the balance would go negative; the following SELECT is refused because the transaction is aborted, and ROLLBACK also removes the already inserted request, so the data is exactly as before.`,
            `In the savepoint example the failing debit of 100 days was undone without losing the request inserted earlier in the same transaction, and the corrected debit then committed both changes.`,
            `The default isolation level is read committed. A transaction can ask for a stricter one when it begins, as the last statement shows.`,
          ],
        },
      ],
    },
    {
      id: 'isolation-and-anomalies',
      title: `Concurrency: MVCC, isolation levels and the anomalies they allow`,
      blocks: [
        {
          kind: 'paragraph',
          text: `PostgreSQL implements isolation with multiversion concurrency control (MVCC): an UPDATE creates a new version of the row instead of overwriting the old one, and each statement or transaction reads from a consistent snapshot of committed versions. The practical consequence is that readers do not block writers and writers do not block readers; only two writers of the same row block each other, because the second must wait to see whether the first commits. Isolation levels define when the snapshot is taken. In READ COMMITTED (the default) every statement sees data committed before that statement started, so two identical SELECTs in one transaction can return different results if someone commits in between (a non-repeatable read). In REPEATABLE READ the snapshot is taken at the first statement and fixed for the transaction, so reads are stable and phantoms do not appear in PostgreSQL, but a concurrent update to a row you also try to update aborts you with a serialization error. SERIALIZABLE adds detection of dangerous patterns of dependencies, so the outcome equals some serial execution of the transactions, and aborts a victim when it cannot guarantee that.`,
        },
        {
          kind: 'paragraph',
          text: `The anomaly that matters most for application code is the lost update. A service reads a balance, decides in JavaScript, and writes the result back: two concurrent requests read the same balance, both decide that there is enough, and each writes its own computed value, so one debit overwrites the other and more days are granted than exist. The same shape appears as "check then insert" (the duplicate email check of Day 19), "read the counter, add one, write it back" and every "if (stock > 0) decrement" in a handler. Wrapping the read and the write in BEGIN and COMMIT does not by itself fix this under READ COMMITTED, because both transactions may read before either writes. You need a statement or lock that makes the check and the write indivisible. The simulation below shows the race with an in-memory store whose operations take a moment, like network calls to a database, and then the atomic fix.`,
        },
        {
          kind: 'code',
          example: {
            title: `A lost update in a read-modify-write handler, and the atomic fix (race.ts)`,
            language: 'typescript',
            code: `const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 1));

class FakeDb {
  balance = 10;
  async read(): Promise<number> {
    await tick();
    return this.balance;
  }
  async write(value: number): Promise<void> {
    await tick();
    this.balance = value;
  }
  // Like: UPDATE leave_balances SET days = days - $1 WHERE days >= $1
  async debitIfEnough(days: number): Promise<boolean> {
    await tick();
    if (this.balance < days) return false;
    this.balance -= days;
    return true;
  }
}

async function racyRequest(db: FakeDb, days: number): Promise<string> {
  const balance = await db.read(); // 1. read
  if (balance < days) return 'rejected'; // 2. decide in JavaScript
  await db.write(balance - days); // 3. write back a value computed from stale data
  return 'granted';
}

async function atomicRequest(db: FakeDb, days: number): Promise<string> {
  return (await db.debitIfEnough(days)) ? 'granted' : 'rejected';
}

const racy = new FakeDb();
const racyResults = await Promise.all([racyRequest(racy, 8), racyRequest(racy, 8)]);
console.log('racy:   ' + racyResults.join(', ') + ' -> balance ' + racy.balance + ' (16 days granted from 10)');

const atomic = new FakeDb();
const atomicResults = await Promise.all([atomicRequest(atomic, 8), atomicRequest(atomic, 8)]);
console.log('atomic: ' + atomicResults.join(', ') + ' -> balance ' + atomic.balance);`,
            expectedOutput: `racy:   granted, granted -> balance 2 (16 days granted from 10)
atomic: granted, rejected -> balance 2`,
          },
        },
        {
          kind: 'list',
          items: [
            `In the racy version both requests read 10, both pass the check and both write 2. The invariant "never grant more days than the balance" is silently broken, and no error is raised anywhere. Races like this pass every single-user test.`,
            `The atomic version moves the check into the write itself: the decision and the decrement happen in one indivisible step, so exactly one request wins. In SQL that is UPDATE ... SET days = days - $1 WHERE employee_id = $2 AND days >= $1, followed by a check of rowCount (1 means granted, 0 means insufficient balance or unknown employee).`,
            `Isolation levels are a trade-off: higher levels give simpler reasoning but abort more transactions, which the application must retry. Most services run READ COMMITTED and make individual hot spots safe with atomic statements or row locks; SERIALIZABLE is chosen for complex invariants over several rows, accepting retries.`,
            `Write skew is the subtle cousin: two transactions each read overlapping rows, each update different rows, and together they violate a rule that no single transaction broke (two on-call managers both go off duty because each saw the other still on duty). Row locks on the rows that were updated do not help; locking the rows that were read, a parent row, or SERIALIZABLE does.`,
          ],
        },
      ],
    },
    {
      id: 'locking-strategies',
      title: `Correctness toolbox: atomic updates, row locks, versions and queues`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Atomic conditional UPDATE: put the guard in the WHERE clause and test rowCount. It needs no explicit transaction, holds a row lock only for the statement, and is the first choice for counters, balances and stock. INSERT ... ON CONFLICT DO NOTHING is the same idea for "create if absent".`,
            `SELECT ... FOR UPDATE: lock the rows you read until the end of the transaction, so concurrent transactions that try to lock or modify them wait. Use it when the decision needs several reads or application logic before the write: read the balance and the pending requests under lock, decide, write. Add NOWAIT to fail immediately or SKIP LOCKED to skip rows that someone else holds.`,
            `Optimistic concurrency: store a version number (or use updated_at) in the row and update with WHERE id = $1 AND version = $2, setting version = version + 1. If rowCount is 0, someone changed the row since you read it, and the API returns 409 Conflict (or 412 with ETag and If-Match headers). It suits user-edited documents, where conflicts are rare and holding a lock while a person thinks is unacceptable.`,
            `SERIALIZABLE isolation: write the code as if it were alone, and let PostgreSQL abort transactions that cannot be serialized with SQLSTATE 40001. The application must retry the whole transaction (the helper below does). Keep the transactions small to reduce aborts.`,
            `FOR UPDATE SKIP LOCKED turns a table into a work queue: each worker claims a batch of unlocked rows, and concurrent workers get disjoint rows without blocking one another (Day 30).`,
            `Deadlocks occur when two transactions each hold a lock the other needs. PostgreSQL detects the cycle, aborts one with SQLSTATE 40P01, and the other proceeds. Reduce them by locking rows in a consistent order (for example ascending id), by keeping transactions short, and by retrying 40P01 just like 40001.`,
            `Advisory locks (pg_advisory_xact_lock(key)) lock an application-defined number rather than a row, useful for serializing a migration run or a per-tenant job. They are released automatically at transaction end when the xact variant is used.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Atomic UPDATE, optimistic versioning and a SKIP LOCKED queue`,
            language: 'sql',
            code: `CREATE TABLE leave_balances (employee_id integer PRIMARY KEY, days integer NOT NULL CHECK (days >= 0));
INSERT INTO leave_balances VALUES (1, 10);

UPDATE leave_balances SET days = days - 8 WHERE employee_id = 1 AND days >= 8;
UPDATE leave_balances SET days = days - 8 WHERE employee_id = 1 AND days >= 8;
SELECT days FROM leave_balances WHERE employee_id = 1;

CREATE TABLE employee_profiles (id integer PRIMARY KEY, bio text NOT NULL, version integer NOT NULL DEFAULT 1);
INSERT INTO employee_profiles (id, bio) VALUES (1, 'Mathematician');

UPDATE employee_profiles SET bio = 'Analyst', version = version + 1 WHERE id = 1 AND version = 1 RETURNING id, bio, version;
UPDATE employee_profiles SET bio = 'Programmer', version = version + 1 WHERE id = 1 AND version = 1 RETURNING id, bio, version;

CREATE TABLE jobs (id integer PRIMARY KEY, status text NOT NULL DEFAULT 'queued');
INSERT INTO jobs (id) VALUES (1), (2), (3), (4), (5);

UPDATE jobs SET status = 'running'
WHERE id IN (SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED)
RETURNING id, status;

SELECT status, count(*) AS jobs FROM jobs GROUP BY status ORDER BY status;`,
            expectedOutput: `INSERT 0 1
UPDATE 1
UPDATE 0
 days
------
    2
(1 row)

INSERT 0 1
 id |   bio   | version
----+---------+---------
  1 | Analyst |       2
(1 row)

 id | bio | version
----+-----+---------
(0 rows)

INSERT 0 5
 id | status
----+---------
  1 | running
  2 | running
(2 rows)

 status  | jobs
---------+------
 queued  |    3
 running |    2
(2 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `The second debit updates zero rows: the guard in WHERE made the check and the write one atomic step, and the balance stays at 2.`,
            `The first versioned update succeeds and returns the new version; the second, still holding version 1 from its stale read, matches no row. The API turns that into 409 and the client reloads before retrying, so nobody's edit is overwritten silently.`,
            `The queue statement claims two jobs and marks them running in one statement; a second worker running the same statement concurrently would skip the locked rows and claim jobs 3 and 4 instead of blocking.`,
          ],
        },
      ],
    },
    {
      id: 'transactions-in-node',
      title: `Transactions in Node.js: one client, always released, retried when needed`,
      blocks: [
        {
          kind: 'paragraph',
          text: `With node-postgres a transaction is only correct when every statement runs on the same client (Day 22), so the code checks one out of the pool, issues BEGIN, runs the work, issues COMMIT, and on any exception issues ROLLBACK, always releasing the client in finally. Writing this by hand in each service method invites mistakes (a forgotten ROLLBACK leaves the connection "idle in transaction" holding locks, a forgotten release leaks it), so wrap it once. The helper below also retries the whole callback when PostgreSQL reports a serialization failure (40001) or a deadlock (40P01), the two errors that mean "nothing is wrong with your code, try again". The callback must therefore be safe to run more than once: no external side effects inside it, and no state kept outside the transaction.`,
        },
        {
          kind: 'code',
          example: {
            title: `withTransaction: commit, rollback, release and bounded retries`,
            language: 'typescript',
            code: `import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 1000 });

const retryable = new Set(['40001', '40P01']);

async function withTransaction<T>(work: (client: pg.PoolClient) => Promise<T>, maxAttempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      const code = (error as { code?: string }).code;
      if (code !== undefined && retryable.has(code) && attempt < maxAttempts) {
        console.log('  retrying after ' + code + ' (attempt ' + attempt + ')');
        continue;
      }
      throw error;
    } finally {
      client.release();
    }
  }
}

await pool.query('CREATE TABLE leave_balances (employee_id integer PRIMARY KEY, days integer NOT NULL CHECK (days >= 0))');
await pool.query('CREATE TABLE leave_requests (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, employee_id integer NOT NULL, days integer NOT NULL)');
await pool.query('INSERT INTO leave_balances VALUES (1, 10)');

async function requestLeave(employeeId: number, days: number): Promise<string> {
  try {
    await withTransaction(async (client) => {
      const debit = await client.query('UPDATE leave_balances SET days = days - $2 WHERE employee_id = $1 AND days >= $2', [employeeId, days]);
      if (debit.rowCount !== 1) throw new Error('insufficient balance');
      await client.query('INSERT INTO leave_requests (employee_id, days) VALUES ($1, $2)', [employeeId, days]);
    });
    return 'granted ' + days;
  } catch (error) {
    return 'failed ' + days + ': ' + (error as Error).message;
  }
}

console.log(await requestLeave(1, 4));
console.log(await requestLeave(1, 7));

// Simulated serialization abort: we throw an Error with code '40001' in JS after a
// successful INSERT so withTransaction's retry path runs. PostgreSQL itself did not
// return 40001 here — a real conflict would abort at COMMIT or on a conflicting statement.
let flaky = 0;
const value = await withTransaction(async (client) => {
  flaky += 1;
  await client.query("INSERT INTO leave_requests (employee_id, days) VALUES (1, 0)");
  if (flaky < 3) throw Object.assign(new Error('could not serialize access'), { code: '40001' });
  return 'succeeded on attempt ' + flaky;
});
console.log(value);

const summary = await pool.query('SELECT (SELECT days FROM leave_balances) AS days_left, (SELECT count(*)::int FROM leave_requests) AS requests');
console.log('days_left=' + summary.rows[0].days_left + ' requests=' + summary.rows[0].requests + ' idle=' + pool.idleCount);
await pool.end();`,
            expectedOutput: `granted 4
failed 7: insufficient balance
  retrying after 40001 (attempt 1)
  retrying after 40001 (attempt 2)
succeeded on attempt 3
days_left=6 requests=2 idle=1`,
          },
        },
        {
          kind: 'list',
          items: [
            `The failed 7-day request rolled back completely: there is still exactly one request from the first call plus the one inserted by the retried transaction, whose two failed attempts were rolled back before the third succeeded.`,
            `The two "retrying after 40001" lines come from a simulated abort in application code (throw with code '40001'), not from PostgreSQL rejecting the INSERT. The helper treats any error with that SQLSTATE the same way a real serialization failure would be retried.`,
            `The pool has max 1, so the demonstration also proves that the client is released on every path: if any branch leaked it, the next call would time out instead of running.`,
            `Do the work that can fail for business reasons before or inside the transaction, but never call HTTP services, send emails or wait on user input inside it. A transaction that waits on a network call keeps its locks and its connection for the duration.`,
            `In a layered application the service decides the boundary (Day 12): a method such as requestLeave calls repo.withTransaction, and repository methods used inside accept the client (or a transaction-bound repository) so that all of them share the connection. Repositories do not start transactions on their own.`,
            `Add idle_in_transaction_session_timeout and statement_timeout on the server side, so a bug that opens a transaction and never finishes cannot hold locks indefinitely.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-23-ex1',
      prompt: `Transfer leave days from one employee to another atomically, failing (and changing nothing) when the sender has too few days. Use a transaction with two UPDATE statements and show both the successful and the failed transfer.`,
      solution: {
        explanation: `Both updates must commit together, so they run in one transaction. The debit is a conditional UPDATE guarded with days >= amount, which makes the sufficiency check atomic; when the guard fails the statement affects zero rows. SQL itself cannot "throw" on zero rows, so in application code the transaction callback checks rowCount and throws, which triggers ROLLBACK. In this SQL demonstration the CHECK constraint (days >= 0) plays the same role: it aborts the transaction when the debit would go negative, and the ROLLBACK that follows leaves both balances untouched. To avoid deadlocks when two transfers run in opposite directions (A to B and B to A), update the rows in a consistent order, for example by ascending employee_id, regardless of who is the sender.`,
        example: {
          title: `An atomic transfer between two balances`,
          language: 'sql',
          code: `CREATE TABLE leave_balances (employee_id integer PRIMARY KEY, days integer NOT NULL CHECK (days >= 0));
INSERT INTO leave_balances VALUES (1, 5), (2, 2);

BEGIN;
UPDATE leave_balances SET days = days - 3 WHERE employee_id = 1;
UPDATE leave_balances SET days = days + 3 WHERE employee_id = 2;
COMMIT;
SELECT employee_id, days FROM leave_balances ORDER BY employee_id;

BEGIN;
UPDATE leave_balances SET days = days + 9 WHERE employee_id = 1;
UPDATE leave_balances SET days = days - 9 WHERE employee_id = 2;
ROLLBACK;
SELECT employee_id, days FROM leave_balances ORDER BY employee_id;`,
          expectedOutput: `INSERT 0 2
UPDATE 1
UPDATE 1
 employee_id | days
-------------+------
           1 |    2
           2 |    5
(2 rows)

UPDATE 1
ERROR:  new row for relation "leave_balances" violates check constraint "leave_balances_days_check"
DETAIL:  Failing row contains (2, -4).
 employee_id | days
-------------+------
           1 |    2
           2 |    5
(2 rows)`,
        },
      },
    },
    {
      id: 'day-23-ex2',
      prompt: `A rule says that every department must always have at least one manager on duty. Two managers of the same department simultaneously go off duty; each transaction first checks that another manager is still on duty. Explain why both can succeed under READ COMMITTED and REPEATABLE READ, and give two ways to prevent the violation.`,
      solution: {
        explanation: `This is write skew. Each transaction reads the set of on-duty managers (two people), sees that the other manager is still on duty, and updates only its own row. Because they update different rows, no row-level conflict occurs, so neither transaction waits for or aborts the other; and each one's snapshot legitimately shows the other manager as on duty. Both commit, and the invariant "at least one on duty" is broken although each transaction was correct in isolation. Prevention options: (1) run the transactions at SERIALIZABLE and retry on 40001: PostgreSQL's serializable snapshot isolation detects the read-write dependency cycle and aborts one of them; (2) take an explicit lock that both transactions must acquire, for example SELECT ... FROM departments WHERE id = $1 FOR UPDATE at the start (locking the parent row serializes all duty changes of that department), or pg_advisory_xact_lock(department_id). A third option is to model the rule in data so that a constraint can enforce it, which is not possible for "at least one" with plain constraints and is why locking or serializable isolation is used.`,
      },
    },
    {
      id: 'day-23-ex3',
      prompt: `Implement optimistic concurrency for updating an employee profile. Two editors load version 1; the first saves successfully, and the second must be rejected rather than overwrite the first edit. Write the SQL and say which HTTP status the API returns.`,
      solution: {
        explanation: `The update includes the version the client last saw in the WHERE clause and increments it in the SET clause, so it only matches if nobody has changed the row since. Zero rows updated means a conflict (or that the row was deleted, which can be distinguished with a follow-up SELECT when the difference matters). The API responds with 409 Conflict (or 412 Precondition Failed when the version travels in an If-Match header as an ETag) and includes the current representation or version so the client can merge or retry. No lock is held while the human edits, which is the reason to prefer this approach over FOR UPDATE for user-edited data. The version column should be NOT NULL with a default of 1 and be incremented by every writer, including background jobs, or the protection has gaps.`,
        example: {
          title: `Versioned update that rejects the second writer`,
          language: 'sql',
          code: `CREATE TABLE employee_profiles (id integer PRIMARY KEY, bio text NOT NULL, version integer NOT NULL DEFAULT 1);
INSERT INTO employee_profiles (id, bio) VALUES (1, 'Mathematician');

UPDATE employee_profiles SET bio = 'Analyst of the engine', version = version + 1 WHERE id = 1 AND version = 1;
UPDATE employee_profiles SET bio = 'First programmer', version = version + 1 WHERE id = 1 AND version = 1;
SELECT id, bio, version FROM employee_profiles;`,
          expectedOutput: `INSERT 0 1
UPDATE 1
UPDATE 0
 id |          bio          | version
----+-----------------------+---------
  1 | Analyst of the engine |       2
(1 row)`,
        },
      },
    },
    {
      id: 'day-23-ex4',
      prompt: `Two workers poll a jobs table. Write the claim statement so that each worker takes up to two queued jobs without blocking the other and without taking the same job twice. Show two successive claims (worker-a, then worker-b) and the resulting table. (A single session cannot reproduce true concurrency, so the example shows the statement and the states it produces.)`,
      solution: {
        explanation: `The claim is a single UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED LIMIT n) RETURNING *. The subquery selects candidate rows and locks them; rows already locked by another transaction are skipped instead of waited for, so concurrent workers get disjoint sets. Updating the status to running in the same statement makes the claim visible to everyone as soon as the transaction commits. With a real second connection you would see the second worker receive jobs 3 and 4 while the first still holds its locks; with a single session this example shows the claim logic and its effect, and the lock behaviour is the same in a multi-connection setting. A worker that crashes mid-job leaves rows in running state, so production queues add a heartbeat or lease timestamp and a reaper that re-queues stale jobs (Day 30).`,
        example: {
          title: `Claiming jobs with FOR UPDATE SKIP LOCKED`,
          language: 'sql',
          code: `CREATE TABLE jobs (id integer PRIMARY KEY, status text NOT NULL DEFAULT 'queued', worker text);
INSERT INTO jobs (id) VALUES (1), (2), (3), (4), (5);

BEGIN;
UPDATE jobs SET status = 'running', worker = 'worker-a'
WHERE id IN (SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED)
RETURNING id, worker;
COMMIT;

UPDATE jobs SET status = 'running', worker = 'worker-b'
WHERE id IN (SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED)
RETURNING id, worker;

SELECT id, status, worker FROM jobs ORDER BY id;`,
          expectedOutput: `INSERT 0 5
 id |  worker
----+----------
  1 | worker-a
  2 | worker-a
(2 rows)

 id |  worker
----+----------
  3 | worker-b
  4 | worker-b
(2 rows)

 id | status  |  worker
----+---------+----------
  1 | running | worker-a
  2 | running | worker-a
  3 | running | worker-b
  4 | running | worker-b
  5 | queued  |
(5 rows)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Implementing read-modify-write in application code (SELECT the balance, check it in JavaScript, UPDATE it) and assuming it is safe because it is wrapped in BEGIN and COMMIT.`,
      correction: `Make the check and the write one atomic statement (WHERE days >= $1 and check rowCount), lock the rows with FOR UPDATE, use a version column, or run at SERIALIZABLE and retry.`,
    },
    {
      mistake: `Running BEGIN, the statements and COMMIT through pool.query, so they may use different connections.`,
      correction: `Check out one client with pool.connect(), run all statements on it, and release it in finally, preferably through a withTransaction helper.`,
    },
    {
      mistake: `Forgetting ROLLBACK (or the release) on an error path, leaving a connection idle in transaction and holding locks.`,
      correction: `Centralize the pattern in one helper that always rolls back on error and releases in finally. Set idle_in_transaction_session_timeout as a safety net.`,
    },
    {
      mistake: `Doing slow or external work inside a transaction: HTTP requests, emails, file uploads, waiting for user input.`,
      correction: `Keep transactions short and database-only. Do external effects after COMMIT, or write an outbox row inside the transaction and deliver it asynchronously.`,
    },
    {
      mistake: `Treating serialization failures (40001) and deadlocks (40P01) as unexpected 500 errors.`,
      correction: `Retry the whole transaction a bounded number of times, with jitter, and make the callback free of side effects so it can safely run again. Lock rows in a consistent order to reduce deadlocks.`,
    },
    {
      mistake: `Raising the isolation level to SERIALIZABLE globally without adding retries, then seeing random failures under load.`,
      correction: `Use SERIALIZABLE only where the invariant needs it, keep those transactions small and add the retry loop. Prefer atomic statements and targeted locks for simple hot spots.`,
    },
    {
      mistake: `Assuming a rolled-back transaction also undoes emails sent, messages published or sequence values consumed.`,
      correction: `Only database changes roll back. Order side effects after COMMIT or use an outbox, and never rely on gap-free identity values.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-23-q1',
      topic: 'sql-and-data',
      question: `What are the ACID properties, and which PostgreSQL mechanisms provide them?`,
      answer: `Atomicity means a transaction's changes are applied entirely or not at all: PostgreSQL writes new row versions and marks them visible only at COMMIT, and ROLLBACK (or a crash before commit) simply leaves them invisible. Consistency means a committed transaction leaves all declared constraints satisfied; constraints (NOT NULL, CHECK, UNIQUE, foreign keys) are enforced during the transaction and violations abort it. Isolation means concurrent transactions do not observe each other's partial work to a degree set by the isolation level; PostgreSQL implements it with multiversion concurrency control, where each statement or transaction reads a snapshot of committed row versions, and with row-level locks for writers. Durability means committed data survives crashes: changes are written to the write-ahead log and flushed to disk before COMMIT returns (controlled by synchronous_commit and the fsync settings), and replayed after a crash. Together they allow a service to treat "debit a balance and insert a request" as one indivisible business operation.`,
    },
    {
      id: 'day-23-q2',
      topic: 'sql-and-data',
      question: `Describe the PostgreSQL isolation levels and the anomalies each one allows.`,
      answer: `PostgreSQL offers three effective levels (READ UNCOMMITTED behaves as READ COMMITTED). READ COMMITTED, the default, gives each statement a fresh snapshot of committed data: dirty reads cannot happen, but non-repeatable reads, phantoms, lost updates in read-modify-write code and write skew can. REPEATABLE READ fixes the snapshot at the start of the transaction, so repeated reads are stable and phantoms do not occur in PostgreSQL's implementation; a conflicting concurrent update of a row you modify raises a serialization failure (40001) instead of silently overwriting, but write skew is still possible. SERIALIZABLE (serializable snapshot isolation) additionally tracks read-write dependencies and aborts one transaction when the result could not equal any serial order, eliminating write skew at the cost of possible 40001 aborts that the application must retry. Higher levels trade throughput and retries for simpler reasoning. In practice I stay on READ COMMITTED and use atomic UPDATE statements, FOR UPDATE locks, or optimistic versions for specific hot spots, and use SERIALIZABLE with a retry helper when an invariant spans several rows.`,
    },
    {
      id: 'day-23-q3',
      topic: 'sql-and-data',
      question: `Two requests debit the same leave balance at the same time and the balance ends up wrong. What happened and how do you fix it?`,
      answer: `This is a lost update caused by read-modify-write logic: both requests read the same balance, both decide in application code that it is sufficient, and each writes a value computed from the stale read, so one debit overwrites the other (or both succeed when only one should). Wrapping the statements in a transaction at READ COMMITTED does not prevent it. Fixes, in order of preference: a single atomic statement UPDATE leave_balances SET days = days - $1 WHERE employee_id = $2 AND days >= $1, then check rowCount (the second request updates zero rows and is rejected); or lock the row with SELECT ... FOR UPDATE at the start of the transaction so the second transaction waits and then sees the new balance; or use optimistic concurrency with a version column and retry on conflict; or run at SERIALIZABLE and retry on 40001. I back the invariant with a CHECK (days >= 0) constraint, and I add a concurrent test that fires parallel requests against a real database to prove the fix.`,
    },
    {
      id: 'day-23-q4',
      topic: 'production',
      question: `How do you structure transaction handling in a Node.js and PostgreSQL service, and what operational problems can transactions cause?`,
      answer: `I define the transaction boundary at the service operation that represents the business unit of work and give it a withTransaction(fn) helper: it checks out one client from the pool, runs BEGIN, calls fn with the client (or a transaction-bound repository), COMMITs on success, ROLLBACKs on any error, retries serialization failures and deadlocks a bounded number of times, and always releases the client in finally. Repositories never start their own transaction; they accept the client. Inside the transaction I only do database work, keeping it short, and I perform external effects after commit or through an outbox table. Operational hazards: connections left idle in transaction hold locks and block vacuum (mitigated with idle_in_transaction_session_timeout and statement_timeout), long transactions bloat tables and delay migrations, leaked clients exhaust the pool, lock waits cascade into request timeouts, and deadlocks appear when code locks rows in inconsistent order. I monitor pool waiting counts and pg_stat_activity for old transactions and lock waits.`,
    },
    {
      id: 'day-23-q5',
      topic: 'system-design',
      question: `When would you choose pessimistic locking (SELECT FOR UPDATE) over optimistic concurrency with a version column?`,
      answer: `Pessimistic locking suits short, high-contention operations where conflicts are likely and the transaction completes within milliseconds: decrementing stock, claiming a job, updating a hot counter, or making a decision that depends on several rows. Waiting is cheap and guarantees progress without retries, but it holds locks, can cause deadlocks, and must never span user think time. Optimistic concurrency fits low-contention, long-running interactions, such as an HR manager editing a profile for minutes: no lock is held, the update succeeds only if the version is unchanged, and on conflict the API returns 409 or 412 so the client can reload and merge. It scales across multiple services and HTTP requests, because the version travels with the representation (ETag and If-Match). If conflicts are frequent, optimistic updates waste work through retries, and locking or an atomic statement is better. For single-statement invariants an atomic conditional UPDATE is simpler than either.`,
    },
  ],
} satisfies LessonContent;
