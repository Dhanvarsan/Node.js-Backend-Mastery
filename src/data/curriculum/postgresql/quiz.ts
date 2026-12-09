import type { Quiz } from '../../../types';

/** Module 3 quiz. Increment `version` whenever questions or correct answers change. */
export const quiz = {
  id: 'quiz-postgresql',
  moduleId: 'postgresql',
  title: 'PostgreSQL Quiz',
  version: 2,
  questions: [
    {
      id: 'pg-q1',
      prompt: 'Where should a foreign key live for a one-to-many relationship between departments (one) and employees (many)?',
      choices: [
        { id: 'a', text: 'On the departments table as employee_id.' },
        { id: 'b', text: 'On the employees table as department_id.' },
        { id: 'c', text: 'Only in a junction table; neither parent nor child holds the key.' },
        { id: 'd', text: 'In application memory only; databases do not enforce relationships.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'The "many" side stores the pointer to the "one" side. Each employee references one department; a department does not store a single employee_id.',
    },
    {
      id: 'pg-q2',
      prompt: 'Why is float/double a poor type for money amounts in PostgreSQL?',
      choices: [
        { id: 'a', text: 'It cannot store values larger than 100.' },
        { id: 'b', text: 'Binary floating point cannot represent many decimal fractions exactly, so sums drift.' },
        { id: 'c', text: 'PostgreSQL rejects INSERT of float columns.' },
        { id: 'd', text: 'Node cannot read float columns through any driver.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Use numeric or integer minor units (cents). 0.1 + 0.2 is not exactly 0.3 in IEEE floating point, and totals accumulate error.',
    },
    {
      id: 'pg-q3',
      prompt: 'A UNIQUE constraint on email and a PRIMARY KEY on id both reject duplicates. What else does PRIMARY KEY imply that UNIQUE alone does not?',
      choices: [
        { id: 'a', text: 'The column(s) are NOT NULL and identify the row as the table’s main key.' },
        { id: 'b', text: 'The column is automatically encrypted at rest.' },
        { id: 'c', text: 'Updates to that column are forbidden forever.' },
        { id: 'd', text: 'Foreign keys may only reference UNIQUE, never PRIMARY KEY.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'PRIMARY KEY implies UNIQUE + NOT NULL and designates the preferred identity for foreign keys and ORM mapping. UNIQUE alone still allows NULL (unless also NOT NULL).',
    },
    {
      id: 'pg-q4',
      prompt: 'In SQL, when should a condition go in HAVING rather than WHERE?',
      choices: [
        { id: 'a', text: 'When filtering individual rows before aggregation.' },
        { id: 'b', text: 'When filtering groups after GROUP BY using aggregate results.' },
        { id: 'c', text: 'Whenever you use ORDER BY.' },
        { id: 'd', text: 'Only inside subqueries; top-level queries forbid HAVING.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'WHERE filters rows before grouping. HAVING filters groups after aggregates are computed (for example, COUNT(*) >= 2).',
    },
    {
      id: 'pg-q5',
      prompt:
        'You write: FROM departments d LEFT JOIN employees e ON e.department_id = d.id WHERE e.status = \'active\'. Departments with no active employees disappear. Why, and how do you keep every department?',
      choices: [
        {
          id: 'a',
          text: 'WHERE filters NULL-extended right rows away (unknown status), acting like an inner join; put e.status = \'active\' in the ON clause instead.',
        },
        {
          id: 'b',
          text: 'LEFT JOIN always drops unmatched left rows; switch to INNER JOIN to keep departments.',
        },
        {
          id: 'c',
          text: 'PostgreSQL forbids filtering joined tables; remove the status predicate entirely.',
        },
        {
          id: 'd',
          text: 'Use FULL JOIN so WHERE cannot remove rows.',
        },
      ],
      correctChoiceId: 'a',
      explanation:
        'On a LEFT JOIN, unmatched departments get NULL employee columns. WHERE e.status = \'active\' is unknown for those NULLs, so the rows vanish. Filtering the right table in ON keeps all left rows and only matches active employees.',
    },
    {
      id: 'pg-q6',
      prompt: 'Why must you use parameterized queries ($1, $2) instead of string concatenation when building SQL in Node?',
      choices: [
        { id: 'a', text: 'Parameters are faster because PostgreSQL never plans parameterized statements.' },
        { id: 'b', text: 'They keep user input out of the SQL grammar, preventing SQL injection.' },
        { id: 'c', text: 'node-postgres rejects any query that contains a string literal.' },
        { id: 'd', text: 'They are required only for SELECT, not for INSERT or UPDATE.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Bound parameters separate code from data. Concatenating untrusted input into SQL lets attackers change the statement structure.',
    },
    {
      id: 'pg-q7',
      prompt: 'What is the main reason to use a connection pool instead of opening a new Client per request?',
      choices: [
        { id: 'a', text: 'PostgreSQL allows only one TCP connection per database forever.' },
        { id: 'b', text: 'Creating and authenticating connections is expensive; a pool reuses them under a concurrency limit.' },
        { id: 'c', text: 'Pools automatically rewrite slow queries.' },
        { id: 'd', text: 'A pool removes the need for transactions.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Handshake and auth cost add latency. Pools reuse warm connections and cap how many the app opens at once.',
    },
    {
      id: 'pg-q8',
      prompt: 'Inside a transaction, you UPDATE a leave balance then the process crashes before COMMIT. What happens to that UPDATE?',
      choices: [
        { id: 'a', text: 'It is durable because the statement already ran.' },
        { id: 'b', text: 'It is rolled back; uncommitted work is not visible to others and does not persist.' },
        { id: 'c', text: 'PostgreSQL auto-commits every statement, so it remains.' },
        { id: 'd', text: 'Other sessions already saw it via dirty reads under the default isolation level.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Uncommitted changes are discarded on disconnect/rollback. Default READ COMMITTED does not expose dirty reads from other transactions.',
    },
    {
      id: 'pg-q9',
      prompt: 'EXPLAIN (ANALYZE, BUFFERS) shows a sequential scan on a large employees table filtered by department_id. What is the most direct next step?',
      choices: [
        { id: 'a', text: 'Add an index on department_id (or a composite that matches the filter/sort) and re-check the plan.' },
        { id: 'b', text: 'Always wrap the query in a subquery; planners never scan base tables then.' },
        { id: 'c', text: 'Switch the column type to text so indexes are unnecessary.' },
        { id: 'd', text: 'Disable ANALYZE forever so plans stay cached.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'Selective filters on large tables usually benefit from a B-tree index on the filtered column(s). Re-run EXPLAIN ANALYZE to confirm an index scan or bitmap plan.',
    },
    {
      id: 'pg-q10',
      prompt: 'Why is OFFSET-based pagination unreliable for a changing employee directory?',
      choices: [
        { id: 'a', text: 'OFFSET is illegal in PostgreSQL.' },
        { id: 'b', text: 'Inserts/deletes shift rows, so page 2 can skip or duplicate rows between requests; deep OFFSET also gets slower.' },
        { id: 'c', text: 'OFFSET always returns rows in random order.' },
        { id: 'd', text: 'Clients cannot send OFFSET as a query parameter.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Keyset (seek) pagination using a stable ORDER BY and a WHERE on the last seen key avoids both drift and deep-scan cost.',
    },
    {
      id: 'pg-q11',
      prompt: 'node-postgres returns PostgreSQL bigint values as strings in JavaScript. Why?',
      choices: [
        { id: 'a', text: 'Because bigint is deprecated in PostgreSQL.' },
        { id: 'b', text: 'A JS number cannot safely represent every 64-bit integer; strings preserve exact values.' },
        { id: 'c', text: 'The driver always stringifies every column type.' },
        { id: 'd', text: 'Strings are required by the SQL standard wire protocol.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'JavaScript Number is IEEE-754 float with a 53-bit integer mantissa. bigint can exceed that, so the default safe mapping is string (or a BigInt parser you configure).',
    },
    {
      id: 'pg-q12',
      prompt: 'You need to prevent two concurrent approvals from spending the same remaining leave days. Which approach is appropriate?',
      choices: [
        { id: 'a', text: 'Read the balance in one query, then UPDATE later in a second request without locking.' },
        { id: 'b', text: 'Perform the check and UPDATE in one transaction with proper locking or a single conditional UPDATE, then COMMIT.' },
        { id: 'c', text: 'Disable transactions so each statement is faster.' },
        { id: 'd', text: 'Store balances only in Redis and never in PostgreSQL.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Check-then-act across requests races. Use a transaction (row lock, SERIALIZABLE, or UPDATE … WHERE balance >= :days RETURNING) so the invariant holds under concurrency.',
    },
  ],
} satisfies Quiz;
