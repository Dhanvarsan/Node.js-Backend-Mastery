import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain why every list endpoint needs a maximum page size and a deterministic ORDER BY with a unique tie-breaker.`,
    `Implement OFFSET/LIMIT pagination, and describe its two production problems: cost that grows with the offset and unstable pages when rows are inserted or deleted between requests.`,
    `Implement keyset (cursor, seek) pagination with a row-value comparison such as (hired_on, id) < ($1, $2), fetch limit + 1 rows to compute hasMore, and explain why its cost is independent of how deep the client has paged.`,
    `Design an index that serves a keyset query without a Sort node, and handle mixed sort directions and nullable sort columns.`,
    `Encode cursors as opaque, validated tokens (base64url JSON, optionally signed), reject tampered cursors with 400, and keep the cursor bound to the sort and filters it was issued for.`,
    `Design a pagination response contract (data, nextCursor, hasMore, optional Link headers) and decide when to offer total counts, page numbers or backward paging.`,
    `Compare offset and keyset pagination for admin tables, infinite scroll, exports and public APIs, and choose per use case.`,
    `Test pagination for duplicates and gaps under concurrent inserts using a real database.`,
  ],
  sections: [
    {
      id: 'why-and-offset',
      title: `Why paginate, and what OFFSET really does`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A list endpoint that returns "all employees" works until the table grows: the response gets slow, memory use on the server and the client spikes, and one careless consumer can degrade the database for everyone. Every list endpoint therefore needs a page size with a hard upper bound (a client may ask for limit=20, never limit=1000000, so the server clamps or rejects it) and a stable order. The simplest scheme is OFFSET pagination: the client sends page or offset, and the server runs SELECT ... ORDER BY ... LIMIT 20 OFFSET 40. It supports "jump to page 7" and is trivial to build, which is why it is the default in most tutorials and ORMs. It has two weaknesses that show up only with real data and real traffic.`,
        },
        {
          kind: 'list',
          items: [
            `Cost grows with the offset. PostgreSQL cannot jump to row 100,000; it must produce and discard the first 100,000 rows of the ordered result before returning your 20. Page 1 is instant and page 5,000 is slow, and crawlers or exports that walk every page make the whole traversal quadratic.`,
            `Pages are unstable when data changes. The offset counts rows from the start of the current result. If a new row is inserted at the front between page 1 and page 2, every row shifts down by one, so the last row of page 1 reappears as the first row of page 2 (a duplicate). If a row is deleted, the next row slips into the skipped range and is never shown (a gap). For feeds sorted newest first this happens constantly.`,
            `Without a deterministic order, pages can overlap even with no concurrent writes. If ORDER BY hired_on has ties, PostgreSQL may return tied rows in a different order from one query to the next, so a row can appear on two pages or on none. Always add a unique column as the final sort key: ORDER BY hired_on DESC, id DESC.`,
            `Total counts cost a scan too. SELECT count(*) over a large filtered table is not free, because PostgreSQL must count visible rows. Offer totals only when the product needs them, cache them, or use an estimate.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `OFFSET pages shift when a row is inserted; keyset pages do not`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name text NOT NULL,
  hired_on date NOT NULL
);
INSERT INTO employees (full_name, hired_on) VALUES
  ('Ada', '2024-01-01'), ('Grace', '2024-01-02'), ('Alan', '2024-01-03'),
  ('Sam', '2024-01-04'), ('Priya', '2024-01-05'), ('Li', '2024-01-06');

SELECT id, full_name, hired_on FROM employees ORDER BY hired_on DESC, id DESC LIMIT 3 OFFSET 0;

INSERT INTO employees (full_name, hired_on) VALUES ('Omar', '2024-01-07');

SELECT id, full_name, hired_on FROM employees ORDER BY hired_on DESC, id DESC LIMIT 3 OFFSET 3;

SELECT id, full_name, hired_on FROM employees
WHERE (hired_on, id) < ('2024-01-04', 4)
ORDER BY hired_on DESC, id DESC LIMIT 3;`,
            expectedOutput: `INSERT 0 6
 id | full_name |  hired_on
----+-----------+------------
  6 | Li        | 2024-01-06
  5 | Priya     | 2024-01-05
  4 | Sam       | 2024-01-04
(3 rows)

INSERT 0 1
 id | full_name |  hired_on
----+-----------+------------
  4 | Sam       | 2024-01-04
  3 | Alan      | 2024-01-03
  2 | Grace     | 2024-01-02
(3 rows)

 id | full_name |  hired_on
----+-----------+------------
  3 | Alan      | 2024-01-03
  2 | Grace     | 2024-01-02
  1 | Ada       | 2024-01-01
(3 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Page 1 shows Li, Priya, Sam. After Omar is hired (newest), OFFSET 3 skips Omar, Li and Priya and returns Sam again, a duplicate of the last row of page 1, followed by Alan and Grace. The client sees Sam twice and, once pages shift further, could miss other rows.`,
            `The keyset query says "give me the rows that sort after the last row I saw": rows strictly older than (2024-01-04, id 4). It does not care how many rows were inserted at the front, so the next page starts with Alan and continues without repeating or skipping anything.`,
            `Row-value comparison (hired_on, id) < ('2024-01-04', 4) is lexicographic: first compare hired_on, and if equal compare id. It is the compact way to express the sort position of a row with a tie-breaker, and PostgreSQL can use a matching composite index for it.`,
          ],
        },
      ],
    },
    {
      id: 'keyset-pagination',
      title: `Keyset (cursor) pagination`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Keyset pagination, also called seek or cursor pagination, replaces "skip N rows" with "start after this row". The client receives, along with each page, a cursor that identifies the last row of the page in sort order. The next request sends the cursor back, and the server adds a WHERE clause that selects rows positioned after it: WHERE (hired_on, id) < ($1, $2) for descending order. With an index on (hired_on DESC, id DESC) PostgreSQL seeks directly to that position in the index and reads the next rows, so the cost of page 5,000 equals the cost of page 1. Because the position is a value rather than a count, concurrent inserts and deletes before or after the cursor do not shift the page.`,
        },
        {
          kind: 'list',
          items: [
            `The sort key must be a total order: the sort columns plus a unique column (usually the primary key), all in the same direction when you use a row-value comparison. If sort directions are mixed (name ASC, id DESC), a row comparison cannot be used and you write the expanded form: (name > $1) OR (name = $1 AND id < $2).`,
            `Fetch limit + 1 rows. If the query returns more than limit rows, hasMore is true and the extra row is dropped; no separate count query is needed. The cursor for the next page is built from the last row that you actually return.`,
            `Nullable sort columns complicate comparisons, because NULL compared with anything is unknown. Avoid them as sort keys (use a NOT NULL column, or sort on coalesce(column, sentinel) with a matching expression index), or handle NULLs explicitly with IS NULL branches.`,
            `The index must match the query: filter equality columns first, then the sort columns with their directions, for example (department_id, hired_on DESC, id DESC) for "employees of a department, newest first". Verify with EXPLAIN that there is no Sort node (Day 24).`,
            `Keyset pagination has trade-offs. A client cannot jump to page 37 or show "page 3 of 120" directly, and the sort order is fixed by the cursor contents, so every sort option needs its own supporting index. It fits infinite scroll, activity feeds, batch exports and public APIs; offset remains acceptable for small, rarely changing admin tables where users expect page numbers.`,
            `Backward paging (previous page) reverses the comparison and the order, fetches the rows, and reverses them in memory or with an outer query. Many APIs offer only "next" and let the client keep the earlier pages it has already loaded.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Mixed ASC/DESC: expand the keyset (no row-value comparison)`,
            language: 'sql',
            code: `-- ORDER BY salary_cents DESC, id ASC; cursor at (8000000, 12)
SELECT id, salary_cents FROM employees
WHERE salary_cents < 8000000
   OR (salary_cents = 8000000 AND id > 12)
ORDER BY salary_cents DESC, id ASC
LIMIT 3;`,
            expectedOutput: `-- rows that sort after (8000000, 12) under mixed directions
-- (see exercise day-25-ex2 for a full worked table)`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `OFFSET 10000 versus a keyset seek: how many rows each plan reads`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name text NOT NULL,
  hired_on date NOT NULL
);
INSERT INTO employees (full_name, hired_on)
SELECT 'Employee ' || g, date '2010-01-01' + (g % 5000) FROM generate_series(1, 20000) g;
CREATE INDEX employees_hired_idx ON employees (hired_on DESC, id DESC);
ANALYZE employees;

EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT id, full_name FROM employees ORDER BY hired_on DESC, id DESC LIMIT 10 OFFSET 10000;

EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT id, full_name FROM employees WHERE (hired_on, id) < ('2016-06-01', 10000) ORDER BY hired_on DESC, id DESC LIMIT 10;`,
            expectedOutput: `INSERT 0 20000
                                       QUERY PLAN
----------------------------------------------------------------------------------------
 Limit (actual rows=10 loops=1)
   ->  Index Scan using employees_hired_idx on employees (actual rows=10010 loops=1)
(2 rows)

                                     QUERY PLAN
-------------------------------------------------------------------------------------
 Limit (actual rows=10 loops=1)
   ->  Index Scan using employees_hired_idx on employees (actual rows=10 loops=1)
         Index Cond: (ROW(hired_on, id) < ROW('2016-06-01'::date, 10000))
(3 rows)

-- Version note: PostgreSQL 18+ may print actual rows=10.00 and "Index Searches: 1".
-- The teaching point is the child scan rows (10010 vs 10), not the exact format.`,
          },
        },
        {
          kind: 'list',
          items: [
            `Look at the actual rows of the Index Scan child, not the Limit above it. With OFFSET the scan had to produce 10,010 rows to hand 10 to the client; with the keyset condition it produced exactly 10. Those numbers (not the timings, which this stable output hides) are why deep offset pages get slower with depth and keyset pages do not.`,
            `Both queries use the same index; the difference is whether the starting position comes from a count or from a value. The EXPLAIN ANALYZE output format differs slightly by version (PostgreSQL 18 and later print actual rows with decimals and an Index Searches line); compare the numbers, not the exact text.`,
          ],
        },
      ],
    },
    {
      id: 'cursors-and-contract',
      title: `Cursors, validation and the API contract`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The cursor is part of your public API, so design it as an opaque token. The server encodes the last row's sort values into a string (commonly base64url of a small JSON object), and clients must treat it as a black box: they pass it back unchanged and never construct it. Opacity lets you change the internal representation later without breaking clients. But a cursor is also user input, which means it can be corrupted, truncated, replayed against a different sort order, or deliberately crafted. Decode it defensively: catch parse errors, validate the shape and each field's type with a schema (Day 11), reject anything invalid with 400 Bad Request, and always pass the decoded values to the database as bind parameters (Day 22), never concatenated into SQL. If the cursor must not be forgeable (it could reveal data in unusual query shapes), sign it with an HMAC using a server-side secret and verify the signature before use. Bind the cursor to the request's sort and filters, for example by including a short hash of them in the payload, so a cursor from one list cannot be replayed on another.`,
        },
        {
          kind: 'list',
          items: [
            `Request: GET /employees?limit=20&cursor=<opaque>&departmentId=7. Validate limit as an integer from 1 to a maximum such as 100, and apply a default. Clamp or reject; document which.`,
            `Response: { "data": [...], "page": { "nextCursor": "eyJ...", "hasMore": true } }. nextCursor is null (and hasMore is false) on the last page. Keep the envelope consistent across all list endpoints (Day 10).`,
            `You may also send a Link header with rel="next" (RFC 8288) for clients that follow links, but a body field is simpler for browser clients.`,
            `Do not return a total count by default. If the UI needs one, provide it as an opt-in (includeTotal=true), compute it from a cached value or from a separate request, or return an estimate. The count must use the same filters but ignore the cursor.`,
            `An empty page with hasMore false is a valid result (no rows match), not an error. A stale cursor that points past the end also simply returns an empty page.`,
            `Deleted rows are harmless to a keyset cursor, because it stores a position and not a row reference. If the cursor row itself is deleted, the query still returns the rows after that position.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Opaque, validated cursors and a pure keyset query builder (cursor.ts)`,
            language: 'typescript',
            code: `interface Cursor {
  hiredOn: string; // YYYY-MM-DD
  id: number;
}

class InvalidCursorError extends Error {}

function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

function decodeCursor(token: string): Cursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidCursorError('cursor is not valid');
  }
  const candidate = parsed as { hiredOn?: unknown; id?: unknown };
  if (
    typeof candidate !== 'object' || candidate === null ||
    typeof candidate.hiredOn !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(candidate.hiredOn) ||
    typeof candidate.id !== 'number' || !Number.isInteger(candidate.id) || candidate.id < 1
  ) {
    throw new InvalidCursorError('cursor has the wrong shape');
  }
  return { hiredOn: candidate.hiredOn, id: candidate.id };
}

function buildPageQuery(input: { limit?: number; cursor?: string }): { text: string; values: unknown[]; pageSize: number } {
  const pageSize = Math.min(Math.max(input.limit ?? 20, 1), 100);
  const values: unknown[] = [];
  let where = '';
  if (input.cursor !== undefined) {
    const cursor = decodeCursor(input.cursor);
    values.push(cursor.hiredOn, cursor.id);
    where = ' WHERE (hired_on, id) < ($1::date, $2::integer)';
  }
  values.push(pageSize + 1); // one extra row tells us whether another page exists
  const text =
    'SELECT id, full_name, hired_on FROM employees' + where +
    ' ORDER BY hired_on DESC, id DESC LIMIT $' + values.length;
  return { text, values, pageSize };
}

const token = encodeCursor({ hiredOn: '2024-01-04', id: 4 });
console.log('cursor: ' + token);
console.log(JSON.stringify(buildPageQuery({ limit: 2 })));
console.log(JSON.stringify(buildPageQuery({ limit: 5000, cursor: token })));

const attacks = ['not-base64-json', Buffer.from('{"hiredOn":"2024-01-04; DROP TABLE employees","id":4}').toString('base64url'), Buffer.from('[1,2]').toString('base64url')];
for (const attack of attacks) {
  try {
    buildPageQuery({ cursor: attack });
  } catch (error) {
    console.log('400: ' + (error as Error).message);
  }
}`,
            expectedOutput: `cursor: eyJoaXJlZE9uIjoiMjAyNC0wMS0wNCIsImlkIjo0fQ
{"text":"SELECT id, full_name, hired_on FROM employees ORDER BY hired_on DESC, id DESC LIMIT $1","values":[3],"pageSize":2}
{"text":"SELECT id, full_name, hired_on FROM employees WHERE (hired_on, id) < ($1::date, $2::integer) ORDER BY hired_on DESC, id DESC LIMIT $3","values":["2024-01-04",4,101],"pageSize":100}
400: cursor is not valid
400: cursor has the wrong shape
400: cursor has the wrong shape`,
          },
        },
        {
          kind: 'list',
          items: [
            `The limit is clamped to 100 even when the client asks for 5000, and the query asks for one extra row.`,
            `Garbage, an injection attempt and a wrongly shaped payload all fail validation before reaching the database. Even a valid-looking cursor is only ever passed as bind parameters, so validation is a second line of defence rather than the only one.`,
            `The ::date and ::integer casts give PostgreSQL the parameter types, so the row comparison uses the index on the typed columns; a text parameter compared with a date column could force a conversion.`,
          ],
        },
      ],
    },
    {
      id: 'end-to-end',
      title: `End to end: a paginated repository under concurrent writes`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Pagination bugs hide until data moves, so the test that matters walks all the pages while rows are being inserted, and asserts that the ids it collected contain no duplicates and no gaps among the rows that existed from the start. The listing below combines Day 22 (pool and parameters) with this lesson: a repository method returns one keyset page, a loop follows nextCursor to the end, and a new employee is hired between the first and second request. For contrast, an offset-based walk through the same events is shown.`,
        },
        {
          kind: 'code',
          example: {
            title: `Walking every page while a new row arrives: keyset versus offset`,
            language: 'typescript',
            code: `import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

interface Row { id: number; hired_on: string }
interface Page { ids: number[]; nextCursor: string | null }

async function keysetPage(limit: number, cursor: string | null): Promise<Page> {
  const values: unknown[] = [];
  let where = '';
  if (cursor) {
    const position = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { h: string; i: number };
    values.push(position.h, position.i);
    where = ' WHERE (hired_on, id) < ($1::date, $2::integer)';
  }
  values.push(limit + 1);
  const result = await pool.query<Row>(
    'SELECT id, hired_on::text AS hired_on FROM employees' + where + ' ORDER BY hired_on DESC, id DESC LIMIT $' + values.length,
    values,
  );
  const rows = result.rows.slice(0, limit);
  const hasMore = result.rows.length > limit;
  const last = rows[rows.length - 1];
  const nextCursor = hasMore ? Buffer.from(JSON.stringify({ h: last.hired_on, i: last.id })).toString('base64url') : null;
  return { ids: rows.map((row) => row.id), nextCursor };
}

async function offsetPage(limit: number, page: number): Promise<number[]> {
  const result = await pool.query<Row>(
    'SELECT id FROM employees ORDER BY hired_on DESC, id DESC LIMIT $1 OFFSET $2',
    [limit, (page - 1) * limit],
  );
  return result.rows.map((row) => row.id);
}

await pool.query('CREATE TABLE employees (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, hired_on date NOT NULL)');
await pool.query("INSERT INTO employees (hired_on) SELECT date '2024-01-01' + (g % 5) FROM generate_series(1, 12) g");

async function hireNewest(): Promise<void> {
  await pool.query("INSERT INTO employees (hired_on) VALUES ('2024-02-01')");
}

// Keyset walk with a new hire arriving between page 1 and page 2
const seen: number[] = [];
let page = await keysetPage(5, null);
seen.push(...page.ids);
console.log('keyset page 1: ' + page.ids.join(','));
await hireNewest();
let number = 2;
while (page.nextCursor) {
  page = await keysetPage(5, page.nextCursor);
  seen.push(...page.ids);
  console.log('keyset page ' + number++ + ': ' + page.ids.join(','));
}
console.log('keyset: ' + seen.length + ' rows, ' + new Set(seen).size + ' distinct, new hire seen: ' + seen.includes(13));

// Offset walk over the same data, with another new hire between the two requests
const first = await offsetPage(5, 1);
await hireNewest();
const second = await offsetPage(5, 2);
const duplicates = first.filter((id) => second.includes(id));
console.log('offset page 1: ' + first.join(',') + ' | page 2: ' + second.join(',') + ' | duplicated: ' + duplicates.join(','));
await pool.end();`,
            expectedOutput: `keyset page 1: 9,4,8,3,12
keyset page 2: 7,2,11,6,1
keyset page 3: 10,5
keyset: 12 rows, 12 distinct, new hire seen: false
offset page 1: 13,9,4,8,3 | page 2: 3,12,7,2,11 | duplicated: 3`,
          },
        },
        {
          kind: 'list',
          items: [
            `The keyset walk visits each of the original twelve rows exactly once, even though a thirteenth row arrived in the middle of the traversal. The new hire sorts before the cursor position, so a forward traversal does not return it; a client that wants new items re-fetches the first page (feed refresh) or polls with a "since" parameter.`,
            `The offset walk repeats a row when a new hire pushes everything down by one position. In the test of a real system, this check (collect everything, assert no duplicates and no missing ids) is the regression test for pagination.`,
            `The extra-row trick keeps each page to one query. The page object contains only the ids here; a real repository maps rows to DTOs (Day 10) and returns nextCursor in the response envelope.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-25-ex1',
      prompt: `Rows are sorted by hired_on descending with id as tie-breaker. Several employees share the hire date 2024-03-01. The last row of page 1 is (2024-03-01, id 7). Write the query for page 2 with a page size of 3, and explain why filtering only on hired_on < '2024-03-01' would lose rows.`,
      solution: {
        explanation: `Using only hired_on < '2024-03-01' would skip every other employee hired on that date who did not fit on page 1 (ids lower than 7), because they are not strictly older than the cursor date. Using <= would repeat the rows of page 1 that share the date. The row-value comparison (hired_on, id) < ('2024-03-01', 7) is true for rows hired earlier, and for rows hired on the same date with a smaller id, which is exactly the set of rows that sort after the cursor row under ORDER BY hired_on DESC, id DESC. The unique id makes the order total, so every row has exactly one position and no row is skipped or repeated.`,
        example: {
          title: `Page 2 after a cursor that falls in the middle of a group of ties`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL, hired_on date NOT NULL);
INSERT INTO employees VALUES
  (1, 'A', '2024-02-01'), (2, 'B', '2024-03-01'), (3, 'C', '2024-03-01'),
  (4, 'D', '2024-03-01'), (5, 'E', '2024-03-01'), (6, 'F', '2024-03-05'),
  (7, 'G', '2024-03-01'), (8, 'H', '2024-04-01');

SELECT id, hired_on FROM employees ORDER BY hired_on DESC, id DESC LIMIT 3;

SELECT id, hired_on FROM employees
WHERE (hired_on, id) < ('2024-03-01', 7)
ORDER BY hired_on DESC, id DESC
LIMIT 3;

SELECT id, hired_on FROM employees
WHERE hired_on < '2024-03-01'
ORDER BY hired_on DESC, id DESC
LIMIT 3;`,
          expectedOutput: `INSERT 0 8
 id |  hired_on
----+------------
  8 | 2024-04-01
  6 | 2024-03-05
  7 | 2024-03-01
(3 rows)

 id |  hired_on
----+------------
  5 | 2024-03-01
  4 | 2024-03-01
  3 | 2024-03-01
(3 rows)

 id |  hired_on
----+------------
  1 | 2024-02-01
(1 row)`,
        },
      },
    },
    {
      id: 'day-25-ex2',
      prompt: `The list is sorted by salary descending and then by id ascending (mixed directions). Write the keyset condition for the page after the cursor (salary 8000000, id 12), and explain why the row-value comparison cannot be used.`,
      solution: {
        explanation: `A row comparison such as (salary, id) < (x, y) applies the same direction to every column, so it cannot express "salary descending, id ascending". Write the lexicographic order out by hand: a row comes after the cursor if its salary is lower, or if its salary equals the cursor salary and its id is greater: (salary_cents < $1) OR (salary_cents = $1 AND id > $2). The shape is always the same: strict comparison on the first key in its direction, OR equality on the first and a strict comparison on the second, and so on for more keys. The index should mirror the order (salary_cents DESC, id ASC) so the planner can seek. Another way to avoid the expanded form is to design the sort with one direction (id DESC) or to transform a column so that it points the same way (for example negate a numeric key), but the explicit OR form is clearer and index-friendly with a matching index.`,
        example: {
          title: `Keyset condition for mixed sort directions`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, salary_cents integer NOT NULL);
INSERT INTO employees VALUES (10, 9000000), (11, 8000000), (12, 8000000), (13, 8000000), (14, 7000000), (15, 8500000);

SELECT id, salary_cents FROM employees ORDER BY salary_cents DESC, id ASC;

SELECT id, salary_cents FROM employees
WHERE salary_cents < 8000000 OR (salary_cents = 8000000 AND id > 12)
ORDER BY salary_cents DESC, id ASC
LIMIT 3;`,
          expectedOutput: `INSERT 0 6
 id | salary_cents
----+--------------
 10 |      9000000
 15 |      8500000
 11 |      8000000
 12 |      8000000
 13 |      8000000
 14 |      7000000
(6 rows)

 id | salary_cents
----+--------------
 13 |      8000000
 14 |      7000000
(2 rows)`,
        },
      },
    },
    {
      id: 'day-25-ex3',
      prompt: `Sign a cursor with an HMAC so that clients cannot forge or modify it, and show that a valid cursor verifies while a tampered one is rejected. Why is signing optional for keyset pagination?`,
      solution: {
        explanation: `The server creates the payload, computes an HMAC-SHA256 over it with a secret that only the server knows, and sends payload.signature. On the way back it recomputes the HMAC and compares with a constant-time function (timingSafeEqual); any change to the payload breaks the signature. Signing is optional because a cursor only encodes a position in a result that the caller is already authorized to read; a forged cursor can at worst move the position, and authorization and filters are enforced by the query itself on every request. Sign it when the position carries internal information that must not be fabricated (for example a tenant id embedded in the cursor), when you want to detect client bugs early, or when you want to bind the cursor to specific filters and sort. Never use a cursor as an authorization token, and keep the secret in configuration (Day 26), rotating it with a short overlap period if cursors need to survive rotation.`,
        example: {
          title: `HMAC-signed cursors with constant-time verification`,
          language: 'typescript',
          code: `import { createHmac, timingSafeEqual } from 'node:crypto';

const secret = 'demo-secret-do-not-use';

function sign(payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function issue(position: { hiredOn: string; id: number }): string {
  const payload = Buffer.from(JSON.stringify(position)).toString('base64url');
  return payload + '.' + sign(payload);
}

function verify(token: string): { hiredOn: string; id: number } {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) throw new Error('malformed cursor');
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new Error('bad signature');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

const token = issue({ hiredOn: '2024-03-01', id: 7 });
console.log('valid: ' + JSON.stringify(verify(token)));

const [payload, signature] = token.split('.');
const forgedPayload = Buffer.from(JSON.stringify({ hiredOn: '2020-01-01', id: 1 })).toString('base64url');
for (const forged of [forgedPayload + '.' + signature, payload, 'garbage']) {
  try {
    verify(forged);
  } catch (error) {
    console.log('rejected: ' + (error as Error).message);
  }
}`,
          expectedOutput: `valid: {"hiredOn":"2024-03-01","id":7}
rejected: bad signature
rejected: malformed cursor
rejected: malformed cursor`,
        },
      },
    },
    {
      id: 'day-25-ex4',
      prompt: `Implement "previous page" for keyset pagination. Given the first row of the current page as cursor (hired_on 2024-01-04, id 4) and a page size of 2, return the two rows that come before it, in the same order as the normal list (hired_on descending, id descending).`,
      solution: {
        explanation: `To walk backwards, invert both the comparison and the sort so the database returns the rows nearest to the cursor first, apply LIMIT, and then restore the display order. Rows before the cursor in the descending list are those with a greater sort position: (hired_on, id) > ('2024-01-04', 4), ordered ascending so the closest rows come first; LIMIT 2 takes the two nearest, and an outer query sorts them back to descending order. A matching index serves both directions, because B-tree indexes can be scanned backwards. For hasMore in the backward direction, fetch limit + 1 rows in the inverted query, as in the forward case, and discard the extra one. Many APIs skip backward paging and let the client cache earlier pages, which avoids having to support two cursor directions.`,
        example: {
          title: `Previous page by inverting order, then restoring it`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, hired_on date NOT NULL);
INSERT INTO employees VALUES (1, '2024-01-01'), (2, '2024-01-02'), (3, '2024-01-03'), (4, '2024-01-04'), (5, '2024-01-05'), (6, '2024-01-06');

SELECT id, hired_on FROM employees ORDER BY hired_on DESC, id DESC;

SELECT id, hired_on FROM (
  SELECT id, hired_on FROM employees
  WHERE (hired_on, id) > ('2024-01-04', 4)
  ORDER BY hired_on ASC, id ASC
  LIMIT 2
) AS previous_rows
ORDER BY hired_on DESC, id DESC;`,
          expectedOutput: `INSERT 0 6
 id |  hired_on
----+------------
  6 | 2024-01-06
  5 | 2024-01-05
  4 | 2024-01-04
  3 | 2024-01-03
  2 | 2024-01-02
  1 | 2024-01-01
(6 rows)

 id |  hired_on
----+------------
  6 | 2024-01-06
  5 | 2024-01-05
(2 rows)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Paginating with ORDER BY on a non-unique column only (hired_on), so ties are returned in unpredictable order and rows repeat or vanish across pages.`,
      correction: `Always end the ORDER BY with a unique column (the primary key) and use the same full sort key in the cursor condition.`,
    },
    {
      mistake: `Using OFFSET for feeds, activity lists and exports on large tables, and being surprised by duplicates, gaps and slowness on deep pages.`,
      correction: `Use keyset pagination for large or frequently changing data; keep OFFSET for small admin tables where page numbers are really required.`,
    },
    {
      mistake: `Letting the client choose any limit, including very large values, or no limit at all.`,
      correction: `Validate limit, apply a default and an upper bound, and reject or clamp values outside the range.`,
    },
    {
      mistake: `Filtering a keyset page with a single comparison on the first sort column (hired_on < $1) so that ties on the cursor value are skipped or repeated.`,
      correction: `Compare the full sort key: a row comparison (hired_on, id) < ($1, $2) for uniform directions, or the expanded OR form for mixed directions.`,
    },
    {
      mistake: `Trusting a decoded cursor and concatenating it into SQL, or crashing with a 500 on a malformed one.`,
      correction: `Decode defensively, validate the shape and types, pass values as bind parameters and return 400 for invalid cursors.`,
    },
    {
      mistake: `Running SELECT count(*) on every page request to show a total, on a large filtered table.`,
      correction: `Make totals opt-in, cache or estimate them, or drop them in favor of hasMore. Fetch limit + 1 rows to know whether another page exists.`,
    },
    {
      mistake: `Keyset pagination with a nullable sort column without handling NULLs, so rows with NULL silently disappear from the traversal.`,
      correction: `Sort by NOT NULL columns, or use coalesce with a matching expression index, or add explicit IS NULL branches to the cursor condition.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-25-q1',
      topic: 'http-and-apis',
      question: `Compare offset-based and cursor-based pagination. When would you choose each?`,
      answer: `Offset pagination (LIMIT n OFFSET m) is simple and supports jumping to an arbitrary page and showing page numbers, but it has two problems: the database must produce and discard m rows, so deep pages get slower, and pages are unstable when rows are inserted or deleted between requests (duplicates and missing rows). Cursor (keyset) pagination returns an opaque token that encodes the sort position of the last row, and the next query asks for rows after that position with a condition such as (created_at, id) < ($1, $2). With a matching index its cost does not depend on how deep the client is, and concurrent changes do not shift pages. Its limitations are no random access to page numbers, a fixed sort order per cursor and a more involved implementation. I choose cursors for feeds, infinite scroll, large tables, exports and public APIs, and offset for small administrative tables where users expect numbered pages and data changes rarely. In both cases I enforce a maximum page size and a deterministic order with a unique tie-breaker.`,
    },
    {
      id: 'day-25-q2',
      topic: 'sql-and-data',
      question: `Why do you need a unique tie-breaker column in ORDER BY for pagination?`,
      answer: `Pagination assumes that the same query defines one fixed sequence of rows. If the ORDER BY columns contain duplicates (many employees hired on the same day), SQL does not specify the relative order of the tied rows, and PostgreSQL may return them in a different order from one execution to the next (for example after an update, a vacuum, or a different plan). Two consecutive page requests then slice different sequences, and a row can appear on both pages or on neither. Adding a unique column, usually the primary key, as the last sort key makes the order total and deterministic. For keyset pagination it is also required for correctness: the cursor must identify exactly one position, so the condition (hired_on, id) < ($1, $2) selects exactly the rows after it and neither skips nor repeats rows that share the date.`,
    },
    {
      id: 'day-25-q3',
      topic: 'sql-and-data',
      question: `Explain how a keyset pagination query works and what index supports it.`,
      answer: `For a list sorted by hired_on descending then id descending, the first page is ORDER BY hired_on DESC, id DESC LIMIT n + 1. Each following page adds a condition that selects rows strictly after the last returned row in sort order: WHERE (hired_on, id) < ($1, $2), a row-value comparison that compares hired_on first and id on ties, with the same ORDER BY and LIMIT. Fetching n + 1 rows reveals whether more pages exist; the cursor sent back is made from the last of the first n rows. A composite index on (hired_on DESC, id DESC), preceded by any equality filter columns such as department_id, lets PostgreSQL seek directly to the cursor position in the index and read n rows in order with no Sort node, so the cost is the same for every page. When sort directions are mixed, a row comparison is not possible and the condition is written as (a > $1) OR (a = $1 AND b < $2). Nullable sort columns need explicit handling because comparisons with NULL are unknown.`,
    },
    {
      id: 'day-25-q4',
      topic: 'production',
      question: `How do you keep a paginated list endpoint safe and cheap in production?`,
      answer: `I put hard limits and validation at the edge: a default page size, a maximum (for example 100) enforced by clamping or rejecting, validated filter and sort parameters mapped through a whitelist, and a decoded cursor validated by schema and passed as bind parameters. I design the query for the index: filter equality columns first, then the sort key including a unique tie-breaker, and verify with EXPLAIN that there is no Sort and no sequential scan on large tables, possibly with a plan-guard test. I avoid OFFSET on large or changing tables, skip total counts unless required (or make them opt-in, cached or estimated) and select only the needed columns. I add a statement timeout so a pathological request cannot hold a connection forever, rate-limit expensive list endpoints (Day 32), and monitor slow queries and p99 latency per endpoint. Finally, I test pagination for duplicates and gaps by walking all pages while rows are inserted and deleted concurrently.`,
    },
    {
      id: 'day-25-q5',
      topic: 'system-design',
      question: `How would you design the pagination contract for a public activity feed API?`,
      answer: `I would use cursor pagination: GET /events?limit=50&cursor=<opaque>, where limit has a default and a maximum, and the response is { data: [...], page: { nextCursor, hasMore } }, with nextCursor null at the end. The cursor is an opaque base64url token (optionally HMAC-signed and bound to the filters and sort) that encodes the sort position, for example (created_at, id) of the last item, so clients cannot depend on its structure and I can change it later. The sort is fixed to newest first with id as tie-breaker, backed by an index. New events appear when the client re-fetches the first page, and a stable "since" cursor or a webhook can serve clients that want only new items. Invalid cursors return 400, and an expired or stale cursor still works because it encodes a position, not a snapshot. I do not return totals by default; if needed, they are opt-in and approximate. I document the guarantees (no duplicates or skips for items that exist throughout the traversal) and the rate limits.`,
    },
  ],
} satisfies LessonContent;
