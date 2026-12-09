import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Apply defense-in-depth at the HTTP edge: TLS termination assumptions, security headers, body limits and verb allow-lists.`,
    `Rate-limit by IP and by authenticated identity; return 429 with Retry-After.`,
    `Enable CORS deliberately (explicit origins, credentials rules) rather than Access-Control-Allow-Origin: *.`,
    `Sanitize error responses so stacks and SQL never reach clients (building on Day 11).`,
    `Describe common API attacks (enumeration, credential stuffing, oversized payloads, SSRF on webhooks) and mitigations.`,
    `Implement a token-bucket rate limiter suitable for teaching, and state its multi-instance limitations.`,
    `Know helmet-style headers and when to add CSRF protection for cookie-based sessions.`,
  ],
  sections: [
    {
      id: 'edge-hardening',
      title: `Harden the HTTP edge`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Body limits (express.json({ limit })) stop memory bombs; combine with request timeouts.`,
            `Disable X-Powered-By; set Content-Security-Policy for any HTML; for APIs prefer Content-Type discipline.`,
            `Force HTTPS at the reverse proxy; set Strict-Transport-Security there or in the app when appropriate.`,
            `Never reflect unsanitized input into logs or headers in ways that enable injection.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Security headers middleware`,
            language: 'typescript',
            code: `import express from 'express';
import type { RequestHandler } from 'express';

const securityHeaders: RequestHandler = (_req, res, next) => {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
};

const app = express();
app.disable('x-powered-by');
app.use(securityHeaders);
app.get('/health', (_req, res) => res.json({ ok: true }));

const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  const res = await fetch('http://127.0.0.1:' + port + '/health');
  console.log('x-powered-by=' + (res.headers.get('x-powered-by') ?? '(none)'));
  console.log('nosniff=' + res.headers.get('x-content-type-options'));
  server.close();
});`,
            expectedOutput: `x-powered-by=(none)
nosniff=nosniff`,
          },
        },
      ],
    },
    {
      id: 'rate-limits',
      title: `Rate limiting`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Token bucket limiter (limiter.ts + demo)`,
            language: 'typescript',
            code: `/* ========== limiter.ts ========== */
export class TokenBucket {
  private tokens: number;
  private updatedAt: number;

  constructor(
    private readonly capacity: number,
    private readonly refillPerSec: number,
    private readonly now: () => number,
  ) {
    this.tokens = capacity;
    this.updatedAt = now();
  }

  take(): boolean {
    const t = this.now();
    const elapsed = (t - this.updatedAt) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSec);
    this.updatedAt = t;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/* ========== limiter-demo.ts ========== */
import express from 'express';
import { TokenBucket } from './limiter.js';

let clock = 0;
const buckets = new Map<string, TokenBucket>();
function limitFor(ip: string): TokenBucket {
  let b = buckets.get(ip);
  if (!b) {
    b = new TokenBucket(2, 1, () => clock);
    buckets.set(ip, b);
  }
  return b;
}

const app = express();
app.use((req, res, next) => {
  const ip = req.ip ?? 'unknown';
  if (!limitFor(ip).take()) {
    res.setHeader('Retry-After', '1');
    res.status(429).type('application/problem+json').json({
      type: 'https://api.example.com/problems/rate-limit',
      title: 'Too Many Requests',
      status: 429,
    });
    return;
  }
  next();
});
app.get('/ping', (_req, res) => res.json({ ok: true }));

const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  const ping = async () => (await fetch('http://127.0.0.1:' + port + '/ping')).status;
  console.log((await ping()) + ',' + (await ping()) + ',' + (await ping()));
  clock = 2000;
  console.log('after refill: ' + (await ping()));
  server.close();
});`,
            expectedOutput: `200,200,429
after refill: 200`,
          },
        },
        {
          kind: 'paragraph',
          text: `In-memory buckets do not share state across processes—use Redis for multi-instance deploys. Prefer limiting by authenticated user id on login and sensitive routes; IP alone is weak behind NAT but still useful at the edge.`,
        },
      ],
    },
    {
      id: 'cors-csrf',
      title: `CORS and cookie CSRF`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Explicit CORS allow-list`,
            language: 'typescript',
            code: `import express from 'express';

const allowed = new Set(['https://app.example.com']);
const app = express();
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
    return;
  }
  next();
});
app.get('/data', (_req, res) => res.json({ ok: true }));

const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  const ok = await fetch('http://127.0.0.1:' + port + '/data', { headers: { origin: 'https://app.example.com' } });
  const bad = await fetch('http://127.0.0.1:' + port + '/data', { headers: { origin: 'https://evil.test' } });
  console.log('allow=' + ok.headers.get('access-control-allow-origin'));
  console.log('deny=' + (bad.headers.get('access-control-allow-origin') ?? '(none)'));
  server.close();
});`,
            expectedOutput: `allow=https://app.example.com
deny=(none)`,
          },
        },
        {
          kind: 'list',
          items: [
            `Bearer tokens in Authorization avoid cookie CSRF; cookie sessions need SameSite and CSRF tokens for state-changing requests.`,
            `Enumerate less: uniform login errors, rate limits, and authorization that returns 404 for forbidden resources when appropriate.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-32-ex1',
      prompt: `Login is rate-limited by IP only. How can an attacker still credential-stuff, and what second dimension do you add?`,
      solution: {
        explanation: `Distributed IPs bypass a single-IP bucket. Also limit by account identifier (email) and add exponential delays, CAPTCHA or MFA after failures—without enabling account lockout DoS.`,
      },
    },
    {
      id: 'day-32-ex2',
      prompt: `Show a 429 problem+json body and Retry-After header for a teaching example.`,
      solution: {
        example: {
          title: `429 contract`,
          language: 'typescript',
          code: `const headers = { 'Retry-After': '30', 'Content-Type': 'application/problem+json' };
const body = { type: 'https://api.example.com/problems/rate-limit', title: 'Too Many Requests', status: 429 };
console.log(headers['Retry-After'] + ' ' + JSON.stringify(body));`,
          expectedOutput: `30 {"type":"https://api.example.com/problems/rate-limit","title":"Too Many Requests","status":429}`,
        },
        explanation: `Clients should back off using Retry-After when present.`,
      },
    },
    {
      id: 'day-32-ex3',
      prompt: `Why is Access-Control-Allow-Origin: * incompatible with Access-Control-Allow-Credentials: true?`,
      solution: {
        explanation: `The CORS spec forbids reflecting * when credentials are allowed; browsers reject it. Reflect an explicit allowed origin instead.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Trusting Origin checks as authentication.`,
      correction: `CORS is a browser policy. Non-browser clients ignore it; still require authz.`,
    },
    {
      mistake: `No body limit on JSON parsers.`,
      correction: `Set explicit limits; map entity.too.large to 413 problem+json.`,
    },
    {
      mistake: `Per-process rate limits assuming one instance.`,
      correction: `Use a shared store when you scale horizontally.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-32-q1',
      topic: 'production',
      question: `How do you rate-limit an API?`,
      answer: `Apply token-bucket or sliding-window limits at the edge by IP and by authenticated subject, return 429 with Retry-After, store counters in Redis for multi-instance deployments, and use stricter limits on auth and password-reset routes.`,
    },
    {
      id: 'day-32-q2',
      topic: 'http-and-apis',
      question: `What security headers matter for a JSON API?`,
      answer: `Disable X-Powered-By, set X-Content-Type-Options: nosniff, frame denial if any HTML is served, HSTS at TLS termination, and Cache-Control: no-store for sensitive responses. CSP matters more when serving browsers HTML/JS.`,
    },
    {
      id: 'day-32-q3',
      topic: 'production',
      question: `How do you prevent oversized payload attacks?`,
      answer: `Configure parser limits, reject early with 413, limit multipart file sizes and counts, and terminate slowloris-style connections with timeouts at the proxy and server.`,
    },
  ],
} satisfies LessonContent;
