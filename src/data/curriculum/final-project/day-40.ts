import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Implement department CRUD for hr_admin and read access for authenticated roles.`,
    `Support optional parent_department_id for org hierarchy without cycles.`,
    `Expose reporting lines via employees.manager_id and a team listing endpoint.`,
    `Build GET /departments/:id/tree (or /org-tree) with a bounded recursive CTE.`,
    `Reassign employees between departments safely and audit the change.`,
    `Prevent deleting/deactivating departments that still have active employees without a reassignment plan.`,
    `Connect manager role to department/team queries used by leave approvals tomorrow.`,
  ],
  sections: [
    {
      id: 'departments-api',
      title: `Departments as first-class resources`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Departments group employees and optionally nest (Engineering → Platform). Day 40 implements GET/POST/PATCH for departments and ties employees.department_id to those rows. Managers are people (employees.manager_id), not a field on departments — though you may store a department head as head_employee_id as an optional enhancement. Keep v1: parent hierarchy + employee manager edges.`,
        },
        {
          kind: 'code',
          example: {
            title: `Create department with cycle guard on parent`,
            language: 'typescript',
            code: `type Dept = { id: string; parentId: string | null };

function wouldCreateCycle(depts: Dept[], id: string, newParentId: string | null): boolean {
  if (newParentId === null) return false;
  if (newParentId === id) return true;
  const byId = new Map(depts.map((d) => [d.id, d]));
  let cur: string | null = newParentId;
  const seen = new Set<string>();
  while (cur) {
    if (cur === id) return true;
    if (seen.has(cur)) return true;
    seen.add(cur);
    cur = byId.get(cur)?.parentId ?? null;
  }
  return false;
}

const depts: Dept[] = [
  { id: 'eng', parentId: null },
  { id: 'platform', parentId: 'eng' },
  { id: 'data', parentId: 'eng' },
];
console.log(wouldCreateCycle(depts, 'eng', 'platform'));
console.log(wouldCreateCycle(depts, 'data', 'platform'));
console.log(wouldCreateCycle(depts, 'platform', null));`,
            expectedOutput: `true
false
false`,
          },
        },
      ],
    },
    {
      id: 'reporting-lines',
      title: `Reporting lines and team lists`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Leave approvals (Day 42) need a crisp definition of "my team". v1 uses direct reports only: employees.manager_id = actor.employeeId. Skip recursive skip-level approvals unless you have time — document the limitation. Provide GET /employees?managerId=me or GET /me/team as a convenience that applies the same filter.`,
        },
        {
          kind: 'code',
          example: {
            title: `Direct reports query helper`,
            language: 'sql',
            code: `-- :managerEmployeeId from JWT employeeId
SELECT id, full_name, job_title, department_id
FROM employees
WHERE manager_id = $1
  AND deactivated_at IS NULL
ORDER BY full_name ASC, id ASC
LIMIT 50;`,
            expectedOutput: `(rows of active direct reports; empty if none)`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `isManagerOf predicate`,
            language: 'typescript',
            code: `type Emp = { id: string; managerId: string | null };

function isManagerOf(managerId: string, subject: Emp): boolean {
  return subject.managerId === managerId;
}

function canApproveLeave(actorRole: string, actorEmployeeId: string | null, subject: Emp): boolean {
  if (actorRole === 'hr_admin') return true;
  if (actorRole !== 'manager' || !actorEmployeeId) return false;
  return isManagerOf(actorEmployeeId, subject);
}

console.log(canApproveLeave('manager', 'm1', { id: 'e1', managerId: 'm1' }));
console.log(canApproveLeave('manager', 'm1', { id: 'e2', managerId: 'm9' }));
console.log(canApproveLeave('hr_admin', null, { id: 'e2', managerId: 'm9' }));`,
            expectedOutput: `true
false
true`,
          },
        },
      ],
    },
    {
      id: 'org-tree',
      title: `Department tree with a recursive CTE`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Subtree under a department`,
            language: 'sql',
            code: `WITH RECURSIVE subtree AS (
  SELECT id, name, parent_department_id, 0 AS depth
  FROM departments
  WHERE id = $1 AND deactivated_at IS NULL
  UNION ALL
  SELECT d.id, d.name, d.parent_department_id, s.depth + 1
  FROM departments d
  JOIN subtree s ON d.parent_department_id = s.id
  WHERE d.deactivated_at IS NULL AND s.depth < 20
)
SELECT id, name, depth FROM subtree ORDER BY depth, name;`,
            expectedOutput: `(root depth 0, then children; depth cap prevents runaway cycles)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Always bound recursion (depth < 20) even with cycle checks — defense in depth.`,
            `API response: nested children array built in the service from flat CTE rows, or flat list with parentId — pick one contract.`,
            `Cache trees only if measured hot; v1 can compute on read.`,
          ],
        },
      ],
    },
    {
      id: 'reassign-and-deactivate',
      title: `Reassignment and department deactivation`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Moving an employee: PATCH department_id and/or manager_id in one transaction; write audit payload { from, to }. Deactivating a department: reject if any active employees still reference it (409 DEPARTMENT_NOT_EMPTY), or support a reassignToDepartmentId argument that updates employees first. Prefer explicit reassignment for teachability.`,
        },
        {
          kind: 'code',
          example: {
            title: `deactivateDepartment policy`,
            language: 'typescript',
            code: `function canDeactivateDepartment(activeEmployeeCount: number): { ok: true } | { ok: false; code: string } {
  if (activeEmployeeCount > 0) return { ok: false, code: 'DEPARTMENT_NOT_EMPTY' };
  return { ok: true };
}
console.log(canDeactivateDepartment(3).ok === false ? 'block' : 'allow');
console.log(canDeactivateDepartment(0).ok ? 'allow' : 'block');`,
            expectedOutput: `block
allow`,
          },
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-40-ex1',
      prompt: `User tries to set platform.parent_department_id = data while data.parent = platform. How do you detect this on update?`,
      solution: {
        explanation: `Walk ancestors from the proposed parent; if you encounter the node being updated, reject with 422 DEPARTMENT_CYCLE. Also reject parentId === id. Mirror the wouldCreateCycle helper in the service before UPDATE.`,
      },
    },
    {
      id: 'day-40-ex2',
      prompt: `Should GET /departments/:id/tree be available to employees or only HR? Justify.`,
      solution: {
        explanation: `Either is fine if documented. Reasonable default: any authenticated user may read the active org tree (helps leave UX), but only hr_admin mutates departments. Hide deactivated nodes from non-HR.`,
      },
    },
    {
      id: 'day-40-ex3',
      prompt: `Write acceptance criteria for reassigning an employee to a new manager.`,
      solution: {
        explanation: `Given hr_admin and active employee E reporting to M1, When PATCH managerId=M2, Then E.manager_id is M2, audit employee.manager_change recorded, and M2 sees E in team list while M1 does not. Reject if M2 is E themselves or deactivated.`,
        example: {
          title: `Manager change audit payload`,
          language: 'json',
          code: `{
  "action": "employee.manager_change",
  "entityType": "employee",
  "entityId": "cccccccc-cccc-cccc-cccc-cccccccccccc",
  "payload": {
    "fromManagerId": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    "toManagerId": "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee"
  }
}`,
          expectedOutput: `(audit row persisted; GET /audit-events?entityId=... includes this action)`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Storing only department head and using that for leave approval of everyone in the department.`,
      correction: `Use employees.manager_id for approvals unless you explicitly design department-head semantics and nested membership rules.`,
    },
    {
      mistake: `Unbounded recursive CTE without depth limit.`,
      correction: `Cap depth and prevent cycles on write.`,
    },
    {
      mistake: `Deleting departments with ON DELETE SET NULL silently orphaning org structure mid-demo.`,
      correction: `Soft-deactivate with explicit emptiness checks; audit the action.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-40-q1',
      topic: 'sql-and-data',
      question: `How do you query an organization tree in PostgreSQL?`,
      answer: `Use a recursive CTE from a root department, joining parent_department_id, with a depth limit. Optionally materialize paths with ltree for heavy read workloads.`,
    },
    {
      id: 'day-40-q2',
      topic: 'system-design',
      question: `Direct-report vs department-based approval: trade-offs?`,
      answer: `Direct reports are simple and precise for small teams. Department-based approval scales when managers own orgs but needs clear membership and deputy rules. Many HR systems combine both with routing policies.`,
    },
    {
      id: 'day-40-q3',
      topic: 'sql-and-data',
      question: `How do you prevent cycles in a self-referential parent_id table?`,
      answer: `On write, walk ancestors (or use a recursive query) to ensure the new parent is not the node or its descendant; add a CHECK that parent_id <> id; consider triggers for defense.`,
    },
  ],
} satisfies LessonContent;
