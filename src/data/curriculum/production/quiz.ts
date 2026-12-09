import type { Quiz } from '../../../types';

/** Module 4 quiz. Increment `version` whenever questions or correct answers change. */
export const quiz = {
  id: 'quiz-production',
  moduleId: 'production',
  title: 'Production Concepts Quiz',
  version: 1,
  questions: [
    {
      id: 'prod-q1',
      prompt: 'When should a Node API validate its environment configuration?',
      choices: [
        { id: 'a', text: 'Lazily inside each request handler the first time a variable is read.' },
        { id: 'b', text: 'Once at process startup, failing boot if required values are missing or invalid.' },
        { id: 'c', text: 'Only in production; development should skip validation for speed.' },
        { id: 'd', text: 'Never; TypeScript types guarantee process.env shapes at runtime.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Boot-time schema validation fails fast with a clear error before traffic arrives. TypeScript does not check environment variables at runtime.',
    },
    {
      id: 'prod-q2',
      prompt: 'What is the main benefit of structured JSON logs with a request id?',
      choices: [
        { id: 'a', text: 'They shrink disk usage compared to plain text in all cases.' },
        { id: 'b', text: 'They make fields queryable and let you correlate every line for one request.' },
        { id: 'c', text: 'They replace the need for metrics and traces entirely.' },
        { id: 'd', text: 'They encrypt secrets automatically before shipping to the collector.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Stable fields and a correlation id turn logs into searchable incident timelines. Metrics/traces still matter; redaction is separate.',
    },
    {
      id: 'prod-q3',
      prompt: 'Why is labeling an HTTP metric with raw userId dangerous?',
      choices: [
        { id: 'a', text: 'Prometheus cannot store numeric labels.' },
        { id: 'b', text: 'It creates unbounded time-series cardinality and can overwhelm the metrics system.' },
        { id: 'c', text: 'User ids are always PII and illegal to process.' },
        { id: 'd', text: 'Dashboards cannot chart labeled metrics.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Each distinct userId is a new series. Prefer low-cardinality labels like method, route template and status.',
    },
    {
      id: 'prod-q4',
      prompt: 'What does singleflight (in-flight coalescing) prevent in a cache?',
      choices: [
        { id: 'a', text: 'TTL expiry.' },
        { id: 'b', text: 'A stampede of concurrent loaders for the same missed key.' },
        { id: 'c', text: 'The need for cache keys.' },
        { id: 'd', text: 'Network partitions between Redis nodes.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'When many requests miss at once, one loader runs and others await its result, protecting the origin.',
    },
    {
      id: 'prod-q5',
      prompt: 'A leave approval must update the database and send email. What should the HTTP handler do with the email?',
      choices: [
        { id: 'a', text: 'Send it inside the same DB transaction before commit.' },
        { id: 'b', text: 'Commit the DB changes, then enqueue an email job (or use an outbox).' },
        { id: 'c', text: 'Skip email for performance.' },
        { id: 'd', text: 'Open SMTP before validating the leave request.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Enqueue after commit (or transactional outbox) so workers never process rolled-back approvals and the HTTP path stays fast.',
    },
    {
      id: 'prod-q6',
      prompt: 'How do you make a money-moving POST safe under client retries?',
      choices: [
        { id: 'a', text: 'Tell clients never to retry anything.' },
        { id: 'b', text: 'Require an Idempotency-Key and persist/replay the first response; enforce uniqueness in storage.' },
        { id: 'c', text: 'Use GET instead of POST for payments.' },
        { id: 'd', text: 'Retry every failure ten times inside the server automatically.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Idempotency keys plus stored responses (and DB uniqueness) collapse duplicates into one side effect.',
    },
    {
      id: 'prod-q7',
      prompt: 'A rate limiter returns 429. Which header should it typically set?',
      choices: [
        { id: 'a', text: 'ETag' },
        { id: 'b', text: 'Location' },
        { id: 'c', text: 'Retry-After' },
        { id: 'd', text: 'WWW-Authenticate' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Retry-After tells clients how long to wait before trying again.',
    },
    {
      id: 'prod-q8',
      prompt: 'A readiness probe fails while a liveness probe succeeds. What should the orchestrator do?',
      choices: [
        { id: 'a', text: 'Restart the container immediately.' },
        { id: 'b', text: 'Stop sending traffic to the instance but leave it running.' },
        { id: 'c', text: 'Delete the Deployment.' },
        { id: 'd', text: 'Ignore both probes until midnight.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Failed readiness removes the instance from the service endpoints; liveness governs restarts.',
    },
    {
      id: 'prod-q9',
      prompt: 'Why prefer npm ci over npm install in CI?',
      choices: [
        { id: 'a', text: 'npm ci ignores the lockfile and always fetches latest majors.' },
        { id: 'b', text: 'npm ci installs exactly from the lockfile and fails if it is out of date.' },
        { id: 'c', text: 'npm install cannot run on Linux runners.' },
        { id: 'd', text: 'npm ci skips running tests.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Reproducible installs require the lockfile; ci enforces that contract.',
    },
    {
      id: 'prod-q10',
      prompt: 'During a rolling deploy, when is it safe to DROP a column?',
      choices: [
        { id: 'a', text: 'In the same release that stops writing it, while old pods may still run.' },
        { id: 'b', text: 'Only after every running instance no longer reads or writes that column (contract phase).' },
        { id: 'c', text: 'Before deploying any application code change.' },
        { id: 'd', text: 'Whenever the ORM migration generator suggests it.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Expand/contract: remove usage from all versions first, then drop.',
    },
    {
      id: 'prod-q11',
      prompt: 'Where should production secrets live?',
      choices: [
        { id: 'a', text: 'Committed .env files in the repo for convenience.' },
        { id: 'b', text: 'Hard-coded fallbacks in source when env is missing.' },
        { id: 'c', text: 'Runtime environment or a secret manager, never in git or images.' },
        { id: 'd', text: 'VITE_ public variables so the SPA can reuse them.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Secrets are injected at runtime and excluded from VCS and client bundles.',
    },
    {
      id: 'prod-q12',
      prompt: 'What is the RED method for request services?',
      choices: [
        { id: 'a', text: 'Replication, Encryption, Deduplication.' },
        { id: 'b', text: 'Rate, Errors, Duration.' },
        { id: 'c', text: 'Retries, ETags, DNS.' },
        { id: 'd', text: 'Readiness, Eligibility, Deployment.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'RED tracks traffic rate, error rate and latency duration for APIs.',
    },
    {
      id: 'prod-q13',
      prompt: 'Job systems usually provide which delivery guarantee by default?',
      choices: [
        { id: 'a', text: 'Exactly-once processing without any handler design.' },
        { id: 'b', text: 'At-least-once delivery, so handlers must be idempotent.' },
        { id: 'c', text: 'At-most-once with no retries ever.' },
        { id: 'd', text: 'Transactional email delivery receipts.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Crashes and visibility timeouts redeliver work; design for duplicates.',
    },
    {
      id: 'prod-q14',
      prompt: 'What should happen on SIGTERM in a well-behaved API process?',
      choices: [
        { id: 'a', text: 'Ignore it and wait for SIGKILL.' },
        { id: 'b', text: 'Mark not ready, drain in-flight work, close resources, then exit.' },
        { id: 'c', text: 'Delete the database to prevent corruption.' },
        { id: 'd', text: 'Spawn a child process and exit immediately.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Graceful shutdown drains traffic within the orchestrator grace period.',
    },
    {
      id: 'prod-q15',
      prompt: 'Best practice for promoting a release from staging to production?',
      choices: [
        { id: 'a', text: 'Rebuild from a developer laptop with npm start.' },
        { id: 'b', text: 'Retag :latest on the registry without recording digests.' },
        { id: 'c', text: 'Deploy the same image digest that passed staging, with env-specific config only.' },
        { id: 'd', text: 'Disable health checks so the rollout finishes faster.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Build once, promote the immutable artifact; change only configuration and secrets.',
    },
  ],
} satisfies Quiz;
