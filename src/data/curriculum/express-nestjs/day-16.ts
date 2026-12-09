import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Distinguish identity (authentication), permission (authorization) and object-level access, and map 401, 403 and 404 to the right failure for each.`,
    `Store passwords safely with a slow, salted, memory-hard function (scrypt, argon2id or bcrypt), verify them in constant time, and return identical errors for unknown users and wrong passwords.`,
    `Explain the structure of a JSON Web Token, implement HS256 signing and verification with node:crypto to understand it, and list the vulnerabilities that real libraries guard against (alg none, weak secrets, missing expiry, no revocation).`,
    `Compare server-side sessions with stateless access tokens, design short-lived access tokens with rotating refresh tokens and reuse detection, and describe where the frontend should keep each token.`,
    `Implement authenticate and requireRole middleware in Express, and equivalent AuthGuard and RolesGuard classes with @Public and @Roles metadata in NestJS.`,
    `Write object-level authorization checks (ownership, manager relationship) in the service layer to prevent insecure direct object reference bugs, beyond simple role checks.`,
    `Describe the threats around authentication (credential stuffing, brute force, XSS token theft, CSRF, token leakage in logs) and the mitigations a backend must apply.`,
    `Know when to delegate identity to a provider (OIDC, Auth0, Cognito, Keycloak, passkeys) rather than building and operating it yourself.`,
  ],
  sections: [
    {
      id: 'authn-authz',
      title: `Authentication, authorization and the errors they produce`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Authentication (authn) answers "who is making this request?" Authorization (authz) answers "is this identity allowed to do this to that resource?" They fail differently and should be reported differently. When no credential is present, or it is invalid or expired, the caller has not been identified: respond 401 Unauthorized with a WWW-Authenticate header. When the caller is known but may not do this, respond 403 Forbidden. A third case matters in practice: the caller is allowed to use the endpoint but not to touch this particular record (another employee's leave request). Whether you answer 403 or 404 is a policy decision: 404 avoids confirming the record exists, 403 is more honest and easier to debug. Whichever you choose, apply it consistently, and make sure the check really happens, since forgetting it is the single most common serious API vulnerability: Broken Object Level Authorization (BOLA), also called IDOR, ranked first in the OWASP API Security Top 10.`,
        },
        {
          kind: 'list',
          items: [
            `Authentication factors: something you know (password), have (a device, a passkey, an authenticator app) or are (biometrics). Multi-factor authentication combines at least two kinds and is the strongest practical defense against stolen passwords.`,
            `Authorization models: Role-Based Access Control (RBAC) assigns users roles (employee, manager, admin) and checks the role per endpoint. Attribute-Based Access Control (ABAC) decides from attributes of user, resource and context (a manager may approve leave for people in their own department, during business hours). Real systems combine both: coarse role gates at the edge and fine, data-dependent rules in services.`,
            `Principle of least privilege: grant the minimum permissions necessary, default to deny, and make privileged operations explicit. A new route should be unreachable until someone deliberately opens it, which is the reason to protect everything globally and mark public routes explicitly (@Public in Nest).`,
            `Never trust identity or role data supplied by the client body or query ({ "role": "admin" }). Identity comes only from a verified credential, and roles come from a server-side source of truth or a signed claim.`,
            `Every authentication failure message must be uniform ("Invalid email or password"): different messages for unknown users and wrong passwords let attackers enumerate valid accounts.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: in the browser you hide admin menus and guard routes with a PrivateRoute or router.beforeEach. Those are usability features: anyone can open DevTools, edit state, or call the API directly. Server authorization is the only enforcement. The frontend still plays a role: it stores or forwards the token, handles 401 by refreshing or redirecting to login, and handles 403 by showing a "not allowed" message, which is why the API must return these statuses consistently (Day 10).`,
        },
      ],
    },
    {
      id: 'passwords',
      title: `Passwords: hashing, never encrypting`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A database leak is not an exotic event, so you must assume password storage will eventually be read by an attacker. The defense is a one-way, deliberately slow, salted hash. Fast hashes (MD5, SHA-256) are designed for speed, which lets an attacker test billions of guesses per second on a GPU. Password hashing functions (argon2id, scrypt, bcrypt, PBKDF2) are tuned to cost CPU time and, for argon2id and scrypt, memory, which makes bulk guessing expensive. A random per-password salt ensures that identical passwords produce different hashes and defeats precomputed tables. Encryption is the wrong tool because it is reversible: anyone who obtains the key recovers every password. The program below uses scrypt from node:crypto so it has no dependencies; in production prefer argon2id (the argon2 package) or bcrypt, and store the algorithm and parameters inside the hash string so that you can increase the cost later and rehash on successful login.`,
        },
        {
          kind: 'code',
          example: {
            title: `passwords.ts (library) + passwords-demo.ts (entry)`,
            language: 'typescript',
            code: `/* ========== passwords.ts (exports only; importing this file prints nothing) ========== */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const PARAMS = { N: 16384, r: 8, p: 1 }; // CPU and memory cost; raise over time as hardware improves

function derive(password: string, salt: Buffer, params: { N: number; r: number; p: number }, keyLength = 64): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, params, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16); // unique per password
  const key = await derive(password, salt, PARAMS);
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, saltBase64, hashBase64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltBase64 || !hashBase64) return false;
  const expected = Buffer.from(hashBase64, 'base64');
  const actual = await derive(password, Buffer.from(saltBase64, 'base64'), { N: Number(n), r: Number(r), p: Number(p) }, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected); // constant-time comparison
}

/* ========== passwords-demo.ts (run this file) ========== */
import { hashPassword, verifyPassword } from './passwords.js';

const hash = await hashPassword('correct horse battery staple');
const again = await hashPassword('correct horse battery staple');
const parts = hash.split('$');

console.log('format: ' + parts[0] + ', N=' + parts[1] + ', ' + parts.length + ' parts');
console.log('verify correct password: ' + (await verifyPassword('correct horse battery staple', hash)));
console.log('verify wrong password: ' + (await verifyPassword('Tr0ub4dor&3', hash)));
console.log('same password, different hashes: ' + (hash !== again));`,
            expectedOutput: `format: scrypt, N=16384, 6 parts
verify correct password: true
verify wrong password: false
same password, different hashes: true`,
          },
        },
        {
          kind: 'list',
          items: [
            `scrypt is asynchronous here (it runs on the libuv thread pool, Day 3) so hashing does not block the event loop; the synchronous scryptSync would. Each hash occupies a thread-pool slot for tens of milliseconds, so a flood of login attempts can starve other thread-pool work such as fs and DNS lookups. This is another reason to rate limit login (Day 32).`,
            `Store only the encoded string: algorithm, parameters, salt and hash. That makes migration straightforward: after a successful login, if the stored parameters are weaker than the current policy, rehash and update the row.`,
            `Compare with timingSafeEqual (equal-length buffers), never with ===, so response timing does not reveal how many leading bytes matched.`,
            `Optional pepper: a secret stored outside the database (an environment variable or secret manager) combined with the password, so a database-only leak is not enough. It complicates key rotation, so decide deliberately.`,
            `Policy: require reasonable length (12 or more characters), allow long passphrases and password managers, check against known-breached passwords, and avoid composition rules and forced periodic changes, which push people toward weaker patterns. Never log passwords, including in failed-login debugging.`,
            `Login defenses: rate limit by account and by IP (Day 32), delay or lock after repeated failures without enabling account lockout attacks, run verification against a dummy hash when the user does not exist (so response time does not reveal valid accounts), and consider multi-factor authentication for privileged roles.`,
          ],
        },
      ],
    },
    {
      id: 'tokens-and-jwt',
      title: `Sessions, tokens and JWT: what the bytes mean`,
      blocks: [
        {
          kind: 'paragraph',
          text: `After a successful login the server must recognize the caller on later requests, because HTTP is stateless. Two families of approach exist. Server-side sessions store state (the user id, the expiry) in a database or Redis and give the client an opaque random id, usually in a cookie; every request looks up the session. Revocation is trivial (delete the row), but every request costs a lookup and the session store must be shared across instances. Stateless tokens such as JWTs carry the claims inside a signed token; the server verifies the signature and trusts the content without a lookup, which scales easily and suits service-to-service calls, but a token cannot be revoked before it expires unless you add a denylist, which reintroduces state. Many systems combine them: a short-lived signed access token (5 to 15 minutes) for API calls, and a longer-lived opaque refresh token stored server-side that can be revoked and rotated.`,
        },
        {
          kind: 'paragraph',
          text: `A JWT is three base64url segments separated by dots: header, payload and signature. The header names the algorithm ({"alg":"HS256","typ":"JWT"}); the payload holds claims such as sub (subject, the user id), iat (issued at), exp (expiry) and custom claims like role; the signature is an HMAC (symmetric, one shared secret) or digital signature (asymmetric, RS256 or ES256 with a private key to sign and a public key to verify) over header.payload. The payload is only encoded, not encrypted: anyone holding the token can read it, so never put secrets or sensitive personal data in it. The signature only proves that the content was not altered. The implementation below uses nothing but node:crypto, so every step is visible; use a maintained library (jose, jsonwebtoken, @nestjs/jwt) in production, because it covers many edge cases, but know what it does.`,
        },
        {
          kind: 'code',
          example: {
            title: `jwt.ts (library) + jwt-demo.ts (entry)`,
            language: 'typescript',
            code: `/* ========== jwt.ts (exports only; importing this file prints nothing) ========== */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export interface Claims {
  sub: string;
  role: 'employee' | 'manager' | 'admin';
  iat: number;
  exp: number;
}
export type VerifyResult = { ok: true; claims: Claims } | { ok: false; reason: string };

export const encode = (value: string): string => Buffer.from(value).toString('base64url');
export const decode = (value: string): string => Buffer.from(value, 'base64url').toString('utf8');

export function signJwt(claims: Claims, secret: string): string {
  const header = encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encode(JSON.stringify(claims));
  const signature = createHmac('sha256', secret).update(header + '.' + payload).digest('base64url');
  return header + '.' + payload + '.' + signature;
}

export function verifyJwt(token: string, secret: string, nowSeconds: number): VerifyResult {
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed token' };
  const [header, payload, signature] = parts as [string, string, string];

  let parsedHeader: { alg?: unknown } | null;
  try {
    parsedHeader = JSON.parse(decode(header));
  } catch {
    return { ok: false, reason: 'malformed token' };
  }
  // Pin the algorithm: never let the token choose how it is verified (the "alg: none" attack)
  if (parsedHeader?.alg !== 'HS256') return { ok: false, reason: 'unsupported algorithm' };

  const expected = createHmac('sha256', secret).update(header + '.' + payload).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return { ok: false, reason: 'invalid signature' };

  let claims: Partial<Claims> | null;
  try {
    claims = JSON.parse(decode(payload));
  } catch {
    return { ok: false, reason: 'malformed token' };
  }
  if (!claims || typeof claims.sub !== 'string' || !claims.sub.trim() ||
      (claims.role !== 'employee' && claims.role !== 'manager' && claims.role !== 'admin') ||
      typeof claims.iat !== 'number' || !Number.isFinite(claims.iat) ||
      typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
    return { ok: false, reason: 'invalid claims' };
  }
  if (claims.exp <= nowSeconds) return { ok: false, reason: 'token expired' };
  return { ok: true, claims: { sub: claims.sub, role: claims.role, iat: claims.iat, exp: claims.exp } };
}

/* ========== jwt-demo.ts (run this file) ========== */
import { decode, encode, signJwt, verifyJwt } from './jwt.js';
import type { Claims } from './jwt.js';
import { randomBytes } from 'node:crypto';

const secret = randomBytes(32).toString('hex');
const claims: Claims = { sub: 'u1', role: 'employee', iat: 1000, exp: 1900 };
const token = signJwt(claims, secret);
const [header, payload, signature] = token.split('.') as [string, string, string];

console.log('header: ' + decode(header));
console.log('payload: ' + decode(payload));

const ok = verifyJwt(token, secret, 1500);
console.log('valid at t=1500: ' + (ok.ok ? 'ok sub=' + ok.claims.sub + ' role=' + ok.claims.role : ok.reason));
const expired = verifyJwt(token, secret, 1900);
console.log('expired at t=1900: ' + (expired.ok ? 'ok' : expired.reason));

const forgedPayload = encode(JSON.stringify({ ...claims, role: 'admin' }));
const tampered = verifyJwt(header + '.' + forgedPayload + '.' + signature, secret, 1500);
console.log('tampered payload: ' + (tampered.ok ? 'ok' : tampered.reason));

const noneHeader = encode(JSON.stringify({ alg: 'none', typ: 'JWT' }));
const none = verifyJwt(noneHeader + '.' + forgedPayload + '.', secret, 1500);
console.log('alg none: ' + (none.ok ? 'ok' : none.reason));

const wrongSecret = verifyJwt(token, 'another-secret', 1500);
console.log('wrong secret: ' + (wrongSecret.ok ? 'ok' : wrongSecret.reason));`,
            expectedOutput: `header: {"alg":"HS256","typ":"JWT"}
payload: {"sub":"u1","role":"employee","iat":1000,"exp":1900}
valid at t=1500: ok sub=u1 role=employee
expired at t=1900: token expired
tampered payload: invalid signature
alg none: unsupported algorithm
wrong secret: invalid signature`,
          },
        },
        {
          kind: 'list',
          items: [
            `Always verify the signature and the expiry, and pin the accepted algorithm(s) on the server. Historical libraries accepted alg: none or let an attacker switch RS256 to HS256 and sign with the public key; both disasters come from trusting the header.`,
            `Secrets must be long and random (32 or more bytes), stored outside the code, and rotatable. Support key rotation with a kid (key id) header and a small set of current verification keys. With asymmetric signing, only the issuer holds the private key, so other services can verify tokens without being able to forge them.`,
            `Keep claims minimal: user id, role if needed, expiry, optionally issuer (iss) and audience (aud) that you also verify. Roles inside the token can be stale until it expires; for high-impact changes (demotion, deactivation) either use short lifetimes or check the user record on sensitive operations.`,
            `Short access tokens plus rotating refresh tokens: the refresh token is opaque, stored hashed on the server, and exchanged at a dedicated endpoint. On each use you issue a new refresh token and invalidate the old one; if an already-used token is presented again, assume theft and revoke the whole token family (Exercise 1). This limits the damage window and gives you logout and "sign out everywhere".`,
            `Never log tokens or put them in URLs (they end up in access logs, browser history and referrer headers). Redact the Authorization header in your logger configuration.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Where does the frontend keep the token? Storing a long-lived token in localStorage exposes it to any script that runs on your page, so a single XSS bug leaks full account access. An httpOnly cookie is invisible to JavaScript but is sent automatically by the browser, which brings cross-site request forgery (CSRF) into play: set SameSite=Lax or Strict, use Secure, and for state-changing requests add CSRF protection (a token or custom header check). A common architecture keeps the refresh token in an httpOnly, Secure, SameSite cookie scoped to the refresh path, and the short-lived access token in memory only (a variable in your auth context), sent in the Authorization: Bearer header. A page reload then triggers a silent refresh. If the API and SPA live on different origins, remember that cookies with credentials need CORS with an explicit origin and Access-Control-Allow-Credentials (Day 9).`,
        },
      ],
    },
    {
      id: 'express-auth',
      title: `Express: login, authenticate, requireRole and ownership checks`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The Express version assembles the pieces from Day 9. Three users with different roles are seeded with hashed passwords. POST /auth/login verifies credentials, always doing a hash comparison (against a dummy hash when the user does not exist) and answering the same 401 message for both failure causes. The authenticate middleware parses Authorization: Bearer <token>, verifies it and stores the identity on req.auth (typed through declaration merging). requireRole is a factory that returns a role check. Object-level authorization, a user editing only their own profile unless admin, is written inside the route because it depends on the resource id: in a layered application the same rule lives in the service so every entry point shares it. The code imports the two helper modules shown above.`,
        },
        {
          kind: 'code',
          example: {
            title: `Authentication and role middleware in Express (auth-app.ts)`,
            language: 'typescript',
            code: `import express from 'express';
import type { RequestHandler } from 'express';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { hashPassword, verifyPassword } from './passwords.js';
import { signJwt, verifyJwt } from './jwt.js';

type Role = 'employee' | 'manager' | 'admin';
interface User {
  id: string;
  email: string;
  role: Role;
  passwordHash: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: { id: string; role: Role };
    }
  }
}

const SECRET = randomBytes(32).toString('hex'); // local demo; production loads a persistent signing key
const TOKEN_TTL_SECONDS = 900;
const nowSeconds = (): number => Math.floor(Date.now() / 1000);

const users: User[] = [
  { id: 'u1', email: 'ada@example.com', role: 'admin', passwordHash: await hashPassword('ada-secret-phrase') },
  { id: 'u2', email: 'grace@example.com', role: 'manager', passwordHash: await hashPassword('grace-secret-phrase') },
  { id: 'u3', email: 'alan@example.com', role: 'employee', passwordHash: await hashPassword('alan-secret-phrase') },
];
const DUMMY_HASH = await hashPassword('dummy-password-for-timing');

const authenticate: RequestHandler = (req, res, next) => {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    res.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'Authentication required' });
    return;
  }
  const result = verifyJwt(token, SECRET, nowSeconds());
  if (!result.ok) {
    res.set('WWW-Authenticate', 'Bearer error="invalid_token"').status(401).json({ error: 'Invalid or expired token' });
    return;
  }
  req.auth = { id: result.claims.sub, role: result.claims.role };
  next();
};

const requireRole =
  (...allowed: Role[]): RequestHandler =>
  (req, res, next) => {
    if (!req.auth || !allowed.includes(req.auth.role)) {
      res.status(403).json({ error: 'Insufficient role' });
      return;
    }
    next();
  };

const app = express();
app.use(express.json());

app.post('/auth/login', async (req, res) => {
  const { email, password } = (req.body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'email and password are required' });
    return;
  }
  const user = users.find((candidate) => candidate.email === email.trim().toLowerCase());
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH); // always do the work
  if (!user || !passwordOk) {
    res.status(401).json({ error: 'Invalid email or password' }); // same message for both causes
    return;
  }
  const issuedAt = nowSeconds();
  const accessToken = signJwt({ sub: user.id, role: user.role, iat: issuedAt, exp: issuedAt + TOKEN_TTL_SECONDS }, SECRET);
  res.json({ accessToken, tokenType: 'Bearer', expiresIn: TOKEN_TTL_SECONDS });
});

app.get('/me', authenticate, (req, res) => {
  res.json(req.auth);
});

app.get('/admin/users', authenticate, requireRole('admin'), (_req, res) => {
  res.json(users.map((user) => user.email));
});

app.patch('/employees/:id/profile', authenticate, (req, res) => {
  const isOwner = req.auth?.id === req.params.id;
  if (!isOwner && req.auth?.role !== 'admin') {
    res.status(403).json({ error: 'You can only edit your own profile' }); // object-level authorization
    return;
  }
  res.json({ id: req.params.id, phone: (req.body as { phone?: string }).phone });
});

const server = app.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;

  async function login(email: string, password: string): Promise<{ status: number; token?: string; body: string }> {
    const response = await fetch(base + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = await response.text();
    return { status: response.status, token: response.ok ? (JSON.parse(body) as { accessToken: string }).accessToken : undefined, body };
  }

  async function call(label: string, method: string, path: string, token?: string, body?: unknown): Promise<void> {
    const response = await fetch(base + path, {
      method,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const challenge = response.headers.get('www-authenticate');
    console.log(label + ' -> ' + response.status + ' ' + (await response.text()) + (challenge ? ' [WWW-Authenticate: ' + challenge + ']' : ''));
  }

  const wrong = await login('alan@example.com', 'not-the-password');
  console.log('login wrong password -> ' + wrong.status + ' ' + wrong.body);
  const unknown = await login('nobody@example.com', 'whatever-password');
  console.log('login unknown email -> ' + unknown.status + ' ' + unknown.body);

  const alan = await login('alan@example.com', 'alan-secret-phrase');
  const ada = await login('ada@example.com', 'ada-secret-phrase');
  console.log('login alan -> ' + alan.status + ' ' + (JSON.parse(alan.body) as { tokenType: string; expiresIn: number }).tokenType + ' expiresIn=' + (JSON.parse(alan.body) as { expiresIn: number }).expiresIn);

  await call('GET /me without token', 'GET', '/me');
  await call('GET /me with token', 'GET', '/me', alan.token);
  await call('GET /me with garbage token', 'GET', '/me', 'abc.def.ghi');
  await call('GET /admin/users as employee', 'GET', '/admin/users', alan.token);
  await call('GET /admin/users as admin', 'GET', '/admin/users', ada.token);
  await call('PATCH own profile as employee', 'PATCH', '/employees/u3/profile', alan.token, { phone: '555-0100' });
  await call('PATCH other profile as employee', 'PATCH', '/employees/u1/profile', alan.token, { phone: '555-0199' });
  await call('PATCH other profile as admin', 'PATCH', '/employees/u3/profile', ada.token, { phone: '555-0111' });
  server.close();
});`,
            expectedOutput: `login wrong password -> 401 {"error":"Invalid email or password"}
login unknown email -> 401 {"error":"Invalid email or password"}
login alan -> 200 Bearer expiresIn=900
GET /me without token -> 401 {"error":"Authentication required"} [WWW-Authenticate: Bearer]
GET /me with token -> 200 {"id":"u3","role":"employee"}
GET /me with garbage token -> 401 {"error":"Invalid or expired token"} [WWW-Authenticate: Bearer error="invalid_token"]
GET /admin/users as employee -> 403 {"error":"Insufficient role"}
GET /admin/users as admin -> 200 ["ada@example.com","grace@example.com","alan@example.com"]
PATCH own profile as employee -> 200 {"id":"u3","phone":"555-0100"}
PATCH other profile as employee -> 403 {"error":"You can only edit your own profile"}
PATCH other profile as admin -> 200 {"id":"u3","phone":"555-0111"}`,
          },
        },
        {
          kind: 'list',
          items: [
            `401 (with WWW-Authenticate) for missing, malformed, expired or forged credentials; 403 when the identity is fine but the role or ownership is wrong. Frontends use the distinction: 401 triggers refresh or login, 403 shows "not allowed".`,
            `The role comes from the verified token, never from the request body or a header the client controls. The two PATCH checks show that role checks alone do not protect individual records: an employee has the right role to edit a profile, yet may only edit their own.`,
            `The demo generates a fresh secret at startup, so old tokens stop working after a restart. Production instances load a shared, high-entropy signing key from validated configuration (Day 26) and coordinate rotation. A bearer token is a password with a time limit: serve the API over HTTPS only.`,
            `Applying authenticate per route is explicit but easy to forget on a new route. In larger apps put protected routes in a router with router.use(authenticate), or invert the default (authenticate everything, whitelist public paths such as /auth/login and /health), which is the pattern Nest makes declarative.`,
            `Roles inside the token reflect the state at login. If an admin demotes a user, the old token still carries the old role until it expires, so keep access tokens short and re-read sensitive attributes from the database in the service for high-risk operations.`,
          ],
        },
      ],
    },
    {
      id: 'nest-auth',
      title: `NestJS: global AuthGuard, RolesGuard and decorators`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Nest turns the same design into declarative metadata. Custom decorators created with SetMetadata attach flags to handlers and controllers: @Public() marks a route as open, @Roles("admin") lists required roles. Two guards registered globally through APP_GUARD read that metadata with Reflector. getAllAndOverride checks the handler first and then the class, so a method-level decoration overrides the controller's. AuthGuard authenticates everything except @Public routes (secure by default), and RolesGuard enforces @Roles where present. Guards run in registration order, so authentication always precedes authorization. With the pipeline from Day 15 in mind, both guards run before pipes and handler, and the errors they throw are formatted by your exception filter. In real projects you would use @nestjs/passport or @nestjs/jwt for token handling and a UsersService for lookups; the structure is the same.`,
        },
        {
          kind: 'code',
          example: {
            title: `Global guards with @Public and @Roles (nest-auth.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Controller, ForbiddenException, Get, Injectable, Module, SetMetadata, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { signJwt, verifyJwt } from './jwt.js';

type Role = 'employee' | 'manager' | 'admin';
interface AuthedRequest {
  headers: Record<string, string | undefined>;
  auth?: { id: string; role: Role };
}

const SECRET = randomBytes(32).toString('hex'); // shared only with this demo's in-process fixture issuer
const nowSeconds = (): number => Math.floor(Date.now() / 1000);

const IS_PUBLIC = 'isPublic';
const ROLES = 'roles';
const Public = () => SetMetadata(IS_PUBLIC, true);
const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

@Injectable()
class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Authentication required');
    const result = verifyJwt(token, SECRET, nowSeconds());
    if (!result.ok) throw new UnauthorizedException('Invalid or expired token');
    request.auth = { id: result.claims.sub, role: result.claims.role };
    return true;
  }
}

@Injectable()
class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [context.getHandler(), context.getClass()]);
    if (!required) return true; // no @Roles: any authenticated user
    const { auth } = context.switchToHttp().getRequest<AuthedRequest>();
    if (!auth || !required.includes(auth.role)) throw new ForbiddenException('Insufficient role');
    return true;
  }
}

@Controller()
class AppController {
  @Public()
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('profile')
  profile() {
    return { ok: true };
  }

  @Roles('admin')
  @Get('admin/reports')
  reports() {
    return { reports: ['headcount', 'leave-balances'] };
  }
}

@Module({
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard }, // runs first
    { provide: APP_GUARD, useClass: RolesGuard }, // then roles
  ],
})
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;

// Fixtures for the two test callers, not an HTTP endpoint. A real login uses verified user records.
function tokenFor(sub: string, role: Role): string {
  const iat = nowSeconds();
  return signJwt({ sub, role, iat, exp: iat + 900 }, SECRET);
}

async function call(label: string, path: string, token?: string): Promise<void> {
  const response = await fetch(base + path, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
  console.log(label + ' -> ' + response.status + ' ' + (await response.text()));
}

const employee = tokenFor('u3', 'employee');
const admin = tokenFor('u1', 'admin');

await call('GET /health (no token)', '/health');
await call('GET /profile (no token)', '/profile');
await call('GET /profile (employee)', '/profile', employee);
await call('GET /admin/reports (employee)', '/admin/reports', employee);
await call('GET /admin/reports (admin)', '/admin/reports', admin);
await app.close();`,
            expectedOutput: `GET /health (no token) -> 200 {"status":"ok"}
GET /profile (no token) -> 401 {"message":"Authentication required","error":"Unauthorized","statusCode":401}
GET /profile (employee) -> 200 {"ok":true}
GET /admin/reports (employee) -> 403 {"message":"Insufficient role","error":"Forbidden","statusCode":403}
GET /admin/reports (admin) -> 200 {"reports":["headcount","leave-balances"]}`,
          },
        },
        {
          kind: 'list',
          items: [
            `Secure by default: the global AuthGuard rejects every request unless the route is explicitly marked @Public. A developer who adds a new endpoint and forgets about security gets a 401 (fail closed) instead of an open endpoint (fail open).`,
            `Metadata, not conditionals: the rule "only admins" is visible at the route declaration and can be listed automatically (for documentation and audits). Reflector.getAllAndOverride resolves precedence between method and class.`,
            `Identity propagation: the AuthGuard stores the identity on the request; a custom parameter decorator such as @CurrentUser() (created with createParamDecorator) hands it to handlers without them touching the request.`,
            `Record-level rules (ownership, manager of this employee) belong in services that receive the actor (id and role) and the target, such as leaveService.approve(actor, requestId). Guards decide coarse access; services enforce data-dependent rules, and both are tested separately (Day 17).`,
            `Do not roll your own identity system casually. Production systems usually delegate to an OpenID Connect provider (Auth0, Cognito, Keycloak, Entra ID, Google) for password storage, MFA, passkeys, account recovery and social login, and the API only verifies the provider's JWTs against its published keys (JWKS). The mechanisms you implemented today are exactly what you verify, whether you or a provider issue the token.`,
          ],
        },
      ],
    },
    {
      id: 'object-level-access',
      title: `Object-level access, threats and hardening checklist`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Object-level authorization (BOLA/IDOR): for every endpoint that takes a resource id, ask "may this caller access this particular record?" Load the resource, or a relationship to it, and check ownership, management chain or tenant before acting. Role checks alone never prevent one employee from reading another's leave request by changing the id in the URL. Automatic filters in repository queries (WHERE employee_id = actor.id) are safer than remembering to check after fetching.`,
            `Mass assignment and privilege escalation: never allow request bodies to set role, ownerId, isAdmin or tenantId (Day 11). Separate DTOs for self-service and admin updates.`,
            `Brute force and credential stuffing: rate limit login and password reset, add progressive delays, monitor for many failed logins per account or per IP, support MFA for privileged roles, and notify users of suspicious logins.`,
            `Session and token hygiene: short access tokens, rotating refresh tokens, revocation on password change, logout that revokes the refresh token, httpOnly Secure SameSite cookies when cookies are used, and no tokens in URLs or logs.`,
            `Transport: HTTPS everywhere with HSTS. A bearer token over plain HTTP is a stolen token. Behind a proxy that terminates TLS, configure trust proxy correctly so req.secure and req.ip are meaningful (Day 8).`,
            `Auditability: record who did what (actor id, action, target, outcome, request id) for sensitive operations such as approvals and role changes (Day 43). Authentication failures and authorization denials are security signals; count them in metrics (Day 28).`,
            `Error hygiene: uniform messages for login failures, no stack traces, no hints about which part of a credential failed, and constant-time comparisons for secrets.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `For the HR project the model will be: three roles (employee, manager, admin), tokens with 15 minute lifetimes and rotating refresh tokens, a global AuthGuard with explicit @Public routes, and service-level rules such as "a manager may approve leave only for employees who report to them, and never their own request". Those service rules are where most real authorization bugs hide, so each one deserves a unit test for the allowed case and at least one test for every denied case (Day 17).`,
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-16-ex1',
      prompt: `Implement refresh-token rotation with reuse detection using an in-memory store. Each refresh token belongs to a "family" (one login). Exchanging a token returns a new token in the same family and marks the old one used. If a used token is presented again, revoke the whole family. Demonstrate the sequence: exchange t1, replay t1, then try the newest token.`,
      solution: {
        explanation: `Rotation limits how long a stolen refresh token is useful, and reuse detection turns a theft into a visible event. When the legitimate client and an attacker both hold the same token, whoever uses it second presents a token that has already been used. The server cannot know which party is honest, so it revokes the entire family, forcing a fresh login; the legitimate user is inconvenienced, the attacker is locked out. In production store only a hash of each token (so a database leak does not yield usable tokens), keep an expiry per token and a absolute lifetime per family, make the exchange atomic (a transaction or an atomic update, since two simultaneous exchanges of the same token would otherwise both succeed), and log reuse as a security event. Be tolerant of benign races (a short grace window) if your clients can legitimately retry.`,
        example: {
          title: `Rotation with reuse detection`,
          language: 'typescript',
          code: `import { randomUUID } from 'node:crypto';

type Rotation = { ok: true; token: string } | { ok: false; reason: string };

class RefreshTokens {
  private tokens = new Map<string, { family: string; used: boolean }>();
  private revokedFamilies = new Set<string>();

  issue(family: string = randomUUID()): string {
    const token = randomUUID();
    this.tokens.set(token, { family, used: false });
    return token;
  }

  rotate(token: string): Rotation {
    const entry = this.tokens.get(token);
    if (!entry) return { ok: false, reason: 'unknown token' };
    if (this.revokedFamilies.has(entry.family)) return { ok: false, reason: 'token revoked' };
    if (entry.used) {
      this.revokedFamilies.add(entry.family); // somebody replayed an old token: assume theft
      return { ok: false, reason: 'reuse detected, family revoked' };
    }
    entry.used = true;
    return { ok: true, token: this.issue(entry.family) };
  }
}

const store = new RefreshTokens();
const t1 = store.issue();

const first = store.rotate(t1);
console.log('rotate t1: ' + (first.ok ? 'ok' : first.reason));
const replay = store.rotate(t1);
console.log('rotate t1 again: ' + (replay.ok ? 'ok' : replay.reason));
const newest = first.ok ? store.rotate(first.token) : { ok: false as const, reason: 'no token' };
console.log('rotate t2 after revocation: ' + (newest.ok ? 'ok' : newest.reason));`,
          expectedOutput: `rotate t1: ok
rotate t1 again: reuse detected, family revoked
rotate t2 after revocation: token revoked`,
        },
      },
    },
    {
      id: 'day-16-ex2',
      prompt: `Review this login handler and list every weakness: it returns "No such user" or "Wrong password" separately, compares with ===, stores passwords with SHA-256, reads the role from the request body, signs tokens that never expire, and logs the request body on failure. Say what you would change.`,
      solution: {
        explanation: `Separate messages enable user enumeration; return one uniform 401 message and perform the hash comparison against a dummy hash for unknown users so timing does not leak either. Comparing a computed hash with === is not constant-time, use timingSafeEqual. SHA-256 is fast, so a leaked table can be brute-forced at billions of guesses per second and, without a salt, lookup tables break it instantly: use argon2id, scrypt or bcrypt with a per-password salt and encoded parameters. Reading the role from the body is privilege escalation by design: the role must come from the user record on the server. Tokens that never expire make a stolen token permanent: add exp (minutes), issue refresh tokens separately, and verify exp, iss and aud. Logging the request body writes plaintext passwords into logs that are copied to many systems: log only the user identifier or a request id, and configure the logger to redact authorization headers and password fields. Add rate limiting and monitoring on the endpoint, and consider MFA for privileged roles.`,
      },
    },
    {
      id: 'day-16-ex3',
      prompt: `Write the object-level rule for viewing a leave request: employees may view only their own, managers may view requests of employees who report to them (and their own), and admins may view all. Implement it as a pure function and test the allow and deny cases, including the manager viewing a request of someone from another team.`,
      solution: {
        explanation: `A pure function that takes the actor, the target request's owner and the reporting relationship is trivial to test exhaustively and is called by the service for every read and mutation, regardless of entry point. The test matrix should include every role against every relationship (self, direct report, unrelated, other manager's report), because authorization bugs hide in the combinations nobody wrote a test for. Return a boolean (or a decision with a reason) and let the caller choose 403 or 404. For list endpoints, do not filter after loading everything; push the same rule into the query as a predicate so that unauthorized rows are never fetched and pagination counts remain correct.`,
        example: {
          title: `Ownership and management-chain authorization`,
          language: 'typescript',
          code: `type Role = 'employee' | 'manager' | 'admin';
interface Actor {
  id: string;
  role: Role;
}

const managerOf: Record<string, string> = { u3: 'u2', u4: 'u2', u5: 'u6' }; // employee -> manager

function canViewLeaveRequest(actor: Actor, ownerId: string): boolean {
  if (actor.role === 'admin') return true;
  if (actor.id === ownerId) return true;
  return actor.role === 'manager' && managerOf[ownerId] === actor.id;
}

const cases: Array<[string, Actor, string]> = [
  ['employee views own', { id: 'u3', role: 'employee' }, 'u3'],
  ['employee views colleague', { id: 'u3', role: 'employee' }, 'u4'],
  ['manager views direct report', { id: 'u2', role: 'manager' }, 'u3'],
  ['manager views other team', { id: 'u2', role: 'manager' }, 'u5'],
  ['admin views anyone', { id: 'u1', role: 'admin' }, 'u5'],
];
for (const [label, actor, ownerId] of cases) {
  console.log(label + ': ' + (canViewLeaveRequest(actor, ownerId) ? 'allow' : 'deny'));
}`,
          expectedOutput: `employee views own: allow
employee views colleague: deny
manager views direct report: allow
manager views other team: deny
admin views anyone: allow`,
        },
      },
    },
    {
      id: 'day-16-ex4',
      prompt: `Write a function that builds the Set-Cookie header value for a refresh token: httpOnly, Secure, SameSite=Strict, scoped to the /auth path and valid for seven days. Explain what each attribute protects against and why the access token should not be stored in this cookie.`,
      solution: {
        explanation: `HttpOnly prevents JavaScript from reading the cookie, so an XSS bug cannot exfiltrate it. Secure restricts it to HTTPS so it is not exposed on plain connections. SameSite=Strict (or Lax) stops the browser from sending the cookie on cross-site requests, which blocks most CSRF attacks. Path=/auth limits where the browser sends it, so ordinary API calls never carry the long-lived credential and only the refresh and logout endpoints do. Max-Age sets the lifetime (seven days is 604800 seconds). The access token is different: if it were also cookie-based it would be attached automatically to every request, including forged cross-site requests, so APIs keep it in memory and send it explicitly in the Authorization header, which a malicious page cannot do on the user's behalf; the trade-off is that an XSS bug could still use the in-memory token while the page is open, which short lifetimes and a strict Content-Security-Policy mitigate. In Express, res.cookie(name, value, options) produces the same header; in a cross-origin setup add CORS with credentials.`,
        example: {
          title: `Building a hardened refresh cookie`,
          language: 'typescript',
          code: `function refreshCookie(token: string, maxAgeSeconds: number): string {
  return [
    'refresh=' + encodeURIComponent(token),
    'Max-Age=' + maxAgeSeconds,
    'Path=/auth',
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
  ].join('; ');
}

console.log(refreshCookie('abc123', 7 * 24 * 60 * 60));`,
          expectedOutput: `refresh=abc123; Max-Age=604800; Path=/auth; HttpOnly; Secure; SameSite=Strict`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Storing passwords with a fast hash (MD5, SHA-1, SHA-256), without a salt, or encrypting them reversibly.`,
      correction: `Use argon2id, scrypt or bcrypt with a unique salt and encoded parameters, compare with a constant-time function, and rehash on login when parameters are upgraded.`,
    },
    {
      mistake: `Verifying only roles and forgetting object-level checks, so users can read or change other users' records by changing an id in the URL (BOLA/IDOR).`,
      correction: `Check ownership or relationship for every resource access in the service layer, ideally by building the rule into the query, and write deny-case tests for each role and relationship.`,
    },
    {
      mistake: `Trusting JWT contents without verification, accepting any algorithm, using a weak or hard-coded secret, or issuing tokens that never expire.`,
      correction: `Verify the signature with a pinned algorithm, check exp, iss and aud, use long random secrets from a secret manager (or asymmetric keys), and keep access tokens short-lived with rotating refresh tokens.`,
    },
    {
      mistake: `Keeping long-lived tokens in localStorage, or using cookie authentication without SameSite and CSRF protection.`,
      correction: `Keep the access token in memory and the refresh token in an httpOnly, Secure, SameSite cookie scoped to the refresh path; add CSRF defenses for cookie-authenticated state-changing requests and a strict Content-Security-Policy.`,
    },
    {
      mistake: `Different login error messages (or timings) for unknown users versus wrong passwords, and no rate limiting on login.`,
      correction: `Return one uniform 401, run the hash comparison against a dummy hash for unknown users, rate limit by account and IP, and monitor failed logins.`,
    },
    {
      mistake: `Adding a route and forgetting to protect it (opt-in authentication), or reading the role or user id from the request body.`,
      correction: `Protect everything by default (global guard) and mark public routes explicitly; derive identity and roles only from the verified token or server-side records.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-16-q1',
      topic: 'http-and-apis',
      question: `What is the difference between authentication and authorization, and between 401 and 403?`,
      answer: `Authentication establishes who the caller is by verifying a credential (password, token, certificate, passkey). Authorization decides whether that identity may perform the requested action on the requested resource, using roles (RBAC), attributes and relationships (ABAC) or ownership. A 401 Unauthorized response means the request lacks valid authentication (missing, malformed, expired or forged credentials) and should include a WWW-Authenticate header; clients typically respond by refreshing a token or prompting for login. A 403 Forbidden response means the caller is authenticated but not permitted, and re-authenticating will not help. A related decision is whether a forbidden object-level access should return 403 or 404 to avoid revealing that the resource exists. Apply the codes consistently, because frontends and monitoring depend on them: a spike of 401s may indicate expired tokens or an attack, while 403s point to permission configuration or abuse.`,
    },
    {
      id: 'day-16-q2',
      topic: 'http-and-apis',
      question: `How should passwords be stored, and what attacks does that design defend against?`,
      answer: `Passwords must be stored as the output of a slow, salted, one-way password hashing function such as argon2id, scrypt or bcrypt, never as plain text, reversible encryption or a fast hash like SHA-256. A unique random salt per password defeats precomputed rainbow tables and prevents identical passwords from sharing hashes. The cost parameters (iterations, memory) make each guess expensive, so a stolen database cannot be brute-forced cheaply, and storing the algorithm and parameters with the hash lets you increase the cost and rehash at login. Verification uses a constant-time comparison. Complementary defenses include rate limiting and monitoring login attempts to counter online guessing and credential stuffing, checking passwords against known-breached lists, multi-factor authentication, uniform error messages to avoid account enumeration, and never logging credentials. An optional pepper held outside the database adds protection against database-only leaks.`,
    },
    {
      id: 'day-16-q3',
      topic: 'http-and-apis',
      question: `Explain how JWT authentication works, its advantages and its limitations compared with server-side sessions.`,
      answer: `A JWT consists of a header (algorithm), a payload of claims (sub, exp, role) and a signature computed over them with a secret (HMAC) or a private key. After login the server issues a token; the client sends it in the Authorization header, and the server verifies the signature and expiry and trusts the claims without querying storage. Advantages: stateless verification that scales horizontally, easy use across services (with asymmetric keys others can verify but not issue), and no session store. Limitations: tokens cannot be revoked before they expire without adding server state (a denylist), claims can be stale (a demoted user keeps the old role until expiry), the payload is readable by anyone who holds the token, and implementation mistakes (accepting alg none, weak secrets, no expiry, tokens in localStorage) are common. Sessions store state server-side with an opaque id, giving instant revocation and no data exposure at the cost of a lookup per request. A common compromise is short-lived access JWTs plus revocable rotating refresh tokens kept server-side.`,
    },
    {
      id: 'day-16-q4',
      topic: 'express-and-nest',
      question: `How would you implement role-based access control in Express and in NestJS?`,
      answer: `In Express write an authenticate middleware that reads and verifies the bearer token and attaches the identity (req.auth), and a requireRole(...roles) middleware factory that compares the identity's role to the allowed list and returns 403 otherwise; mount them on routers or routes (router.use(authenticate), app.get("/admin", authenticate, requireRole("admin"), handler)), taking care that protected routes are declared after the guard. In NestJS create decorators with SetMetadata (@Public, @Roles("admin")), register an AuthGuard and a RolesGuard as APP_GUARD providers, and read the metadata with Reflector.getAllAndOverride for the handler and class. That gives secure-by-default behavior and keeps rules next to routes. In both frameworks, roles must come from a verified token or the database rather than from client input, and data-dependent rules (ownership, reporting line) belong in the service layer, which receives the actor, because role checks at the route do not prevent access to other users' records. Each rule should be covered by tests for allowed and denied cases.`,
    },
    {
      id: 'day-16-q5',
      topic: 'production',
      question: `Where should a single-page app store tokens, and how do XSS and CSRF influence the choice?`,
      answer: `Tokens in localStorage or sessionStorage are readable by any script on the page, so a single XSS vulnerability or a malicious dependency can steal them. HttpOnly cookies cannot be read by JavaScript, which defends against token theft via XSS, but browsers attach cookies automatically, creating CSRF risk for state-changing requests; mitigate with SameSite=Lax or Strict, Secure, CSRF tokens or custom-header checks and a restrictive CORS policy. A widely used compromise is to keep the long-lived refresh token in an httpOnly, Secure, SameSite cookie limited to the refresh endpoint path, and keep the short-lived access token only in memory, sending it in the Authorization header, so the page can authenticate API calls but nothing long-lived is accessible to scripts. After a reload the app silently calls the refresh endpoint. Regardless of storage, prevent XSS with output encoding and a strict Content-Security-Policy, keep access tokens short, rotate refresh tokens and detect reuse, and serve everything over HTTPS.`,
    },
  ],
} satisfies LessonContent;
