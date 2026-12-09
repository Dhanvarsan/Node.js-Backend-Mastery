import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain why runtime configuration must be validated at startup, not read ad hoc from process.env inside request handlers.`,
    `Load configuration from environment variables (and optional files) with a typed schema, fail fast on missing or invalid values, and refuse to start with a clear error.`,
    `Separate secrets from non-secret config: never commit secrets, never log them, and prefer a secret manager or injected env in production.`,
    `Support multiple environments (development, test, staging, production) without branching business logic on NODE_ENV strings scattered through the code.`,
    `Provide safe defaults only for local development; require explicit values for production-critical settings such as DATABASE_URL and JWT_SECRET.`,
    `Wire a NestJS ConfigModule (or a plain loadConfig() for Express) so services inject configuration instead of reading process.env themselves.`,
    `Describe how frontend build-time env (Vite VITE_*) differs from backend runtime env, and why leaking server secrets into the client bundle is a critical mistake.`,
  ],
  sections: [
    {
      id: 'why-config',
      title: `Configuration is a contract with the operator`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A backend process does not know where it runs until someone tells it: which database to open, which port to bind, how long tokens live, whether cookies are Secure. That information is configuration. Treating it as scattered process.env.FOO lookups inside handlers produces three failure modes: a typo fails only when that code path runs (often in production at 2 a.m.), a missing secret becomes undefined and silently weakens security, and tests inherit whatever happens to be in the developer's shell. The durable pattern is the opposite: load and validate all required configuration once at startup into a typed object, crash with a readable message if anything is wrong, and pass that object (or inject it) everywhere else.`,
        },
        {
          kind: 'list',
          items: [
            `Fail fast: if DATABASE_URL is missing, the process must not accept traffic. A half-started app that returns 500 on every request is harder to diagnose than a clear boot error.`,
            `Type and coerce: ports are numbers, flags are booleans, durations are integers. Stringly-typed config is a source of "PORT=3000abc" bugs.`,
            `Document every variable the operator must set. A README table or a schema file is the contract between developers and whoever deploys.`,
            `Frontend comparison: Vite replaces import.meta.env.VITE_* at build time. Backend env is read at process start and can change between deploys without rebuilding the image (if you inject env at runtime). Never put server secrets in VITE_ variables; they ship to every browser.`,
          ],
        },
      ],
    },
    {
      id: 'validate-at-boot',
      title: `Validate at boot with a schema`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The example below uses Zod to parse process.env into a frozen Config object. Unknown keys are ignored; required keys fail with path and message. A small loadConfig() is the composition-root equivalent of Nest's ConfigModule: call it once from server.ts (or main.ts) before createApp.`,
        },
        {
          kind: 'code',
          example: {
            title: `config.ts (library) + config-demo.ts (entry)`,
            language: 'typescript',
            code: `/* ========== config.ts ========== */
import { z } from 'zod';

// Zod 3: prefer z.union so postgres:// is accepted even when z.string().url()
// rejects non-http schemes (behavior varies by Zod major / URL parser).
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.union([z.string().url(), z.string().startsWith('postgres://')]),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  BODY_LIMIT: z.string().default('100kb'),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; ');
    throw new Error('Invalid configuration: ' + detail);
  }
  return Object.freeze(parsed.data);
}

/* ========== config-demo.ts ========== */
import { loadConfig } from './config.js';

try {
  const ok = loadConfig({
    NODE_ENV: 'production',
    PORT: '8080',
    DATABASE_URL: 'postgres://app:secret@db:5432/hr',
    JWT_SECRET: 'a'.repeat(32),
  });
  console.log('port=' + ok.PORT + ' env=' + ok.NODE_ENV + ' log=' + ok.LOG_LEVEL);
} catch (error) {
  console.log('unexpected: ' + (error as Error).message);
}

try {
  loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'short' });
} catch (error) {
  console.log('fail: ' + (error as Error).message);
}`,
            expectedOutput: `port=8080 env=production log=info
fail: Invalid configuration: JWT_SECRET: JWT_SECRET must be at least 32 characters`,
          },
        },
        {
          kind: 'list',
          items: [
            `Defaults are for local comfort (PORT, LOG_LEVEL). DATABASE_URL and JWT_SECRET have no safe default: omitting them must fail.`,
            `DATABASE_URL uses z.union([z.string().url(), z.string().startsWith('postgres://')]) under Zod 3 so both https-style and postgres:// URLs parse. Pin your Zod major in package.json; Zod 4 may change URL helpers.`,
            `Object.freeze prevents accidental mutation of config at runtime. Treat it as read-only.`,
            `In tests, call loadConfig({ ...fixture }) instead of mutating process.env globally, which leaks between test files.`,
          ],
        },
      ],
    },
    {
      id: 'secrets-and-envs',
      title: `Secrets, environments and injection`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Secrets (database passwords, signing keys, API tokens) must not live in git. Use .env locally (gitignored), platform env or a secret manager in production, and inject values at deploy time. Log the names of required variables on failure, never their values. Rotate secrets by supporting dual keys briefly (kid for JWTs) rather than a hard cutover.`,
        },
        {
          kind: 'code',
          example: {
            title: `Express composition root injects config (server-wiring.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import { loadConfig } from './config.js';

export function createApp(config: { PORT: number; BODY_LIMIT: string; JWT_SECRET: string }) {
  const app = express();
  app.use(express.json({ limit: config.BODY_LIMIT }));
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.get('/meta', (_req, res) => {
    res.json({
      port: config.PORT,
      secretConfigured: config.JWT_SECRET.length >= 32,
      // never: secret: config.JWT_SECRET
    });
  });
  return app;
}

/* demo */
const config = loadConfig({
  DATABASE_URL: 'postgres://app:x@localhost:5432/hr',
  JWT_SECRET: 'b'.repeat(32),
  PORT: '3000',
  BODY_LIMIT: '50kb',
});
const app = createApp(config);
const server = app.listen(0, '127.0.0.1', async () => {
  const port = (server.address() as { port: number }).port;
  const res = await fetch('http://127.0.0.1:' + port + '/meta');
  console.log(await res.text());
  server.close();
});`,
            expectedOutput: `{"port":3000,"secretConfigured":true}`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `Nest-style provider: services never read process.env`,
            language: 'typescript',
            code: `export const APP_CONFIG = Symbol('APP_CONFIG');

export class TokenTtl {
  constructor(private readonly accessTokenSeconds: number) {}
  expiresAt(nowMs: number): number {
    return nowMs + this.accessTokenSeconds * 1000;
  }
}

// In a Nest module:
// { provide: APP_CONFIG, useFactory: () => loadConfig() }
// { provide: TokenTtl, useFactory: (c: Config) => new TokenTtl(900), inject: [APP_CONFIG] }

const ttl = new TokenTtl(900);
console.log('expires at: ' + ttl.expiresAt(1_700_000_000_000));`,
            expectedOutput: `expires at: 1700000900000`,
          },
        },
        {
          kind: 'list',
          items: [
            `NODE_ENV=test should load a separate database URL and disable external side effects. Prefer explicit flags (ENABLE_EMAIL=false) over inferring behavior from NODE_ENV alone when the rule is product policy.`,
            `Twelve-factor guidance: store config in the environment; keep the same artifact across staging and production; change only env and secrets between them.`,
            `Nest: @nestjs/config with Joi or Zod validation in ConfigModule.forRoot({ isGlobal: true, validate }) mirrors loadConfig(); inject ConfigService or a typed custom provider.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-26-ex1',
      prompt: `Extend the env schema to require REDIS_URL in production but allow it to be optional in development and test. Show the Zod refine (or superRefine) and the error message when production omits it.`,
      solution: {
        explanation: `Use .superRefine on the object: if NODE_ENV is production and REDIS_URL is missing or empty, add an issue on path ['REDIS_URL']. Keep REDIS_URL as z.string().url().optional() at the field level so non-production boots without it.`,
        example: {
          title: `Production-only Redis requirement`,
          language: 'typescript',
          code: `import { z } from 'zod';
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    REDIS_URL: z.string().url().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.NODE_ENV === 'production' && !val.REDIS_URL) {
      ctx.addIssue({ code: 'custom', path: ['REDIS_URL'], message: 'REDIS_URL is required in production' });
    }
  });
console.log(schema.safeParse({ NODE_ENV: 'production' }).success);
console.log(schema.safeParse({ NODE_ENV: 'development' }).success);`,
          expectedOutput: `false
true`,
        },
      },
    },
    {
      id: 'day-26-ex2',
      prompt: `A teammate logs console.log(process.env) on boot "for debugging". List three risks and write a redacting helper that prints only allow-listed keys and masks values whose names match /SECRET|PASSWORD|TOKEN|KEY/i.`,
      solution: {
        explanation: `Risks: secrets appear in log aggregators and support tickets; accidental commit of log dumps; cloud log retention keeps credentials after rotation. An allow-list plus name-based masking limits exposure. Mask DATABASE_URL too: connection strings embed passwords (postgres://user:secret@host/db), so printing them in cleartext defeats redaction even when the key name is not SECRET.`,
        example: {
          title: `Redacted env summary`,
          language: 'typescript',
          code: `function summarizeEnv(env: Record<string, string | undefined>, allow: string[]): string {
  const out: Record<string, string> = {};
  for (const key of allow) {
    const value = env[key];
    if (value === undefined) {
      out[key] = '(missing)';
    } else if (/SECRET|PASSWORD|TOKEN|KEY|DATABASE_URL/i.test(key)) {
      out[key] = '***'; // DATABASE_URL embeds credentials — never log cleartext
    } else {
      out[key] = value;
    }
  }
  return JSON.stringify(out);
}
console.log(summarizeEnv({ PORT: '3000', JWT_SECRET: 'abc', DATABASE_URL: 'postgres://user:secret@db/hr' }, ['PORT', 'JWT_SECRET', 'DATABASE_URL', 'MISSING']));`,
          expectedOutput: `{"PORT":"3000","JWT_SECRET":"***","DATABASE_URL":"***","MISSING":"(missing)"}`,
        },
      },
    },
    {
      id: 'day-26-ex3',
      prompt: `Explain why reading process.env.JWT_SECRET inside a Nest guard on every request is worse than injecting a Config object loaded at startup. Mention testing and failure timing.`,
      solution: {
        explanation: `Per-request reads defer validation until traffic arrives, so a missing secret can pass health checks and fail only on authenticated routes. Injection of a boot-validated Config makes tests pass an explicit object without mutating process.env, and startup fails before the process is marked ready.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Committing .env with production secrets, or copying secrets into source as fallbacks ("|| 'dev-secret'").`,
      correction: `Gitignore .env; use .env.example with empty placeholders; require real secrets in production with no insecure fallback.`,
    },
    {
      mistake: `Using NODE_ENV === 'development' to enable dangerous debug routes or skip auth.`,
      correction: `Gate debug features on explicit flags (ENABLE_DEBUG_ROUTES) that are never set in production, and keep auth on always.`,
    },
    {
      mistake: `Putting server secrets in Vite VITE_ variables or NEXT_PUBLIC_ so the SPA can "call the DB".`,
      correction: `Browser bundles are public. Only publish intentional public config; keep secrets on the server.`,
    },
    {
      mistake: `Coercing PORT with Number(process.env.PORT) without checking NaN or range.`,
      correction: `Validate with a schema (int, 1–65535) and fail boot on invalid values.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-26-q1',
      topic: 'production',
      question: `How do you manage configuration and secrets for a Node.js API across local, staging and production?`,
      answer: `I validate a typed config object at process startup from environment variables (and optionally a secret manager), fail fast on missing required values, and inject that object into the app. Non-secrets can have safe local defaults; secrets never do and never appear in git or logs. The same container image runs in every environment; only env and secrets change. For Nest I use ConfigModule with schema validation; for Express a loadConfig() at the composition root.`,
    },
    {
      id: 'day-26-q2',
      topic: 'production',
      question: `Why is failing fast on invalid configuration better than starting and returning 500s?`,
      answer: `Operators and orchestrators treat a non-zero exit or failed readiness as a deploy problem. A process that accepts traffic with a broken DATABASE_URL creates user-facing errors, flapping alerts and ambiguous logs. Boot validation turns config mistakes into a clear, immediate signal before the instance is marked ready.`,
    },
    {
      id: 'day-26-q3',
      topic: 'system-design',
      question: `How would you rotate a JWT signing secret with zero downtime?`,
      answer: `Issue tokens with a kid header identifying the signing key. Keep a verification key set that includes both the previous and current secrets for a grace period. Deploy the new signer first (still verifying old), wait for old access tokens to expire, then remove the old key. Refresh tokens stored server-side can be re-issued under the new key on next rotation.`,
    },
  ],
} satisfies LessonContent;
