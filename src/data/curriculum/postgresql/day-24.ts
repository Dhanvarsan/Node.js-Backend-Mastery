import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain how a B-tree index lets PostgreSQL find rows without reading the whole table, and what indexes cost in disk space and write performance.`,
    `Read an EXPLAIN plan from the inside out: scan nodes (Seq Scan, Index Scan, Index Only Scan, Bitmap Heap Scan), join nodes (Nested Loop, Hash Join, Merge Join), Sort, Limit and filter lines.`,
    `Distinguish EXPLAIN (estimates) from EXPLAIN ANALYZE (executes the statement), compare estimated and actual row counts, and use ANALYZE safely around data-modifying statements.`,
    `Design composite indexes with the right column order for equality, range and ORDER BY clauses, and recognize when the leftmost-prefix rule applies.`,
    `Choose among partial, expression, covering (INCLUDE) and unique indexes, and index foreign key columns for joins and cascading deletes.`,
    `Predict why a query ignores an index: a function applied to the column, a low-selectivity predicate, a type mismatch, a leading wildcard or stale statistics.`,
    `Create indexes on busy tables safely with CREATE INDEX CONCURRENTLY, and find unused or redundant indexes before they slow down writes.`,
    `Automate a regression guard that inspects a query plan from tests, and follow a measure, change, re-measure workflow for slow endpoints.`,
  ],
  sections: [
    {
      id: 'how-indexes-work',
      title: `How PostgreSQL finds rows: sequential scans, indexes and the planner`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Without an index, the only way to answer WHERE email = 'x' is a sequential scan: read every row of the table and test the condition. That is perfectly fine for 200 rows and a disaster for 20 million, and the cost grows linearly with the table, so a query that is fast in development becomes the slow endpoint in production. An index is a separate, sorted data structure (by default a B-tree) that maps column values to the physical location of the rows that contain them. A lookup walks a small tree of pages (typically three or four levels even for millions of rows) and jumps to the matching rows, so the cost grows roughly with the logarithm of the table size. The price is paid elsewhere: an index takes disk space and memory, and every INSERT, every UPDATE of an indexed column and every DELETE must also maintain each index on the table. Indexes are therefore a trade of write cost and storage for read speed, and each one should be justified by a real query.`,
        },
        {
          kind: 'paragraph',
          text: `You never tell PostgreSQL to use an index. The query planner enumerates ways to run the query, estimates the cost of each from table statistics (collected by ANALYZE, and refreshed automatically by autovacuum), and runs the cheapest. That is why an index is sometimes ignored, and the planner is often right to ignore it: reading 85 percent of a table through an index is slower than a straight sequential read, because index access jumps around the table, while sequential reads are fast. The decision depends on selectivity, the fraction of rows a condition returns. Highly selective predicates (a unique email, one id) love indexes; predicates that match most rows (status = 'active' when nearly everybody is active) do not.`,
        },
        {
          kind: 'list',
          items: [
            `Seq Scan: read the whole table. Best when most rows qualify or the table is tiny.`,
            `Index Scan: walk the index and fetch each matching row from the table (the heap). Best for few rows, and it returns rows in index order, which can satisfy ORDER BY and LIMIT without a sort.`,
            `Bitmap Index Scan + Bitmap Heap Scan: collect all matching row locations from the index into a bitmap, then visit table pages in physical order. Used for a moderate number of rows, or to combine several indexes with AND or OR.`,
            `Index Only Scan: answer entirely from the index when it contains every column the query needs (and the table's visibility map shows the pages are all-visible, maintained by VACUUM).`,
            `Table statistics matter: after a bulk load or a big change, run ANALYZE (or wait for autovacuum), or the planner works with wrong row estimates and may pick a bad plan.`,
            `The planner chooses plans by estimated cost, so the same query can use different plans on different data volumes, different PostgreSQL versions and different settings. Test with realistic data, not with ten rows, because on a tiny table a sequential scan is correct and no index would ever be used.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `The same lookup without and with an index, and a function that hides the column`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  department_id integer NOT NULL,
  status text NOT NULL,
  hired_on date NOT NULL
);
INSERT INTO employees (email, department_id, status, hired_on)
SELECT 'user' || g || '@example.com',
       (g % 50) + 1,
       CASE WHEN g % 20 = 0 THEN 'terminated' WHEN g % 10 = 0 THEN 'on_leave' ELSE 'active' END,
       date '2015-01-01' + (g % 3000)
FROM generate_series(1, 20000) AS g;
ANALYZE employees;

EXPLAIN (COSTS OFF) SELECT id FROM employees WHERE email = 'user777@example.com';

CREATE UNIQUE INDEX employees_email_idx ON employees (email);
EXPLAIN (COSTS OFF) SELECT id FROM employees WHERE email = 'user777@example.com';

EXPLAIN (COSTS OFF) SELECT id FROM employees WHERE lower(email) = 'user777@example.com';

CREATE UNIQUE INDEX employees_email_lower_idx ON employees (lower(email));
EXPLAIN (COSTS OFF) SELECT id FROM employees WHERE lower(email) = 'user777@example.com';`,
            expectedOutput: `INSERT 0 20000
                   QUERY PLAN
-------------------------------------------------
 Seq Scan on employees
   Filter: (email = 'user777@example.com'::text)
(2 rows)

                     QUERY PLAN
-----------------------------------------------------
 Index Scan using employees_email_idx on employees
   Index Cond: (email = 'user777@example.com'::text)
(2 rows)

                       QUERY PLAN
--------------------------------------------------------
 Seq Scan on employees
   Filter: (lower(email) = 'user777@example.com'::text)
(2 rows)

                         QUERY PLAN
------------------------------------------------------------
 Index Scan using employees_email_lower_idx on employees
   Index Cond: (lower(email) = 'user777@example.com'::text)
(2 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Plans are printed as a tree, indented by depth. Here each plan is a single node. Before the index, the Filter line shows the work PostgreSQL does for every one of the 20,000 rows; after it, an Index Cond replaces the filter, meaning the condition is used to navigate the index instead of being tested row by row.`,
            `The third plan is the classic trap: the index on email is useless for lower(email) = ..., because the index stores raw emails, not lowercased ones. Applying a function to the column hides it from an ordinary index.`,
            `An expression index on lower(email) fixes it, but the query must use exactly that expression. This is the same index that enforces case-insensitive uniqueness on Day 19, so one index serves both the constraint and the login lookup.`,
            `The exact node names and the choice between plans can vary by PostgreSQL version and data; read the shape, not the exact wording. Use EXPLAIN (COSTS OFF) in tests and documentation to remove cost numbers that change from machine to machine.`,
          ],
        },
      ],
    },
    {
      id: 'reading-plans',
      title: `Reading EXPLAIN and EXPLAIN ANALYZE`,
      blocks: [
        {
          kind: 'paragraph',
          text: `EXPLAIN shows the plan the planner chose, with estimated costs and row counts, without running the statement. EXPLAIN ANALYZE actually executes the statement and adds measured values: actual rows, number of loops and time per node. Because it really runs, EXPLAIN ANALYZE on an UPDATE, DELETE or INSERT really modifies data, so wrap it in a transaction you roll back (BEGIN; EXPLAIN ANALYZE ...; ROLLBACK;), and be careful about running it against production on expensive queries. Useful options are BUFFERS (pages read from cache and from disk) and, in tests, COSTS OFF, TIMING OFF and SUMMARY OFF to get stable text. Read a plan from the innermost, most indented node outward: each node produces rows that its parent consumes, and the total cost shown at the top includes everything beneath it.`,
        },
        {
          kind: 'list',
          items: [
            `Estimated versus actual rows: the planner's estimate (rows=...) comes from statistics; ANALYZE shows actual rows. A large mismatch (estimated 10, actual 100,000) is the most common root cause of a bad plan: refresh statistics with ANALYZE, add extended statistics for correlated columns, or rewrite the predicate.`,
            `Rows Removed by Filter: how many rows a node read and threw away. A scan that removes 19,999 rows to return one is doing 20,000 times the necessary work, which signals a missing index.`,
            `loops: how many times a node ran. In a Nested Loop the inner side runs once per outer row, so a small per-loop cost multiplied by many loops adds up (the N+1 problem inside the database).`,
            `Join algorithms: Nested Loop (for each outer row, probe the inner side; great when the outer side is small and the inner side is indexed), Hash Join (build a hash table of one side, probe it with the other; good for large unsorted inputs, needs memory) and Merge Join (both sides sorted on the join key). Seeing a Hash Join over two big tables is normal; seeing a Nested Loop with a Seq Scan inside it is a bug waiting for data.`,
            `Sort: an explicit sort node means no index delivered the order. top-N heapsort (with LIMIT) is cheap, but a sort of millions of rows may spill to disk (external merge), which shows in ANALYZE. An index whose order matches ORDER BY removes the Sort node entirely, which is how list endpoints stay fast.`,
            `Limit: stops pulling rows from its child once enough have been produced, which is why ORDER BY ... LIMIT 10 with a matching index reads only a handful of rows, and why LIMIT without an index on the sort key still has to sort everything first.`,
            `Time: time is reported per node, inclusive of children, in milliseconds per loop; multiply by loops for the node's total.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `A list endpoint query: sort node before, no sort after a matching composite index`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  department_id integer NOT NULL,
  status text NOT NULL,
  hired_on date NOT NULL
);
INSERT INTO employees (email, department_id, status, hired_on)
SELECT 'user' || g || '@example.com',
       (g % 50) + 1,
       CASE WHEN g % 20 = 0 THEN 'terminated' WHEN g % 10 = 0 THEN 'on_leave' ELSE 'active' END,
       date '2015-01-01' + (g % 3000)
FROM generate_series(1, 20000) AS g;
ANALYZE employees;

EXPLAIN (COSTS OFF)
SELECT id, email FROM employees
WHERE department_id = 7 AND status = 'active'
ORDER BY hired_on DESC, id DESC
LIMIT 10;

CREATE INDEX employees_dept_status_hired_idx ON employees (department_id, status, hired_on DESC, id DESC);
ANALYZE employees;

EXPLAIN (COSTS OFF)
SELECT id, email FROM employees
WHERE department_id = 7 AND status = 'active'
ORDER BY hired_on DESC, id DESC
LIMIT 10;`,
            expectedOutput: `INSERT 0 20000
                                QUERY PLAN
---------------------------------------------------------------------------
 Limit
   ->  Sort
         Sort Key: hired_on DESC, id DESC
         ->  Seq Scan on employees
               Filter: ((department_id = 7) AND (status = 'active'::text))
(5 rows)

                               QUERY PLAN
-------------------------------------------------------------------------
 Limit
   ->  Index Scan using employees_dept_status_hired_idx on employees
         Index Cond: ((department_id = 7) AND (status = 'active'::text))
(3 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Before the index the plan has three layers: a Seq Scan applies both filters to all rows, a Sort orders the survivors, and Limit keeps ten. The work is proportional to the table size, whatever the page size is.`,
            `After the index there is no Sort node: the index already delivers rows for the department and status in the requested order, and Limit stops after ten. Work is now proportional to the page size, which is the property you want for an endpoint called thousands of times a minute.`,
            `The order of the columns in the index mirrors the query: equality columns first (department_id, status), then the ORDER BY columns in the same directions (hired_on DESC, id DESC). The trailing id also makes the order total, which Day 25 uses for keyset pagination.`,
          ],
        },
      ],
    },
    {
      id: 'choosing-indexes',
      title: `Choosing and designing indexes`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Start from queries, not from tables. Collect the WHERE, JOIN and ORDER BY patterns of the endpoints that matter (the slow ones from monitoring, or the high-traffic ones) and design indexes for those. Indexing every column "just in case" slows every write and rarely helps.`,
            `Composite indexes follow the leftmost-prefix rule: an index on (department_id, status, hired_on) can serve queries that constrain department_id, or department_id and status, or all three, but not a query that only filters on status (newer PostgreSQL versions can sometimes skip the leading column, but do not design around it). Put equality-tested columns first, then at most one range column (a range ends the benefit of later columns for filtering), then the ORDER BY columns.`,
            `A composite index replaces a single-column index on its first column. An index on (department_id) is redundant next to (department_id, status, ...), and the extra index costs writes for no benefit; look for such duplicates when reviewing a schema.`,
            `Foreign key columns need an index when the child table is queried by parent (all leave requests of an employee) or when parent rows are deleted: without it, each parent delete (and each cascade) scans the whole child table. PostgreSQL indexes the referenced primary key automatically but not the referencing column.`,
            `Partial indexes cover only the rows that match a WHERE clause: CREATE INDEX ON leave_requests (start_date) WHERE status = 'pending'. They are tiny when the interesting rows are a small fraction (open tasks, unprocessed jobs), cheap to maintain, and can also enforce partial uniqueness (Day 19). The query must include the same predicate (or one that implies it).`,
            `Expression indexes (lower(email), date_trunc('day', created_at)) index the computed value. The query must repeat the expression exactly.`,
            `Covering indexes with INCLUDE (CREATE INDEX ON employees (hired_on) INCLUDE (salary_cents)) store extra columns in the index leaf so that a query needing only those columns can use an Index Only Scan with no table access. Use sparingly: they make the index larger.`,
            `Other index types exist for other questions: GIN for jsonb containment, arrays and full-text search, GiST and SP-GiST for geometric and range data, BRIN for huge append-only tables ordered by time, and pg_trgm trigram indexes for LIKE '%term%' searches that a B-tree cannot do. A plain B-tree on a text column can support prefix LIKE only with a suitable operator class or collation, which is a frequent surprise.`,
            `Selectivity decides whether an index pays off. A boolean or three-value status column rarely deserves its own index, though a partial index on the rare value often does.`,
            `Type and collation mismatches can disable an index: comparing an integer column with a text parameter, or a varchar with a different collation, forces conversions. Make sure application parameters have the column's type.`,
            `On a live table, create indexes with CREATE INDEX CONCURRENTLY, which does not block writes (it takes longer, cannot run inside a transaction block, and can leave an invalid index if it fails, which you must drop and recreate). Put it in its own migration (Day 19).`,
            `Measure unused indexes with pg_stat_user_indexes (idx_scan = 0 over a representative period) before dropping; check that no constraint or replica relies on them.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Low selectivity versus a rare value, and a covering index for an index-only scan`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  department_id integer NOT NULL,
  status text NOT NULL,
  hired_on date NOT NULL,
  salary_cents integer NOT NULL
);
INSERT INTO employees (email, department_id, status, hired_on, salary_cents)
SELECT 'user' || g || '@example.com',
       (g % 50) + 1,
       CASE WHEN g % 20 = 0 THEN 'terminated' WHEN g % 10 = 0 THEN 'on_leave' ELSE 'active' END,
       date '2015-01-01' + (g % 3000),
       5000000 + (g % 100) * 10000
FROM generate_series(1, 20000) AS g;
CREATE INDEX employees_status_idx ON employees (status);
ANALYZE employees;

EXPLAIN (COSTS OFF) SELECT id FROM employees WHERE status = 'active';
EXPLAIN (COSTS OFF) SELECT id FROM employees WHERE status = 'terminated';

CREATE INDEX employees_hired_cover_idx ON employees (hired_on) INCLUDE (salary_cents);
VACUUM ANALYZE employees;

EXPLAIN (COSTS OFF) SELECT hired_on, salary_cents FROM employees WHERE hired_on = '2020-01-01';
EXPLAIN (COSTS OFF) SELECT hired_on, salary_cents, email FROM employees WHERE hired_on = '2020-01-01';`,
            expectedOutput: `INSERT 0 20000
             QUERY PLAN
-------------------------------------
 Seq Scan on employees
   Filter: (status = 'active'::text)
(2 rows)

                    QUERY PLAN
---------------------------------------------------
 Bitmap Heap Scan on employees
   Recheck Cond: (status = 'terminated'::text)
   ->  Bitmap Index Scan on employees_status_idx
         Index Cond: (status = 'terminated'::text)
(4 rows)

                          QUERY PLAN
--------------------------------------------------------------
 Index Only Scan using employees_hired_cover_idx on employees
   Index Cond: (hired_on = '2020-01-01'::date)
(2 rows)

                      QUERY PLAN
------------------------------------------------------
 Bitmap Heap Scan on employees
   Recheck Cond: (hired_on = '2020-01-01'::date)
   ->  Bitmap Index Scan on employees_hired_cover_idx
         Index Cond: (hired_on = '2020-01-01'::date)
(4 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Although status is indexed, the plan for 'active' (about 85 percent of the table) is a Seq Scan: reading nearly everything through an index would be slower. For the rare value, the planner switches to the index (as a bitmap scan, a middle path for a moderate number of rows).`,
            `The covering index lets the first hired_on query avoid the table completely (Index Only Scan, after VACUUM has marked pages all-visible). Adding a column that is not in the index (email) sends the query back to the table through a bitmap heap scan, which is the reminder that SELECT * defeats covering indexes.`,
            `Every index above is also maintained on every write to employees. Before adding another, ask which endpoint needs it and what share of operations are writes.`,
          ],
        },
      ],
    },
    {
      id: 'tuning-workflow',
      title: `A tuning workflow and a plan guard in tests`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Performance work is an experiment, not a guess. First find out which queries matter: the pg_stat_statements extension aggregates execution counts and total time per normalized query, the slow-query log (log_min_duration_statement) records individual offenders, auto_explain can log the plan of slow statements, and application traces (Day 28) link a slow request to its queries. Then reproduce the query with realistic data volumes and parameters, read its plan, form a hypothesis (missing index, wrong column order, a function on a column, a bad estimate, too many rows returned, N+1), change one thing, and re-measure. Often the best fix is not an index at all: select fewer columns, add a LIMIT, paginate (Day 25), cache the result (Day 29), or rewrite the query to avoid an unnecessary join.`,
        },
        {
          kind: 'paragraph',
          text: `To stop regressions, tests can assert on plans. The helper below asks PostgreSQL for the plan as JSON (EXPLAIN (FORMAT JSON)), flattens the node tree, and reports the node types. A test then asserts that an important query does not contain a Seq Scan on a large table. Plans depend on statistics and data volume, so such tests run against a database seeded with representative data and a fresh ANALYZE, and assert on broad properties (an index is used, there is no Sort) rather than on exact text or cost numbers.`,
        },
        {
          kind: 'code',
          example: {
            title: `A plan guard: list plan nodes from EXPLAIN (FORMAT JSON) before and after adding an index`,
            language: 'typescript',
            code: `import pg from 'pg';

interface PlanNode {
  'Node Type': string;
  'Relation Name'?: string;
  'Index Name'?: string;
  Plans?: PlanNode[];
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

function flatten(node: PlanNode): string[] {
  const label = node['Node Type'] + (node['Index Name'] ? ' using ' + node['Index Name'] : node['Relation Name'] ? ' on ' + node['Relation Name'] : '');
  return [label, ...(node.Plans ?? []).flatMap(flatten)];
}

async function planOf(sql: string): Promise<string[]> {
  const result = await pool.query('EXPLAIN (FORMAT JSON) ' + sql);
  const plan = result.rows[0]['QUERY PLAN'][0].Plan as PlanNode;
  return flatten(plan);
}

function assertNoSeqScan(nodes: string[], table: string): void {
  const offender = nodes.find((node) => node === 'Seq Scan on ' + table);
  if (offender) throw new Error('plan guard failed: ' + offender);
}

await pool.query('CREATE TABLE employees (id integer PRIMARY KEY, email text NOT NULL)');
await pool.query("INSERT INTO employees SELECT g, 'user' || g || '@example.com' FROM generate_series(1, 20000) g");
await pool.query('ANALYZE employees');

const query = "SELECT id FROM employees WHERE email = 'user777@example.com'";

const before = await planOf(query);
console.log('before: ' + before.join(' > '));
try {
  assertNoSeqScan(before, 'employees');
  console.log('guard passed');
} catch (error) {
  console.log((error as Error).message);
}

await pool.query('CREATE INDEX employees_email_idx ON employees (email)');
await pool.query('ANALYZE employees');

const after = await planOf(query);
console.log('after: ' + after.join(' > '));
assertNoSeqScan(after, 'employees');
console.log('guard passed');
await pool.end();`,
            expectedOutput: `before: Seq Scan on employees
plan guard failed: Seq Scan on employees
after: Index Scan using employees_email_idx
guard passed`,
          },
        },
        {
          kind: 'list',
          items: [
            `The guard fails loudly on the unindexed schema and passes once the index exists, turning "someone dropped the index in a refactor" into a failing test instead of a slow endpoint a month later.`,
            `Keep these tests few and focused on queries that are on hot paths. They are integration tests against a real PostgreSQL (Day 17), not unit tests, and they should seed enough rows that the planner would prefer an index.`,
            `The same JSON plan can feed tooling: log the plan of any statement that exceeds a threshold, or attach it to a trace span for slow requests.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-24-ex1',
      prompt: `Run EXPLAIN ANALYZE (with timing disabled so the text is stable) for a lookup by email before and after creating an index, and explain what "Rows Removed by Filter" tells you. Note that the output format of ANALYZE varies slightly between PostgreSQL versions.`,
      solution: {
        explanation: `The sequential scan reads all 20,000 rows, keeps one and reports "Rows Removed by Filter: 19999": the amount of wasted work is visible directly, and it grows with the table. After the index exists, the plan shows an Index Scan with an Index Cond, the actual rows are still 1, but only a few index pages and one table page are touched, and no rows are removed by a filter because the index navigated straight to the match. The actual-rows value equals the estimate in both plans; when it does not, statistics are stale or misleading. The example disables timing, buffers and the summary so the output is reproducible; real investigations want timing and BUFFERS on. Recent PostgreSQL versions (18 and later) print actual rows as decimals (rows=1.00) and add an "Index Searches" line for index scans, while older versions print rows=1; the interpretation is the same.`,
        example: {
          title: `EXPLAIN ANALYZE before and after an index`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, email text NOT NULL);
INSERT INTO employees SELECT g, 'user' || g || '@example.com' FROM generate_series(1, 20000) g;
ANALYZE employees;

EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF) SELECT id FROM employees WHERE email = 'user777@example.com';

CREATE INDEX employees_email_idx ON employees (email);
ANALYZE employees;

EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF) SELECT id FROM employees WHERE email = 'user777@example.com';`,
          expectedOutput: `INSERT 0 20000
                    QUERY PLAN
--------------------------------------------------
 Seq Scan on employees (actual rows=1 loops=1)
   Filter: (email = 'user777@example.com'::text)
   Rows Removed by Filter: 19999
(3 rows)

                                  QUERY PLAN
------------------------------------------------------------------------------
 Index Scan using employees_email_idx on employees (actual rows=1 loops=1)
   Index Cond: (email = 'user777@example.com'::text)
(2 rows)

-- Version note: PostgreSQL 18+ may print actual rows=1.00 and an "Index Searches: 1"
-- line under Index Scan. Compare shape and row counts, not exact text.`,
        },
      },
    },
    {
      id: 'day-24-ex2',
      prompt: `Joining employees to departments by department_id, then filtering on a department name, uses a Hash Join that scans every employee. Add the index that lets the planner start from the department and probe employees, and compare the plans.`,
      solution: {
        explanation: `Foreign key columns are not indexed automatically. Without an index on employees.department_id, the planner's only options are to scan the employees table: it builds a hash table from the one matching department and then streams all 20,000 employees past it (Hash Join). Once department_id is indexed, the planner can begin with the single department row and look up only that department's employees through the index (a Nested Loop whose inner side is an index probe, shown here as a bitmap scan because a few hundred rows qualify). The same index is what makes DELETE FROM departments WHERE id = ... fast under ON DELETE RESTRICT or CASCADE, since PostgreSQL must find referencing rows. For a join that returns everything (no filter), a Hash Join with sequential scans remains the best plan, and the index is not used: an index never makes a query that needs all rows faster.`,
        example: {
          title: `Indexing the foreign key column changes the join strategy`,
          language: 'sql',
          code: `CREATE TABLE departments (id integer PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  department_id integer NOT NULL REFERENCES departments (id)
);
INSERT INTO departments SELECT g, 'Department ' || g FROM generate_series(1, 50) g;
INSERT INTO employees (email, department_id) SELECT 'user' || g || '@example.com', (g % 50) + 1 FROM generate_series(1, 20000) g;
ANALYZE departments;
ANALYZE employees;

EXPLAIN (COSTS OFF)
SELECT e.id, e.email FROM employees e JOIN departments d ON d.id = e.department_id WHERE d.name = 'Department 7';

CREATE INDEX employees_department_idx ON employees (department_id);
ANALYZE employees;

EXPLAIN (COSTS OFF)
SELECT e.id, e.email FROM employees e JOIN departments d ON d.id = e.department_id WHERE d.name = 'Department 7';`,
          expectedOutput: `INSERT 0 50
INSERT 0 20000
                     QUERY PLAN
-----------------------------------------------------
 Hash Join
   Hash Cond: (e.department_id = d.id)
   ->  Seq Scan on employees e
   ->  Hash
         ->  Seq Scan on departments d
               Filter: (name = 'Department 7'::text)
(6 rows)

                        QUERY PLAN
-----------------------------------------------------------
 Nested Loop
   ->  Seq Scan on departments d
         Filter: (name = 'Department 7'::text)
   ->  Bitmap Heap Scan on employees e
         Recheck Cond: (department_id = d.id)
         ->  Bitmap Index Scan on employees_department_idx
               Index Cond: (department_id = d.id)
(7 rows)`,
        },
      },
    },
    {
      id: 'day-24-ex3',
      prompt: `Propose indexes for these three queries on leave_requests(id, employee_id, status, start_date, created_at): (a) all requests of one employee, newest first; (b) the number of pending requests per start date in the next 30 days; (c) the 20 oldest pending requests overall. State the column order and say whether each index should be partial.`,
      solution: {
        explanation: `(a) CREATE INDEX ON leave_requests (employee_id, created_at DESC, id DESC): equality column first, then the sort columns in the same direction, so the query can read one contiguous slice of the index in the requested order and stop at the page size. It also serves every lookup by employee_id alone and the foreign key. (b) The filter is on status = 'pending' and a range on start_date, with grouping by start_date: a partial index CREATE INDEX ON leave_requests (start_date) WHERE status = 'pending' is small (only the pending fraction of the table) and delivers pending rows in date order, which suits both the range and the GROUP BY. A non-partial (status, start_date) would work too but is larger and updated by every status change of non-pending rows. (c) CREATE INDEX ON leave_requests (created_at, id) WHERE status = 'pending' provides the oldest pending requests with a Limit of 20 and no sort; a single partial index on pending rows can often serve both (b) and (c) only if the order columns coincide, which they do not here, so two small partial indexes are reasonable. In all cases check the plans with realistic data, remember each index slows writes, and drop indexes that monitoring shows unused.`,
      },
    },
    {
      id: 'day-24-ex4',
      prompt: `Pending leave requests are about half a percent of all rows, and the approval screen constantly lists them by start date. Create a partial index, show that the planner uses it for the pending query, and show a query for a different status that cannot use it.`,
      solution: {
        explanation: `The partial index contains only rows with status = 'pending', so it is a fraction of the size of a full index on start_date and is cheap to maintain because rows enter and leave it only when the status changes to or from pending. The planner can use it only when the query's WHERE clause implies the index predicate, so a query that includes status = 'pending' qualifies. A query for approved rows cannot use it at all, since the approved rows are not in that index; it needs a different index or a sequential scan, as the second plan shows. In the first plan the planner still adds a Sort after the bitmap scan because only about a hundred rows qualify and sorting them is trivial; for a queue with many pending rows, an Index Scan that returns rows already ordered by start_date would replace the bitmap scan and the Sort. Partial indexes also pair well with partial unique constraints (Day 19). One caution: the predicate must match the query's predicate in a form the planner can prove, which is easiest when the status literal is written in the SQL text; with a parameterized query ($1) the planner may need a custom plan that knows the value, so test with the real driver.`,
        example: {
          title: `A partial index for the approval queue`,
          language: 'sql',
          code: `CREATE TABLE leave_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id integer NOT NULL,
  status text NOT NULL,
  start_date date NOT NULL
);
INSERT INTO leave_requests (employee_id, status, start_date)
SELECT (g % 1000) + 1, CASE WHEN g % 200 = 0 THEN 'pending' ELSE 'approved' END, date '2025-01-01' + (g % 365)
FROM generate_series(1, 20000) g;
CREATE INDEX leave_requests_pending_idx ON leave_requests (start_date) WHERE status = 'pending';
ANALYZE leave_requests;

EXPLAIN (COSTS OFF) SELECT id FROM leave_requests WHERE status = 'pending' ORDER BY start_date;
EXPLAIN (COSTS OFF) SELECT id FROM leave_requests WHERE status = 'approved' ORDER BY start_date;`,
          expectedOutput: `INSERT 0 20000
                         QUERY PLAN
-------------------------------------------------------------
 Sort
   Sort Key: start_date
   ->  Bitmap Heap Scan on leave_requests
         Recheck Cond: (status = 'pending'::text)
         ->  Bitmap Index Scan on leave_requests_pending_idx
(5 rows)

                 QUERY PLAN
---------------------------------------------
 Sort
   Sort Key: start_date
   ->  Seq Scan on leave_requests
         Filter: (status = 'approved'::text)
(4 rows)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Adding an index for every column "to be safe", then wondering why writes and migrations are slow.`,
      correction: `Index for specific queries you can name. Every index costs space and slows INSERT, UPDATE and DELETE; review pg_stat_user_indexes and drop unused or redundant indexes.`,
    },
    {
      mistake: `Wrapping the indexed column in a function or expression in WHERE (lower(email), EXTRACT(year FROM hired_on), column + 0) and expecting the plain index to work.`,
      correction: `Compare the bare column with a computed constant (use a half-open date range), or create an expression index that matches the query's expression exactly.`,
    },
    {
      mistake: `Judging performance on a development database with a few hundred rows, where a sequential scan is correct and every index looks useless.`,
      correction: `Test with production-like volume and distribution, run ANALYZE, and read plans with EXPLAIN. Seed a realistic data set for plan-guard tests.`,
    },
    {
      mistake: `Getting the column order of a composite index wrong (range column first, or the sort column ahead of equality columns).`,
      correction: `Equality columns first, then one range column, then ORDER BY columns in matching direction; verify with EXPLAIN that no Sort node remains.`,
    },
    {
      mistake: `Forgetting to index foreign key columns, so joins from the parent and parent deletes scan the child table.`,
      correction: `Add an index on each referencing column that is queried or whose parent is deleted. PostgreSQL does not create these automatically.`,
    },
    {
      mistake: `Running CREATE INDEX (without CONCURRENTLY) on a busy production table, which blocks writes for the duration, or running EXPLAIN ANALYZE on a DELETE or UPDATE outside a rolled-back transaction.`,
      correction: `Use CREATE INDEX CONCURRENTLY in its own migration, and wrap EXPLAIN ANALYZE of data-modifying statements in BEGIN and ROLLBACK.`,
    },
    {
      mistake: `Reading only the top node cost of a plan, or trusting estimates without comparing them with actual rows.`,
      correction: `Use EXPLAIN (ANALYZE, BUFFERS), compare estimated and actual rows per node, look for Rows Removed by Filter, large loop counts and sorts that spill to disk.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-24-q1',
      topic: 'sql-and-data',
      question: `How do you decide which columns to index, and what are the costs of indexes?`,
      answer: `I start from the actual queries: the WHERE conditions, join keys and ORDER BY clauses of the endpoints that are slow or very frequent, found through pg_stat_statements, slow-query logs or traces. Columns with selective predicates (ids, unique values, foreign keys used in joins) benefit most; low-selectivity columns such as a status flag usually do not, unless a partial index covers the rare value. For several conditions I use a composite index with equality columns first, then a range column, then the sort columns, so the index can both filter and order. The costs are real: each index uses disk and memory, and every insert, delete and update of an indexed column must update every index, which slows writes, increases vacuum work and can prevent HOT updates. So I verify the benefit with EXPLAIN on realistic data, avoid redundant indexes (a composite index covers its leading column), watch idx_scan in pg_stat_user_indexes to find unused ones and create indexes on live systems with CREATE INDEX CONCURRENTLY.`,
    },
    {
      id: 'day-24-q2',
      topic: 'sql-and-data',
      question: `A query has an index on the filtered column, yet PostgreSQL still does a sequential scan. Why might that be?`,
      answer: `Several possibilities, and EXPLAIN tells which. The predicate may not be selective: if the condition matches a large fraction of the table, a sequential scan is cheaper than random index access, and the planner is right. The table may be small, so a scan is trivially cheap. The condition may not match the index: a function or cast is applied to the column (lower(email), column::text), the types differ (comparing an integer column with a text value), the leading column of a composite index is not constrained, or a LIKE pattern begins with a wildcard. The index may be partial or expression-based with a predicate the query does not imply. Statistics may be stale or the estimate wrong after a bulk load, so ANALYZE is needed. Finally, the index may be invalid after a failed CREATE INDEX CONCURRENTLY. I check the plan, compare estimated and actual rows, test with SET enable_seqscan = off in a session only to learn whether the index is usable at all, and then fix the query or the index.`,
    },
    {
      id: 'day-24-q3',
      topic: 'sql-and-data',
      question: `What is the difference between EXPLAIN and EXPLAIN ANALYZE, and how do you read a plan?`,
      answer: `EXPLAIN prints the plan the planner would use with estimated costs and row counts without running the query. EXPLAIN ANALYZE actually runs it and adds actual row counts, loops and timing per node, so it must be used carefully for statements that modify data (wrap them in a transaction and roll back) and for very expensive queries. A plan is a tree: I read it from the most indented nodes outward, since children feed their parents. I look at the scan type of each table (Seq Scan, Index Scan, Bitmap, Index Only), the join algorithm (Nested Loop, Hash Join, Merge Join), explicit Sort nodes and whether they spill to disk, and the Limit placement. The key diagnostic is comparing estimated rows with actual rows: large discrepancies mean bad statistics or correlated predicates and usually explain a poor plan. Other signals are large Rows Removed by Filter values (wasted work, probably a missing index), nested loops with many loops over expensive inner nodes, and high buffer reads. Adding BUFFERS shows how much is served from cache versus disk.`,
    },
    {
      id: 'day-24-q4',
      topic: 'production',
      question: `How would you add an index to a very large production table without causing downtime?`,
      answer: `A plain CREATE INDEX takes a lock that blocks writes (INSERT, UPDATE, DELETE) for the whole build, so I use CREATE INDEX CONCURRENTLY, which builds the index while allowing normal writes at the price of two table scans and a longer run time. It cannot run inside a transaction block, so it goes into its own migration file that the migration tool executes outside a transaction. If it fails or is cancelled it leaves an invalid index that still slows writes, so I check pg_index.indisvalid (or the \\d output) and drop and recreate it. I set a sensible lock_timeout because even the concurrent variant takes brief locks at the start and end and can queue behind a long transaction. I run it during lower traffic, watch replication lag and I/O, run ANALYZE afterwards, and verify with EXPLAIN that queries use it. For uniqueness I can build a unique index concurrently first and attach it as a constraint afterwards. Dropping an index safely uses DROP INDEX CONCURRENTLY as well.`,
    },
    {
      id: 'day-24-q5',
      topic: 'http-and-apis',
      question: `A list endpoint filtered by department and status and sorted by hire date is slow on large data. What do you investigate and change?`,
      answer: `I reproduce the exact SQL with realistic data and run EXPLAIN (ANALYZE, BUFFERS). Typical findings are a Seq Scan with a large Rows Removed by Filter, followed by a Sort of all matching rows and a Limit that keeps only one page. The fix is a composite index that matches the query: equality columns first, then the sort columns in the same direction, for example (department_id, status, hired_on DESC, id DESC), after which the plan becomes an Index Scan feeding a Limit with no Sort and the work depends on the page size, not the table size. I also check that the query selects only needed columns, that ORDER BY includes a unique tie-breaker so pagination is stable, that deep OFFSET pagination is replaced with keyset pagination (Day 25), that parameter types match the column types and that statistics are fresh. Then I add the index with CREATE INDEX CONCURRENTLY, verify the new plan and latency on a production-like copy, and keep a plan-guard or performance test so the index is not dropped accidentally.`,
    },
  ],
} satisfies LessonContent;
