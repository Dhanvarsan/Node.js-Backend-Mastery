import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Define the HR Management System scope: employees, departments, leave requests, approvals, audit and reports — and explicitly name what is out of scope for this project.`,
    `Model three roles (employee, manager, hr_admin) and a permission matrix that drives every later endpoint.`,
    `Draft a stable REST resource map with URL shapes, status codes and a shared error envelope used by all Module 5 days.`,
    `Specify leave request states (draft, pending, approved, rejected, cancelled) and the legal transitions between them.`,
    `Write OpenAPI-style operation contracts for auth, employees, departments and leave so implementation days share one vocabulary.`,
    `Decide identity vs employee profile: auth users vs HR records, and how they link.`,
    `Establish non-functional baselines: pagination, idempotency for approvals, auditability and testability.`,
  ],
  sections: [
    {
      id: 'scope-and-goals',
      title: `What we are building (and what we are not)`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Module 5 is one cumulative backend: an HR Management System API. You already practiced Express/Nest routing, PostgreSQL modeling, transactions, auth, pagination and production ops. These ten days assemble those skills into a single deliverable you can demo. The product goal is narrow and honest: authenticated users manage employee profiles and departments, submit leave against balances, managers approve or reject leave inside transactions, and every sensitive change is auditable. The learning platform you are reading this on stays static — the HR API is course material you implement in your own Node project, not a server behind this SPA.`,
        },
        {
          kind: 'list',
          items: [
            `In scope: sign-in, role-based access, employee directory, departments and reporting lines, leave types/balances/requests, transactional approvals, audit history, acceptance tests, release checklist.`,
            `Out of scope for this project: payroll calculations, tax forms, benefits enrollment, calendar UI, SSO/SAML, multi-tenant SaaS billing, real email delivery (enqueue stubs are enough), mobile apps.`,
            `Stack assumption: NestJS (or Express with the same layering), PostgreSQL, JWT access tokens, Zod/class-validator DTOs, Jest + Supertest. Patterns transfer if you prefer Express — keep services, repositories and HTTP adapters separate.`,
            `Each day ends with working contracts you reuse tomorrow. Do not invent parallel schemas or error shapes mid-project.`,
          ],
        },
      ],
    },
    {
      id: 'roles-and-permissions',
      title: `Roles and the permission matrix`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Three roles cover the teaching scenarios without drowning in enterprise RBAC. An employee acts on their own profile and leave. A manager acts on their direct reports' leave and can read their team directory. An hr_admin can manage all employees, departments, leave balances and run reports. Roles attach to the authenticated user; the employee profile is a separate row linked by user_id so someone can exist as a login before HR finishes onboarding.`,
        },
        {
          kind: 'code',
          example: {
            title: `Permission matrix as typed data`,
            language: 'typescript',
            code: `type Role = 'employee' | 'manager' | 'hr_admin';
type Action =
  | 'employees:read_self' | 'employees:read_team' | 'employees:read_all' | 'employees:write'
  | 'departments:read' | 'departments:write'
  | 'leave:submit_self' | 'leave:approve_team' | 'leave:manage_balances'
  | 'audit:read' | 'reports:run';

const matrix: Record<Role, readonly Action[]> = {
  employee: ['employees:read_self', 'departments:read', 'leave:submit_self'],
  manager: [
    'employees:read_self', 'employees:read_team', 'departments:read',
    'leave:submit_self', 'leave:approve_team',
  ],
  hr_admin: [
    'employees:read_self', 'employees:read_all', 'employees:write',
    'departments:read', 'departments:write',
    'leave:submit_self', 'leave:approve_team', 'leave:manage_balances',
    'audit:read', 'reports:run',
  ],
};

function can(role: Role, action: Action): boolean {
  return matrix[role].includes(action);
}

console.log(can('employee', 'leave:approve_team'));
console.log(can('manager', 'leave:approve_team'));
console.log(can('hr_admin', 'reports:run'));`,
            expectedOutput: `false
true
true`,
          },
        },
        {
          kind: 'list',
          items: [
            `Guards check action + resource ownership. leave:approve_team is not enough — the request's employee must report (directly or via department) to the manager.`,
            `hr_admin inherits operational power; still log every mutation. Privilege without audit is a compliance failure.`,
            `Never encode permissions only in the frontend. The API is the authority.`,
          ],
        },
      ],
    },
    {
      id: 'api-contract',
      title: `REST map, status codes and error envelope`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Stable URLs and a single error shape keep Days 38–44 coherent. Prefer nouns and plural collections. Use 201 for creates, 204 for successful deletes with no body, 400 for validation, 401 for missing/invalid auth, 403 for authenticated-but-forbidden, 404 for missing resources the caller may know about, 409 for state conflicts (double approve, overlapping leave), 422 when the schema is valid but business rules fail (insufficient balance).`,
        },
        {
          kind: 'code',
          example: {
            title: `Shared error envelope + resource map sketch`,
            language: 'typescript',
            code: `type ApiError = {
  error: {
    code: string;
    message: string;
    details?: readonly { field?: string; issue: string }[];
    requestId: string;
  };
};

const routes = [
  'POST   /auth/login',
  'GET    /me',
  'GET    /employees?cursor=&limit=',
  'POST   /employees',
  'GET    /employees/:id',
  'PATCH  /employees/:id',
  'GET    /departments',
  'POST   /departments',
  'GET    /departments/:id/tree',
  'GET    /leave-types',
  'GET    /employees/:id/leave-balances',
  'POST   /leave-requests',
  'GET    /leave-requests/:id',
  'POST   /leave-requests/:id/submit',
  'POST   /leave-requests/:id/approve',
  'POST   /leave-requests/:id/reject',
  'GET    /audit-events?entityType=&entityId=',
  'GET    /reports/leave-summary',
] as const;

function conflict(requestId: string, message: string): ApiError {
  return { error: { code: 'LEAVE_STATE_CONFLICT', message, requestId } };
}

console.log(routes.length + ' operations');
console.log(JSON.stringify(conflict('req_01', 'Request already approved')));`,
            expectedOutput: `18 operations
{"error":{"code":"LEAVE_STATE_CONFLICT","message":"Request already approved","requestId":"req_01"}}`,
          },
        },
        {
          kind: 'list',
          items: [
            `List endpoints always paginate (Day 25 patterns): limit + cursor, never unbounded dumps.`,
            `Mutating leave transitions use POST on sub-resources (.../approve) so idempotency keys and audit verbs stay clear; avoid overloading PATCH for workflow.`,
            `Include requestId on every error (from Day 27 correlation) even in local demos — tests assert on code, not prose.`,
            `The routes array above is the source of truth for "18 operations": if you add or remove a route, update both the list and the expected count together.`,
          ],
        },
      ],
    },
    {
      id: 'leave-state-machine',
      title: `Leave request state machine`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Leave is the hard domain core of this project. A request starts as draft (optional) or goes straight to pending on submit. Managers/HR transition pending → approved or rejected. The employee (or HR) may cancel draft/pending. Approved requests that have not started may be cancelled under a policy you document; keep v1 simple: cancel only draft/pending. Balance deduction happens only on approve, inside a transaction (Day 42).`,
        },
        {
          kind: 'code',
          example: {
            title: `Legal leave transitions`,
            language: 'typescript',
            code: `type LeaveStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'cancelled';

const transitions: Record<LeaveStatus, readonly LeaveStatus[]> = {
  draft: ['pending', 'cancelled'],
  pending: ['approved', 'rejected', 'cancelled'],
  approved: [],
  rejected: [],
  cancelled: [],
};

function canTransition(from: LeaveStatus, to: LeaveStatus): boolean {
  return transitions[from].includes(to);
}

const cases: [LeaveStatus, LeaveStatus][] = [
  ['draft', 'pending'],
  ['pending', 'approved'],
  ['approved', 'cancelled'],
  ['rejected', 'pending'],
];
for (const [from, to] of cases) {
  console.log(from + ' -> ' + to + ': ' + canTransition(from, to));
}`,
            expectedOutput: `draft -> pending: true
pending -> approved: true
approved -> cancelled: false
rejected -> pending: false`,
          },
        },
      ],
    },
    {
      id: 'identity-vs-employee',
      title: `Auth user versus employee profile`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Do not collapse login identity and HR profile into one table if you want clean onboarding. users holds email, password hash, role and active flag. employees holds name, department_id, manager_id, hire_date, job_title and user_id (nullable until linked). Seed data on Day 37 creates both and links them. /me returns the auth principal plus linked employee id when present.`,
        },
        {
          kind: 'list',
          items: [
            `Contract preview for Day 38: POST /auth/login { email, password } → { accessToken, expiresIn, tokenType: 'Bearer' }.`,
            `Contract preview for Day 39: Employee JSON never includes passwordHash; emails may be masked for non-HR roles if you choose — document the choice.`,
            `Tomorrow: turn this contract into migrations and seed rows that match the matrix above.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-36-ex1',
      prompt: `Write a permission check function signature can(actor, action, resource) that covers "manager approving leave for someone outside their team". What extra inputs does resource need beyond leaveRequestId?`,
      solution: {
        explanation: `Beyond leaveRequestId you need the subject's employeeId (or load it), the actor's employeeId, and the reporting relationship (manager_id chain or department membership). The check loads the leave request, resolves the employee, verifies actor.role allows leave:approve_team, then verifies actor is that employee's manager (or hr_admin bypass).`,
        example: {
          title: `Ownership-aware can()`,
          language: 'typescript',
          code: `type Actor = { userId: string; role: 'employee' | 'manager' | 'hr_admin'; employeeId?: string };
type Resource = { type: 'leave_request'; employeeId: string; managerId: string | null };

function canApprove(actor: Actor, resource: Resource): boolean {
  if (actor.role === 'hr_admin') return true;
  if (actor.role !== 'manager' || !actor.employeeId) return false;
  return resource.managerId === actor.employeeId;
}

console.log(canApprove(
  { userId: 'u1', role: 'manager', employeeId: 'e9' },
  { type: 'leave_request', employeeId: 'e2', managerId: 'e9' },
));
console.log(canApprove(
  { userId: 'u1', role: 'manager', employeeId: 'e9' },
  { type: 'leave_request', employeeId: 'e3', managerId: 'e1' },
));`,
          expectedOutput: `true
false`,
        },
      },
    },
    {
      id: 'day-36-ex2',
      prompt: `A client PATCHes /leave-requests/:id with { status: 'approved' }. Why does this project prefer POST /leave-requests/:id/approve instead?`,
      solution: {
        explanation: `Workflow transitions are commands with side effects (balance deduction, audit rows, notifications), not generic field edits. Sub-resource POSTs make authorization, idempotency keys and audit verbs explicit, prevent clients from setting illegal fields, and map cleanly to state-machine services.`,
      },
    },
    {
      id: 'day-36-ex3',
      prompt: `List five acceptance scenarios you will need by Day 44, each in Given/When/Then form, covering at least auth failure, happy-path approve and insufficient balance.`,
      solution: {
        explanation: `Examples: (1) Given invalid password When POST /auth/login Then 401 INVALID_CREDENTIALS. (2) Given employee token When GET /employees Then 403. (3) Given pending leave and manager of that employee When POST .../approve Then 200 and balance decreased. (4) Given balance 1 day and request for 3 days When submit/approve path Then 422 INSUFFICIENT_BALANCE. (5) Given already approved request When approve again Then 409 LEAVE_STATE_CONFLICT.`,
      },
    },
    {
      id: 'day-36-ex4',
      prompt: `Should deleted employees hard-delete or soft-delete? Pick one for this project and name two API consequences.`,
      solution: {
        explanation: `Prefer soft-delete (deactivated_at). Consequences: list endpoints default to active-only with an HR filter for inactive; leave history and audit FKs remain valid; login should fail for deactivated users even if the password is correct.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Designing endpoints ad hoc each day so error shapes and role names drift (Employee vs employee vs staff).`,
      correction: `Freeze the envelope, role literals and resource map on Day 36; treat changes as versioned contract updates.`,
    },
    {
      mistake: `Putting payroll, SSO and a React admin UI in the same milestone as leave approvals.`,
      correction: `Keep the written out-of-scope list visible; ship a thin vertical slice that demos auth → leave → audit.`,
    },
    {
      mistake: `Assuming manager role alone authorizes any approval.`,
      correction: `Always combine role permission with reporting-line or hr_admin bypass checks.`,
    },
    {
      mistake: `Using 401 for "signed in but not allowed" and 403 for "bad password".`,
      correction: `401 = unauthenticated; 403 = authenticated without permission; 404 when you must not reveal existence.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-36-q1',
      topic: 'system-design',
      question: `How do you scope an MVP backend for an HR leave system?`,
      answer: `Define in/out of scope explicitly, pick a small role set, freeze resource URLs and error contracts, model the leave state machine first, and defer payroll/SSO/UI. Deliver a vertical slice: auth, one employee, one leave approve path, audit row.`,
    },
    {
      id: 'day-36-q2',
      topic: 'http-and-apis',
      question: `When should workflow transitions be POST sub-resources instead of PATCH on the entity?`,
      answer: `When the change is a domain command with invariants and side effects (approve, reject, publish). Sub-resources clarify intent, authorization and idempotency; PATCH suits partial field updates without a state machine.`,
    },
    {
      id: 'day-36-q3',
      topic: 'express-and-nest',
      question: `How should API permission checks be structured across handlers?`,
      answer: `Centralize a permission matrix and resource ownership helpers used by guards/middleware. Handlers stay thin; services enforce invariants. Never rely on hiding buttons in a UI.`,
    },
    {
      id: 'day-36-q4',
      topic: 'system-design',
      question: `Why separate users from employees tables?`,
      answer: `Authentication lifecycle differs from HR employment lifecycle: contractors, future hires, shared inboxes and deactivation rules. Linking via user_id keeps login concerns and HR attributes independently evolvable.`,
    },
  ],
} satisfies LessonContent;
