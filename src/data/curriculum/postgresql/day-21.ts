import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Combine tables with INNER JOIN and LEFT JOIN, and predict which rows each join keeps, drops or fills with NULL.`,
    `Explain the difference between a condition in ON and a condition in WHERE for an outer join, and avoid the bug in which a WHERE filter silently turns a LEFT JOIN into an inner join.`,
    `Write anti-joins ("departments with no employees") with LEFT JOIN ... IS NULL or NOT EXISTS, and explain why NOT IN with a nullable subquery is dangerous.`,
    `Recognize row multiplication in one-to-many joins, and aggregate correctly with count(DISTINCT ...), pre-aggregated subqueries or CTEs.`,
    `Model and query hierarchies and many-to-many relationships using a self-join and junction tables.`,
    `Return nested JSON (a department with its employees) from a single query using jsonb_agg and jsonb_build_object, and decide when this beats several queries.`,
    `Identify and fix the N+1 query problem in Node.js data access code, using a join or a single ANY($1) query and grouping the rows in memory.`,
    `Choose between joins, EXISTS and IN subqueries, and CTEs for readability and correctness.`,
  ],
  sections: [
    {
      id: 'join-basics',
      title: `Inner and outer joins: which rows survive`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Normalization (Day 18) splits facts across tables; joins put them back together when you read. A join pairs rows from two tables whenever the ON condition is true, normally equality between a foreign key and the primary key it references: FROM employees e JOIN departments d ON d.id = e.department_id. The aliases (e, d) shorten the query and are necessary to disambiguate columns with the same name. The difference between join types is entirely about unmatched rows. An INNER JOIN (the default meaning of JOIN) keeps only pairs that match, so an employee with no department, or a department with no employees, disappears from the result. A LEFT JOIN keeps every row of the left table and fills the right side's columns with NULL where nothing matched. RIGHT JOIN is the mirror image and is rarely used, since swapping the table order expresses the same thing; FULL JOIN keeps unmatched rows from both sides and is mainly useful for reconciliation reports.`,
        },
        {
          kind: 'paragraph',
          text: `The most common outer-join bug is moving a condition about the right table into WHERE. A LEFT JOIN produces NULLs in the right-hand columns for unmatched rows, and a WHERE condition such as e.status = 'active' evaluates to unknown for those NULLs and removes them, so the "left join" behaves as an inner join and departments without active employees vanish. A condition that describes which right-side rows may match belongs in ON, where it only affects matching; a condition that filters the final result belongs in WHERE. The rule of thumb is: for a LEFT JOIN, filter the right table in ON, and use WHERE only for conditions on the left table or an explicit IS NULL test for anti-joins.`,
        },
        {
          kind: 'code',
          example: {
            title: `INNER versus LEFT JOIN, the ON versus WHERE trap and an anti-join`,
            language: 'sql',
            code: `CREATE TABLE departments (id integer PRIMARY KEY, name text NOT NULL);
CREATE TABLE employees (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  department_id integer REFERENCES departments (id),
  status text NOT NULL
);
INSERT INTO departments VALUES (1, 'Engineering'), (2, 'People'), (3, 'Finance'), (4, 'Legal');
INSERT INTO employees VALUES
  (1, 'Ada Lovelace', 1, 'active'),
  (2, 'Grace Hopper', 1, 'active'),
  (3, 'Alan Turing', 1, 'terminated'),
  (4, 'Sam Okafor', 2, 'active'),
  (5, 'Priya Nair', 2, 'on_leave'),
  (6, 'Li Wei', 3, 'terminated'),
  (7, 'Omar Haddad', NULL, 'active');

SELECT d.name AS department, count(e.id) AS people
FROM departments d
JOIN employees e ON e.department_id = d.id
GROUP BY d.name ORDER BY d.name;

SELECT d.name AS department, count(e.id) AS people
FROM departments d
LEFT JOIN employees e ON e.department_id = d.id
GROUP BY d.name ORDER BY d.name;

SELECT d.name AS department, count(e.id) AS active_people
FROM departments d
LEFT JOIN employees e ON e.department_id = d.id
WHERE e.status = 'active'
GROUP BY d.name ORDER BY d.name;

SELECT d.name AS department, count(e.id) AS active_people
FROM departments d
LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active'
GROUP BY d.name ORDER BY d.name;

SELECT d.name AS empty_department
FROM departments d
LEFT JOIN employees e ON e.department_id = d.id
WHERE e.id IS NULL;`,
            expectedOutput: `INSERT 0 4
INSERT 0 7
 department  | people
-------------+--------
 Engineering |      3
 Finance     |      1
 People      |      2
(3 rows)

 department  | people
-------------+--------
 Engineering |      3
 Finance     |      1
 Legal       |      0
 People      |      2
(4 rows)

 department  | active_people
-------------+---------------
 Engineering |             2
 People      |             1
(2 rows)

 department  | active_people
-------------+---------------
 Engineering |             2
 Finance     |             0
 Legal       |             0
 People      |             1
(4 rows)

 empty_department
------------------
 Legal
(1 row)`,
          },
        },
        {
          kind: 'list',
          items: [
            `The inner join omits Legal because it has no employees, and omits Omar because he has no department; the left join keeps every department, and Legal shows 0.`,
            `count(e.id) counts non-NULL employee ids, so unmatched departments correctly show 0. count(*) would report 1 for Legal, because the NULL-extended row is still a row. Counting a column of the optional side is the standard fix.`,
            `Putting status = 'active' in WHERE removed Legal and Finance entirely (their NULL-extended or terminated rows failed the filter). Moving the same predicate into ON keeps all four departments and shows 0 where nobody qualifies.`,
            `The anti-join finds rows with no match by keeping the NULL-extended rows: after a LEFT JOIN, e.id IS NULL can only be true when no employee matched. NOT EXISTS expresses the same intent more directly and is preferred by many teams for readability.`,
          ],
        },
      ],
    },
    {
      id: 'multiplication-and-exists',
      title: `Row multiplication, aggregates, EXISTS and NOT IN`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Joining along a one-to-many relationship repeats the parent row once per child. That is correct and expected: an employee with three leave requests appears three times. The danger comes when you then aggregate something that belongs to the parent. Summing salary_cents after joining employees to leave_requests counts each salary once per request, inflating payroll for people who take more leave, and count(*) returns the number of requests, not employees. There are three reliable defences: aggregate the many-side first in a subquery or CTE and join the result (one row per parent, so no multiplication); use count(DISTINCT parent.id) for counts of parents (not valid for sums of parent amounts); or avoid the join entirely by asking an existence question.`,
        },
        {
          kind: 'list',
          items: [
            `EXISTS (SELECT 1 FROM leave_requests r WHERE r.employee_id = e.id AND r.status = 'approved') asks "is there at least one?" and cannot multiply rows. It can stop at the first match, so it is efficient, and it is the right tool for filters such as "employees who have at least one approved request".`,
            `NOT EXISTS is the safe anti-join. Avoid x NOT IN (SELECT y FROM ...) when y can be NULL: a single NULL in the subquery makes the whole predicate unknown and the query returns no rows at all. NOT EXISTS has no such trap.`,
            `IN (subquery) is fine for non-negated membership and is equivalent to EXISTS in most plans; the PostgreSQL planner usually rewrites both to semi-joins.`,
            `A CTE (WITH name AS (...)) names an intermediate result so the main query reads top to bottom. Since PostgreSQL 12, simple CTEs are inlined by the planner, so there is no automatic performance penalty; add MATERIALIZED only when you need to force a one-time evaluation.`,
            `Use USING (department_id) instead of ON a.department_id = b.department_id when both tables have a column of the same name; the joined column then appears once in the output.`,
            `A self-join treats a table as two roles by aliasing it twice: employees e JOIN employees m ON m.id = e.manager_id lists each employee next to their manager. Use LEFT JOIN so employees without a manager (the top of the hierarchy) are kept.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Inflated totals from a join, the pre-aggregated fix, a self-join and EXISTS`,
            language: 'sql',
            code: `CREATE TABLE employees (
  id integer PRIMARY KEY,
  full_name text NOT NULL,
  manager_id integer REFERENCES employees (id),
  salary_cents integer NOT NULL
);
CREATE TABLE leave_requests (
  id integer PRIMARY KEY,
  employee_id integer NOT NULL REFERENCES employees (id),
  days integer NOT NULL,
  status text NOT NULL
);
INSERT INTO employees VALUES
  (1, 'Ada Lovelace', 2, 9000000),
  (2, 'Grace Hopper', NULL, 10000000),
  (3, 'Alan Turing', 2, 8000000);
INSERT INTO leave_requests VALUES
  (1, 1, 4, 'approved'), (2, 1, 2, 'approved'), (3, 1, 10, 'rejected'), (4, 3, 3, 'pending');

SELECT sum(e.salary_cents) AS payroll_cents, count(*) AS counted_rows
FROM employees e JOIN leave_requests r ON r.employee_id = e.id;

SELECT sum(salary_cents) AS payroll_cents, count(*) AS employees FROM employees;

WITH approved AS (
  SELECT employee_id, count(*) AS approved_requests, sum(days) AS approved_days
  FROM leave_requests WHERE status = 'approved' GROUP BY employee_id
)
SELECT e.full_name, coalesce(a.approved_requests, 0) AS approved_requests, coalesce(a.approved_days, 0) AS approved_days
FROM employees e LEFT JOIN approved a ON a.employee_id = e.id
ORDER BY e.id;

SELECT e.full_name AS employee, m.full_name AS manager
FROM employees e LEFT JOIN employees m ON m.id = e.manager_id
ORDER BY e.id;

SELECT full_name FROM employees e
WHERE EXISTS (SELECT 1 FROM leave_requests r WHERE r.employee_id = e.id AND r.status = 'approved');

SELECT full_name FROM employees
WHERE id NOT IN (SELECT employee_id FROM leave_requests WHERE status = 'approved')
ORDER BY id;`,
            expectedOutput: `INSERT 0 3
INSERT 0 4
 payroll_cents | counted_rows
---------------+--------------
      35000000 |            4
(1 row)

 payroll_cents | employees
---------------+-----------
      27000000 |         3
(1 row)

  full_name   | approved_requests | approved_days
--------------+-------------------+---------------
 Ada Lovelace |                 2 |             6
 Grace Hopper |                 0 |             0
 Alan Turing  |                 0 |             0
(3 rows)

   employee   |   manager
--------------+--------------
 Ada Lovelace | Grace Hopper
 Grace Hopper |
 Alan Turing  | Grace Hopper
(3 rows)

  full_name
--------------
 Ada Lovelace
(1 row)

  full_name
--------------
 Grace Hopper
 Alan Turing
(2 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `The naive join reports a payroll of 35,000,000 cents from four counted rows, while the real payroll is 27,000,000 for three employees: Ada's salary of 9,000,000 was added once for each of her three requests, and Grace (no requests, and therefore no match) was dropped by the inner join.`,
            `The CTE aggregates requests to one row per employee before joining, so the parent rows are never multiplied and a LEFT JOIN keeps employees with no approved requests (coalesce supplies the zeros).`,
            `The self-join shows Grace with a NULL manager because the LEFT JOIN kept her; an inner join would have hidden the root of the hierarchy.`,
            `EXISTS returns Ada once even though she has two approved requests, because it only asks whether a match exists.`,
          ],
        },
      ],
    },
    {
      id: 'nested-results',
      title: `Nested results: one query, JSON aggregation and the N+1 problem`,
      blocks: [
        {
          kind: 'paragraph',
          text: `APIs often return nested shapes: a department with its employees, an employee with their leave requests. The tempting implementation in application code is a loop: fetch the departments, then for each department run another query for its employees. With 50 departments that is 51 round trips, the classic N+1 problem. Each query is cheap, so it passes in development with three rows, but latency adds up (every call pays a network round trip and a pooled connection), and the number of queries grows with the data. There are two good alternatives. The first is two queries regardless of N: fetch the parents, fetch all children with WHERE department_id = ANY($1) using the array of parent ids, then group the child rows by parent id in memory. The second is to let PostgreSQL build the nesting: jsonb_agg and jsonb_build_object assemble a JSON array of objects per group, returning each parent with its children in one row.`,
        },
        {
          kind: 'code',
          example: {
            title: `Building nested JSON in SQL with jsonb_agg`,
            language: 'sql',
            code: `CREATE TABLE departments (id integer PRIMARY KEY, name text NOT NULL);
CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL, department_id integer REFERENCES departments (id));
INSERT INTO departments VALUES (1, 'Engineering'), (2, 'People'), (4, 'Legal');
INSERT INTO employees VALUES (1, 'Ada Lovelace', 1), (2, 'Grace Hopper', 1), (4, 'Sam Okafor', 2);

SELECT d.id, d.name,
       coalesce(
         jsonb_agg(jsonb_build_object('id', e.id, 'name', e.full_name) ORDER BY e.id) FILTER (WHERE e.id IS NOT NULL),
         '[]'::jsonb
       ) AS employees
FROM departments d
LEFT JOIN employees e ON e.department_id = d.id
GROUP BY d.id, d.name
ORDER BY d.id;`,
            expectedOutput: `INSERT 0 3
INSERT 0 3
 id |    name     |                               employees
----+-------------+------------------------------------------------------------------------
  1 | Engineering | [{"id": 1, "name": "Ada Lovelace"}, {"id": 2, "name": "Grace Hopper"}]
  2 | People      | [{"id": 4, "name": "Sam Okafor"}]
  4 | Legal       | []
(3 rows)`,
          },
        },
        {
          kind: 'list',
          items: [
            `The FILTER (WHERE e.id IS NOT NULL) clause prevents the NULL-extended row of Legal from becoming [{"id": null, "name": null}], and coalesce turns the resulting NULL into an empty array, the shape clients expect.`,
            `Grouping by d.id (the primary key) also allows d.name in the select list, because it is functionally dependent on the key.`,
            `JSON aggregation is excellent for small, bounded children (an employee's few skills). For large child sets, return a separate paginated endpoint (Day 25) instead of embedding thousands of rows.`,
            `With node-postgres, json and jsonb columns are parsed into JavaScript objects automatically, so row.employees is already an array of objects.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Counting queries: N+1 versus one batched query (nplus1.ts)`,
            language: 'typescript',
            code: `interface Department { id: number; name: string }
interface Employee { id: number; departmentId: number; name: string }

const departmentTable: Department[] = [
  { id: 1, name: 'Engineering' },
  { id: 2, name: 'People' },
  { id: 3, name: 'Finance' },
];
const employeeTable: Employee[] = [
  { id: 1, departmentId: 1, name: 'Ada Lovelace' },
  { id: 2, departmentId: 1, name: 'Grace Hopper' },
  { id: 3, departmentId: 2, name: 'Sam Okafor' },
];

// A fake repository that counts how many "queries" (round trips) are issued.
let queries = 0;
const repo = {
  async listDepartments(): Promise<Department[]> {
    queries += 1;
    return departmentTable;
  },
  async listEmployeesOfDepartment(departmentId: number): Promise<Employee[]> {
    queries += 1;
    return employeeTable.filter((employee) => employee.departmentId === departmentId);
  },
  // SELECT ... FROM employees WHERE department_id = ANY($1)
  async listEmployeesOfDepartments(departmentIds: number[]): Promise<Employee[]> {
    queries += 1;
    return employeeTable.filter((employee) => departmentIds.includes(employee.departmentId));
  },
};

async function nPlusOne() {
  const departments = await repo.listDepartments();
  const result = [];
  for (const department of departments) {
    result.push({ ...department, employees: await repo.listEmployeesOfDepartment(department.id) });
  }
  return result;
}

async function batched() {
  const departments = await repo.listDepartments();
  const employees = await repo.listEmployeesOfDepartments(departments.map((department) => department.id));
  const byDepartment = new Map<number, Employee[]>();
  for (const employee of employees) {
    const list = byDepartment.get(employee.departmentId) ?? [];
    list.push(employee);
    byDepartment.set(employee.departmentId, list);
  }
  return departments.map((department) => ({ ...department, employees: byDepartment.get(department.id) ?? [] }));
}

queries = 0;
const slow = await nPlusOne();
console.log('N+1: ' + queries + ' queries');

queries = 0;
const fast = await batched();
console.log('batched: ' + queries + ' queries');
console.log('same result: ' + (JSON.stringify(slow) === JSON.stringify(fast)));
console.log(fast.map((department) => department.name + '=' + department.employees.length).join(', '));`,
            expectedOutput: `N+1: 4 queries
batched: 2 queries
same result: true
Engineering=2, People=1, Finance=0`,
          },
        },
        {
          kind: 'list',
          items: [
            `With three departments the N+1 version issues four queries; with 500 departments it issues 501. The batched version stays at two, independent of N.`,
            `Departments with no employees still appear, with an empty array, because the grouping step defaults to [] rather than dropping them.`,
            `ORMs hide N+1 behind lazy-loaded properties (for example accessing department.employees in a loop). Whatever tool you use, log or count queries per request in tests and treat an unexpected growth as a bug.`,
            `Both fixes keep the number of round trips constant. Which one you choose depends on the size of the child sets, whether the API needs a single nested shape, and how you want to paginate.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-21-ex1',
      prompt: `Find the departments that currently have no employees at all, using both a LEFT JOIN anti-join and NOT EXISTS, and confirm they return the same result.`,
      solution: {
        explanation: `Both forms express "no matching employee row". In the LEFT JOIN version, unmatched departments get a NULL-extended row, and WHERE e.id IS NULL (testing a column that can never be NULL for a real employee, such as the primary key) keeps exactly those. NOT EXISTS asks the question directly and stops at the first match per department, and many people find it easier to read and to extend with extra conditions (for example only active employees). Avoid NOT IN here unless the subquery column is NOT NULL: employees.department_id is nullable, so a single employee without a department would make NOT IN return no rows at all. The planner turns both anti-join forms into the same Anti Join plan node, so choose by clarity.`,
        example: {
          title: `Two equivalent anti-joins`,
          language: 'sql',
          code: `CREATE TABLE departments (id integer PRIMARY KEY, name text NOT NULL);
CREATE TABLE employees (id integer PRIMARY KEY, department_id integer REFERENCES departments (id));
INSERT INTO departments VALUES (1, 'Engineering'), (2, 'People'), (3, 'Finance'), (4, 'Legal');
INSERT INTO employees VALUES (1, 1), (2, 1), (3, 2), (4, NULL);

SELECT d.name FROM departments d
LEFT JOIN employees e ON e.department_id = d.id
WHERE e.id IS NULL
ORDER BY d.name;

SELECT d.name FROM departments d
WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE e.department_id = d.id)
ORDER BY d.name;`,
          expectedOutput: `INSERT 0 4
INSERT 0 4
  name
---------
 Finance
 Legal
(2 rows)

  name
---------
 Finance
 Legal
(2 rows)`,
        },
      },
    },
    {
      id: 'day-21-ex2',
      prompt: `List every department with the number of active employees, including departments where the number is zero. Then show what goes wrong if the status test is moved from the join condition into WHERE.`,
      solution: {
        explanation: `The predicate about the optional (right) table must be part of the join condition so that it only decides which employees match; the LEFT JOIN then still emits one NULL-extended row for a department with no matching active employee, and count(e.id) turns that into 0. If the same predicate is placed in WHERE, it is evaluated after the join on the NULL-extended rows too, where e.status is NULL, so the row is discarded and departments with no active employees disappear, which defeats the reason for using a LEFT JOIN. An alternative that avoids the trap altogether is count(e.id) FILTER (WHERE e.status = 'active') with a plain LEFT JOIN, which keeps the join condition simple and lets you compute several conditional counts in the same pass.`,
        example: {
          title: `Right-table condition in ON, versus in WHERE`,
          language: 'sql',
          code: `CREATE TABLE departments (id integer PRIMARY KEY, name text NOT NULL);
CREATE TABLE employees (id integer PRIMARY KEY, department_id integer REFERENCES departments (id), status text NOT NULL);
INSERT INTO departments VALUES (1, 'Engineering'), (2, 'People'), (3, 'Finance');
INSERT INTO employees VALUES (1, 1, 'active'), (2, 1, 'active'), (3, 2, 'on_leave'), (4, 3, 'terminated'), (5, 3, 'active');

SELECT d.name, count(e.id) AS active_people
FROM departments d LEFT JOIN employees e ON e.department_id = d.id AND e.status = 'active'
GROUP BY d.name ORDER BY d.name;

SELECT d.name, count(e.id) AS active_people
FROM departments d LEFT JOIN employees e ON e.department_id = d.id
WHERE e.status = 'active'
GROUP BY d.name ORDER BY d.name;

SELECT d.name, count(e.id) FILTER (WHERE e.status = 'active') AS active_people
FROM departments d LEFT JOIN employees e ON e.department_id = d.id
GROUP BY d.name ORDER BY d.name;`,
          expectedOutput: `INSERT 0 3
INSERT 0 5
    name     | active_people
-------------+---------------
 Engineering |             2
 Finance     |             1
 People      |             0
(3 rows)

    name     | active_people
-------------+---------------
 Engineering |             2
 Finance     |             1
(2 rows)

    name     | active_people
-------------+---------------
 Engineering |             2
 Finance     |             1
 People      |             0
(3 rows)`,
        },
      },
    },
    {
      id: 'day-21-ex3',
      prompt: `Show the NOT IN trap: find employees who do not appear as a manager of anyone, first with NOT IN (SELECT manager_id FROM employees) and then with NOT EXISTS. Explain the different results.`,
      solution: {
        explanation: `manager_id is NULL for people at the top of the hierarchy, so the subquery SELECT manager_id FROM employees returns a NULL among its values. For any id, "id NOT IN (2, NULL)" expands to id <> 2 AND id <> NULL, and the second comparison is unknown, so the whole predicate is never true: NOT IN returns zero rows, although some employees are obviously not managers. NOT EXISTS compares row by row and NULL never matches e.id = m.manager_id, so the NULL has no effect, and it returns the true leaf employees. This is one of the best-known SQL traps: the query is syntactically correct, passes tests when the data happens to contain no NULLs, and then breaks in production when the first NULL arrives. Either use NOT EXISTS or add WHERE manager_id IS NOT NULL inside the subquery.`,
        example: {
          title: `NOT IN returns nothing when the list contains NULL`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL, manager_id integer REFERENCES employees (id));
INSERT INTO employees VALUES (1, 'Grace Hopper', NULL), (2, 'Ada Lovelace', 1), (3, 'Alan Turing', 1), (4, 'Sam Okafor', 2);

SELECT full_name FROM employees WHERE id NOT IN (SELECT manager_id FROM employees) ORDER BY id;

SELECT full_name FROM employees e
WHERE NOT EXISTS (SELECT 1 FROM employees r WHERE r.manager_id = e.id)
ORDER BY e.id;`,
          expectedOutput: `INSERT 0 4
 full_name
-----------
(0 rows)

  full_name
-------------
 Alan Turing
 Sam Okafor
(2 rows)`,
        },
      },
    },
    {
      id: 'day-21-ex4',
      prompt: `Given employees and a junction table assignments(employee_id, project_id), list each project with its team size and the names of its members in alphabetical order on one line. Projects with no members should still appear.`,
      solution: {
        explanation: `A many-to-many query joins through the junction table: projects LEFT JOIN assignments LEFT JOIN employees, so projects without members survive both joins. Group by the project's primary key, count members with count(e.id) (not count(*), which would count the NULL-extended row), and use string_agg(e.full_name, ', ' ORDER BY e.full_name) to collect the names deterministically; string_agg skips NULL values, so an empty project yields NULL, which coalesce turns into an empty string or a placeholder. The same pattern with jsonb_agg returns an array for an API response. Because the junction table's primary key is (employee_id, project_id), an employee can appear at most once per project, so the join cannot duplicate members.`,
        example: {
          title: `Join through a junction table with string_agg`,
          language: 'sql',
          code: `CREATE TABLE employees (id integer PRIMARY KEY, full_name text NOT NULL);
CREATE TABLE projects (id integer PRIMARY KEY, name text NOT NULL);
CREATE TABLE assignments (
  employee_id integer NOT NULL REFERENCES employees (id),
  project_id integer NOT NULL REFERENCES projects (id),
  PRIMARY KEY (employee_id, project_id)
);
INSERT INTO employees VALUES (1, 'Ada Lovelace'), (2, 'Grace Hopper'), (3, 'Sam Okafor');
INSERT INTO projects VALUES (1, 'Payroll'), (2, 'Onboarding'), (3, 'Audit');
INSERT INTO assignments VALUES (1, 1), (2, 1), (3, 1), (1, 2);

SELECT p.name AS project,
       count(e.id) AS team_size,
       coalesce(string_agg(e.full_name, ', ' ORDER BY e.full_name), '(nobody)') AS members
FROM projects p
LEFT JOIN assignments a ON a.project_id = p.id
LEFT JOIN employees e ON e.id = a.employee_id
GROUP BY p.id, p.name
ORDER BY p.id;`,
          expectedOutput: `INSERT 0 3
INSERT 0 3
INSERT 0 4
  project   | team_size |                members
------------+-----------+----------------------------------------
 Payroll    |         3 | Ada Lovelace, Grace Hopper, Sam Okafor
 Onboarding |         1 | Ada Lovelace
 Audit      |         0 | (nobody)
(3 rows)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Filtering the optional side of a LEFT JOIN in WHERE, which discards the NULL-extended rows and turns the query into an inner join.`,
      correction: `Put predicates about the right table in the ON clause (or use FILTER on the aggregate). Keep WHERE for the left table and for IS NULL anti-join tests.`,
    },
    {
      mistake: `Summing or counting parent columns after a one-to-many join, producing inflated totals.`,
      correction: `Aggregate the many side first (subquery or CTE), use count(DISTINCT parent.id) for counts, or use EXISTS when only existence matters.`,
    },
    {
      mistake: `Using NOT IN with a subquery that can return NULL.`,
      correction: `Use NOT EXISTS, or filter NULLs out of the subquery. Prefer NOT NULL constraints on columns used for membership tests.`,
    },
    {
      mistake: `Loading nested data with one query per parent row (N+1) inside a loop or an ORM lazy property.`,
      correction: `Fetch children for all parents in one query with WHERE parent_id = ANY($1) and group in memory, or aggregate JSON in SQL. Count queries per request in tests.`,
    },
    {
      mistake: `Using count(*) after a LEFT JOIN to count related rows, so empty parents report 1.`,
      correction: `Count a non-NULL column of the optional table, such as count(e.id), or use count(*) FILTER (WHERE e.id IS NOT NULL).`,
    },
    {
      mistake: `Adding DISTINCT to hide duplicate rows without understanding why the join multiplied them.`,
      correction: `Find the one-to-many relationship that caused the duplication and fix the query structure (aggregate, EXISTS or a different join path). DISTINCT may hide wrong totals.`,
    },
    {
      mistake: `Joining on non-key columns or forgetting the join condition, which produces a Cartesian product (every row paired with every row).`,
      correction: `Join on the foreign key to primary key columns, review the row counts when a query unexpectedly returns far too many rows, and index the join columns (Day 24).`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-21-q1',
      topic: 'sql-and-data',
      question: `Explain the difference between INNER JOIN and LEFT JOIN, and give a case where putting a condition in WHERE instead of ON changes the result.`,
      answer: `An INNER JOIN returns only the pairs of rows that satisfy the join condition. A LEFT JOIN returns every row of the left table, pairing it with matching right rows, and fills the right table's columns with NULL when no row matches. The placement of a condition matters for outer joins. If I write departments d LEFT JOIN employees e ON e.department_id = d.id WHERE e.status = 'active', the WHERE clause runs after the join, and for departments with no employees e.status is NULL, so those rows are removed; the query behaves like an inner join. If the condition is in the ON clause (ON e.department_id = d.id AND e.status = 'active') it only controls which employees match, so every department is still returned, with a count of zero when no active employee exists. For inner joins the placement is equivalent, which is why the bug appears only when someone converts an inner join to an outer one.`,
    },
    {
      id: 'day-21-q2',
      topic: 'sql-and-data',
      question: `What is the N+1 query problem, how do you detect it and how do you fix it in a Node.js API?`,
      answer: `N+1 happens when code fetches a list with one query and then runs one extra query for each item to load related data, so a request does 1 + N round trips. It appears naturally in loops with await inside, or with ORM lazy loading. It stays hidden in development because N is small, then dominates latency and connection usage in production. I detect it by logging or counting queries per request (a test can assert an upper bound on the count, and a slow-query log or APM trace shows repeated identical statements with different parameters). The fixes are to load the related rows in one query with WHERE parent_id = ANY($1) using the ids of the already fetched parents and group in memory with a Map, to JOIN and reshape the rows, or to let PostgreSQL aggregate nested JSON with jsonb_agg. ORMs offer eager loading options that do the same. The trade-off to consider is the size of the child sets: embedding unbounded children is a bad idea, and a separate paginated endpoint is better.`,
    },
    {
      id: 'day-21-q3',
      topic: 'sql-and-data',
      question: `Why can NOT IN return no rows, and what do you use instead?`,
      answer: `NOT IN compares a value against every element of the list using inequality, and combines the comparisons with AND. If any element of the list is NULL, the comparison with it is unknown, and an AND with unknown can never be true, so the predicate is never true for any row: the query returns an empty result even when there are obviously non-matching rows. Subqueries on nullable columns, such as manager_id or a nullable foreign key, hit this when the first NULL appears in the data. I use NOT EXISTS (SELECT 1 FROM t WHERE t.col = outer.col), which ignores NULLs correctly, or I add WHERE col IS NOT NULL to the subquery, or I make the column NOT NULL if that matches the domain. The planner implements NOT EXISTS as an anti-join, so it is both safe and efficient.`,
    },
    {
      id: 'day-21-q4',
      topic: 'sql-and-data',
      question: `A report that joins employees to leave_requests shows inflated salary totals. What is wrong and how do you fix it?`,
      answer: `The join follows a one-to-many relationship, so each employee row is repeated once per leave request, and summing employees.salary_cents counts each salary multiple times (and employees without requests vanish if the join is inner). The aggregate belongs to the parent grain, but the query is at the child grain. The fix is to restore the right grain: aggregate leave_requests to one row per employee in a subquery or CTE (GROUP BY employee_id) and LEFT JOIN that result to employees, or compute the salary total from employees alone and answer the leave questions with EXISTS or a separate aggregate. count(DISTINCT e.id) fixes counts but not sums, because DISTINCT inside sum would collapse equal salaries from different people. In general I check row counts before and after a join to confirm the join did not change the grain unintentionally.`,
    },
    {
      id: 'day-21-q5',
      topic: 'production',
      question: `When would you return nested data using JSON aggregation in SQL instead of several queries in the application?`,
      answer: `JSON aggregation (jsonb_agg with jsonb_build_object) is attractive when the nested set is small and bounded, the client needs the combined shape in one response, and I want a single round trip with consistent data read at one point in time. It moves the grouping work to the database, which is efficient for modest sizes and avoids N+1 queries. I prefer separate queries plus in-memory grouping when the children are large or paginated, when I want to reuse repository methods, or when the result needs transformation in application code, and I make sure the number of queries is independent of the number of parents (ANY($1)). Pitfalls: LEFT JOIN with aggregation produces [null] objects for empty groups unless I use FILTER or coalesce, embedding unbounded children can produce very large rows, and a query that builds JSON makes the SQL harder to test and optimize, so I keep it for read paths that have a clear response contract.`,
    },
  ],
} satisfies LessonContent;
