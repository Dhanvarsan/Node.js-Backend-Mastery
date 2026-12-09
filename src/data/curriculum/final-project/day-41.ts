import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `List leave types and read leave balances for self (employee) or any employee (hr_admin).`,
    `Create leave requests as draft or submit directly to pending with validated date ranges and day counts.`,
    `Compute requested days as inclusive calendar days for v1 (holiday/business-day calendars are out of scope).`,
    `Reject submissions that exceed remaining balance or overlap pending/approved requests.`,
    `Enforce that employees only create leave for themselves unless hr_admin acting on behalf.`,
    `Expose GET /leave-requests with role-aware filters (self, team pending, all).`,
    `Prepare idempotent submit transitions for Day 42 approvals.`,
  ],
  sections: [
    {
      id: 'balances-and-types',
      title: `Leave types and balances`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Day 41 implements the employee-facing leave path up to pending. GET /leave-types returns ANNUAL, SICK, etc. GET /employees/:id/leave-balances returns entitled, used and remaining for a year (default current). v1 policy (locked for Days 41–42): reserve pending at submit and re-check at approve. Remaining = entitled_days - used_days - SUM(pending days). Submitting 5 days reduces available headroom until reject/cancel frees it — implement via a SQL sum of pending days (or a reserved_days column). Day 42 approve still checks used + this_request.days <= entitled under a row lock so concurrent approvals cannot overspend. Do not ship the weaker "entitled - used only at submit" path in v1; it allows two pending requests to over-commit.`,
        },
        {
          kind: 'code',
          example: {
            title: `Remaining days with pending reservation`,
            language: 'typescript',
            code: `function remaining(entitled: number, used: number, pending: number): number {
  return entitled - used - pending;
}

function canSubmit(entitled: number, used: number, pending: number, days: number): boolean {
  return days > 0 && remaining(entitled, used, pending) >= days;
}

console.log(remaining(20, 5, 3));
console.log(canSubmit(20, 5, 3, 12));
console.log(canSubmit(20, 5, 3, 13));`,
            expectedOutput: `12
true
false`,
          },
        },
      ],
    },
    {
      id: 'create-and-submit',
      title: `Create and submit leave requests`,
      blocks: [
        {
          kind: 'paragraph',
          text: `POST /leave-requests body: leaveTypeId, startDate, endDate, reason?, submit?: boolean. Compute days server-side — never trust the client day count alone (accept optional hint but recalculate). v1 day policy: inclusive calendar days only (days = end - start + 1). Holiday calendars and business-day skipping are explicitly out of scope — do not half-implement both. Half-days can wait. Status becomes draft or pending. POST /leave-requests/:id/submit moves draft → pending with the same validations.`,
        },
        {
          kind: 'code',
          example: {
            title: `Inclusive day count + overlap detection`,
            language: 'typescript',
            code: `function inclusiveDays(start: string, end: string): number {
  const s = Date.parse(start + 'T00:00:00Z');
  const e = Date.parse(end + 'T00:00:00Z');
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) throw new Error('INVALID_RANGE');
  return Math.floor((e - s) / 86_400_000) + 1;
}

type Existing = { start: string; end: string; status: string };

function overlaps(aStart: string, aEnd: string, rows: Existing[]): boolean {
  const active = new Set(['pending', 'approved']);
  return rows.some((r) => {
    if (!active.has(r.status)) return false;
    return aStart <= r.end && aEnd >= r.start;
  });
}

console.log(inclusiveDays('2026-06-01', '2026-06-01'));
console.log(inclusiveDays('2026-06-01', '2026-06-05'));
console.log(overlaps('2026-06-03', '2026-06-04', [
  { start: '2026-06-01', end: '2026-06-03', status: 'pending' },
]));
console.log(overlaps('2026-06-10', '2026-06-11', [
  { start: '2026-06-01', end: '2026-06-03', status: 'pending' },
]));`,
            expectedOutput: `1
5
true
false`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `SubmitLeave use-case sketch`,
            language: 'typescript',
            code: `type SubmitResult =
  | { ok: true; status: 'pending'; days: number }
  | { ok: false; code: 'INSUFFICIENT_BALANCE' | 'OVERLAP' | 'INVALID_RANGE' | 'FORBIDDEN' };

function submitLeave(input: {
  actorEmployeeId: string;
  subjectEmployeeId: string;
  actorRole: string;
  entitled: number; used: number; pending: number;
  start: string; end: string;
  existing: { start: string; end: string; status: string }[];
}): SubmitResult {
  if (input.actorRole !== 'hr_admin' && input.actorEmployeeId !== input.subjectEmployeeId) {
    return { ok: false, code: 'FORBIDDEN' };
  }
  let days: number;
  try {
    const s = Date.parse(input.start + 'T00:00:00Z');
    const e = Date.parse(input.end + 'T00:00:00Z');
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return { ok: false, code: 'INVALID_RANGE' };
    days = Math.floor((e - s) / 86_400_000) + 1;
  } catch {
    return { ok: false, code: 'INVALID_RANGE' };
  }
  const active = input.existing.filter((r) => r.status === 'pending' || r.status === 'approved');
  if (active.some((r) => input.start <= r.end && input.end >= r.start)) return { ok: false, code: 'OVERLAP' };
  if (input.entitled - input.used - input.pending < days) return { ok: false, code: 'INSUFFICIENT_BALANCE' };
  return { ok: true, status: 'pending', days };
}

console.log(submitLeave({
  actorEmployeeId: 'e1', subjectEmployeeId: 'e1', actorRole: 'employee',
  entitled: 20, used: 18, pending: 0, start: '2026-07-01', end: '2026-07-05', existing: [],
}).ok);
console.log((submitLeave({
  actorEmployeeId: 'e1', subjectEmployeeId: 'e1', actorRole: 'employee',
  entitled: 20, used: 18, pending: 0, start: '2026-07-01', end: '2026-07-01', existing: [],
}) as { days?: number }).days);`,
            expectedOutput: `false
1`,
          },
        },
      ],
    },
    {
      id: 'listing-leave',
      title: `Listing and cancel`,
      blocks: [
        {
          kind: 'list',
          items: [
            `GET /leave-requests?status=pending — managers see team; HR sees all; employees see self.`,
            `POST /leave-requests/:id/cancel — allowed for draft/pending by owner or HR; sets cancelled; frees pending reservation.`,
            `Response includes days, status, leaveType, employeeId, dates — no internal column leakage.`,
            `Validate ISO dates (YYYY-MM-DD) only; reject datetime strings with zones to avoid off-by-one.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-41-ex1',
      prompt: `Client sends days: 2 but startDate 2026-01-01 and endDate 2026-01-05. What does the server store?`,
      solution: {
        explanation: `Store server-computed inclusive days = 5. Ignore or warn on client days; never trust client arithmetic for balance checks.`,
      },
    },
    {
      id: 'day-41-ex2',
      prompt: `Implement policy: pending leave reserves balance. Employee has entitled 10, used 0, one pending of 6. Can they submit 5 more days?`,
      solution: {
        explanation: `No. remaining = 10 - 0 - 6 = 4; 5 > 4 → INSUFFICIENT_BALANCE (422).`,
        example: {
          title: `Reservation check`,
          language: 'typescript',
          code: `const entitled = 10, used = 0, pending = 6, days = 5;
console.log(entitled - used - pending >= days);`,
          expectedOutput: `false`,
        },
      },
    },
    {
      id: 'day-41-ex3',
      prompt: `Write SQL to sum pending days for an employee and leave type in 2026.`,
      solution: {
        explanation: `Filter leave_requests by employee, type, status pending, and year overlap with 2026 (or require start_date year = 2026 for v1).`,
        example: {
          title: `Pending days sum`,
          language: 'sql',
          code: `SELECT COALESCE(SUM(days), 0) AS pending_days
FROM leave_requests
WHERE employee_id = $1
  AND leave_type_id = $2
  AND status = 'pending'
  AND EXTRACT(YEAR FROM start_date) = 2026;`,
          expectedOutput: ` pending_days
--------------
            6`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Trusting client-provided days and only validating start/end loosely.`,
      correction: `Recompute days on the server; CHECK end >= start in DB.`,
    },
    {
      mistake: `Allowing employees to create leave for arbitrary employeeId in the body.`,
      correction: `Force subject = actor.employeeId unless hr_admin.`,
    },
    {
      mistake: `No overlap check leading to double-booked approved leave.`,
      correction: `Reject overlapping pending/approved ranges before insert/submit.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-41-q1',
      topic: 'http-and-apis',
      question: `Why recalculate leave duration on the server?`,
      answer: `Clients can be buggy or malicious. Balance and overlap logic depend on a canonical day count derived from dates and company policy (calendar vs business days).`,
    },
    {
      id: 'day-41-q2',
      topic: 'sql-and-data',
      question: `How do you stop overlapping leave requests?`,
      answer: `Application conflict query inside a transaction, and/or a PostgreSQL exclusion constraint on employee_id + daterange for active statuses.`,
    },
    {
      id: 'day-41-q3',
      topic: 'system-design',
      question: `Should pending leave reserve balance?`,
      answer: `Yes for this project's v1: sum pending at submit and re-check used + days <= entitled at approve. Reserving prevents over-commit when multiple requests await approval. A non-reserving policy is a different product choice and must not be mixed into the same codebase without updating Day 42.`,
    },
  ],
} satisfies LessonContent;
