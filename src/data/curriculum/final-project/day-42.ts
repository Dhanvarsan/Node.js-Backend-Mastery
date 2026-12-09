import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Implement POST /leave-requests/:id/approve and /reject as transactional workflows.`,
    `Lock the leave request and leave_balances row so concurrent approvals cannot double-spend days.`,
    `Re-validate state machine, manager ownership, overlap and remaining balance inside the transaction.`,
    `Deduct used_days only on approve; write audit_events in the same transaction.`,
    `Support Idempotency-Key on approve to make client retries safe.`,
    `Return 409 on illegal state transitions and 422 on insufficient balance at approval time.`,
    `Enqueue notification stubs only after commit (outbox or post-commit hook).`,
  ],
  sections: [
    {
      id: 'approval-transaction',
      title: `Approve inside one transaction`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Day 42 is the correctness climax of the HR project. Approving leave must atomically: (1) load leave request FOR UPDATE, (2) ensure status is pending, (3) authorize actor, (4) lock the balance row FOR UPDATE, (5) ensure used + days <= entitled (Day 41 already reserved pending at submit; this re-check under the lock stops races between concurrent approves), (6) update status to approved, (7) increment used_days, (8) insert audit. Any failure rolls back entirely. Reject skips balance mutation but still audits — and frees the pending reservation for other submits.`,
        },
        {
          kind: 'code',
          example: {
            title: `Transactional approve (pseudocode runnable as pure function demo)`,
            language: 'typescript',
            code: `type LeaveRow = { id: string; status: string; employeeId: string; days: number; leaveTypeId: string; year: number };
type BalanceRow = { entitled: number; used: number };
type Actor = { role: string; employeeId: string | null; userId: string };

type TxResult =
  | { ok: true; used: number; status: 'approved' }
  | { ok: false; code: string };

function approveInTx(
  actor: Actor,
  leave: LeaveRow,
  subjectManagerId: string | null,
  balance: BalanceRow,
): TxResult {
  if (leave.status !== 'pending') return { ok: false, code: 'LEAVE_STATE_CONFLICT' };
  const allowed =
    actor.role === 'hr_admin' ||
    (actor.role === 'manager' && actor.employeeId === subjectManagerId);
  if (!allowed) return { ok: false, code: 'FORBIDDEN' };
  if (balance.used + leave.days > balance.entitled) return { ok: false, code: 'INSUFFICIENT_BALANCE' };
  return { ok: true, used: balance.used + leave.days, status: 'approved' };
}

console.log(JSON.stringify(approveInTx(
  { role: 'manager', employeeId: 'm1', userId: 'u1' },
  { id: 'L1', status: 'pending', employeeId: 'e1', days: 2, leaveTypeId: 't', year: 2026 },
  'm1',
  { entitled: 20, used: 19 },
)));
console.log(approveInTx(
  { role: 'manager', employeeId: 'm1', userId: 'u1' },
  { id: 'L1', status: 'approved', employeeId: 'e1', days: 2, leaveTypeId: 't', year: 2026 },
  'm1',
  { entitled: 20, used: 10 },
).ok);`,
            expectedOutput: `{"ok":false,"code":"INSUFFICIENT_BALANCE"}
false`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `SQL transaction sketch`,
            language: 'sql',
            code: `BEGIN;
SELECT id, status, employee_id, leave_type_id, days, start_date
FROM leave_requests WHERE id = $1 FOR UPDATE;

-- app checks status=pending, authorization, year

SELECT id, entitled_days, used_days
FROM leave_balances
WHERE employee_id = $2 AND leave_type_id = $3 AND year = $4
FOR UPDATE;

UPDATE leave_balances
SET used_days = used_days + $5
WHERE id = $6 AND used_days + $5 <= entitled_days;

UPDATE leave_requests
SET status = 'approved', updated_at = now()
WHERE id = $1 AND status = 'pending';

INSERT INTO audit_events (actor_user_id, action, entity_type, entity_id, payload)
VALUES ($7, 'leave.approve', 'leave_request', $1, jsonb_build_object('days', $5));

COMMIT;`,
            expectedOutput: `(COMMIT succeeds only if both UPDATEs affect 1 row; otherwise ROLLBACK → 409/422)`,
          },
        },
      ],
    },
    {
      id: 'concurrency-idempotency',
      title: `Concurrency and idempotency`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Two managers clicking approve (or a retry) must not increment used_days twice. Row locks serialize the critical section. Additionally, require Idempotency-Key on approve/reject: store key + response hash; replay on duplicate. The UPDATE ... AND status = 'pending' pattern makes the second commit a no-op that you translate into 409 or idempotent 200 if the same actor/key already succeeded.`,
        },
        {
          kind: 'code',
          example: {
            title: `Idempotency store behavior`,
            language: 'typescript',
            code: `type Stored = { key: string; status: number; body: string };
const store = new Map<string, Stored>();

function withIdempotency(key: string, run: () => { status: number; body: string }) {
  const hit = store.get(key);
  if (hit) return { ...hit, replayed: true };
  const result = run();
  store.set(key, { key, ...result });
  return { ...result, replayed: false };
}

const r1 = withIdempotency('idem_1', () => ({ status: 200, body: '{"status":"approved"}' }));
const r2 = withIdempotency('idem_1', () => ({ status: 200, body: '{"status":"approved"}' }));
console.log(r1.replayed, r1.body);
console.log(r2.replayed, r2.status);`,
            expectedOutput: `false {"status":"approved"}
true 200`,
          },
        },
      ],
    },
    {
      id: 'reject-and-notify',
      title: `Reject path and notifications`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Reject: FOR UPDATE leave, status pending → rejected, audit leave.reject with reason, no balance change.`,
            `Do not send email inside the DB transaction. Commit first, then queue (Day 30) or write outbox row in-tx and publish after.`,
            `Return the updated leave request JSON; include balance snapshot optional for HR clients.`,
            `Tests: concurrent approve with two connections — one wins, one 409; balance increases once.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Post-commit notification stub`,
            language: 'typescript',
            code: `type Job = { type: 'leave_approved_email'; leaveId: string };
const queue: Job[] = [];

function afterCommit(approved: boolean, leaveId: string) {
  if (approved) queue.push({ type: 'leave_approved_email', leaveId });
}

afterCommit(true, 'L1');
afterCommit(false, 'L2');
console.log(queue.length);
console.log(queue[0]?.type);`,
            expectedOutput: `1
leave_approved_email`,
          },
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-42-ex1',
      prompt: `Balance entitled 5, used 4. Pending leave for 2 days. What happens on approve and what status code?`,
      solution: {
        explanation: `INSUFFICIENT_BALANCE — 422. used would become 6 > 5. Transaction rolls back; leave stays pending (or you may auto-reject — prefer leave pending and return 422 so the manager can decide).`,
      },
    },
    {
      id: 'day-42-ex2',
      prompt: `Why is UPDATE leave_requests SET status='approved' WHERE id=$1 AND status='pending' safer than updating by id alone?`,
      solution: {
        explanation: `It encodes the state machine in SQL: if another transaction already changed status, rowCount=0 and you abort. Prevents lost updates even if application checks were raced.`,
        example: {
          title: `Optimistic state predicate`,
          language: 'typescript',
          code: `function applyApprove(rowCount: number): 'ok' | 'conflict' {
  return rowCount === 1 ? 'ok' : 'conflict';
}
console.log(applyApprove(1));
console.log(applyApprove(0));`,
          expectedOutput: `ok
conflict`,
        },
      },
    },
    {
      id: 'day-42-ex3',
      prompt: `Manager A retries approve after a network timeout; the first request actually committed. How does Idempotency-Key help?`,
      solution: {
        explanation: `The second request with the same key returns the stored 200 body without running the balance update again. Without it, a naive retry might 409 on state — still safe if transitions are guarded, but idempotency gives a cleaner client experience.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Updating balance and status in separate auto-commit statements.`,
      correction: `One transaction with FOR UPDATE; shared fate for both writes and audit.`,
    },
    {
      mistake: `Sending email before COMMIT, then rolling back the approval.`,
      correction: `Notify after commit or use a transactional outbox.`,
    },
    {
      mistake: `Authorizing only by role=manager without checking manager_id.`,
      correction: `Verify the subject reports to the actor (or hr_admin).`,
    },
    {
      mistake: `Catching unique constraint errors and returning 500.`,
      correction: `Map concurrency/state failures to 409 and business rule failures to 422.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-42-q1',
      topic: 'sql-and-data',
      question: `How do you implement a leave approval safely under concurrency?`,
      answer: `Begin a transaction, lock the leave request and balance rows, re-check invariants, update status and used_days with predicates, insert audit, commit. Use idempotency keys for retries.`,
    },
    {
      id: 'day-42-q2',
      topic: 'production',
      question: `Why combine idempotency keys with state-guarded UPDATEs?`,
      answer: `State guards protect correctness against double execution; idempotency keys improve client UX by replaying the first response when retries hit an already-finished command.`,
    },
    {
      id: 'day-42-q3',
      topic: 'system-design',
      question: `What belongs in the approval transaction vs after commit?`,
      answer: `In-tx: durable domain state (request, balance, audit/outbox). After commit: emails, cache busting, non-critical search indexing. Never make external I/O required for COMMIT success unless using proven dual-write patterns.`,
    },
    {
      id: 'day-42-q4',
      topic: 'http-and-apis',
      question: `Which status codes fit approve conflicts vs insufficient balance?`,
      answer: `409 for illegal/conflicting state transitions; 422 for understood request that violates business rules like balance; 403 for authorization failures; 404 if the actor must not learn the id exists.`,
    },
  ],
} satisfies LessonContent;
