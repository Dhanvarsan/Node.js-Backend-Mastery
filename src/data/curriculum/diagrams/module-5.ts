import type { LessonDiagram } from '../../../types';
import { compare, flow, graph, layers, sequence } from './helpers';

export const module5Diagrams: Record<string, Record<string, LessonDiagram>> = {
  'day-36': {
    'scope-and-goals': layers(
      'HR API scope',
      'The project is a backend for people, departments, and leave. It is not a full HR product UI.',
      [
        ['Clients', 'Admin UI or API consumers'],
        ['HR API', 'Auth, employees, departments, leave'],
        ['PostgreSQL', 'Source of truth'],
        ['Out of scope', 'Payroll, recruiting, frontend screens'],
      ],
    ),
    'roles-and-permissions': graph(
      'Who can do what',
      'Roles set the starting permission. Object checks still apply to a specific record.',
      [
        ['emp', 'Employee', 'Own profile and own leave'],
        ['mgr', 'Manager', 'Team directory and approvals'],
        ['hr', 'HR admin', 'Employees, departments, reports'],
        ['rec', 'A record', 'Still checked for ownership or team'],
      ],
      [
        ['emp', 'rec', 'own records only'],
        ['mgr', 'rec', 'team records'],
        ['hr', 'rec', 'organization records'],
      ],
    ),
    'api-contract': layers(
      'REST map for the HR API',
      'Resources are nouns. Errors share one JSON envelope.',
      [
        ['Auth', 'POST /auth/login, GET /me'],
        ['Employees', 'GET/POST /employees, PATCH /employees/:id'],
        ['Departments', 'GET/POST /departments'],
        ['Leave', 'POST /leave-requests, POST .../approve'],
        ['Errors', 'status + { error: { code, message } }'],
      ],
    ),
    'leave-state-machine': flow(
      'Leave request states',
      'A request moves forward through allowed transitions only.',
      [
        ['draft', 'Created, not submitted'],
        ['pending', 'Waiting for a decision'],
        ['approved', 'Balance consumed'],
        ['rejected', 'Decision recorded'],
        ['cancelled', 'Withdrawn while still pending'],
      ],
    ),
    'identity-vs-employee': compare(
      'Login identity vs employee profile',
      'The account used to sign in is not the same object as the HR profile.',
      'Auth user',
      ['Email and password hash', 'Role', 'Used by login and guards'],
      'Employee profile',
      ['Name, department, manager', 'Leave balances', 'Linked to the auth user'],
    ),
  },
  'day-37': {
    'schema-overview': graph(
      'Core HR tables',
      'Foreign keys connect people, departments, and leave.',
      [
        ['users', 'users', 'Login identity'],
        ['dept', 'departments', 'Org units'],
        ['emp', 'employees', 'Profiles'],
        ['leave', 'leave_requests', 'Requests'],
        ['bal', 'leave_balances', 'Remaining days'],
      ],
      [
        ['emp', 'users', 'employee belongs to a user'],
        ['emp', 'dept', 'employee belongs to a department'],
        ['leave', 'emp', 'request belongs to an employee'],
        ['bal', 'emp', 'balance belongs to an employee'],
      ],
    ),
    'indexes-and-invariants': graph(
      'Indexes and rules across rows',
      'Indexes speed lookups. Constraints and transactions protect invariants.',
      [
        ['email', 'Unique email', 'citext or unique index'],
        ['dept', 'department_id index', 'Directory filters'],
        ['overlap', 'Leave overlap rule', 'Checked in a transaction'],
        ['balance', 'Balance cannot go negative', 'Conditional update'],
      ],
      [
        ['email', 'dept', 'lookup vs filter'],
        ['overlap', 'balance', 'both checked when leave changes'],
      ],
    ),
    'migrations-and-seed': flow(
      'Bring the schema up, then seed known data',
      'Seed data uses fixed ids so tests and demos can rely on the same records.',
      [
        ['Create extensions', 'citext if used'],
        ['Create tables', 'In dependency order'],
        ['Add constraints', 'Keys and checks'],
        ['Seed departments', 'Fixed ids'],
        ['Seed users and employees', 'Fixed ids and known passwords hashes'],
      ],
    ),
    'migration-checklist': flow(
      'Local bring-up',
      'A new machine should reach a known schema with the same commands.',
      [
        ['Start PostgreSQL', 'Local or container'],
        ['Set DATABASE_URL', 'Local config'],
        ['Run migrations', 'Empty database to current'],
        ['Run seed', 'Demo records'],
        ['Start API', 'Smoke check /health or login'],
      ],
    ),
  },
  'day-38': {
    'login-flow': sequence(
      'Sign-in issues a token',
      'The password is verified against the stored hash. The response never includes the hash.',
      ['Client', 'API', 'Database'],
      [
        ['Client', 'API', 'POST /auth/login'],
        ['API', 'Database', 'find user by email'],
        ['Database', 'API', 'hash and role'],
        ['API', 'API', 'verify password'],
        ['API', 'Client', 'token, or the same 401 for bad login'],
      ],
    ),
    guards: flow(
      'Bearer guard before the handler',
      'Missing or invalid tokens stop the request. Role checks happen after identity is known.',
      [
        ['Read Authorization', 'Bearer token'],
        ['Verify token', 'Signature and expiry'],
        ['Attach user', 'id and role'],
        ['Check permission', 'Route requirement'],
        ['Handler', 'Or 401 / 403'],
      ],
    ),
    'me-and-errors': compare(
      'Successful /me vs auth errors',
      'Clients branch on status. Do not return 200 with an error message.',
      'Success',
      ['GET /me with valid token', '200', 'Current user profile'],
      'Failure',
      ['Missing or bad token: 401', 'Authenticated but not allowed: 403', 'JSON error body'],
    ),
    'security-checklist': flow(
      'Auth checks before release',
      'Walk the failures a client can trigger.',
      [
        ['Wrong password', '401, same message as unknown email'],
        ['No token', '401 on protected routes'],
        ['Expired token', '401'],
        ['Wrong role', '403'],
        ['Logs', 'No passwords or tokens'],
      ],
    ),
  },
  'day-39': {
    'directory-visibility': graph(
      'Who can see whom',
      'Directory results are filtered by the caller, not only by the query string.',
      [
        ['self', 'Employee', 'Sees self and limited directory fields'],
        ['mgr', 'Manager', 'Sees team members'],
        ['hr', 'HR admin', 'Sees the full directory'],
        ['fields', 'Visible fields', 'Hide private fields from peers'],
      ],
      [
        ['self', 'fields', 'limited view'],
        ['mgr', 'fields', 'team view'],
        ['hr', 'fields', 'admin view'],
      ],
    ),
    'crud-and-dto': flow(
      'Create or update an employee',
      'Validate the body, check permission, write, then return a DTO.',
      [
        ['Request', 'POST or PATCH'],
        ['Auth and role', 'HR admin for writes'],
        ['Validate DTO', 'Reject unknown or invalid fields'],
        ['Persist', 'Insert or update'],
        ['Respond', 'Public employee fields'],
      ],
    ),
    'pagination-directory': sequence(
      'Directory page',
      'The list endpoint returns a page and a cursor, filtered by visibility.',
      ['Client', 'API', 'Database'],
      [
        ['Client', 'API', 'GET /employees?limit=20'],
        ['API', 'API', 'apply visibility for this user'],
        ['API', 'Database', 'keyset query'],
        ['Database', 'API', 'rows'],
        ['API', 'Client', 'data + nextCursor'],
      ],
    ),
    deactivate: compare(
      'Soft deactivation vs hard delete',
      'Deactivation keeps history. Login and directory queries must ignore inactive employees where the rule requires it.',
      'Soft deactivate',
      ['Set active = false', 'Keep leave history', 'Hide from active lists'],
      'Hard delete',
      ['Removes the row', 'Breaks history and foreign keys', 'Not the default for employees'],
    ),
  },
  'day-40': {
    'departments-api': graph(
      'Departments as resources',
      'A department has employees. The API exposes department records separately from employee records.',
      [
        ['dept', 'Department', 'id, name, parent'],
        ['emp', 'Employees', 'belong to a department'],
        ['api', 'Department routes', 'list, create, update'],
      ],
      [
        ['emp', 'dept', 'department_id'],
        ['api', 'dept', 'reads and writes'],
      ],
    ),
    'reporting-lines': graph(
      'Manager and team',
      'A reporting line is a manager reference on the employee, used for team lists and approvals.',
      [
        ['mgr', 'Manager', 'employee who manages others'],
        ['rep', 'Report', 'manager_id points to manager'],
        ['team', 'Team list', 'employees with that manager_id'],
      ],
      [
        ['rep', 'mgr', 'reports to'],
        ['mgr', 'team', 'has team'],
      ],
    ),
    'org-tree': layers(
      'Department tree',
      'A recursive query walks parent links from a root department down to children.',
      [
        ['Company', 'Root department'],
        ['Engineering', 'Child of Company'],
        ['Platform', 'Child of Engineering'],
        ['Query', 'Recursive CTE returns the tree'],
      ],
    ),
    'reassign-and-deactivate': flow(
      'Deactivate a department safely',
      'Move employees first, then mark the department inactive.',
      [
        ['Choose target department', 'Must be active'],
        ['Reassign employees', 'Update department_id'],
        ['Check remaining members', 'Should be none'],
        ['Deactivate department', 'Keep the row for history'],
        ['Reject if still occupied', 'Conflict response'],
      ],
    ),
  },
  'day-41': {
    'balances-and-types': graph(
      'Leave types and balances',
      'Each employee has a balance per leave type. A request consumes days of one type.',
      [
        ['type', 'Leave type', 'annual, sick'],
        ['bal', 'Balance', 'remaining days'],
        ['emp', 'Employee', 'owner of balances'],
        ['req', 'Leave request', 'days and type'],
      ],
      [
        ['bal', 'emp', 'belongs to'],
        ['bal', 'type', 'for one type'],
        ['req', 'type', 'requests that type'],
        ['req', 'bal', 'reserves or consumes days'],
      ],
    ),
    'create-and-submit': flow(
      'Create and submit a leave request',
      'Check dates, overlap, and remaining balance before the request becomes pending.',
      [
        ['Validate dates', 'Start before end, working days'],
        ['Check overlap', 'No conflicting pending or approved leave'],
        ['Check balance', 'Enough remaining days'],
        ['Save request', 'Status pending'],
        ['Reserve days', 'So another request cannot spend them'],
      ],
    ),
    'listing-leave': compare(
      'List vs cancel',
      'Listing is filtered by role. Cancel is allowed only from pending, and only by someone allowed to cancel it.',
      'List',
      ['Employee sees own requests', 'Manager sees team requests', 'Filter by status and dates'],
      'Cancel',
      ['Only pending requests', 'Owner or HR', 'Release reserved days'],
    ),
  },
  'day-42': {
    'approval-transaction': sequence(
      'Approve inside one transaction',
      'Lock the request, check it is still pending, update status and balance, then commit.',
      ['Manager', 'API', 'Database'],
      [
        ['Manager', 'API', 'POST approve'],
        ['API', 'Database', 'BEGIN and lock request'],
        ['API', 'Database', 'check pending and permission'],
        ['API', 'Database', 'set approved, update balance'],
        ['API', 'Database', 'COMMIT'],
        ['API', 'Manager', '200 with new status'],
      ],
    ),
    'concurrency-idempotency': flow(
      'Two approvals must not both succeed',
      'The second approval sees that the request is no longer pending, or returns the first result if it is a retry.',
      [
        ['First approve', 'Locks the row'],
        ['Second approve', 'Waits or sees new status'],
        ['First commits', 'Status approved'],
        ['Second checks', 'Already approved'],
        ['Result', 'Conflict or same success if idempotent retry'],
      ],
    ),
    'reject-and-notify': flow(
      'Reject releases the reservation',
      'Rejection changes status and returns reserved days. Notification happens after the transaction commits.',
      [
        ['Reject request', 'Must still be pending'],
        ['Set rejected', 'Store the reason'],
        ['Release reserved days', 'Balance available again'],
        ['Commit', 'State is durable'],
        ['Notify', 'After commit, not inside the transaction'],
      ],
    ),
  },
  'day-43': {
    'audit-write-path': flow(
      'Audit rows are append-only',
      'When an important change commits, write an audit event with who, what, and when.',
      [
        ['Business change', 'Approve, deactivate, update'],
        ['Build event', 'actor, action, target, time'],
        ['Insert audit row', 'Do not update old events'],
        ['Same transaction', 'Audit and change succeed together'],
        ['History remains', 'Later reads can explain the change'],
      ],
    ),
    'audit-read-api': sequence(
      'Query audit history',
      'Only authorized roles can read audit events. Filter by target and time.',
      ['HR admin', 'API', 'Database'],
      [
        ['HR admin', 'API', 'GET /audit?target=employee:42'],
        ['API', 'API', 'check HR role'],
        ['API', 'Database', 'select events ordered by time'],
        ['API', 'HR admin', 'page of events'],
      ],
    ),
    'leave-reports': flow(
      'Leave summary report',
      'Aggregate approved leave by department or employee for a date range.',
      [
        ['Choose range', 'From and to dates'],
        ['Filter approved', 'Ignore cancelled and rejected'],
        ['Group', 'By department or employee'],
        ['Sum days', 'Report totals'],
        ['Export', 'JSON or CSV'],
      ],
    ),
    'access-and-perf': compare(
      'Report access and cost',
      'Reports can expose other people\'s leave. Restrict them, and do not scan the whole history for every page view.',
      'Access',
      ['HR admin for org reports', 'Manager for team reports', 'Employee cannot read others\' leave'],
      'Performance',
      ['Filter by date range', 'Index target and created_at', 'Paginate long history'],
    ),
  },
  'day-44': {
    'test-harness': layers(
      'Acceptance test harness',
      'Each suite starts from a known database and talks to the real app over HTTP.',
      [
        ['Test runner', 'Starts the suite'],
        ['Database', 'Migrated and seeded, or reset'],
        ['App', 'createApp with test config'],
        ['HTTP client', 'Login and call endpoints'],
        ['Assertions', 'Status, body, and stored state'],
      ],
    ),
    'acceptance-scenarios': flow(
      'A core leave journey',
      'The scenario follows a real user path from login to approval.',
      [
        ['Employee logs in', 'Gets a token'],
        ['Submit leave', 'Pending request'],
        ['Manager logs in', 'Team permission'],
        ['Approve', 'Status approved'],
        ['Employee lists leave', 'Sees the decision'],
      ],
    ),
    'concurrency-test': flow(
      'Two approvals at the same time',
      'Fire both requests together. Exactly one should change the request from pending.',
      [
        ['Create pending request', 'Known balance'],
        ['Start two approvals', 'In parallel'],
        ['Wait for both', 'Collect statuses'],
        ['One success', 'Request approved once'],
        ['Balance', 'Days consumed once'],
      ],
    ),
    'ci-and-docs': flow(
      'CI runs the acceptance suite',
      'The same tests document the expected behavior and fail the pull request when it breaks.',
      [
        ['Pull request', 'CI starts'],
        ['Start test database', 'Service container or local instance'],
        ['Migrate and seed', 'Known state'],
        ['Run acceptance tests', 'HTTP scenarios'],
        ['Fail the build', 'If a contract breaks'],
      ],
    ),
  },
  'day-45': {
    'release-checklist': flow(
      'Release checklist',
      'Ship only when the API can be built, migrated, started, and checked.',
      [
        ['Build and tests', 'All green'],
        ['Migrations', 'Apply cleanly'],
        ['Config', 'Required env present'],
        ['Smoke', 'Login and one read'],
        ['Rollback plan', 'Previous artifact ready'],
      ],
    ),
    'demo-script': flow(
      'Twelve-minute demo path',
      'Show the story in order: sign in, manage people, request leave, approve, and inspect history.',
      [
        ['Login as HR', 'Show /me'],
        ['Directory', 'List and filter employees'],
        ['Employee login', 'Submit leave'],
        ['Manager login', 'Approve'],
        ['Audit or report', 'Show the recorded result'],
      ],
    ),
    'limitations-and-map': compare(
      'What the project covers vs what to learn next',
      'The project practices the course skills. Production systems still need operations beyond this demo.',
      'Covered',
      ['HTTP API and auth', 'PostgreSQL schema and transactions', 'Leave workflow', 'Tests and release checks'],
      'Next',
      ['Real email delivery', 'Stronger monitoring', 'Multi-instance job workers', 'Production incident practice'],
    ),
  },
};
