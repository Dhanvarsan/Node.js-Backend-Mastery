import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain why a Node.js service uses a connection pool instead of a connection per request, and what it costs PostgreSQL to open and hold a connection.`,
    `Create one pg.Pool per process at the composition root, configure max, idleTimeoutMillis and connectionTimeoutMillis, and attach an error listener for idle clients.`,
    `Choose between pool.query (single statements) and pool.connect with release in finally (multi-statement sessions and transactions), and describe how a leaked client starves the pool.`,
    `Send values with parameterized queries ($1, $2, ...) and explain why this prevents SQL injection while identifiers still need a whitelist.`,
    `Use RETURNING, rowCount, ANY($1) array parameters and typed rows, and handle the string representation of bigint and numeric values.`,
    `Wrap node-postgres in a repository that maps rows to domain objects and translates SQLSTATE errors such as unique violations into domain errors.`,
    `Size pools against max_connections across several application instances, and recognize when an external pooler such as PgBouncer is needed.`,
    `Shut a pool down cleanly with pool.end() so that tests and containers exit without hanging.`,
  ],
  sections: [
    {
      id: 'why-pools',
      title: `Why a pool: connections are expensive and limited`,
      blocks: [
        {
          kind: 'paragraph',
          text: `node-postgres (the pg package) speaks the PostgreSQL wire protocol over TCP. Opening a connection involves a TCP handshake, usually TLS, authentication and the creation of a dedicated server process (PostgreSQL forks one backend process per connection, each using several megabytes of memory). That takes tens of milliseconds, which is far more than most queries. A server also accepts only a limited number of connections, set by max_connections (100 by default), and part of that budget is reserved for superusers, replication and maintenance tools. A web service that opened a new connection for every request would be slow, and under load it would reach the connection limit and start failing with "sorry, too many clients already", a rejection that affects every application using the same database.`,
        },
        {
          kind: 'paragraph',
          text: `A connection pool solves both problems. It opens a bounded number of connections lazily, hands them out to callers, takes them back when the caller is done, and keeps idle ones open for reuse. When all connections are busy, additional requests wait in a queue instead of opening more, so the pool turns a spike of traffic into slightly higher latency rather than a database outage. Each Node.js process creates exactly one pool, once, when the application starts (the composition root of Day 12), and shares it with every repository. Creating a pool inside a request handler defeats the purpose: every request would build its own set of connections and nothing would ever be reused.`,
        },
        {
          kind: 'list',
          items: [
            `max (default 10): the largest number of connections the pool will open. A busy connection is one that is running a query for some request, so max is also the maximum number of queries in flight from this process.`,
            `idleTimeoutMillis (default 10000): how long an unused connection stays open before it is closed. Setting it to 0 keeps idle connections forever.`,
            `connectionTimeoutMillis (default 0, meaning wait forever): how long a caller waits to obtain a connection. Always set a finite value (for example 2000 to 5000), so an exhausted pool produces a clear error instead of requests hanging until the load balancer gives up.`,
            `Sizing: the total connections that the database must serve is (number of application processes) x (max per pool). Four containers with max 10 use 40 connections; autoscaling to 12 containers needs 120, more than the default limit. More connections do not mean more throughput, because the database has a fixed number of CPU cores; a pool of 10 to 20 per instance is usually plenty.`,
            `When there are many instances or serverless functions, put an external pooler such as PgBouncer (or a managed equivalent) between the application and PostgreSQL, so thousands of client connections share a few dozen server connections. In transaction pooling mode, session-level features (SET without LOCAL, session advisory locks, LISTEN) do not behave as in a direct connection.`,
            `pool.on('error', handler) is mandatory. An idle client can be disconnected by the server (a restart, a failover, a network drop). The pool emits an error event for it, and an unhandled event of type error crashes the Node.js process. Log the error and let the pool replace the connection.`,
          ],
        },
      ],
    },
    {
      id: 'queries-and-parameters',
      title: `Parameterized queries: values are data, never SQL text`,
      blocks: [
        {
          kind: 'paragraph',
          text: `SQL injection happens when user-controlled text is concatenated into a SQL statement and the database cannot tell where the programmer's SQL ends and the attacker's begins. With the query text "SELECT ... WHERE email = '" + email + "'", an input such as x' OR '1'='1 changes the meaning of the statement, and one containing a semicolon and DROP TABLE can destroy data. Escaping functions have a long history of bypasses, so the only dependable defence is structural: send the SQL text and the values separately. In node-postgres you write placeholders $1, $2, ... in the text and pass an array as the second argument. The server parses the statement first (with the placeholders), then receives the values as separate protocol messages and binds them as data of the declared type, so there is no moment at which a value can be interpreted as SQL. This is also what makes prepared statements reusable: the plan can be cached while the values change.`,
        },
        {
          kind: 'list',
          items: [
            `Parameters can stand in for values only: literals in WHERE, VALUES, LIMIT and so on. They cannot replace identifiers (table or column names), keywords (ASC or DESC) or operators. For dynamic identifiers, use a whitelist lookup as on Day 20, or the pg-format or pg.escapeIdentifier helpers for trusted dynamic table names.`,
            `A list of ids is one parameter holding an array: WHERE id = ANY($1) with values [[1, 3, 7]]. This keeps the statement text constant, whatever the length of the list, which is better for plan caching and logging than building IN ($1, $2, $3, ...) dynamically. Add a type cast ($1::int[]) when PostgreSQL cannot infer the array type.`,
            `JavaScript null becomes SQL NULL, undefined also becomes NULL (avoid relying on it), Date becomes timestamptz text, arrays become PostgreSQL arrays, and objects are serialized with JSON.stringify (suitable for json and jsonb columns). Pass numbers as numbers, not as strings, unless a column is bigint or numeric.`,
            `Result shape: the promise resolves with { rows, rowCount, fields, command }. rows is an array of plain objects keyed by column name. rowCount is the number of rows affected by INSERT, UPDATE or DELETE (or returned by SELECT); check it for "update or delete exactly one row" semantics and return 404 when it is 0.`,
            `RETURNING gives you the inserted or updated row (including the generated id and defaults) in the same statement, so you never need a second SELECT: INSERT INTO employees (...) VALUES ($1, $2) RETURNING id, created_at.`,
            `Type mapping: int2, int4 and float types arrive as numbers; int8 (bigint) and numeric arrive as strings; boolean as boolean; timestamptz as Date; date as a Date at local midnight; json and jsonb as parsed objects. Override with pg.types.setTypeParser(oid, fn) once at startup if the application needs a different policy, for example date columns kept as YYYY-MM-DD strings.`,
            `Every query is asynchronous and returns a promise. A missing await is a classic source of "the insert did not happen" bugs and of unhandled rejections that terminate the process.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `You can see the parse-then-bind behaviour directly in SQL with PREPARE and EXECUTE, which are the SQL-level equivalents of what the driver does. A value passed to EXECUTE is compared as a plain string, even when it contains quotes or SQL keywords.`,
        },
        {
          kind: 'code',
          example: {
            title: `Prepared statements: hostile text is just a value`,
            language: 'sql',
            code: `CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL);
INSERT INTO employees VALUES (1, 'Ada Lovelace'), (2, 'Grace Hopper'), (3, 'Alan Turing');

PREPARE find_by_name (text) AS SELECT id, full_name FROM employees WHERE full_name = $1;
EXECUTE find_by_name('Ada Lovelace');
EXECUTE find_by_name('x'' OR ''1''=''1');

PREPARE find_by_ids (integer[]) AS SELECT id, full_name FROM employees WHERE id = ANY($1) ORDER BY id;
EXECUTE find_by_ids('{1,3}');
EXECUTE find_by_ids('{}');

SELECT 'unsafe concatenation' AS approach, 'SELECT * FROM employees WHERE full_name = ''' || 'x'' OR ''1''=''1' || '''' AS resulting_sql;`,
            expectedOutput: `INSERT 0 3
 id |  full_name
----+--------------
  1 | Ada Lovelace
(1 row)

 id | full_name
----+-----------
(0 rows)

 id |  full_name
----+--------------
  1 | Ada Lovelace
  3 | Alan Turing
(2 rows)

 id | full_name
----+-----------
(0 rows)

       approach       |                      resulting_sql
----------------------+----------------------------------------------------------
 unsafe concatenation | SELECT * FROM employees WHERE full_name = 'x' OR '1'='1'
(1 row)`,
          },
        },
        {
          kind: 'list',
          items: [
            `The hostile string finds nobody: the whole text, quotes included, is compared with full_name.`,
            `The same prepared statement handles lists of any length, including an empty list, which returns no rows rather than a syntax error from an empty IN ().`,
            `The last row shows what string concatenation would have sent to the server: an always-true condition that returns the whole table. That is the attack that parameters make structurally impossible.`,
          ],
        },
      ],
    },
    {
      id: 'repository-with-pg',
      title: `A repository on top of pg.Pool`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The repository (Day 12) is where node-postgres lives, and it is where the lessons of this module meet. It receives the pool through its constructor, declares typed row interfaces, maps rows to domain objects (Day 18), uses parameters for every value, and translates database errors into domain errors (Day 19) so the service and HTTP layers never see SQLSTATE codes. The listing below runs against a real PostgreSQL server: the connection string comes from the DATABASE_URL environment variable (configuration is the subject of Day 26), the pool is created at the top level of the script, and the pool is closed at the end so the process can exit.`,
        },
        {
          kind: 'paragraph',
          text: `Needs local Postgres: examples on this day that construct pg.Pool and call pool.query require a running PostgreSQL instance, the pg package installed, and DATABASE_URL set (for example postgres://app:secret@localhost:5432/hr_dev). Pasting them into Node alone will fail with a connection error — that is expected without the database.`,
        },
        {
          kind: 'code',
          example: {
            title: `EmployeeRepository: parameters, RETURNING, ANY, bigint and error translation`,
            language: 'typescript',
            code: `import pg from 'pg';
// Needs local Postgres + DATABASE_URL (and npm install pg).

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 2000 });
pool.on('error', (error) => console.error('idle client error: ' + error.message));

interface EmployeeRow {
  id: number;
  email: string;
  full_name: string;
  salary_cents: string; // bigint arrives as a string
}
interface Employee {
  id: number;
  email: string;
  fullName: string;
  salaryCents: bigint;
}

class DuplicateEmailError extends Error {}

function toEmployee(row: EmployeeRow): Employee {
  return { id: row.id, email: row.email, fullName: row.full_name, salaryCents: BigInt(row.salary_cents) };
}

const columns = 'id, email, full_name, salary_cents';

class EmployeeRepository {
  private pool: pg.Pool;
  constructor(pool: pg.Pool) {
    this.pool = pool;
  }

  async insert(input: { email: string; fullName: string; salaryCents: number }): Promise<Employee> {
    try {
      const result = await this.pool.query<EmployeeRow>(
        'INSERT INTO employees (email, full_name, salary_cents) VALUES ($1, $2, $3) RETURNING ' + columns,
        [input.email, input.fullName, input.salaryCents],
      );
      return toEmployee(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new DuplicateEmailError('Email already used: ' + input.email);
      throw error;
    }
  }

  async findById(id: number): Promise<Employee | undefined> {
    const result = await this.pool.query<EmployeeRow>('SELECT ' + columns + ' FROM employees WHERE id = $1', [id]);
    return result.rows[0] ? toEmployee(result.rows[0]) : undefined;
  }

  async findByIds(ids: number[]): Promise<Employee[]> {
    const result = await this.pool.query<EmployeeRow>(
      'SELECT ' + columns + ' FROM employees WHERE id = ANY($1::int[]) ORDER BY id',
      [ids],
    );
    return result.rows.map(toEmployee);
  }

  async rename(id: number, fullName: string): Promise<boolean> {
    const result = await this.pool.query('UPDATE employees SET full_name = $2 WHERE id = $1', [id, fullName]);
    return result.rowCount === 1;
  }
}

await pool.query(
  'CREATE TABLE employees (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, full_name text NOT NULL, salary_cents bigint NOT NULL)',
);

const repository = new EmployeeRepository(pool);
const ada = await repository.insert({ email: 'ada@example.com', fullName: 'Ada Lovelace', salaryCents: 9500000 });
const grace = await repository.insert({ email: 'grace@example.com', fullName: "Grace O'Hopper", salaryCents: 9000000 });
console.log('inserted ' + ada.id + ' and ' + grace.id + ', salary type: ' + typeof ada.salaryCents);

try {
  await repository.insert({ email: 'ada@example.com', fullName: 'Impostor', salaryCents: 1 });
} catch (error) {
  console.log(error instanceof DuplicateEmailError ? 'domain error: ' + error.message : 'unexpected: ' + error);
}

console.log('found: ' + (await repository.findById(2))?.fullName);
console.log('missing: ' + (await repository.findById(99)));
console.log('batch: ' + (await repository.findByIds([2, 1, 42])).map((employee) => employee.fullName).join(', '));
console.log('empty list: ' + (await repository.findByIds([])).length + ' rows');
console.log('rename existing: ' + (await repository.rename(1, 'Augusta Ada King')) + ', rename missing: ' + (await repository.rename(77, 'Nobody')));

await pool.end();`,
            expectedOutput: `inserted 1 and 2, salary type: bigint
domain error: Email already used: ada@example.com
found: Grace O'Hopper
missing: undefined
batch: Ada Lovelace, Grace O'Hopper
empty list: 0 rows
rename existing: true, rename missing: false`,
          },
        },
        {
          kind: 'list',
          items: [
            `Every value, including the apostrophe in "Grace O'Hopper", travels as a parameter, so no quoting or escaping code exists anywhere in the repository.`,
            `The only strings concatenated into SQL are the constant column list and the fixed statement fragments written by the developer; none of them come from a request.`,
            `The 23505 error code becomes a DuplicateEmailError that the HTTP layer maps to 409 (Day 19). The raw driver error, which contains the conflicting key, never leaves the repository.`,
            `findByIds sends one query regardless of how many ids it receives, which is the building block of the N+1 fix from Day 21. The rename method returns a boolean derived from rowCount, so the service can raise "not found" without a preliminary SELECT.`,
            `pool.end() waits for checked-out clients to be released and then closes every connection. Without it, a script or a test run would stay alive until the idle connections time out.`,
          ],
        },
      ],
    },
    {
      id: 'checkout-and-limits',
      title: `Checking clients out: pool.connect, release and starvation`,
      blocks: [
        {
          kind: 'paragraph',
          text: `pool.query is a convenience: it takes a connection from the pool, runs one statement and returns the connection immediately. Two consecutive pool.query calls may therefore use different connections, which matters whenever statements must share session state. A transaction (BEGIN, several statements, COMMIT) is the main case, covered on Day 23: all statements must run on one connection, so you check a client out with pool.connect(), use it, and give it back with client.release(). The release must happen on every path, including exceptions, which means a try/finally block. A client that is never released is leaked: it stays marked busy forever, the pool cannot give it to anyone else, and after max leaks every request waits until connectionTimeoutMillis expires, producing a service that is up but unable to answer. With no timeout configured, the requests hang indefinitely, which is why a finite timeout is part of the standard configuration.`,
        },
        {
          kind: 'code',
          example: {
            title: `Pool counters, a leaked client and a correct try/finally`,
            language: 'typescript',
            code: `import pg from 'pg';
// Needs local Postgres + DATABASE_URL.

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 300 });

function snapshot(label: string): void {
  console.log(label + ': total=' + pool.totalCount + ' idle=' + pool.idleCount + ' waiting=' + pool.waitingCount);
}

async function leakyHandler(): Promise<void> {
  const client = await pool.connect();
  await client.query('SELECT 1');
  // BUG: no release, the connection is never returned
}

async function carefulHandler(): Promise<number> {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT 42 AS answer');
    return result.rows[0].answer;
  } finally {
    client.release();
  }
}

snapshot('start');
console.log('careful answer: ' + (await carefulHandler()));
snapshot('after careful');

await leakyHandler();
await leakyHandler();
snapshot('after two leaks');

try {
  await carefulHandler();
} catch (error) {
  console.log('third caller: ' + (error as Error).message);
}
snapshot('starved');

// pool.end() would wait forever for the two leaked clients, so this demo exits explicitly
process.exit(0);`,
            expectedOutput: `start: total=0 idle=0 waiting=0
careful answer: 42
after careful: total=1 idle=1 waiting=0
after two leaks: total=2 idle=0 waiting=0
third caller: timeout exceeded when trying to connect
starved: total=2 idle=0 waiting=0`,
          },
        },
        {
          kind: 'list',
          items: [
            `After one careful call the pool holds one idle connection that will be reused; the pool opens connections lazily, so totals start at zero.`,
            `Two leaked handlers occupy both slots (max is 2) permanently. The next caller is not rejected by the database; it waits, and after 300 ms the pool reports a timeout. In production the symptom is a sudden wall of timeouts while CPU and database load look normal.`,
            `To find leaks, export pool.totalCount, idleCount and waitingCount as metrics (Day 28): a waiting count that stays above zero while idle is zero is the signature of starvation or undersizing.`,
            `Prefer helper functions that own the checkout, such as withClient(pool, async (client) => ...) or the transaction helper you will write on Day 23, so that application code never calls release by hand.`,
            `Do not hold a client while waiting on slow things that do not need the database (HTTP calls, file reads, user input). Check out late, release early.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-22-ex1',
      prompt: `Your service runs as 6 container instances, each with a pool of max 20. The database allows max_connections = 100, of which 3 are reserved for superusers, and migrations and admin tools need about 5 more. What happens at peak load, and how would you fix it?`,
      solution: {
        explanation: `The theoretical demand is 6 x 20 = 120 connections, while only about 100 - 3 - 5 = 92 are available. Pools open connections lazily, so the problem appears only at peak: when enough instances are busy at once, new connection attempts fail with "sorry, too many clients already", and the failures hit every application sharing the database, including the migration job. Fixes, in order of preference: lower max so that instances times max leaves headroom (for example 6 x 10 = 60; ten connections per instance is rarely the bottleneck, because the database can only run about as many queries in parallel as it has CPU cores); make sure the number of instances that autoscaling can reach is included in the calculation (12 instances x 10 = 120 again); and put PgBouncer (or the provider's pooler) in transaction pooling mode in front of the database when the instance count is large or unpredictable. With a pooler, the application can keep modest pools while the pooler multiplexes them onto a small number of server connections. Always set connectionTimeoutMillis so that waiting requests fail fast with a clear error rather than piling up, and monitor waitingCount.`,
      },
    },
    {
      id: 'day-22-ex2',
      prompt: `A handler builds this query: 'SELECT * FROM employees WHERE department_id = ' + req.query.department + ' ORDER BY ' + req.query.sort. Rewrite it safely with pg and show that a hostile department value is treated as data.`,
      solution: {
        explanation: `Two different problems need two different fixes. The department is a value, so it becomes a parameter ($1) and is validated as an integer at the HTTP boundary (Day 11); even when validation is skipped, the driver sends it as data, so a payload such as "1 OR 1=1" is rejected by PostgreSQL as an invalid integer instead of being executed. The sort is an identifier, which a parameter cannot replace, so it is mapped through a whitelist object and an unknown name is rejected. Also stop using SELECT * so the response cannot leak columns added later. The example sends the hostile value to a real database and shows that it produces an error (invalid input syntax), not a data leak, and that the table is untouched afterwards.`,
        example: {
          title: `Parameter for the value, whitelist for the identifier`,
          language: 'typescript',
          code: `import pg from 'pg';
// Needs local Postgres + DATABASE_URL.

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query('CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL, department_id integer NOT NULL)');
await pool.query("INSERT INTO employees VALUES (1, 'Ada Lovelace', 1), (2, 'Sam Okafor', 2), (3, 'Alan Turing', 1)");

const sortColumns: Record<string, string> = { name: 'full_name', id: 'id' };

async function listByDepartment(department: string, sort: string): Promise<string> {
  const column = sortColumns[sort];
  if (column === undefined) return 'rejected sort: ' + sort;
  try {
    const result = await pool.query(
      'SELECT id, full_name FROM employees WHERE department_id = $1 ORDER BY ' + column,
      [department],
    );
    return result.rows.map((row) => row.full_name).join(', ') || '(none)';
  } catch (error) {
    return 'database error: ' + (error as Error).message;
  }
}

console.log(await listByDepartment('1', 'name'));
console.log(await listByDepartment('1 OR 1=1', 'name'));
console.log(await listByDepartment('1', 'full_name; DROP TABLE employees'));
console.log('rows still present: ' + (await pool.query('SELECT count(*)::int AS n FROM employees')).rows[0].n);
await pool.end();`,
          expectedOutput: `Ada Lovelace, Alan Turing
database error: invalid input syntax for type integer: "1 OR 1=1"
rejected sort: full_name; DROP TABLE employees
rows still present: 3`,
        },
      },
    },
    {
      id: 'day-22-ex3',
      prompt: `Configure type parsers so that date columns come back as 'YYYY-MM-DD' strings and count(*) comes back as a JavaScript number, then show the parsed values. Explain when converting bigint to number is safe.`,
      solution: {
        explanation: `pg.types.setTypeParser(oid, parser) registers a function for a PostgreSQL type by its OID: 1082 is date, 20 is int8 (bigint, which is what count(*) returns). Returning the raw text for dates keeps the calendar day exactly as stored; the default parser constructs a Date at local midnight, which can display as the previous day in a different time zone. Converting int8 with Number() is safe only while values stay below Number.MAX_SAFE_INTEGER (2^53 - 1, about 9 quadrillion), which is true for counts and for most surrogate ids but not for arbitrary 64-bit identifiers or large sums, where BigInt or keeping the string is the correct choice. Install parsers once, at startup, before creating queries, because they are global to the pg module. A more targeted alternative is casting in SQL (count(*)::int, hired_on::text) so that only the queries that need the conversion are affected.`,
        example: {
          title: `Global type parsers for date and int8`,
          language: 'typescript',
          code: `import pg from 'pg';
// Needs local Postgres + DATABASE_URL.

pg.types.setTypeParser(1082, (value: string) => value); // date -> 'YYYY-MM-DD'
pg.types.setTypeParser(20, (value: string) => Number(value)); // int8 -> number

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query('CREATE TABLE employees (id integer PRIMARY KEY, hired_on date NOT NULL)');
await pool.query("INSERT INTO employees VALUES (1, '2024-03-01'), (2, '2023-11-15')");

const result = await pool.query('SELECT count(*) AS total, min(hired_on) AS first_hire FROM employees');
const row = result.rows[0];
console.log(typeof row.total + ' ' + row.total);
console.log(typeof row.first_hire + ' ' + row.first_hire);
console.log('unsafe above: ' + Number.MAX_SAFE_INTEGER);
await pool.end();`,
          expectedOutput: `number 2
string 2023-11-15
unsafe above: 9007199254740991`,
        },
      },
    },
    {
      id: 'day-22-ex4',
      prompt: `Show what happens when code uses the pool after pool.end() was called, and describe how a service should shut the pool down when it receives SIGTERM.`,
      solution: {
        explanation: `After pool.end() resolves, the pool rejects further queries with an error stating that the pool cannot be used after end; this protects against use-after-shutdown, but in a real server it would turn any in-flight request that starts late into a 500. A correct SIGTERM sequence (Day 33) is: stop accepting new connections and mark the instance unhealthy so the load balancer stops routing to it, wait for in-flight requests to finish (with a deadline), call await pool.end() (which waits for checked-out clients to be released, then closes all connections), and finally exit the process. Ending the pool before the HTTP server has drained would cause failures in requests that were still being served. In tests, call pool.end() in an after-all hook; otherwise open connections keep the test runner alive. The boolean pool.ended is set true after end() on recent node-postgres (pg 8+); if you are on an older major, assert via the rejection message alone.`,
        example: {
          title: `Using a pool after end()`,
          language: 'typescript',
          code: `import pg from 'pg';
// Needs local Postgres + DATABASE_URL. pool.ended exists on pg 8+.

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
console.log('before end: ' + (await pool.query('SELECT 1 AS ok')).rows[0].ok);
await pool.end();
console.log('ended: ' + pool.ended);
try {
  await pool.query('SELECT 1');
} catch (error) {
  console.log('after end: ' + (error as Error).message);
}`,
          expectedOutput: `before end: 1
ended: true
after end: Cannot use a pool after calling end on the pool`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Creating a new Pool (or Client) inside each request handler.`,
      correction: `Create one Pool per process at startup, inject it into repositories, and close it during graceful shutdown.`,
    },
    {
      mistake: `Calling pool.connect() without a guaranteed client.release(), so errors leak connections and the pool starves.`,
      correction: `Always release in a finally block, or hide the checkout in a helper such as withClient or withTransaction, and set connectionTimeoutMillis so starvation is visible.`,
    },
    {
      mistake: `Concatenating request values into SQL text, or interpolating a template string with ids and search terms.`,
      correction: `Use $1, $2 placeholders and a values array for every value. Whitelist identifiers such as sort columns. Parameterize arrays with ANY($1).`,
    },
    {
      mistake: `Not listening for the pool's error event, so a database restart crashes the Node.js process.`,
      correction: `Attach pool.on('error', ...) that logs the failure, and let the pool discard the broken idle client.`,
    },
    {
      mistake: `Running a multi-statement transaction with pool.query, which may use a different connection for each statement.`,
      correction: `Check out one client with pool.connect(), run BEGIN, the statements and COMMIT (or ROLLBACK) on that same client, and release it in finally (Day 23).`,
    },
    {
      mistake: `Assuming bigint and numeric columns arrive as numbers, then getting string concatenation instead of addition, or losing precision with Number().`,
      correction: `Convert explicitly in the mapper (BigInt, a decimal library, or a cast in SQL), and register type parsers deliberately and globally at startup.`,
    },
    {
      mistake: `Sizing max by instinct (50 or 100 per instance) so a few instances exhaust max_connections.`,
      correction: `Budget total connections as instances times max, keep a reserve, size to database cores rather than to request concurrency, and use PgBouncer for large fleets.`,
    },
    {
      mistake: `Forgetting await on pool.query, so inserts run unobserved and errors become unhandled rejections.`,
      correction: `Await every query, enable a lint rule for floating promises, and handle rejections at the repository or error-handler boundary.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-22-q1',
      topic: 'sql-and-data',
      question: `Why do Node.js services use a connection pool, and how do you size it?`,
      answer: `Opening a PostgreSQL connection is expensive (TCP, TLS, authentication, a forked backend process using memory), and servers limit concurrent connections through max_connections. A pool opens a bounded number of connections lazily and reuses them: callers borrow a connection, run their queries and return it, and when all connections are busy callers queue instead of overloading the database. I create one pool per process at startup and share it. Sizing starts from the database side: total connections equal instances times max per pool and must stay below max_connections minus reserved slots for admin, migrations and replication, including when autoscaling reaches its maximum. Because the database can only execute about as many queries in parallel as it has cores, a pool of roughly 10 to 20 connections per instance is usually enough, and larger pools tend to add contention, not throughput. I set connectionTimeoutMillis so exhaustion produces a fast error, export pool metrics (total, idle, waiting), and use PgBouncer in transaction mode when many instances or serverless functions would otherwise create thousands of connections.`,
    },
    {
      id: 'day-22-q2',
      topic: 'sql-and-data',
      question: `How do parameterized queries prevent SQL injection, and what can they not protect?`,
      answer: `With a parameterized query the SQL text contains placeholders ($1, $2) and the values are sent separately. The server parses and plans the statement first, then binds the values as typed data, so a value can never change the structure of the statement, whatever characters it contains. That removes the injection class completely, avoids brittle manual escaping, and allows statement plans to be reused. Parameters only substitute values. They cannot be used for identifiers (table and column names), keywords such as ASC or DESC, or operators, so dynamic sorting or column selection must use an allow-list that maps public names to known identifiers; for dynamic table names, use proper identifier quoting helpers on trusted input only. Parameters also do not validate business rules: a value can be a perfectly safe but wrong id, so authorization and validation still apply, and LIKE patterns need their wildcards escaped when the input is meant literally. For lists use ANY($1) with an array rather than building IN lists dynamically.`,
    },
    {
      id: 'day-22-q3',
      topic: 'production',
      question: `Your API suddenly returns timeouts while CPU and database load are low. How would you investigate a connection pool problem?`,
      answer: `Low load with timeouts suggests requests are waiting for something rather than working, and an exhausted pool is a prime suspect. I would check the pool counters (totalCount, idleCount, waitingCount): total at max, zero idle and a growing waiting count means starvation. Then I look for leaks, such as code paths that call pool.connect() without release in finally, early returns or exceptions between BEGIN and COMMIT, and for slow holders: a transaction that stays open while the code awaits an HTTP call, a long-running query, or a lock wait that makes connections sit idle in transaction (pg_stat_activity shows state and wait events and query age). I check connectionTimeoutMillis (an infinite default hides the problem), the number of instances times max against max_connections, and whether a deploy or a failover disconnected clients without an error listener. Fixes: guarantee release through helpers, add statement and idle-in-transaction timeouts on the server (idle_in_transaction_session_timeout), keep transactions short, size pools correctly, and alert on waitingCount greater than zero.`,
    },
    {
      id: 'day-22-q4',
      topic: 'sql-and-data',
      question: `What is the difference between pool.query and pool.connect in node-postgres, and when must you use the latter?`,
      answer: `pool.query borrows a connection, runs a single statement, and returns it to the pool automatically; consecutive calls may run on different connections. pool.connect checks out a dedicated client that you must return with client.release(), preferably in a finally block, and every statement you run through it uses the same session. You must use pool.connect when statements depend on shared session state: transactions (BEGIN, statements, COMMIT or ROLLBACK must run on one connection, otherwise each statement could be on a different connection and nothing is atomic), SET LOCAL settings, advisory locks, temporary tables and cursors. For everything else pool.query is simpler and safer because release is not your responsibility. A good practice is to wrap checkout in a helper such as withTransaction(pool, async (client) => { ... }) that begins, commits, rolls back on error and always releases, so application code cannot leak clients.`,
    },
    {
      id: 'day-22-q5',
      topic: 'http-and-apis',
      question: `How do you handle a PostgreSQL unique violation raised through node-postgres inside an HTTP API?`,
      answer: `node-postgres rejects with an error object that carries the SQLSTATE in error.code (23505 for unique_violation) and the constraint name in error.constraint. I catch it in the repository, check the code and constraint, and throw a domain error such as DuplicateEmailError, so no SQL concepts leak into the service or HTTP layers. The central error handler maps that domain error to 409 Conflict with a stable machine-readable code and a message that does not include error.detail, which contains the offending value. I do not pre-check with SELECT because that is racy; the constraint is the source of truth. Unknown database errors are logged with the request id and returned as a generic 500. I cover the mapping with an integration test against a real database, since constraint names are part of the contract between the schema and the mapping code.`,
    },
  ],
} satisfies LessonContent;
