import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Distinguish liveness, readiness and startup probes and what each should check.`,
    `Implement /health/live (process up) and /health/ready (dependencies usable) without cascading failures.`,
    `Drain HTTP servers on SIGTERM: stop accepting new connections, wait for in-flight requests, then close pools.`,
    `Set a shutdown deadline and force-exit if drain exceeds it.`,
    `Avoid work in health handlers that can overload the database (deep checks on every kube probe).`,
    `Coordinate with job workers: stop claiming new jobs before exit.`,
    `Relate frontend deploy cutovers to backend connection draining.`,
  ],
  sections: [
    {
      id: 'probes',
      title: `Liveness vs readiness`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Orchestrators ask two questions. Liveness: should we restart this process? Answer yes only if the process is wedged—usually a cheap "I can event-loop" check. Readiness: should we send traffic? Answer no while the server is starting, shutting down, or cannot reach a critical dependency. Mixing them causes restart storms (failing readiness should not kill the pod).`,
        },
        {
          kind: 'code',
          example: {
            title: `Live and ready endpoints`,
            language: 'typescript',
            code: `import express from 'express';

let ready = false;
let shuttingDown = false;
const app = express();

app.get('/health/live', (_req, res) => {
  res.status(200).json({ status: 'live' });
});

app.get('/health/ready', (_req, res) => {
  if (!ready || shuttingDown) {
    res.status(503).json({ status: 'not-ready' });
    return;
  }
  res.status(200).json({ status: 'ready' });
});

app.get('/work', (_req, res) => {
  if (shuttingDown) {
    res.status(503).json({ error: 'shutting down' });
    return;
  }
  res.json({ ok: true });
});

ready = true;
const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  const readyRes = await fetch('http://127.0.0.1:' + port + '/health/ready');
  shuttingDown = true;
  const draining = await fetch('http://127.0.0.1:' + port + '/health/ready');
  console.log((await readyRes.json()).status + ' -> ' + (await draining.json()).status);
  server.close();
});`,
            expectedOutput: `ready -> not-ready`,
          },
        },
      ],
    },
    {
      id: 'graceful-shutdown',
      title: `SIGTERM drain sequence`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Graceful shutdown helper (shutdown.ts + demo)`,
            language: 'typescript',
            code: `/* ========== shutdown.ts ========== */
import type { Server } from 'node:http';

export function installShutdown(server: Server, opts: {
  markNotReady: () => void;
  closeResources: () => Promise<void>;
  timeoutMs: number;
  log: (msg: string) => void;
}): void {
  let stopping = false;
  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    opts.log('received ' + signal);
    opts.markNotReady();
    const force = setTimeout(() => {
      opts.log('deadline exceeded');
      process.exit(1);
    }, opts.timeoutMs);
    force.unref?.();
    server.close(async () => {
      try {
        await opts.closeResources();
        opts.log('bye');
        process.exit(0);
      } catch (error) {
        opts.log('close failed: ' + (error as Error).message);
        process.exit(1);
      }
    });
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

/* ========== shutdown-demo.ts ========== */
import express from 'express';
import type { Server } from 'node:http';
// Production code calls installShutdown from shutdown.ts (registers SIGTERM/SIGINT).
// This demo inlines the same ordering via a trigger so we do not kill the host process.

// Demo drives the same path as a real signal via a test hook instead of process.kill.
const logs: string[] = [];
let ready = true;
let trigger: ((signal: string) => Promise<void>) | undefined;

function installShutdownForDemo(server: Server, opts: {
  markNotReady: () => void;
  closeResources: () => Promise<void>;
  timeoutMs: number;
  log: (msg: string) => void;
}): void {
  let stopping = false;
  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    opts.log('received ' + signal);
    opts.markNotReady();
    await new Promise<void>((resolve) => {
      server.close(async () => {
        await opts.closeResources();
        opts.log('bye');
        resolve();
      });
    });
  };
  trigger = shutdown;
}

const app = express();
app.get('/health/ready', (_req, res) => res.status(ready ? 200 : 503).end());
const server = app.listen(0, '127.0.0.1', async () => {
  installShutdownForDemo(server, {
    markNotReady: () => {
      ready = false;
      logs.push('markNotReady');
    },
    closeResources: async () => {
      logs.push('pool closed');
    },
    timeoutMs: 5_000,
    log: (msg) => logs.push(msg),
  });
  // Fake SIGTERM: same ordering as installShutdown's signal handler.
  await trigger!('SIGTERM');
  console.log(logs.join(' | '));
});`,
            expectedOutput: `received SIGTERM | markNotReady | pool closed | bye`,
          },
        },
        {
          kind: 'list',
          items: [
            `Order: mark not ready → stop listeners → await in-flight → close DB/Redis → exit 0.`,
            `The demo invokes the same shutdown sequence as installShutdown would on SIGTERM (without killing the curriculum host). You should see received SIGTERM before markNotReady and pool close.`,
            `server.close() stops new connections; how long it waits for keep-alive sockets depends on Node version and server.keepAliveTimeout / headersTimeout (Module 1 HTTP shutdown). Set finite timeouts so drain cannot hang past your grace period.`,
            `Kubernetes sends SIGTERM then waits terminationGracePeriodSeconds; keep your timeout shorter.`,
            `Nest: app.enableShutdownHooks() and OnModuleDestroy for pools.`,
          ],
        },
      ],
    },
    {
      id: 'probe-depth',
      title: `How deep should ready checks go?`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A readiness probe that runs SELECT 1 on every request can amplify an outage: the DB is slow, probes pile up, the DB dies harder. Prefer a cached dependency status refreshed every few seconds, or check connection pool "has a free client" without issuing heavy queries. Liveness should almost never touch the network.`,
        },
        {
          kind: 'code',
          example: {
            title: `Cached dependency status`,
            language: 'typescript',
            code: `type Dep = { ok: boolean; checkedAt: number };
let db: Dep = { ok: false, checkedAt: 0 };

async function refresh(now: number, ping: () => Promise<boolean>): Promise<void> {
  if (now - db.checkedAt < 2000 && db.checkedAt !== 0) return;
  db = { ok: await ping(), checkedAt: now };
}

await refresh(1000, async () => true);
await refresh(1500, async () => false); // skipped, still ok
console.log(db.ok);
await refresh(4000, async () => false);
console.log(db.ok);`,
            expectedOutput: `true
false`,
          },
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-33-ex1',
      prompt: `Pods flap because readiness fails when a non-critical email provider is down. How do you redesign the ready check?`,
      solution: {
        explanation: `Ready should require only dependencies needed to serve core traffic (DB). Email can be degraded: enqueue fails later or returns 503 on that feature only. Do not remove the instance from the load balancer for optional deps.`,
      },
    },
    {
      id: 'day-33-ex2',
      prompt: `Write the order of operations for SIGTERM as a numbered list of five steps.`,
      solution: {
        explanation: `1) Set shuttingDown/not-ready. 2) Stop claiming new jobs. 3) server.close() to stop new connections. 4) Await in-flight requests / worker leases. 5) Close pools and exit.`,
      },
    },
    {
      id: 'day-33-ex3',
      prompt: `Why can a failing liveness probe that checks the database make an outage worse?`,
      solution: {
        explanation: `Kube restarts pods that fail liveness, dropping in-flight work and reconnect storms to the already-sick DB. Liveness should detect deadlocks/wedges, not dependency blips—use readiness for dependencies.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `One /health that both restarts the pod and gates traffic.`,
      correction: `Split live and ready; only ready should fail on dependency issues.`,
    },
    {
      mistake: `Ignoring SIGTERM and letting kube SIGKILL mid-request.`,
      correction: `Install shutdown hooks and drain within the grace period.`,
    },
    {
      mistake: `Calling process.exit(0) before in-flight requests finish.`,
      correction: `Close the server first and await outstanding work with a deadline.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-33-q1',
      topic: 'production',
      question: `What is the difference between liveness and readiness probes?`,
      answer: `Liveness asks whether the process should be restarted; keep it cheap and local. Readiness asks whether the instance should receive traffic; it may consider startup state, shutdown, and critical dependencies. Failing readiness removes traffic; failing liveness kills and recreates the process.`,
    },
    {
      id: 'day-33-q2',
      topic: 'production',
      question: `How do you implement graceful shutdown in Node HTTP servers?`,
      answer: `On SIGTERM mark not ready, stop accepting new connections with server.close(), wait for in-flight requests (and stop workers from taking jobs), close pools, then exit. Enforce a deadline with a timer that exits non-zero if drain hangs.`,
    },
    {
      id: 'day-33-q3',
      topic: 'system-design',
      question: `How should health checks behave during dependency degradation?`,
      answer: `If the dependency is required for all traffic, fail readiness. If only a feature is affected, stay ready and return feature-level errors or degrade. Avoid deep synchronous checks on every probe tick; cache status to prevent feedback loops.`,
    },
  ],
} satisfies LessonContent;
