import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Write SELECT statements that project, filter (WHERE), sort (ORDER BY) and limit rows, and state the logical order in which PostgreSQL evaluates the clauses of a query.`,
    `Reason correctly about NULL: three-valued logic, IS NULL, IS DISTINCT FROM, NULLS FIRST and NULLS LAST, and why "= NULL" and "<> value" silently drop rows.`,
    `Use comparison operators, IN, BETWEEN, LIKE and ILIKE, and half-open date ranges to express filters that are both correct and index-friendly.`,
    `Compute summaries with count, sum, avg, min and max, and explain the difference between count(*), count(column) and count(DISTINCT column).`,
    `Group rows with GROUP BY, filter groups with HAVING, restrict individual aggregates with FILTER, and explain why WHERE and HAVING are not interchangeable.`,
    `Fix the "must appear in the GROUP BY clause" error by understanding what a grouped query can select.`,
    `Build dynamic list queries from request parameters in TypeScript using a whitelist for identifiers and bind parameters for values, never string concatenation of user input.`,
    `Use CASE, coalesce and date_trunc to shape reporting output directly in SQL.`,
  ],
  sections: [
    {
      id: 'select-where-order',
      title: `SELECT, WHERE and ORDER BY: the shape of a read query`,
      blocks: [
        {
          kind: 'paragraph',
          text: `SQL is declarative: you describe the rows you want and PostgreSQL decides how to fetch them. The clauses you write are not executed in the order you write them. Logically, the database first takes the rows of the FROM clause, then removes rows that fail WHERE, then forms groups (GROUP BY), then removes groups that fail HAVING, then computes the SELECT list, then sorts (ORDER BY), and finally applies LIMIT and OFFSET. This explains a number of puzzling errors: a column alias defined in SELECT cannot be used in WHERE (it does not exist yet) but can be used in ORDER BY (it does by then), and an aggregate such as count(*) cannot appear in WHERE because groups do not exist at that point. When a query surprises you, walk it through this order.`,
        },
        {
          kind: 'paragraph',
          text: `Two habits will save you from common production problems. First, list the columns you need instead of SELECT *: it returns less data, it does not break when someone adds a column (for example password_hash) and it documents what the code uses. Second, never depend on row order without ORDER BY. A heap table returns rows in whatever order is convenient (often insertion order, until an UPDATE or a vacuum changes it), and the same query can return a different order after a plan change. Every list endpoint must specify a total order, which means the ORDER BY must end with a unique column such as the id, a point that becomes essential for pagination on Day 25.`,
        },
        {
          kind: 'list',
          items: [
            `Comparison: =, <>, <, <=, >, >=. Combine conditions with AND, OR, NOT, and use parentheses: AND binds tighter than OR, so a OR b AND c means a OR (b AND c).`,
            `IN (list) is shorthand for several equality tests and is the natural fit for ids supplied by a client (WHERE id = ANY($1) with an array parameter in node-postgres).`,
            `BETWEEN low AND high is inclusive at both ends, which is a trap for timestamps; for dates and timestamps prefer a half-open range: hired_on >= '2023-01-01' AND hired_on < '2024-01-01'. It is exact, covers the whole last day, and can use an index (wrapping the column in a function such as EXTRACT(year FROM hired_on) = 2023 cannot).`,
            `LIKE 'Ma%' matches text patterns (% any run of characters, _ one character) and is case-sensitive; ILIKE is the case-insensitive variant. A pattern with a leading wildcard ('%son') cannot use an ordinary B-tree index. Escape user-supplied % and _ characters if the search term should be literal.`,
            `DISTINCT removes duplicate result rows; it is often a symptom of a join that multiplied rows (Day 21), so ask why duplicates exist before suppressing them.`,
            `ORDER BY accepts several keys, ASC or DESC per key, and NULLS FIRST or NULLS LAST. PostgreSQL sorts NULLs as if they were larger than any value: they come last in ascending order and first in descending order, which surprises people building "highest bonus first" lists.`,
            `LIMIT n returns at most n rows and OFFSET m skips m rows. They are the simplest pagination tools and have costly weaknesses at scale, covered on Day 25.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Filtering, NULL semantics and sorting on a small employees table`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  department_id integer,
  salary_cents integer NOT NULL,
  bonus_cents integer,
  hired_on date NOT NULL,
  status text NOT NULL
);
INSERT INTO employees VALUES
  (1, 'Ada Lovelace', 1, 9500000, 500000, '2022-03-01', 'active'),
  (2, 'Grace Hopper', 1, 9000000, NULL, '2021-06-15', 'active'),
  (3, 'Alan Turing', 1, 8800000, 300000, '2023-01-09', 'active'),
  (4, 'Sam Okafor', 2, 6500000, NULL, '2023-09-01', 'active'),
  (5, 'Priya Nair', 2, 7000000, 100000, '2020-11-20', 'on_leave'),
  (6, 'Li Wei', 3, 7500000, NULL, '2024-02-12', 'active'),
  (7, 'Marta Kovacs', 3, 7200000, 250000, '2019-05-06', 'terminated'),
  (8, 'Omar Haddad', NULL, 6000000, NULL, '2024-07-01', 'active');

SELECT full_name, salary_cents FROM employees
WHERE department_id = 1 AND salary_cents >= 8800000
ORDER BY salary_cents DESC;

SELECT count(*) AS equals_null FROM employees WHERE bonus_cents = NULL;
SELECT count(*) AS is_null FROM employees WHERE bonus_cents IS NULL;

SELECT count(*) AS not_dept_1 FROM employees WHERE department_id <> 1;
SELECT count(*) AS distinct_from_1 FROM employees WHERE department_id IS DISTINCT FROM 1;

SELECT full_name, bonus_cents FROM employees
ORDER BY bonus_cents DESC NULLS LAST, full_name
LIMIT 4;

SELECT full_name, hired_on FROM employees
WHERE hired_on >= '2023-01-01' AND hired_on < '2024-01-01' AND full_name ILIKE '%a%'
ORDER BY hired_on;`,
            expectedOutput: `INSERT 0 8
  full_name   | salary_cents
--------------+--------------
 Ada Lovelace |      9500000
 Grace Hopper |      9000000
 Alan Turing  |      8800000
(3 rows)

 equals_null
-------------
           0
(1 row)

 is_null
---------
       4
(1 row)

 not_dept_1
------------
          4
(1 row)

 distinct_from_1
-----------------
               5
(1 row)

  full_name   | bonus_cents
--------------+-------------
 Ada Lovelace |      500000
 Alan Turing  |      300000
 Marta Kovacs |      250000
 Priya Nair   |      100000
(4 rows)

  full_name  |  hired_on
-------------+------------
 Alan Turing | 2023-01-09
 Sam Okafor  | 2023-09-01
(2 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `bonus_cents = NULL is never true, not even for NULL rows, because comparing anything with an unknown value yields unknown, and WHERE keeps only true. The correct test is IS NULL.`,
            `department_id <> 1 silently excludes Omar (no department), because NULL <> 1 is unknown. IS DISTINCT FROM treats NULL as an ordinary comparable value and keeps him. Whenever a nullable column is on the left of a negative comparison, decide explicitly what NULL should mean.`,
            `NULLS LAST was needed to list real bonuses first in a descending sort, and the second sort key (full_name) makes the order deterministic for ties.`,
            `The half-open hired_on range selects calendar year 2023 exactly. Both rows in the result were hired in 2023 and contain the letter a.`,
          ],
        },
      ],
    },
    {
      id: 'aggregates',
      title: `Aggregates, GROUP BY and HAVING`,
      blocks: [
        {
          kind: 'paragraph',
          text: `An aggregate function collapses many rows into one value: count, sum, avg, min, max, plus string_agg and array_agg for collecting values. Without GROUP BY the whole filtered table is one group, so SELECT count(*) FROM employees returns exactly one row. With GROUP BY, each distinct value (or combination of values) of the grouping expressions becomes a group, and you get one output row per group. The rule that follows from the logical order is that every column in the SELECT list must either appear in GROUP BY or be inside an aggregate. A selected column that is neither has no single value for the group, and PostgreSQL rejects the query instead of picking an arbitrary one. The exception is a column functionally dependent on a grouped primary key, which PostgreSQL permits.`,
        },
        {
          kind: 'list',
          items: [
            `count(*) counts rows. count(column) counts rows where the column is not NULL. count(DISTINCT column) counts distinct non-NULL values. The three often differ, and choosing the wrong one produces plausible but wrong numbers.`,
            `sum, avg, min and max ignore NULLs. sum over zero rows (or only NULLs) is NULL, not 0, so wrap it in coalesce(sum(x), 0) when the API must return a number. avg ignores NULLs too, which changes the denominator: the average bonus is over employees who have one.`,
            `sum over an integer column returns bigint and sum over bigint returns numeric, so node-postgres delivers these as strings. Convert them deliberately (Day 18).`,
            `WHERE filters rows before grouping; HAVING filters groups after aggregation. Put every condition that does not need an aggregate in WHERE: it reduces the rows that must be grouped, and it can use indexes.`,
            `FILTER (WHERE ...) restricts a single aggregate, which lets one pass compute several conditional counts: count(*) FILTER (WHERE status = 'active') AS active. It replaces the older sum(CASE WHEN ... THEN 1 ELSE 0 END) idiom.`,
            `GROUP BY can use expressions, such as date_trunc('month', hired_on) to bucket by month, and ordinal positions (GROUP BY 1), though explicit names are clearer.`,
            `Aggregation reads every qualifying row. For dashboards on large tables, cache the result, maintain a summary table, or use a materialized view rather than recomputing on each request (Day 29).`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Per-department headcount and payroll with count variants, FILTER and HAVING`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  department_id integer,
  salary_cents integer NOT NULL,
  bonus_cents integer,
  status text NOT NULL
);
INSERT INTO employees VALUES
  (1, 'Ada Lovelace', 1, 9500000, 500000, 'active'),
  (2, 'Grace Hopper', 1, 9000000, NULL, 'active'),
  (3, 'Alan Turing', 1, 8800000, 300000, 'active'),
  (4, 'Sam Okafor', 2, 6500000, NULL, 'active'),
  (5, 'Priya Nair', 2, 7000000, 100000, 'on_leave'),
  (6, 'Li Wei', 3, 7500000, NULL, 'active'),
  (7, 'Marta Kovacs', 3, 7200000, 250000, 'terminated'),
  (8, 'Omar Haddad', NULL, 6000000, NULL, 'active');

SELECT department_id,
       count(*) AS headcount,
       count(bonus_cents) AS with_bonus,
       count(*) FILTER (WHERE status = 'active') AS active,
       sum(salary_cents) AS payroll_cents,
       round(avg(salary_cents)) AS avg_salary_cents,
       max(salary_cents) AS top_salary_cents
FROM employees
GROUP BY department_id
ORDER BY department_id NULLS LAST;

SELECT department_id, count(*) AS active_headcount
FROM employees
WHERE status = 'active'
GROUP BY department_id
HAVING count(*) >= 2
ORDER BY active_headcount DESC;

SELECT sum(bonus_cents) AS total_bonus,
       round(avg(bonus_cents)) AS avg_of_bonus_holders,
       round(avg(coalesce(bonus_cents, 0))) AS avg_if_missing_is_zero
FROM employees;`,
            expectedOutput: `INSERT 0 8
 department_id | headcount | with_bonus | active | payroll_cents | avg_salary_cents | top_salary_cents
---------------+-----------+------------+--------+---------------+------------------+------------------
             1 |         3 |          2 |      3 |      27300000 |          9100000 |          9500000
             2 |         2 |          1 |      1 |      13500000 |          6750000 |          7000000
             3 |         2 |          1 |      1 |      14700000 |          7350000 |          7500000
               |         1 |          0 |      1 |       6000000 |          6000000 |          6000000
(4 rows)

 department_id | active_headcount
---------------+------------------
             1 |                3
(1 row)

 total_bonus | avg_of_bonus_holders | avg_if_missing_is_zero
-------------+----------------------+------------------------
     1150000 |               287500 |                 143750
(1 row)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Department 1 shows headcount 3, with_bonus 2 (count(bonus_cents) skips NULLs) and active 3 from one scan of the table using FILTER.`,
            `The NULL group is a real group: Omar's row forms its own bucket, shown last because of NULLS LAST. A grouped column that contains NULLs puts all NULL rows into one group.`,
            `In the second query, the WHERE status = 'active' runs before grouping, and HAVING count(*) >= 2 then removes departments that have fewer than two active people. Moving the status condition into HAVING would not be valid unless the column were grouped, and would do needless work.`,
            `The last query shows why NULL handling changes numbers: only four employees have a bonus, so avg(bonus_cents) is the mean of those four (287500), not the average over all eight people. If a missing bonus should count as zero, say so with avg(coalesce(bonus_cents, 0)), which gives 143750.`,
          ],
        },
      ],
    },
    {
      id: 'shaping-results',
      title: `Shaping results: CASE, coalesce, date_trunc and the GROUP BY error`,
      blocks: [
        {
          kind: 'paragraph',
          text: `SQL expressions let the database return data in the form the API needs, which is often cheaper and more consistent than post-processing in JavaScript. CASE WHEN ... THEN ... ELSE ... END classifies rows into buckets (salary bands, risk levels). coalesce(a, b, c) returns its first non-NULL argument, the idiomatic way to supply a default for NULL. date_trunc('month', ts) rounds a timestamp or date down to the start of its month (or week, quarter, year), the basis of monthly reports. Casting uses value::type or CAST(value AS type), for example salary_cents::numeric / 100 to get a decimal. Keep these expressions on the SELECT side wherever possible; applying a function to a column inside WHERE usually prevents index usage on that column (Day 24).`,
        },
        {
          kind: 'paragraph',
          text: `The error you will meet most often when starting with GROUP BY is the one raised when the SELECT list contains a column that is not grouped. It is a feature, not an annoyance: the query as written is ambiguous (which employee name should represent a department of three?), and the database forces you to choose, either by grouping by that column too (changing the meaning, one row per name), by aggregating it (min(full_name), string_agg(full_name, ', ')), or by restructuring the query. When you want one particular row per group, for example the highest paid employee of each department, use DISTINCT ON (a PostgreSQL extension) or a window function rather than hoping for a particular row.`,
        },
        {
          kind: 'code',
          example: {
            title: `Ambiguous grouping, string_agg, CASE bands and monthly buckets`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  department_id integer,
  salary_cents integer NOT NULL,
  hired_on date NOT NULL
);
INSERT INTO employees VALUES
  (1, 'Ada Lovelace', 1, 9500000, '2022-03-01'),
  (2, 'Grace Hopper', 1, 9000000, '2021-06-15'),
  (3, 'Alan Turing', 1, 8800000, '2023-01-09'),
  (4, 'Sam Okafor', 2, 6500000, '2023-09-01'),
  (5, 'Priya Nair', 2, 7000000, '2020-11-20'),
  (6, 'Li Wei', 3, 7500000, '2024-02-12'),
  (7, 'Marta Kovacs', 3, 7200000, '2019-05-06'),
  (8, 'Omar Haddad', NULL, 6000000, '2024-07-01');

SELECT department_id, full_name, count(*) FROM employees GROUP BY department_id;

SELECT department_id, string_agg(full_name, ', ' ORDER BY full_name) AS people
FROM employees
WHERE department_id IS NOT NULL
GROUP BY department_id
ORDER BY department_id;

SELECT CASE
         WHEN salary_cents >= 9000000 THEN 'senior'
         WHEN salary_cents >= 7000000 THEN 'mid'
         ELSE 'junior'
       END AS band,
       count(*) AS people
FROM employees
GROUP BY 1
ORDER BY min(salary_cents) DESC;

SELECT date_trunc('year', hired_on)::date AS hire_year, count(*) AS hires
FROM employees
GROUP BY 1
ORDER BY 1;`,
            expectedOutput: `INSERT 0 8
ERROR:  column "employees.full_name" must appear in the GROUP BY clause or be used in an aggregate function
 department_id |                 people
---------------+-----------------------------------------
             1 | Ada Lovelace, Alan Turing, Grace Hopper
             2 | Priya Nair, Sam Okafor
             3 | Li Wei, Marta Kovacs
(3 rows)

  band  | people
--------+--------
 senior |      2
 mid    |      4
 junior |      2
(3 rows)

 hire_year  | hires
------------+-------
 2019-01-01 |     1
 2020-01-01 |     1
 2021-01-01 |     1
 2022-01-01 |     1
 2023-01-01 |     2
 2024-01-01 |     2
(6 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `The first statement is rejected with a clear message naming the offending column. The fix depends on what you meant: string_agg makes "all names in the department" a single value.`,
            `Grouping by the CASE expression (position 1) buckets rows by band, and ordering by an aggregate such as min(salary_cents) gives a meaningful order for the bands instead of alphabetical.`,
            `date_trunc returns a timestamp; casting to date keeps the output short. The result is one row per year in which anyone was hired; years with no hires are simply absent (generate_series fills such gaps when a report needs zeros).`,
            `For numbers that leave the database, remember the string behavior of numeric and bigint in node-postgres. Cast to integer inside SQL when you know it fits (count(*)::int) or convert in the mapper.`,
          ],
        },
      ],
    },
    {
      id: 'dynamic-queries',
      title: `Dynamic list queries without SQL injection`,
      blocks: [
        {
          kind: 'paragraph',
          text: `List endpoints such as GET /employees?status=active&department=1&sort=-hiredOn&q=ma take optional filters and a sort order. The query text therefore changes with the request, and that is where SQL injection happens: concatenating req.query values into the string. The principle is strict. Values (the status, the id, the search term) are passed as bind parameters ($1, $2, ...) that the server never parses as SQL. Identifiers and keywords (the column to sort by and the direction) cannot be parameters, so they must come from a whitelist that you control: map the public sort name to a column from a fixed table and reject everything else. A query builder library does the same work, but a small function is enough to understand the idea, and it is a pure function that you can unit-test without a database.`,
        },
        {
          kind: 'code',
          example: {
            title: `A pure, testable query builder: whitelisted identifiers and numbered parameters`,
            language: 'typescript',
            code: `interface EmployeeFilter {
  status?: string;
  departmentId?: number;
  search?: string;
  sort?: string; // public name, optionally prefixed with - for descending
}

const sortColumns: Record<string, string> = {
  hiredOn: 'hired_on',
  name: 'full_name',
  salary: 'salary_cents',
};

function buildEmployeeQuery(filter: EmployeeFilter): { text: string; values: unknown[] } {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (filter.status !== undefined) {
    values.push(filter.status);
    conditions.push('status = $' + values.length);
  }
  if (filter.departmentId !== undefined) {
    values.push(filter.departmentId);
    conditions.push('department_id = $' + values.length);
  }
  if (filter.search !== undefined) {
    const escaped = filter.search.replace(/[\\\\%_]/g, (character) => '\\\\' + character);
    values.push('%' + escaped + '%');
    conditions.push('full_name ILIKE $' + values.length);
  }

  const descending = filter.sort?.startsWith('-') ?? false;
  const publicName = filter.sort?.replace(/^-/, '') ?? 'name';
  const column = sortColumns[publicName];
  if (column === undefined) throw new Error('Unsupported sort: ' + publicName);

  const where = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
  const text =
    'SELECT id, full_name, salary_cents FROM employees' + where +
    ' ORDER BY ' + column + (descending ? ' DESC' : ' ASC') + ', id ASC';
  return { text, values };
}

const queries: EmployeeFilter[] = [
  {},
  { status: 'active', departmentId: 1, sort: '-salary' },
  { search: '50%_off', sort: 'hiredOn' },
  { status: "x'; DROP TABLE employees; --" },
];
for (const filter of queries) {
  const { text, values } = buildEmployeeQuery(filter);
  console.log(text);
  console.log('  values: ' + JSON.stringify(values));
}
try {
  buildEmployeeQuery({ sort: 'salary_cents; DROP TABLE employees' });
} catch (error) {
  console.log('rejected: ' + (error as Error).message);
}`,
            expectedOutput: `SELECT id, full_name, salary_cents FROM employees ORDER BY full_name ASC, id ASC
  values: []
SELECT id, full_name, salary_cents FROM employees WHERE status = $1 AND department_id = $2 ORDER BY salary_cents DESC, id ASC
  values: ["active",1]
SELECT id, full_name, salary_cents FROM employees WHERE full_name ILIKE $1 ORDER BY hired_on ASC, id ASC
  values: ["%50\\\\%\\\\_off%"]
SELECT id, full_name, salary_cents FROM employees WHERE status = $1 ORDER BY full_name ASC, id ASC
  values: ["x'; DROP TABLE employees; --"]
rejected: Unsupported sort: salary_cents; DROP TABLE employees`,
          },
        },
        {
          kind: 'list',
          items: [
            `The hostile status value never touches the SQL text. It is sent as a separate parameter and compared as data, so the worst outcome is an empty result.`,
            `The sort parameter is translated through a whitelist, and an unknown value is rejected (an API would respond 400 or 422). The tie-breaker id ASC makes every ordering deterministic, which pagination will rely on.`,
            `Placeholders are numbered by the position in the values array, so adding a condition cannot misalign them. Do not interpolate numbers either: Number(req.query.limit) still needs validation, and it is simpler to treat everything as a parameter.`,
            `The LIKE special characters in a user-supplied search string are escaped so that a search for 50%_off matches that literal text rather than acting as wildcards. PostgreSQL uses a backslash as the default LIKE escape character. When you print values with JSON.stringify, each backslash is doubled in the JSON text (\\\\ becomes visible as \\\\\\\\); the bound parameter still contains single backslashes, matching what you would type in psql.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-20-ex1',
      prompt: `Using the employees data, list each employment status together with its headcount and total salary, ignoring terminated employees, and keep only statuses that have at least two employees.`,
      solution: {
        explanation: `The terminated filter is a row condition, so it belongs in WHERE: it runs before grouping and keeps the grouped data smaller. The "at least two" rule is about a whole group, so it needs an aggregate and belongs in HAVING. Grouping is by status, and the selected expressions are the grouped column plus aggregates, which satisfies the GROUP BY rule. With this data only the active group qualifies; on_leave has one person and is removed by HAVING. Note the type of sum(salary_cents) over an integer column is bigint, which node-postgres will return as a string.`,
        example: {
          title: `WHERE before grouping, HAVING after`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, status text NOT NULL, salary_cents integer NOT NULL);
INSERT INTO employees VALUES
  (1, 'active', 9500000), (2, 'active', 9000000), (3, 'active', 8800000),
  (4, 'active', 6500000), (5, 'on_leave', 7000000), (6, 'active', 7500000),
  (7, 'terminated', 7200000), (8, 'active', 6000000);

SELECT status, count(*) AS headcount, sum(salary_cents) AS total_salary_cents
FROM employees
WHERE status <> 'terminated'
GROUP BY status
HAVING count(*) >= 2
ORDER BY status;`,
          expectedOutput: `INSERT 0 8
 status | headcount | total_salary_cents
--------+-----------+--------------------
 active |         6 |           47300000
(1 row)`,
        },
      },
    },
    {
      id: 'day-20-ex2',
      prompt: `Write a query that returns employees hired in 2023. Then explain why WHERE EXTRACT(year FROM hired_on) = 2023 is a worse choice than a date range, even though both return the same rows.`,
      solution: {
        explanation: `The range hired_on >= '2023-01-01' AND hired_on < '2024-01-01' compares the raw column with constants. A B-tree index on hired_on can answer it by reading only the matching section of the index. EXTRACT(year FROM hired_on) = 2023 applies a function to every row's value, so the planner cannot use a plain index on hired_on and must evaluate the function for all rows (a sequential scan), unless you create an expression index on exactly that expression. The range form also generalizes to other periods, works for timestamps (where BETWEEN would be wrong because of the inclusive upper bound) and keeps the filter sargable, meaning that it can be matched against an index. The general rule: keep the column bare on one side of the comparison and compute on the constant side.`,
        example: {
          title: `Half-open date range for a calendar year`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL, hired_on date NOT NULL);
INSERT INTO employees VALUES
  (1, 'Ada Lovelace', '2022-12-31'), (2, 'Alan Turing', '2023-01-09'),
  (3, 'Sam Okafor', '2023-12-31'), (4, 'Li Wei', '2024-01-01');

SELECT id, full_name, hired_on FROM employees
WHERE hired_on >= '2023-01-01' AND hired_on < '2024-01-01'
ORDER BY hired_on;`,
          expectedOutput: `INSERT 0 4
 id |  full_name  |  hired_on
----+-------------+------------
  2 | Alan Turing | 2023-01-09
  3 | Sam Okafor  | 2023-12-31
(2 rows)`,
        },
      },
    },
    {
      id: 'day-20-ex3',
      prompt: `A teammate wrote SELECT department_id, full_name, max(salary_cents) FROM employees GROUP BY department_id and says it "returns the top earner per department". Show what actually happens and rewrite the query so it really returns the name of the highest-paid employee in each department.`,
      solution: {
        explanation: `PostgreSQL rejects the query because full_name is neither grouped nor aggregated: nothing says which person's name should accompany the maximum, and even in databases that accept it (older MySQL modes) the name is arbitrary and not necessarily the top earner's. The right tool is DISTINCT ON (department_id) with an ORDER BY that starts with the same expression and then puts the preferred row first: ORDER BY department_id, salary_cents DESC, id. DISTINCT ON keeps only the first row of each department_id group in that order, so the sort defines which row wins, including a tie-breaker (id) so the answer is deterministic. The alternatives are a window function (row_number() OVER (PARTITION BY department_id ORDER BY salary_cents DESC) filtered to 1 in a subquery) or a join against the aggregated maximum, which returns all tied employees. DISTINCT ON is PostgreSQL-specific, concise and index-friendly when an index matches the ordering.`,
        example: {
          title: `The ambiguous query, then DISTINCT ON for the real answer`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL, department_id integer NOT NULL, salary_cents integer NOT NULL);
INSERT INTO employees VALUES
  (1, 'Ada Lovelace', 1, 9500000), (2, 'Grace Hopper', 1, 9000000),
  (4, 'Sam Okafor', 2, 6500000), (5, 'Priya Nair', 2, 7000000);

SELECT department_id, full_name, max(salary_cents) FROM employees GROUP BY department_id;

SELECT DISTINCT ON (department_id) department_id, full_name, salary_cents
FROM employees
ORDER BY department_id, salary_cents DESC, id;`,
          expectedOutput: `INSERT 0 4
ERROR:  column "employees.full_name" must appear in the GROUP BY clause or be used in an aggregate function
 department_id |  full_name   | salary_cents
---------------+--------------+--------------
             1 | Ada Lovelace |      9500000
             2 | Priya Nair   |      7000000
(2 rows)`,
        },
      },
    },
    {
      id: 'day-20-ex4',
      prompt: `Create a leave summary from a leave_requests table: for each employee, count total requests, approved requests, and the total approved days, including employees with only pending requests (their approved days must show 0 instead of NULL).`,
      solution: {
        explanation: `Group by employee_id and compute several figures in one pass. count(*) counts all requests, count(*) FILTER (WHERE status = 'approved') counts only approved ones, and sum(days) FILTER (WHERE status = 'approved') adds the days of approved requests. When an employee has no approved rows, that filtered sum is NULL (not 0), because sum over no rows is NULL, so wrap it with coalesce(..., 0) to give the API a number. The sum of an integer column is a bigint, so node-postgres will return it as a string; cast with ::int in SQL if the values are small. Doing this in a single grouped query avoids the N+1 pattern of querying once per employee.`,
        example: {
          title: `Conditional aggregates with FILTER and coalesce`,
          language: 'sql',
          code: `CREATE TABLE leave_requests (id integer PRIMARY KEY, employee_id integer NOT NULL, days integer NOT NULL, status text NOT NULL);
INSERT INTO leave_requests VALUES
  (1, 1, 4, 'approved'), (2, 1, 10, 'rejected'), (3, 1, 2, 'approved'),
  (4, 2, 5, 'pending'), (5, 3, 3, 'approved');

SELECT employee_id,
       count(*) AS requests,
       count(*) FILTER (WHERE status = 'approved') AS approved,
       coalesce(sum(days) FILTER (WHERE status = 'approved'), 0)::int AS approved_days
FROM leave_requests
GROUP BY employee_id
ORDER BY employee_id;`,
          expectedOutput: `INSERT 0 5
 employee_id | requests | approved | approved_days
-------------+----------+----------+---------------
           1 |        3 |        2 |             6
           2 |        1 |        0 |             0
           3 |        1 |        1 |             3
(3 rows)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Writing WHERE column = NULL (or <> NULL) and getting no rows.`,
      correction: `Use IS NULL, IS NOT NULL, or IS DISTINCT FROM / IS NOT DISTINCT FROM when you need NULL-safe comparison. Remember that a negative comparison on a nullable column also drops NULL rows.`,
    },
    {
      mistake: `Listing rows without ORDER BY, or sorting by a non-unique column such as hired_on alone, and assuming the order is stable.`,
      correction: `Always specify ORDER BY for lists, ending with a unique tie-breaker (id), so results are deterministic between requests and across pages.`,
    },
    {
      mistake: `Using BETWEEN for timestamp ranges (BETWEEN '2023-01-01' AND '2023-12-31') and losing everything on the last day after midnight.`,
      correction: `Use half-open ranges: ts >= start AND ts < next_start. They are exact, composable and index-friendly.`,
    },
    {
      mistake: `Building SQL by concatenating request parameters, including the ORDER BY column or direction.`,
      correction: `Pass values as bind parameters and map sort fields through a whitelist of known column names. Reject unknown sorts with a 400 or 422 response.`,
    },
    {
      mistake: `Using count(column) when count(*) was meant (or the other way round), or averaging a nullable column and treating the result as the average over everyone.`,
      correction: `count(*) counts rows, count(column) counts non-NULL values, and avg ignores NULLs. Use coalesce inside the aggregate when NULL should count as zero.`,
    },
    {
      mistake: `Putting row-level conditions in HAVING, or aggregate conditions in WHERE.`,
      correction: `WHERE filters rows before grouping (and may use indexes); HAVING filters groups after aggregation and may reference aggregates.`,
    },
    {
      mistake: `Using SELECT * in application queries and returning the rows directly from the API.`,
      correction: `Select explicit columns and map them to response DTOs so new columns never leak into responses or break consumers.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-20-q1',
      topic: 'sql-and-data',
      question: `What is the difference between WHERE and HAVING, and in what order does PostgreSQL evaluate the clauses of a query?`,
      answer: `Logically a query is evaluated as FROM (and joins), WHERE, GROUP BY, aggregate computation, HAVING, SELECT list, DISTINCT, ORDER BY, then LIMIT and OFFSET (the planner may physically reorder work, but the result must match this order). WHERE filters individual rows before grouping, so it cannot reference aggregates and it can use indexes to avoid reading rows. HAVING filters whole groups after aggregation, so it can reference aggregates such as count(*) >= 2. Put every condition that does not need an aggregate in WHERE, which reduces the amount of data grouped. The order also explains why a SELECT alias cannot be used in WHERE but can be used in ORDER BY, and why a non-grouped, non-aggregated column in the SELECT list of a grouped query is an error.`,
    },
    {
      id: 'day-20-q2',
      topic: 'sql-and-data',
      question: `How does NULL behave in SQL comparisons, and what bugs does it cause?`,
      answer: `NULL means unknown, and SQL uses three-valued logic: comparisons with NULL yield NULL (unknown), not true or false. WHERE keeps only rows where the condition is true, so column = NULL never matches and column <> 'x' silently excludes rows where the column is NULL. NOT IN is the most dangerous case: x NOT IN (subquery) returns no rows at all if the subquery produces a single NULL, so use NOT EXISTS instead. Aggregates ignore NULLs (avg, sum, count(column)), and sum over no rows is NULL rather than 0. In ordering, PostgreSQL treats NULL as larger than any value (NULLS LAST ascending, first when descending) unless you write NULLS FIRST or LAST. The tools are IS NULL, IS DISTINCT FROM, coalesce, and putting NOT NULL constraints on columns that should never be unknown so the problem cannot arise.`,
    },
    {
      id: 'day-20-q3',
      topic: 'sql-and-data',
      question: `Explain count(*), count(column) and count(DISTINCT column).`,
      answer: `count(*) counts the rows in the group, including rows full of NULLs. count(column) counts the rows in which that column is not NULL. count(DISTINCT column) counts the distinct non-NULL values. For example, in an employees table with a nullable bonus column, count(*) is the headcount, count(bonus_cents) is the number of people who have a bonus and count(DISTINCT department_id) is the number of departments that have at least one employee. They are frequently confused when joins duplicate rows: after joining employees to leave_requests, count(*) counts leave requests rather than employees, so you need count(DISTINCT employees.id) (or aggregate in a subquery before joining). Also note count returns bigint, which node-postgres delivers as a string, so cast with ::int or convert it with Number() once you know it is within range.`,
    },
    {
      id: 'day-20-q4',
      topic: 'http-and-apis',
      question: `How do you implement filtering and sorting on a list endpoint without exposing yourself to SQL injection?`,
      answer: `Separate what can be parameterized from what cannot. Filter values (status, department id, search text) are always sent as bind parameters ($1, $2) so the database treats them as data and never parses them as SQL; the application builds the WHERE clause from the filters that are present and keeps a values array in the same order. Identifiers and keywords (sort column, direction) cannot be bound, so I map public names such as hiredOn or -salary through a whitelist object to real column names and ASC or DESC, and reject anything else with a 400 or 422. I validate types and limits (page size caps, enum values) at the HTTP boundary with a schema first. I always end ORDER BY with a unique column for deterministic results. I escape LIKE wildcards in user-provided search text when it should match literally, and I add indexes for the columns that endpoints filter and sort on. The builder is a pure function, so unit tests can assert the generated SQL and values without a database.`,
    },
  ],
} satisfies LessonContent;
