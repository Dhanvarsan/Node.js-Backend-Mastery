import type { Quiz } from '../../../types';

/** Module 5 quiz. Increment `version` whenever questions or correct answers change. */
export const quiz = {
  id: 'quiz-final-project',
  moduleId: 'final-project',
  title: 'Final Project: HR Management System Quiz',
  version: 1,
  questions: [
    {
      id: 'fp-q1',
      prompt: 'In the HR project permission model, what must a manager check beyond having the manager role before approving leave?',
      choices: [
        { id: 'a', text: 'That the client sent role=manager in the JSON body.' },
        { id: 'b', text: 'That the leave requester reports to them (or hr_admin bypass applies).' },
        { id: 'c', text: 'That the employee works in any department.' },
        { id: 'd', text: 'That the JWT is older than 24 hours.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Role grants the coarse action; ownership/reporting-line checks authorize the specific leave request.',
    },
    {
      id: 'fp-q2',
      prompt: 'Why keep users and employees as separate tables?',
      choices: [
        { id: 'a', text: 'PostgreSQL cannot store emails and names in one row.' },
        { id: 'b', text: 'Authentication lifecycle differs from HR employment attributes and onboarding timing.' },
        { id: 'c', text: 'JWT libraries require two tables.' },
        { id: 'd', text: 'Employees must never have login access.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Link via user_id when ready; auth role and HR profile evolve independently.',
    },
    {
      id: 'fp-q3',
      prompt: 'Which HTTP status best fits approving a leave request that is already approved?',
      choices: [
        { id: 'a', text: '200 with a silent no-op and no audit.' },
        { id: 'b', text: '401 Unauthorized.' },
        { id: 'c', text: '409 Conflict (LEAVE_STATE_CONFLICT).' },
        { id: 'd', text: '204 No Content without checking state.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Illegal state transitions are conflicts; idempotent replay with the same Idempotency-Key may still return the first 200.',
    },
    {
      id: 'fp-q4',
      prompt: 'Where should used_days be incremented during leave approval?',
      choices: [
        { id: 'a', text: 'In the same database transaction that marks the request approved.' },
        { id: 'b', text: 'In a setTimeout after sending the HTTP response.' },
        { id: 'c', text: 'Only in the React admin UI local state.' },
        { id: 'd', text: 'In a CSV file on the API server disk.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'Balance mutation and status change must commit or roll back together under row locks.',
    },
    {
      id: 'fp-q5',
      prompt: 'What is the preferred way to expose "approve leave" in the API contract?',
      choices: [
        { id: 'a', text: 'PATCH /leave-requests/:id with arbitrary { status: "approved" } from any client.' },
        { id: 'b', text: 'GET /leave-requests/:id/approve so browsers can prefetch it.' },
        { id: 'c', text: 'POST /leave-requests/:id/approve as a workflow command.' },
        { id: 'd', text: 'DELETE /leave-requests/:id to mean approved.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Sub-resource POSTs model domain commands with authz, idempotency and audit verbs clearly.',
    },
    {
      id: 'fp-q6',
      prompt: 'A client sends startDate, endDate and days: 2, but the inclusive range is five days. What should the server do?',
      choices: [
        { id: 'a', text: 'Trust days: 2 because the client knows best.' },
        { id: 'b', text: 'Recompute days from dates and use the server value for validation and storage.' },
        { id: 'c', text: 'Reject every request that includes a days field.' },
        { id: 'd', text: 'Average the client and server day counts.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Never trust client arithmetic for balance-critical fields; recompute policy-compliant duration.',
    },
    {
      id: 'fp-q7',
      prompt: 'Why is UNIQUE (employee_id, leave_type_id, year) on leave_balances important?',
      choices: [
        { id: 'a', text: 'It allows multiple balance rows so concurrency is easier.' },
        { id: 'b', text: 'It ensures approvals update a single deterministic balance row per type/year.' },
        { id: 'c', text: 'PostgreSQL requires three-column unique keys on every table.' },
        { id: 'd', text: 'It replaces the need for foreign keys.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Uniqueness prevents split balances and makes FOR UPDATE locking straightforward.',
    },
    {
      id: 'fp-q8',
      prompt: 'How should audit_events be treated after a mistaken approval?',
      choices: [
        { id: 'a', text: 'UPDATE the audit row to pretend it never happened.' },
        { id: 'b', text: 'DELETE FROM audit_events WHERE action = \'leave.approve\'.' },
        { id: 'c', text: 'Append compensating events; keep history immutable.' },
        { id: 'd', text: 'Store audit only in application memory.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Append-only audit preserves evidence; corrections are new events plus domain fixes.',
    },
    {
      id: 'fp-q9',
      prompt: 'Employee token calls GET /employees (full directory). Expected result?',
      choices: [
        { id: 'a', text: '200 with every employee including password hashes.' },
        { id: 'b', text: '403 Forbidden (or a self-only filter — not the full HR directory).' },
        { id: 'c', text: '500 because employees cannot use HTTP.' },
        { id: 'd', text: '301 redirect to the company intranet.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Visibility is enforced server-side; employees do not receive the full directory in this design.',
    },
    {
      id: 'fp-q10',
      prompt: 'When should leave-approved email be sent relative to the DB transaction?',
      choices: [
        { id: 'a', text: 'Inside the transaction before COMMIT so it is "atomic".' },
        { id: 'b', text: 'After COMMIT (or via transactional outbox published after commit).' },
        { id: 'c', text: 'Before validating the leave request.' },
        { id: 'd', text: 'Never, because email is impossible from Node.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'External I/O before commit risks notifying about rolled-back approvals; outbox/after-commit is the pattern.',
    },
    {
      id: 'fp-q11',
      prompt: 'What do HR acceptance tests need for trustworthy CI runs?',
      choices: [
        { id: 'a', text: 'A shared laptop database with leftover manual data.' },
        { id: 'b', text: 'Deterministic seed data, isolated test DB, and assertions on status/error codes and side effects.' },
        { id: 'c', text: 'Only screenshot tests of Swagger UI.' },
        { id: 'd', text: 'Random UUIDs regenerated every assertion.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Day 44 harness: migrate hr_test, seed fixed ids, Supertest flows, assert durable outcomes.',
    },
    {
      id: 'fp-q12',
      prompt: '401 vs 403 on the HR API means:',
      choices: [
        { id: 'a', text: '401 authenticated but forbidden; 403 missing token.' },
        { id: 'b', text: '401 unauthenticated; 403 authenticated without permission.' },
        { id: 'c', text: 'They are interchangeable aliases for validation errors.' },
        { id: 'd', text: '401 means insufficient leave balance.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Standard HTTP semantics used throughout the project error contract.',
    },
    {
      id: 'fp-q13',
      prompt: 'A recursive department tree query should:',
      choices: [
        { id: 'a', text: 'Recurse forever to guarantee completeness.' },
        { id: 'b', text: 'Use a bounded recursive CTE and prevent cycles on write.' },
        { id: 'c', text: 'Be implemented only in the browser with no API.' },
        { id: 'd', text: 'Delete parent rows automatically when querying.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Depth caps and cycle checks keep org hierarchy queries safe.',
    },
    {
      id: 'fp-q14',
      prompt: 'Which item belongs on the HR API go-live checklist?',
      choices: [
        { id: 'a', text: 'Commit production JWT_SECRET to the repository for convenience.' },
        { id: 'b', text: 'Skip acceptance tests if the demo worked once on a laptop.' },
        { id: 'c', text: 'Record rollback image digest and run post-deploy smoke (ready, login, /me).' },
        { id: 'd', text: 'Disable health checks so Kubernetes rolls faster.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Release discipline from Day 45: smoke, rollback plan, no secrets in git.',
    },
    {
      id: 'fp-q15',
      prompt: 'Reports for days approved per department should aggregate primarily from:',
      choices: [
        { id: 'a', text: 'audit_events only, summing every leave.approve payload forever.' },
        { id: 'b', text: 'leave_requests (operational facts) joined to employees and departments.' },
        { id: 'c', text: 'JWT claim strings concatenated in Redis.' },
        { id: 'd', text: 'Random samples from application logs.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Audit explains who/when; operational tables hold current business truth for metrics.',
    },
  ],
} satisfies Quiz;
