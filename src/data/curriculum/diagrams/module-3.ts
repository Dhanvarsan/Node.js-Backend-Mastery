import type { LessonDiagram } from '../../../types';
import { compare, flow, graph, layers, sequence } from './helpers';

export const module3Diagrams: Record<string, Record<string, LessonDiagram>> = {
  'day-18': {
    'tables-rows-types': layers(
      'How relational data is organized',
      'A table has typed columns. Each row is one fact that must match those types.',
      [
        ['Table', 'employees'],
        ['Columns', 'id, full_name, hired_on, department_id'],
        ['Row', 'One employee'],
        ['Types', 'integer, text, date, timestamptz'],
        ['NULL', 'Unknown or not applicable, not zero'],
      ],
    ),
    'primary-keys': compare(
      'Surrogate key vs natural key',
      'A primary key must stay unique, stable, and never reused.',
      'Surrogate',
      ['Generated id or UUID', 'Does not change when a name changes', 'Common default for entities'],
      'Natural',
      ['Email or employee number', 'Meaningful to people', 'Risky if the value can change or be reused'],
    ),
    relationships: graph(
      'One-to-many and many-to-many',
      'The many side stores the foreign key. Many-to-many uses a junction table.',
      [
        ['dept', 'departments', 'One department'],
        ['emp', 'employees', 'Many employees'],
        ['proj', 'projects', 'Many projects'],
        ['link', 'employee_projects', 'Junction rows'],
      ],
      [
        ['emp', 'dept', 'department_id points to one department'],
        ['link', 'emp', 'employee_id'],
        ['link', 'proj', 'project_id'],
      ],
    ),
    normalization: compare(
      'Repeated facts vs one place',
      'Normalization stores a fact once so updates cannot leave copies behind.',
      'Denormalized risk',
      ['Department name copied on every employee', 'Rename misses some rows', 'Insert and delete anomalies'],
      'Normalized',
      ['Department lives in departments', 'Employee stores department_id', 'One update changes the name'],
    ),
    'rows-to-objects': flow(
      'From a SQL row to a TypeScript object',
      'Map column names and driver types at the repository boundary.',
      [
        ['SQL row', 'full_name, hired_on'],
        ['Driver values', 'bigint may be a string'],
        ['Mapper', 'snake_case to camelCase'],
        ['Domain object', 'fullName, hiredOn'],
        ['API DTO', 'Public JSON fields'],
      ],
    ),
  },
  'day-19': {
    'why-constraints': graph(
      'Rules the database enforces',
      'Constraints protect every writer, including scripts and admin tools.',
      [
        ['nn', 'NOT NULL', 'Value is required'],
        ['uq', 'UNIQUE', 'No duplicates'],
        ['ck', 'CHECK', 'Value must satisfy a rule'],
        ['fk', 'FOREIGN KEY', 'Referenced row must exist'],
        ['pk', 'PRIMARY KEY', 'Identity of the row'],
      ],
      [
        ['pk', 'uq', 'primary key is unique and not null'],
        ['fk', 'pk', 'usually references a primary key'],
        ['ck', 'nn', 'checks apply to stored values'],
      ],
    ),
    'referential-actions': flow(
      'When a parent row is deleted',
      'Choose the foreign-key action that matches the business rule.',
      [
        ['Delete department', 'Parent row'],
        ['RESTRICT / NO ACTION', 'Refuse if employees still point here'],
        ['CASCADE', 'Delete dependent rows too'],
        ['SET NULL', 'Keep children, clear the reference'],
        ['Pick deliberately', 'Cascade can delete more than you expect'],
      ],
    ),
    migrations: flow(
      'A migration is a versioned schema change',
      'Apply migrations in order. Do not edit a migration that already ran in a shared environment.',
      [
        ['Write migration', 'SQL or migration file'],
        ['Record version', 'Pending until applied'],
        ['Apply in order', 'Same sequence everywhere'],
        ['Mark applied', 'Do not run twice'],
        ['Next change', 'A new migration, not an edit'],
      ],
    ),
    'migration-runner-and-errors': sequence(
      'Constraint errors become HTTP errors',
      'A unique violation is a conflict, not a 500.',
      ['Client', 'API', 'PostgreSQL'],
      [
        ['Client', 'API', 'POST duplicate email'],
        ['API', 'PostgreSQL', 'INSERT'],
        ['PostgreSQL', 'API', 'unique_violation'],
        ['API', 'Client', '409 conflict JSON'],
      ],
    ),
  },
  'day-20': {
    'select-where-order': flow(
      'How a read query is evaluated',
      'Filter first, then sort. Without ORDER BY, row order is not guaranteed.',
      [
        ['FROM', 'Choose the table'],
        ['WHERE', 'Keep matching rows'],
        ['SELECT', 'Choose columns'],
        ['ORDER BY', 'Stable order'],
        ['LIMIT', 'Optional cap'],
      ],
    ),
    aggregates: flow(
      'Grouping rows into summaries',
      'WHERE filters rows before grouping. HAVING filters groups after aggregation.',
      [
        ['Rows', 'employees'],
        ['WHERE', 'Only active rows'],
        ['GROUP BY', 'One group per department'],
        ['Aggregates', 'COUNT, SUM, AVG'],
        ['HAVING', 'Keep groups that match'],
      ],
    ),
    'shaping-results': graph(
      'Expressions that reshape output',
      'These compute values in the query instead of in application loops.',
      [
        ['case', 'CASE', 'Conditional value'],
        ['coal', 'COALESCE', 'First non-null value'],
        ['trunc', 'date_trunc', 'Bucket timestamps'],
        ['group', 'GROUP BY rule', 'Selected columns must be grouped or aggregated'],
      ],
      [
        ['case', 'group', 'can appear in grouped queries'],
        ['coal', 'case', 'often combined'],
        ['trunc', 'group', 'group by the truncated date'],
      ],
    ),
    'dynamic-queries': compare(
      'Safe filters vs string-built SQL',
      'User values belong in parameters. Only allow-listed column names may be chosen dynamically.',
      'Safe',
      ['WHERE status = $1', 'Allow-list sort columns', 'Reject unknown filter names'],
      'Unsafe',
      ['Concatenating user text into SQL', 'Using user text as a column name', 'Trusting ORDER BY input'],
    ),
  },
  'day-21': {
    'join-basics': compare(
      'INNER JOIN vs LEFT JOIN',
      'Inner join keeps matches only. Left join keeps every left row and fills missing right columns with NULL.',
      'INNER JOIN',
      ['Employees with a matching department', 'Unmatched rows disappear', 'Use when the match is required'],
      'LEFT JOIN',
      ['All employees', 'Department columns NULL if missing', 'Use when absence is meaningful'],
    ),
    'multiplication-and-exists': flow(
      'Joins can multiply rows',
      'One employee with three projects becomes three rows. Aggregate or use EXISTS when you only need presence.',
      [
        ['Employee row', 'One person'],
        ['Join projects', 'One row per project'],
        ['Three projects', 'Three result rows'],
        ['COUNT after join', 'Can over-count'],
        ['EXISTS', 'True if any match exists'],
      ],
    ),
    'nested-results': compare(
      'N+1 queries vs one joined or aggregated query',
      'Loading a list and then querying children per row multiplies round trips.',
      'N+1',
      ['1 query for employees', 'N queries for each department', 'Slow as the list grows'],
      'One query',
      ['JOIN or json aggregation', 'One round trip', 'Map rows into nested objects'],
    ),
  },
  'day-22': {
    'why-pools': flow(
      'A pool reuses connections',
      'Opening a connection is expensive. The pool lends an idle client and takes it back.',
      [
        ['Request needs DB', 'Ask the pool'],
        ['Idle client?', 'Reuse it'],
        ['None idle', 'Open one if under the max'],
        ['Run query', 'On that client'],
        ['Release', 'Client returns to the pool'],
      ],
    ),
    'queries-and-parameters': compare(
      'Parameters keep data out of SQL text',
      'The query text stays fixed. Values travel separately.',
      'Parameterized',
      ['SELECT * FROM employees WHERE id = $1', 'Value sent separately', 'Input cannot change SQL structure'],
      'Concatenated',
      ['SQL built with user text', 'Input can change the statement', 'SQL injection risk'],
    ),
    'repository-with-pg': sequence(
      'Repository query path',
      'The repository sends parameters and maps rows. Callers do not write SQL.',
      ['Service', 'Repository', 'Pool'],
      [
        ['Service', 'Repository', 'findById(42)'],
        ['Repository', 'Pool', 'query(sql, [42])'],
        ['Pool', 'Repository', 'rows'],
        ['Repository', 'Service', 'mapped employee or null'],
      ],
    ),
    'checkout-and-limits': flow(
      'Checked-out clients must be released',
      'If every client is busy and none is released, new requests wait and the pool starves.',
      [
        ['pool.connect()', 'Borrow a client'],
        ['Use the client', 'Queries or a transaction'],
        ['Error or success', 'Still must release'],
        ['client.release()', 'In finally'],
        ['If forgotten', 'Pool runs out of clients'],
      ],
    ),
  },
  'day-23': {
    'acid-and-transaction-basics': flow(
      'All or nothing',
      'A transaction commits every change together, or rolls them all back.',
      [
        ['BEGIN', 'Start transaction'],
        ['Update balance', 'First change'],
        ['Insert request', 'Second change'],
        ['Success', 'COMMIT'],
        ['Failure', 'ROLLBACK, neither change remains'],
      ],
    ),
    'isolation-and-anomalies': layers(
      'Isolation from weaker to stronger',
      'Stronger isolation prevents more anomalies and can cause more retries.',
      [
        ['Read committed', 'Default. Sees committed data, allows some races'],
        ['Repeatable read', 'Same snapshot for the transaction'],
        ['Serializable', 'Behaves as if transactions ran one at a time'],
        ['Anomalies', 'Lost update, write skew, depending on level'],
      ],
    ),
    'locking-strategies': graph(
      'Ways to keep concurrent updates correct',
      'Pick the smallest tool that protects the invariant.',
      [
        ['atomic', 'Conditional UPDATE', 'UPDATE ... WHERE balance >= $1'],
        ['lock', 'Row lock', 'SELECT ... FOR UPDATE'],
        ['version', 'Optimistic version', 'Update only if version matches'],
        ['queue', 'Serialize in one worker', 'When contention is high'],
      ],
      [
        ['atomic', 'lock', 'atomic update avoids a separate lock when the rule fits one statement'],
        ['version', 'lock', 'optimistic fails if someone else wrote first'],
        ['queue', 'lock', 'useful when many writers collide'],
      ],
    ),
    'transactions-in-node': sequence(
      'One client for the whole transaction',
      'BEGIN, queries, and COMMIT must use the same checked-out client.',
      ['Service', 'Client', 'PostgreSQL'],
      [
        ['Service', 'Client', 'connect and BEGIN'],
        ['Service', 'Client', 'queries on this client'],
        ['Client', 'PostgreSQL', 'statements'],
        ['Service', 'Client', 'COMMIT or ROLLBACK'],
        ['Service', 'Client', 'release in finally'],
      ],
    ),
  },
  'day-24': {
    'how-indexes-work': compare(
      'Sequential scan vs index lookup',
      'An index helps when the query reads a small part of a large table.',
      'Sequential scan',
      ['Reads the table', 'Fine for small tables', 'Cost grows with row count'],
      'Index scan',
      ['Looks up matching keys', 'Then fetches rows', 'Useful for selective filters'],
    ),
    'reading-plans': flow(
      'Read a query plan from the outside in',
      'EXPLAIN shows the planned steps. EXPLAIN ANALYZE runs the query and shows actual times.',
      [
        ['EXPLAIN', 'Planned steps and estimates'],
        ['Scan type', 'Seq Scan, Index Scan, Bitmap'],
        ['Cost and rows', 'Planner estimates'],
        ['ANALYZE', 'Actual time and row counts'],
        ['Compare', 'Estimate far from actual means stale stats or a bad plan'],
      ],
    ),
    'choosing-indexes': graph(
      'Index choices',
      'Index the columns you filter and sort by. Extra indexes slow writes.',
      [
        ['single', 'Single column', 'department_id'],
        ['comp', 'Composite', 'department_id, hired_on'],
        ['unique', 'Unique index', 'Also enforces uniqueness'],
        ['write', 'Write cost', 'Every insert updates indexes'],
      ],
      [
        ['comp', 'single', 'column order matters for the filter'],
        ['unique', 'single', 'unique is both lookup and rule'],
        ['write', 'comp', 'do not index every column'],
      ],
    ),
    'tuning-workflow': flow(
      'A practical tuning loop',
      'Measure first. Change one thing. Measure again.',
      [
        ['Find the slow query', 'Logs or metrics'],
        ['EXPLAIN ANALYZE', 'See the real plan'],
        ['Change index or query', 'One change'],
        ['Measure again', 'Confirm improvement'],
        ['Guard in tests', 'Fail if the plan regresses badly'],
      ],
    ),
  },
  'day-25': {
    'why-and-offset': compare(
      'OFFSET pages vs keyset pages',
      'OFFSET skips rows from the start. Inserts can shift which rows appear on later pages.',
      'OFFSET',
      ['LIMIT 20 OFFSET 40', 'Database still walks skipped rows', 'Unstable if rows are inserted'],
      'Keyset',
      ['WHERE (created_at, id) < last seen', 'Uses the sort key', 'Stable under inserts'],
    ),
    'keyset-pagination': flow(
      'Fetch the next page from the last row',
      'Sort by a unique combination, then ask for rows after the last item of the previous page.',
      [
        ['ORDER BY created_at, id', 'Stable unique order'],
        ['First page', 'No cursor'],
        ['Return last key', 'created_at + id'],
        ['Next request', 'Rows after that key'],
        ['Empty page', 'End of the list'],
      ],
    ),
    'cursors-and-contract': layers(
      'A cursor in the API',
      'The cursor is an opaque token for the client. The server validates it before querying.',
      [
        ['Client', 'Sends cursor and limit'],
        ['Validate', 'Limit bounds and cursor format'],
        ['Decode', 'Last sort key'],
        ['Query', 'Next slice'],
        ['Response', 'data + nextCursor or null'],
      ],
    ),
    'end-to-end': sequence(
      'Paging while rows change',
      'Keyset pagination continues from a key, so a newly inserted row does not shift the next page the way OFFSET can.',
      ['Client', 'API', 'Database'],
      [
        ['Client', 'API', 'GET /employees?limit=20'],
        ['API', 'Database', 'first page ordered by key'],
        ['API', 'Client', 'rows + nextCursor'],
        ['Client', 'API', 'GET with cursor'],
        ['API', 'Client', 'next rows after that key'],
      ],
    ),
  },
};
