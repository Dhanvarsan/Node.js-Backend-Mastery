import type { LessonDiagram } from '../../../types';
import { compare, flow, graph, layers, sequence } from './helpers';

export const module4Diagrams: Record<string, Record<string, LessonDiagram>> = {
  'day-26': {
    'why-config': flow(
      'Config comes from the environment',
      'The same build runs in development and production. Values that change between environments stay outside the code.',
      [
        ['Build artifact', 'Same code everywhere'],
        ['Environment', 'PORT, DATABASE_URL, secrets'],
        ['Process start', 'Read process.env'],
        ['Validated config', 'Typed settings object'],
        ['App uses config', 'No scattered env reads'],
      ],
    ),
    'validate-at-boot': flow(
      'Fail at startup if config is wrong',
      'A missing database URL should stop the process before it accepts traffic.',
      [
        ['Read env', 'Raw strings'],
        ['Schema check', 'Required fields and types'],
        ['Invalid', 'Log the problem and exit'],
        ['Valid', 'Freeze the config object'],
        ['Start server', 'Handlers use the typed config'],
      ],
    ),
    'secrets-and-envs': compare(
      'What belongs in config vs code',
      'Secrets are injected at runtime. They are not committed to the repository.',
      'In the repository',
      ['Default non-secret settings', 'Schema of required variables', 'Example env file without real secrets'],
      'In the environment',
      ['Passwords and API keys', 'Database URLs', 'Per-environment hosts', 'Injected by the platform'],
    ),
  },
  'day-27': {
    'structured-logs': compare(
      'String logs vs structured logs',
      'Structured logs are fields a machine can filter. A free-form sentence is hard to search reliably.',
      'String log',
      ['"user 42 failed login"', 'Hard to filter', 'Easy to accidentally include secrets'],
      'Structured log',
      ['{ level, msg, userId, requestId }', 'Search by field', 'Redact known secret fields'],
    ),
    'request-correlation': sequence(
      'One request id across log lines',
      'Create an id at the start. Store it in async context so later logs can include it.',
      ['Client', 'API', 'Logger'],
      [
        ['Client', 'API', 'request, maybe with x-request-id'],
        ['API', 'API', 'create or accept request id'],
        ['API', 'Logger', 'log start with request id'],
        ['API', 'Logger', 'later logs reuse the same id'],
        ['API', 'Client', 'return the id in a header'],
      ],
    ),
    'what-not-to-log': graph(
      'Keep sensitive data out of logs',
      'Logs are copied widely. Treat them as less private than the database.',
      [
        ['ok', 'Safe fields', 'request id, route, status, duration'],
        ['secret', 'Secrets', 'passwords, tokens, cookies'],
        ['pii', 'Personal data', 'log only what support needs'],
        ['noise', 'Noise', 'health checks at debug level'],
      ],
      [
        ['secret', 'ok', 'redact before writing'],
        ['pii', 'ok', 'minimize'],
        ['noise', 'ok', 'sample or lower the level'],
      ],
    ),
  },
  'day-28': {
    'observability-pillars': compare(
      'Logs, metrics, and traces answer different questions',
      'Use all three. A metric shows that something is wrong; a trace shows where; a log shows detail.',
      'Metrics and logs',
      ['Metric: request rate, errors, duration', 'Log: one event with fields', 'Good for alerts and investigation'],
      'Traces',
      ['One request as a tree of spans', 'Shows time spent in DB or HTTP calls', 'Tied together by a trace id'],
    ),
    'request-metrics': flow(
      'RED metrics for a request',
      'Count requests, count errors, and record how long each request took.',
      [
        ['Request starts', 'Record start time'],
        ['Handler runs', 'Business work'],
        ['Request ends', 'Status known'],
        ['Rate', 'Increment request count'],
        ['Errors and duration', 'Count failures, observe latency'],
      ],
    ),
    traces: layers(
      'A trace is nested spans',
      'The parent span is the request. Child spans are the work it waits on.',
      [
        ['Trace', 'One incoming request'],
        ['HTTP span', 'Total handler time'],
        ['Database span', 'Query time'],
        ['Outbound HTTP span', 'Call to another service'],
        ['Propagation', 'Pass trace context to the next service'],
      ],
    ),
  },
  'day-29': {
    'cache-basics': compare(
      'Good cache candidates vs poor ones',
      'Cache data that is read often and can be slightly stale. Do not cache private data under a shared key.',
      'Good candidates',
      ['Public reference lists', 'Expensive read results', 'Data with a clear freshness limit'],
      'Poor candidates',
      ['Per-user secrets', 'Data that must be exact immediately', 'Rarely repeated reads'],
    ),
    'ttl-and-keys': flow(
      'getOrSet with a TTL',
      'The key identifies the value. TTL decides when it must be loaded again.',
      [
        ['Build key', 'resource + id + version'],
        ['Cache hit', 'Return stored value'],
        ['Cache miss', 'Load from the database'],
        ['Store with TTL', 'Expire automatically'],
        ['Return value', 'Caller does not know the source'],
      ],
    ),
    invalidation: flow(
      'After a write, stale cache must go',
      'Delete or update the key when the source data changes. Protect against many misses at once.',
      [
        ['Write succeeds', 'Source of truth changed'],
        ['Invalidate key', 'Delete cached copy'],
        ['Next read', 'Misses and reloads'],
        ['Stampede risk', 'Many requests miss together'],
        ['Single flight', 'One loader, others wait'],
      ],
    ),
  },
  'day-30': {
    'why-jobs': compare(
      'Do it in the request vs enqueue it',
      'The request should finish quickly. Slow or retryable work belongs in a job.',
      'Inside the request',
      ['Send email before responding', 'Client waits', 'Failure fails the request'],
      'Background job',
      ['Save the job and respond', 'Worker sends the email', 'Retries happen later'],
    ),
    'mini-queue': flow(
      'A job moves through states',
      'A worker claims a job, runs it, and retries only while attempts remain.',
      [
        ['queued', 'Waiting for a worker'],
        ['active', 'Worker is running it'],
        ['succeeded', 'Done'],
        ['failed attempt', 'Retry with delay'],
        ['dead', 'Attempts exhausted'],
      ],
    ),
    'http-enqueue': sequence(
      'HTTP enqueues, worker processes',
      'The API records the job and returns. The worker does the slow work.',
      ['Client', 'API', 'Queue', 'Worker'],
      [
        ['Client', 'API', 'POST /reports'],
        ['API', 'Queue', 'enqueue report job'],
        ['API', 'Client', '202 accepted'],
        ['Worker', 'Queue', 'claim job'],
        ['Worker', 'Worker', 'build report, mark done'],
      ],
    ),
  },
  'day-31': {
    idempotency: flow(
      'The same request may arrive twice',
      'Clients retry after timeouts. The server must not create a second payment or leave request.',
      [
        ['Client sends', 'With Idempotency-Key'],
        ['First arrival', 'Perform the work, store the result'],
        ['Retry arrives', 'Same key'],
        ['Already done', 'Return the stored result'],
        ['Different body, same key', 'Reject the conflict'],
      ],
    ),
    retries: flow(
      'Retry with a limit and jitter',
      'Retry transient failures only. Spread retries so clients do not all wake at once.',
      [
        ['Call fails', 'Timeout or 503'],
        ['Transient?', 'Otherwise stop'],
        ['Attempts left?', 'Otherwise stop'],
        ['Wait', 'Exponential delay + jitter'],
        ['Retry', 'Same idempotency key'],
      ],
    ),
    'db-uniqueness': graph(
      'The database enforces once-only effects',
      'Application checks can race. A unique constraint is the last line of defense.',
      [
        ['key', 'Idempotency key', 'Unique column'],
        ['row', 'Stored result', 'Returned on replay'],
        ['race', 'Two concurrent inserts', 'One wins'],
        ['loser', 'Unique violation', 'Read the winner result'],
      ],
      [
        ['key', 'row', 'identifies'],
        ['race', 'key', 'both try to insert'],
        ['loser', 'row', 'loads the stored result'],
      ],
    ),
  },
  'day-32': {
    'edge-hardening': layers(
      'Defenses at the HTTP edge',
      'Reject bad traffic early, before expensive business logic.',
      [
        ['TLS and proxy', 'Terminate HTTPS, set trusted proxy correctly'],
        ['Body size limit', 'Reject oversized payloads'],
        ['Security headers', 'Helmet-style defaults'],
        ['Auth', 'Reject unauthenticated calls'],
        ['Validation', 'Reject malformed input'],
      ],
    ),
    'rate-limits': flow(
      'Rate limit protects shared capacity',
      'Count requests per client or IP. Over the limit, return 429.',
      [
        ['Request arrives', 'Identify the client'],
        ['Count in window', 'Increment usage'],
        ['Under limit', 'Continue'],
        ['Over limit', '429 Too Many Requests'],
        ['Window resets', 'Client may try again'],
      ],
    ),
    'cors-csrf': compare(
      'CORS vs CSRF',
      'CORS is a browser rule about which origins may read responses. CSRF is a forged request that uses the user\'s cookies.',
      'CORS',
      ['Browser sends Origin', 'Server allows specific origins', 'Not an authentication check'],
      'CSRF',
      ['Browser sends cookies automatically', 'Attacker site triggers a request', 'Defend with SameSite, CSRF tokens, or non-cookie auth'],
    ),
  },
  'day-33': {
    probes: compare(
      'Liveness vs readiness',
      'Liveness asks if the process should be restarted. Readiness asks if it should receive traffic.',
      'Liveness',
      ['Is the process alive?', 'Failing means restart', 'Do not check the database here'],
      'Readiness',
      ['Can this instance serve requests?', 'Failing removes it from traffic', 'May check dependencies carefully'],
    ),
    'graceful-shutdown': flow(
      'Drain on SIGTERM',
      'Stop new traffic, finish current requests, close resources, then exit.',
      [
        ['SIGTERM', 'Platform is stopping the instance'],
        ['Mark not ready', 'Load balancer stops sending traffic'],
        ['Stop accepting', 'server.close()'],
        ['Finish in-flight work', 'With a deadline'],
        ['Close pool', 'Then exit'],
      ],
    ),
    'probe-depth': compare(
      'Shallow ready check vs deep ready check',
      'A deep check that fails whenever a dependency blips can remove every instance at once.',
      'Shallow',
      ['Process started', 'Config loaded', 'Not shutting down'],
      'Deep',
      ['Database reachable', 'Useful if the instance cannot serve without it', 'Risk of cascading removal'],
    ),
  },
  'day-34': {
    containers: layers(
      'A Node API image',
      'The image contains the runtime and the built app. Config and secrets are supplied when the container starts.',
      [
        ['Base image', 'Node runtime'],
        ['Dependencies', 'Installed from the lockfile'],
        ['Built app', 'Compiled or copied source'],
        ['Start command', 'node server.js'],
        ['Runtime config', 'Environment variables, not baked secrets'],
      ],
    ),
    'ci-pipeline': flow(
      'Checks on every pull request',
      'CI should fail before merge if types, tests, or the build fail.',
      [
        ['Push or PR', 'Trigger workflow'],
        ['Install', 'npm ci'],
        ['Typecheck', 'tsc'],
        ['Tests', 'Unit and integration'],
        ['Build', 'Production bundle or image'],
      ],
    ),
    'artifact-promotion': flow(
      'Build once, promote the same artifact',
      'Do not rebuild for each environment. Promote the tested image and change only config.',
      [
        ['CI build', 'Create image or bundle'],
        ['Test that artifact', 'Same bytes'],
        ['Deploy to staging', 'Staging config'],
        ['Promote', 'Same artifact'],
        ['Production', 'Production config'],
      ],
    ),
  },
  'day-35': {
    'deploy-strategies': flow(
      'A rolling deploy replaces instances gradually',
      'Old and new versions run together for a while, so they must stay compatible.',
      [
        ['Start new instance', 'New version'],
        ['Readiness passes', 'Receives traffic'],
        ['Stop one old instance', 'Drain it first'],
        ['Repeat', 'Until all are new'],
        ['Watch errors', 'Roll back if the new version fails'],
      ],
    ),
    'expand-contract': flow(
      'Change a schema without breaking the old version',
      'Expand first so both versions work. Contract only after the old version is gone.',
      [
        ['Expand', 'Add new column, keep old one'],
        ['Write both', 'New code fills both'],
        ['Deploy readers', 'New code reads the new column'],
        ['Old version gone', 'No process needs the old column'],
        ['Contract', 'Remove the old column later'],
      ],
    ),
    'rollback-recovery': flow(
      'Rollback when a release is bad',
      'Keep the previous artifact ready. Database changes must still be compatible with that version.',
      [
        ['Detect failure', 'Errors or health'],
        ['Stop rollout', 'Do not continue'],
        ['Redeploy previous', 'Known good artifact'],
        ['Check compatibility', 'Schema still works with old code'],
        ['Investigate', 'Fix forward after service recovers'],
      ],
    ),
  },
};
