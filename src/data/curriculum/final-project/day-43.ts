import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Write audit events for employee, department and leave mutations with actor, action, entity and payload.`,
    `Implement GET /audit-events filtered by entityType, entityId, actor and time range with pagination.`,
    `Build GET /reports/leave-summary aggregating usage by department and leave type for a year.`,
    `Restrict audit and reports to hr_admin (and optionally managers for their team subset).`,
    `Keep audit append-only; never update historical payloads in place.`,
    `Design report queries that use indexes and avoid full-table scans on large leave_requests.`,
    `Export-friendly JSON (and optional CSV serialization) for demo stakeholders.`,
  ],
  sections: [
    {
      id: 'audit-write-path',
      title: `Writing audit history`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Every sensitive mutation from Days 39–42 should already insert audit_events inside the same transaction. Day 43 standardizes the action vocabulary, read APIs and reports. Actions use dot names: employee.create, employee.deactivate, employee.manager_change, department.create, leave.submit, leave.approve, leave.reject, leave.cancel. Payload is jsonb with before/after or field diffs — enough to explain what changed without storing secrets.`,
        },
        {
          kind: 'code',
          example: {
            title: `audit() helper`,
            language: 'typescript',
            code: `type AuditInput = {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  payload: Record<string, unknown>;
};

function auditRow(input: AuditInput) {
  return {
    ...input,
    createdAt: new Date('2026-06-15T10:00:00Z').toISOString(),
  };
}

console.log(JSON.stringify(auditRow({
  actorUserId: '22222222-2222-2222-2222-222222222222',
  action: 'leave.approve',
  entityType: 'leave_request',
  entityId: 'l1',
  payload: { days: 2, employeeId: 'cccccccc-cccc-cccc-cccc-cccccccccccc' },
})));`,
            expectedOutput: `{"actorUserId":"22222222-2222-2222-2222-222222222222","action":"leave.approve","entityType":"leave_request","entityId":"l1","payload":{"days":2,"employeeId":"cccccccc-cccc-cccc-cccc-cccccccccccc"},"createdAt":"2026-06-15T10:00:00.000Z"}`,
          },
        },
      ],
    },
    {
      id: 'audit-read-api',
      title: `Querying audit events`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Filtered audit page`,
            language: 'sql',
            code: `SELECT id, actor_user_id, action, entity_type, entity_id, payload, created_at
FROM audit_events
WHERE entity_type = $1
  AND entity_id = $2
  AND created_at < COALESCE($3, 'infinity')
ORDER BY created_at DESC, id DESC
LIMIT $4;`,
            expectedOutput: `(newest events first; pass previous created_at/id as keyset cursor)`,
          },
        },
        {
          kind: 'list',
          items: [
            `GET /audit-events?entityType=leave_request&entityId=... — HR only.`,
            `GET /leave-requests/:id/history can be a facade over the same table.`,
            `Redact payload fields if any PII beyond what HR may see — for this project keep payloads HR-safe by construction.`,
            `Pagination required; audit tables grow forever.`,
          ],
        },
      ],
    },
    {
      id: 'leave-reports',
      title: `Leave summary report`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Reports answer stakeholder questions: how much annual leave was approved per department this year? Aggregate from leave_requests joined to employees and departments where status = 'approved' and start_date falls in the year. Explicitly exclude draft, pending, rejected and cancelled rows so totals are not double-counted or inflated by unfinished workflows. Do not scan audit_events for totals — audit is evidence; leave_requests + balances are facts for metrics.`,
        },
        {
          kind: 'code',
          example: {
            title: `Leave summary aggregation`,
            language: 'sql',
            code: `SELECT d.name AS department,
       lt.code AS leave_type,
       COUNT(*) AS approved_requests,
       SUM(lr.days) AS days_approved
FROM leave_requests lr
JOIN employees e ON e.id = lr.employee_id
JOIN departments d ON d.id = e.department_id
JOIN leave_types lt ON lt.id = lr.leave_type_id
WHERE lr.status = 'approved'
  AND lr.start_date >= DATE '2026-01-01'
  AND lr.start_date < DATE '2027-01-01'
GROUP BY d.name, lt.code
ORDER BY d.name, lt.code;`,
            expectedOutput: ` department  | leave_type | approved_requests | days_approved
-------------+------------+-------------------+---------------
 Engineering | ANNUAL     |                 3 |          12.0`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `CSV serialization for demo export`,
            language: 'typescript',
            code: `type Row = { department: string; leaveType: string; days: number };

function toCsv(rows: Row[]): string {
  const header = 'department,leaveType,days';
  const lines = rows.map((r) => [r.department, r.leaveType, String(r.days)].join(','));
  return [header, ...lines].join('\n');
}

console.log(toCsv([
  { department: 'Engineering', leaveType: 'ANNUAL', days: 12 },
  { department: 'HR', leaveType: 'ANNUAL', days: 4 },
]));`,
            expectedOutput: `department,leaveType,days
Engineering,ANNUAL,12
HR,ANNUAL,4`,
          },
        },
      ],
    },
    {
      id: 'access-and-perf',
      title: `Access control and performance`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Guards: audit:read and reports:run → hr_admin only in v1.`,
            `Optional: managers get leave summary restricted to their direct reports via AND e.manager_id = $actorEmployeeId.`,
            `Index leave_requests(status, start_date) or (start_date) WHERE status='approved' if EXPLAIN shows seq scans.`,
            `Materialized views are unnecessary until data volume demands them — mention as a later optimization.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-43-ex1',
      prompt: `Should correcting a mistaken leave.approve rewrite the audit row? What instead?`,
      solution: {
        explanation: `Never rewrite. Add compensating actions (e.g. leave.approval_reversed) in a new transaction that adjusts balance per policy, and leave the original approve event intact.`,
      },
    },
    {
      id: 'day-43-ex2',
      prompt: `Write a query for all leave.approve events by a given manager user id in June 2026.`,
      solution: {
        example: {
          title: `Actor-filtered audit`,
          language: 'sql',
          code: `SELECT entity_id, payload, created_at
FROM audit_events
WHERE actor_user_id = $1
  AND action = 'leave.approve'
  AND created_at >= TIMESTAMPTZ '2026-06-01'
  AND created_at < TIMESTAMPTZ '2026-07-01'
ORDER BY created_at;`,
          expectedOutput: `(0..n approval events for that actor in June)`,
        },
        explanation: `Filter audit_events by actor, action and time range; paginate in the API.`,
      },
    },
    {
      id: 'day-43-ex3',
      prompt: `Why not compute days_approved by counting audit leave.approve payloads alone?`,
      solution: {
        explanation: `Audit may include failed attempts you chose to log, retries, or compensating events; payloads can evolve. Authoritative totals come from leave_requests current state (or a dedicated accounting table).`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Logging passwords, tokens or full authorization headers into audit payload.`,
      correction: `Store domain field changes only; never secrets.`,
    },
    {
      mistake: `UPDATE audit_events SET payload = ... to fix typos.`,
      correction: `Append compensating events; treat history as immutable.`,
    },
    {
      mistake: `Unbounded GET /audit-events for "the whole company".`,
      correction: `Require filters and max page size; prefer entity-scoped history in UX.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-43-q1',
      topic: 'system-design',
      question: `How do you design an audit trail for an HR leave system?`,
      answer: `Append-only events with actor, action, entity and jsonb payload written in the same transaction as the mutation. Provide filtered, paginated read APIs for compliance; do not overwrite history.`,
    },
    {
      id: 'day-43-q2',
      topic: 'sql-and-data',
      question: `Difference between operational tables and audit for reporting?`,
      answer: `Operational tables (leave_requests, balances) hold current business truth for aggregates. Audit explains who changed what and when. Reports should aggregate operational facts unless the question is explicitly about actor activity.`,
    },
    {
      id: 'day-43-q3',
      topic: 'production',
      question: `What retention concerns exist for audit_events?`,
      answer: `Tables grow without bound; define retention/archival policy, partition by time if needed, and ensure exports/backups meet compliance without keeping secrets in payloads.`,
    },
  ],
} satisfies LessonContent;
