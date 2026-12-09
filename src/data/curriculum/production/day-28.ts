import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Distinguish metrics, logs and traces: what each answers and when to use which.`,
    `Instrument HTTP request latency, traffic and error rate (the RED method) with labeled metrics.`,
    `Explain counters, gauges and histograms (or summaries) and why unbounded high-cardinality labels destroy metric systems.`,
    `Describe distributed tracing: spans, trace ids, parent links and W3C traceparent propagation.`,
    `Add minimal instrumentation to an Express handler (manual timing and a fake tracer) so the ideas are concrete without requiring a vendor SDK in the platform.`,
    `Choose SLIs and sketch an SLO for an API (for example availability and latency).`,
    `Avoid tracing every debug detail; sample when volume demands it.`,
  ],
  sections: [
    {
      id: 'observability-pillars',
      title: `Metrics, logs and traces`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Logs tell you what happened in one case. Metrics tell you how the system behaves in aggregate over time (requests per second, p99 latency, error rate). Traces tell you how one request flowed across services and where time was spent. You need all three: metrics page you, traces show the critical path, logs explain the odd case. Frontend analogy: web vitals are metrics; console and network waterfalls are closer to logs and traces.`,
        },
        {
          kind: 'list',
          items: [
            `RED for request-driven services: Rate, Errors, Duration.`,
            `USE for resources: Utilization, Saturation, Errors (CPU, event-loop lag, pool connections).`,
            `Cardinality: label by route template (/employees/:id), method and status class—not by raw user id or full URL with ids, which creates millions of time series.`,
          ],
        },
      ],
    },
    {
      id: 'request-metrics',
      title: `Timing requests and recording RED`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `In-process metrics registry (metrics.ts + demo)`,
            language: 'typescript',
            code: `/* ========== metrics.ts ========== */
type Key = string;
const counters = new Map<Key, number>();
const durations: number[] = [];

export function inc(name: string, labels: Record<string, string> = {}, by = 1): void {
  const key = name + '|' + Object.entries(labels).sort().map(([k, v]) => k + '=' + v).join(',');
  counters.set(key, (counters.get(key) ?? 0) + by);
}

export function observeMs(ms: number): void {
  durations.push(ms);
}

export function snapshot(): { counters: Record<string, number>; p50: number; p99: number; count: number } {
  const sorted = [...durations].sort((a, b) => a - b);
  const at = (p: number) => sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))]!;
  return {
    counters: Object.fromEntries(counters),
    p50: at(0.5),
    p99: at(0.99),
    count: sorted.length,
  };
}

/* ========== metrics-demo.ts ========== */
import express from 'express';
import { inc, observeMs, snapshot } from './metrics.js';

const app = express();
app.use((req, res, next) => {
  const start = performance.now();
  res.on('finish', () => {
    const route = req.route?.path ?? req.path;
    inc('http_requests_total', { method: req.method, route: String(route), status: String(res.statusCode) });
    observeMs(performance.now() - start);
  });
  next();
});
app.get('/employees/:id', (req, res) => {
  if (req.params.id === '0') {
    res.status(404).json({ error: 'missing' });
    return;
  }
  res.json({ id: req.params.id });
});
app.get('/metrics', (_req, res) => res.json(snapshot()));

const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  await fetch('http://127.0.0.1:' + port + '/employees/1');
  await fetch('http://127.0.0.1:' + port + '/employees/0');
  const body = await (await fetch('http://127.0.0.1:' + port + '/metrics')).json();
  console.log('count=' + body.count);
  console.log('keys=' + Object.keys(body.counters).sort().join(' | '));
  server.close();
});`,
            expectedOutput: `count=2
keys=http_requests_total|method=GET,route=/employees/:id,status=200 | http_requests_total|method=GET,route=/employees/:id,status=404`,
          },
        },
        {
          kind: 'paragraph',
          text: `Production systems use Prometheus client libraries, OpenTelemetry metrics, or a vendor SDK. The registry above is a teaching model: same labels, same finish-hook timing, zero vendor lock-in in the curriculum package. Note the label line req.route?.path ?? req.path: matched Express routes yield a template like /employees/:id, but unmatched 404s often have no req.route, so the fallback raw req.path (e.g. /employees/99999/typo) can reintroduce high cardinality. Prefer a fixed "unmatched" label for unknown routes.`,
        },
      ],
    },
    {
      id: 'traces',
      title: `Spans and propagation`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Tiny tracer with parent/child spans`,
            language: 'typescript',
            code: `type Span = { name: string; traceId: string; spanId: string; parentId?: string; ms: number };

const spans: Span[] = [];
let seq = 1; // child spans get s2, s3, ...; root is always s1

function span<T>(name: string, parent: { traceId: string; spanId: string } | null, fn: () => T): T {
  const start = performance.now();
  const self = parent
    ? { traceId: parent.traceId, spanId: 's' + ++seq, parentId: parent.spanId }
    : { traceId: 't1', spanId: 's1' };
  const result = fn();
  spans.push({ name, ...self, ms: Math.round(performance.now() - start) });
  return result;
}

const root = { traceId: 't1', spanId: 's1' };
const result = span('GET /leave-requests/:id', null, () => {
  span('db.findRequest', root, () => {
    for (let i = 0; i < 1e5; i += 1) Math.sqrt(i);
  });
  span('mapDto', root, () => ({ id: 1 }));
  return { id: 1 };
});

console.log('result=' + JSON.stringify(result));
console.log(spans.map((s) => s.name + (s.parentId ? ' childOf=' + s.parentId : ' root')).join(', '));`,
            expectedOutput: `result={"id":1}
db.findRequest childOf=s1, mapDto childOf=s1, GET /leave-requests/:id root`,
          },
        },
        {
          kind: 'list',
          items: [
            `W3C traceparent carries trace-id and parent-span-id across HTTP. Forward it on outbound calls.`,
            `OpenTelemetry is the portable instrumentation API; exporters send to Jaeger, Tempo, Honeycomb, etc.`,
            `SLI example: proportion of requests with status < 500. SLO example: 99.9% over 30 days. Error budget is 1 − SLO.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-28-ex1',
      prompt: `Why is labeling a metric with userId dangerous? What labels would you use for an HR leave API instead?`,
      solution: {
        explanation: `Each distinct userId creates a new time series (high cardinality), exploding memory and cost and often hitting vendor limits. Prefer method, route template, status code (or class), and maybe tenant id if you have tens of tenants—not millions of users.`,
      },
    },
    {
      id: 'day-28-ex2',
      prompt: `Implement a percentile helper that returns p50 and p99 from an array of latency samples. Show output for [10, 20, 30, 40, 100].`,
      solution: {
        explanation: `Sort ascending and pick indices by floor(p * (n-1)). This is a nearest-rank demo on a tiny array for tests — it is not Prometheus histogram semantics (those use fixed buckets, _bucket/_sum/_count series, and histogram_quantile). Production latency SLOs should read histogram quantiles from your metrics backend, not an in-memory sorted array.`,
        example: {
          title: `Nearest-rank percentiles (demo only — not Prometheus histograms)`,
          language: 'typescript',
          code: `function percentile(samples: number[], p: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))]!;
}
const s = [10, 20, 30, 40, 100];
console.log('p50=' + percentile(s, 0.5) + ' p99=' + percentile(s, 0.99));`,
          expectedOutput: `p50=30 p99=100`,
        },
      },
    },
    {
      id: 'day-28-ex3',
      prompt: `Sketch an SLO for POST /leave-requests: define the SLI, target and a short alert idea when the error budget burns too fast.`,
      solution: {
        explanation: `SLI: share of requests in 5 minutes with status < 500 and latency < 300ms. SLO: 99.5% over 30 days. Alert when burn rate in 1 hour would exhaust the monthly budget in a few days (multi-window burn-rate alerts).`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Only logging errors and having no latency or traffic metrics.`,
      correction: `You cannot see silent slowdowns or traffic cliffs from logs alone. Export RED metrics from day one.`,
    },
    {
      mistake: `Using raw URLs with ids as metric labels.`,
      correction: `Use route templates from the router (req.route.path) so cardinality stays bounded.`,
    },
    {
      mistake: `Treating traces as a replacement for logs.`,
      correction: `Traces show structure and timing; logs carry detailed error context. Use both with a shared trace/request id.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-28-q1',
      topic: 'production',
      question: `Explain the difference between metrics, logs and distributed traces.`,
      answer: `Metrics are numeric time series aggregated over many events—good for SLOs and alerts. Logs are detailed event records—good for debugging a specific failure. Traces are trees of spans for one request across components—good for finding where time and errors occur in a distributed call path.`,
    },
    {
      id: 'day-28-q2',
      topic: 'production',
      question: `What is high cardinality and why does it break Prometheus-style systems?`,
      answer: `Cardinality is the number of unique label combinations. Each combination is a separate time series stored in memory and on disk. Labels like userId or email create unbounded series, causing memory pressure, slow queries and dropped data. Keep labels low-cardinality and put identifiers in logs/traces instead.`,
    },
    {
      id: 'day-28-q3',
      topic: 'system-design',
      question: `How would you instrument a Node API before choosing a vendor?`,
      answer: `Define RED metrics and a few USE gauges (event-loop delay, pool waiting clients), propagate W3C trace context, log JSON with requestId/traceId, and expose /metrics or use OpenTelemetry with a swappable exporter. Vendor choice then becomes an exporter configuration, not a rewrite.`,
    },
  ],
} satisfies LessonContent;
