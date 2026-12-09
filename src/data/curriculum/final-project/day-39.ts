import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Implement employee directory list/get with role-aware visibility: self, team, or all.`,
    `Create and update employees as hr_admin, including optional user linkage and department/manager assignment.`,
    `Soft-deactivate employees and block login when the linked user should be disabled.`,
    `Validate DTOs (name, hire_date, manager_id ≠ self) and return the shared error envelope.`,
    `Paginate GET /employees with keyset cursors on (full_name, id) or (hire_date, id).`,
    `Omit password hashes and unused internal columns from API responses.`,
    `Add service-layer tests for visibility rules and duplicate email/user_id conflicts.`,
  ],
  sections: [
    {
      id: 'directory-visibility',
      title: `Who can see whom`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The directory is not a single query for every caller. Employees may GET /employees/:id only for themselves (and optionally public fields of teammates — keep v1 strict: self only unless manager/HR). Managers list their direct reports. HR lists everyone with filters. Encode visibility in EmployeesService.list(actor, query), not by hoping the client passes the right departmentId.`,
        },
        {
          kind: 'list',
          items: [
            `Acceptance matrix for GET /employees (list) — matches Day 36 permissions and quiz fp-q9:`,
            `employee → 200 with only their own row (filter employee_id = actor.employeeId); empty team lists are not a fourth policy.`,
            `manager → 200 with direct reports only (employees.manager_id = actor.employeeId).`,
            `hr_admin → 200 with all employees (optional includeInactive).`,
            `unauthenticated → 401; authenticated but no linked employee profile where required → 422 PROFILE_REQUIRED.`,
            `GET /employees/:id uses the same visibility: out-of-scope ids → 404 NOT_FOUND for this course (do not invent a separate "teammate public fields" mode in v1).`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Visibility filter builder`,
            language: 'typescript',
            code: `type Actor = {
  userId: string;
  role: 'employee' | 'manager' | 'hr_admin';
  employeeId: string | null;
};

type ListFilter = { managerId?: string; employeeId?: string; includeInactive?: boolean };

function listFilterFor(actor: Actor): ListFilter | { error: 'FORBIDDEN' | 'PROFILE_REQUIRED' } {
  if (actor.role === 'hr_admin') return { includeInactive: true };
  if (!actor.employeeId) return { error: 'PROFILE_REQUIRED' };
  if (actor.role === 'manager') return { managerId: actor.employeeId };
  return { employeeId: actor.employeeId };
}

const actors: Actor[] = [
  { userId: 'u1', role: 'employee', employeeId: 'e1' },
  { userId: 'u2', role: 'manager', employeeId: 'e9' },
  { userId: 'u3', role: 'hr_admin', employeeId: 'e0' },
];
for (const a of actors) {
  console.log(a.role + ' -> ' + JSON.stringify(listFilterFor(a)));
}`,
            expectedOutput: `employee -> {"employeeId":"e1"}
manager -> {"managerId":"e9"}
hr_admin -> {"includeInactive":true}`,
          },
        },
      ],
    },
    {
      id: 'crud-and-dto',
      title: `Create/update contracts`,
      blocks: [
        {
          kind: 'paragraph',
          text: `POST /employees (hr_admin) accepts full_name, job_title, hire_date, department_id, manager_id, optional email to create/link a user with role employee. PATCH allows partial updates. Return 409 when user_id or email conflicts. Never accept role escalation through employee PATCH — change roles via a dedicated admin path if needed, still hr_admin-only.`,
        },
        {
          kind: 'code',
          example: {
            title: `Employee response mapper + create validation`,
            language: 'typescript',
            code: `type EmployeeRow = {
  id: string; full_name: string; job_title: string; hire_date: string;
  department_id: string | null; manager_id: string | null; user_id: string | null;
  deactivated_at: string | null;
};

function toPublic(row: EmployeeRow) {
  return {
    id: row.id,
    fullName: row.full_name,
    jobTitle: row.job_title,
    hireDate: row.hire_date,
    departmentId: row.department_id,
    managerId: row.manager_id,
    userId: row.user_id,
    active: row.deactivated_at === null,
  };
}

function assertManagerNotSelf(employeeId: string | undefined, managerId: string | null) {
  if (employeeId && managerId && employeeId === managerId) {
    throw Object.assign(new Error('Employee cannot report to themselves'), { code: 'VALIDATION_ERROR' });
  }
}

const row: EmployeeRow = {
  id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
  full_name: 'Emp User', job_title: 'Engineer', hire_date: '2024-03-01',
  department_id: 'dep1', manager_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  user_id: '33333333-3333-3333-3333-333333333333', deactivated_at: null,
};
console.log(JSON.stringify(toPublic(row)));
try {
  assertManagerNotSelf('e1', 'e1');
} catch (e) {
  console.log((e as { code: string }).code);
}`,
            expectedOutput: `{"id":"cccccccc-cccc-cccc-cccc-cccccccccccc","fullName":"Emp User","jobTitle":"Engineer","hireDate":"2024-03-01","departmentId":"dep1","managerId":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","userId":"33333333-3333-3333-3333-333333333333","active":true}
VALIDATION_ERROR`,
          },
        },
      ],
    },
    {
      id: 'pagination-directory',
      title: `Paginated directory`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Keyset page for employees by name`,
            language: 'typescript',
            code: `type Cursor = { fullName: string; id: string };

function decodeCursor(raw: string | undefined): Cursor | null {
  if (!raw) return null;
  const json = Buffer.from(raw, 'base64url').toString('utf8');
  const parsed = JSON.parse(json) as Cursor;
  if (typeof parsed.fullName !== 'string' || typeof parsed.id !== 'string') throw new Error('bad cursor');
  return parsed;
}

function encodeCursor(row: Cursor): string {
  return Buffer.from(JSON.stringify(row), 'utf8').toString('base64url');
}

function buildPage<T extends Cursor>(rows: T[], limit: number) {
  const slice = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  const nextCursor = hasMore ? encodeCursor(slice[slice.length - 1]!) : null;
  return { data: slice, nextCursor, hasMore };
}

const rows = [
  { fullName: 'Ada', id: '1' },
  { fullName: 'Grace', id: '2' },
  { fullName: 'Linus', id: '3' },
];
const page = buildPage(rows, 2);
console.log(page.data.map((r) => r.fullName).join(','));
console.log('hasMore=' + page.hasMore);
console.log(decodeCursor(page.nextCursor!)?.fullName);`,
            expectedOutput: `Ada,Grace
hasMore=true
Grace`,
          },
        },
        {
          kind: 'paragraph',
          text: `SQL shape: WHERE deactivated_at IS NULL AND (full_name, id) > ($1, $2) ORDER BY full_name ASC, id ASC LIMIT $3 — plus visibility predicates from the actor filter. Clamp limit to 1..100.`,
        },
      ],
    },
    {
      id: 'deactivate',
      title: `Soft deactivation`,
      blocks: [
        {
          kind: 'list',
          items: [
            `PATCH /employees/:id/deactivate or PATCH with { active: false } — choose one; prefer explicit deactivate/reactivate commands for audit clarity.`,
            `Set employees.deactivated_at = now(); set users.is_active = false when linked.`,
            `Pending leave for deactivated employees should be cancelled by a service policy or blocked from approval — document in Day 42.`,
            `Write an audit_events row: action employee.deactivate.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-39-ex1',
      prompt: `A manager calls GET /employees/:id for an employee in another team. What status and why?`,
      solution: {
        explanation: `Return 404 (not 403) if you want to avoid leaking that the id exists, or 403 if ids are considered non-secret in your org. For this course prefer 404 NOT_FOUND when the actor cannot see the row under visibility rules.`,
      },
    },
    {
      id: 'day-39-ex2',
      prompt: `Implement validateCreateEmployee input: reject hire_date in the future beyond +1 day skew and require full_name min length 2.`,
      solution: {
        explanation: `Use Zod/class-validator in the DTO layer before the service. Example:`,
        example: {
          title: `CreateEmployee DTO checks`,
          language: 'typescript',
          code: `function validateCreate(input: { fullName: string; hireDate: string }) {
  const errors: string[] = [];
  if (input.fullName.trim().length < 2) errors.push('fullName');
  const hire = new Date(input.hireDate + 'T00:00:00Z');
  const max = new Date(); max.setUTCDate(max.getUTCDate() + 1);
  if (Number.isNaN(hire.getTime()) || hire > max) errors.push('hireDate');
  return errors;
}
console.log(validateCreate({ fullName: 'A', hireDate: '2024-01-01' }).join(','));
console.log(validateCreate({ fullName: 'Ada', hireDate: '2024-01-01' }).length);`,
          expectedOutput: `fullName
0`,
        },
      },
    },
    {
      id: 'day-39-ex3',
      prompt: `Why should list endpoints for HR still paginate even when the company has only 50 employees?`,
      solution: {
        explanation: `Contracts should not change when data grows; tests and clients already handle cursors; unbounded lists encourage accidental full scans and huge payloads in staging copies with production-sized data.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `SELECT * and returning password_hash via a joined users table.`,
      correction: `Explicit column lists and response mappers; never join hash columns into API DTOs.`,
    },
    {
      mistake: `Filtering only in the UI while the API returns all employees to any token.`,
      correction: `Enforce visibility server-side from Actor.`,
    },
    {
      mistake: `Hard-deleting employees with existing leave history.`,
      correction: `Soft-deactivate; retain FKs and audit.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-39-q1',
      topic: 'http-and-apis',
      question: `How do you design a directory API with role-based visibility?`,
      answer: `Authenticate first, derive a server-side filter from role and employeeId (self / team / all), apply it in SQL, and use 404 for inaccessible ids when appropriate. Paginate all lists.`,
    },
    {
      id: 'day-39-q2',
      topic: 'express-and-nest',
      question: `Where do employee DTO validation and authorization each belong?`,
      answer: `Validation in pipes/middleware on input shape; coarse authz in guards; ownership/visibility in the service querying data. Controllers orchestrate only.`,
    },
    {
      id: 'day-39-q3',
      topic: 'sql-and-data',
      question: `How do you paginate an employee directory stably?`,
      answer: `Keyset on a deterministic order including unique id, opaque cursors, max limit, and the same visibility filters on every page.`,
    },
  ],
} satisfies LessonContent;
