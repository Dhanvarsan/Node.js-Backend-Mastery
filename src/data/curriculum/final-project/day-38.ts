import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Implement POST /auth/login against seeded users with bcrypt/argon2 verify and JWT access tokens.`,
    `Expose GET /me that returns principal id, email, role and linked employeeId.`,
    `Add auth middleware/guard that rejects missing/invalid tokens with 401 and attaches Actor to the request context.`,
    `Implement permission guards that map Day 36 actions to routes and return 403 when the role cannot proceed.`,
    `Deactivate login for is_active = false users and for employees with deactivated_at set.`,
    `Keep secrets in config (JWT_SECRET ≥ 32 chars), set short access-token TTL, and never return password_hash.`,
    `Write unit/integration tests for happy login, bad password, expired token and forbidden role.`,
  ],
  sections: [
    {
      id: 'login-flow',
      title: `Sign-in: verify hash, issue token`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Day 38 adds the security boundary every later route depends on. Login looks up the user by normalized email, verifies the password hash, checks is_active, then signs a JWT containing sub (user id), role and optionally employeeId. Prefer access tokens with 15–60 minute expiry for this project; refresh tokens are optional extra credit. Constant-time failure messages matter: return the same 401 body for unknown email and bad password to avoid account enumeration.`,
        },
        {
          kind: 'code',
          example: {
            title: `AuthService.login (library-style)`,
            language: 'typescript',
            code: `import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

type UserRow = {
  id: string; email: string; password_hash: string;
  role: 'employee' | 'manager' | 'hr_admin'; is_active: boolean;
  employee_id: string | null;
};

type TokenClaims = { sub: string; role: UserRow['role']; employeeId: string | null };

export async function login(
  findUser: (email: string) => Promise<UserRow | null>,
  email: string,
  password: string,
  jwtSecret: string,
): Promise<{ accessToken: string; expiresIn: number } | { error: 'INVALID_CREDENTIALS' | 'INACTIVE' }> {
  const user = await findUser(email.trim().toLowerCase());
  if (!user) {
    await bcrypt.compare(password, '$2a$10$invalidhashinvalidhashinvalidho'); // dummy work
    return { error: 'INVALID_CREDENTIALS' };
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return { error: 'INVALID_CREDENTIALS' };
  if (!user.is_active) return { error: 'INACTIVE' };
  const expiresIn = 3600;
  const claims: TokenClaims = { sub: user.id, role: user.role, employeeId: user.employee_id };
  const accessToken = jwt.sign(claims, jwtSecret, { expiresIn });
  return { accessToken, expiresIn };
}

// Demo with a known bcrypt hash for "Password123!"
const hash = bcrypt.hashSync('Password123!', 10);
const demoUser: UserRow = {
  id: '33333333-3333-3333-3333-333333333333',
  email: 'emp@acme.test', password_hash: hash, role: 'employee',
  is_active: true, employee_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
};
login(async () => demoUser, 'emp@acme.test', 'Password123!', 'x'.repeat(32)).then((r) => {
  if ('accessToken' in r) console.log('token_parts=' + r.accessToken.split('.').length + ' exp=' + r.expiresIn);
  else console.log(r.error);
});
login(async () => demoUser, 'emp@acme.test', 'wrong', 'x'.repeat(32)).then((r) => {
  console.log('bad=' + ('error' in r ? r.error : 'unexpected'));
});`,
            expectedOutput: `token_parts=3 exp=3600
bad=INVALID_CREDENTIALS`,
          },
        },
      ],
    },
    {
      id: 'guards',
      title: `Bearer guard and permission boundaries`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Every protected route reads Authorization: Bearer <token>, verifies signature and expiry, and loads Actor { userId, role, employeeId }. Nest: AuthGuard + RolesGuard or a custom PermissionsGuard. Express: authMiddleware then requirePermission('employees:write'). Resource ownership checks (team leave) belong in the service after loading the entity — guards handle coarse role gates first.`,
        },
        {
          kind: 'code',
          example: {
            title: `requirePermission + route table`,
            language: 'typescript',
            code: `type Role = 'employee' | 'manager' | 'hr_admin';
type Action = 'employees:read_all' | 'employees:write' | 'leave:approve_team' | 'audit:read';

const allowed: Record<Role, readonly Action[]> = {
  employee: [],
  manager: ['leave:approve_team'],
  hr_admin: ['employees:read_all', 'employees:write', 'leave:approve_team', 'audit:read'],
};

function requirePermission(role: Role, action: Action): { ok: true } | { ok: false; status: 403 } {
  if (!allowed[role].includes(action)) return { ok: false, status: 403 };
  return { ok: true };
}

const samples: [Role, Action][] = [
  ['employee', 'employees:read_all'],
  ['hr_admin', 'employees:write'],
  ['manager', 'leave:approve_team'],
];
for (const [role, action] of samples) {
  const r = requirePermission(role, action);
  console.log(role + ' ' + action + ' -> ' + (r.ok ? 'allow' : r.status));
}`,
            expectedOutput: `employee employees:read_all -> 403
hr_admin employees:write -> allow
manager leave:approve_team -> allow`,
          },
        },
        {
          kind: 'list',
          items: [
            `GET /me requires auth only — any role.`,
            `POST /employees requires employees:write (hr_admin).`,
            `POST /leave-requests/:id/approve requires leave:approve_team then ownership in service.`,
            `Missing Authorization → 401; bad role → 403; do not leak whether the leave id exists to unrelated employees (prefer 404).`,
            `JWTs may embed role for convenience, but never treat an unsigned client claim as authority. Verify the signature, then either trust a short-TTL embedded role or reload role from the database on sensitive admin actions (role changes mid-session).`,
          ],
        },
      ],
    },
    {
      id: 'me-and-errors',
      title: `GET /me and auth error contracts`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Error helpers used by auth routes`,
            language: 'typescript',
            code: `type ApiError = { error: { code: string; message: string; requestId: string } };

function authError(code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'INVALID_CREDENTIALS' | 'INACTIVE', requestId: string): ApiError {
  const messages = {
    UNAUTHORIZED: 'Authentication required',
    FORBIDDEN: 'You do not have permission to perform this action',
    INVALID_CREDENTIALS: 'Invalid email or password',
    INACTIVE: 'Account is inactive',
  } as const;
  return { error: { code, message: messages[code], requestId } };
}

console.log(JSON.stringify(authError('INVALID_CREDENTIALS', 'req_9')));
console.log(JSON.stringify(authError('FORBIDDEN', 'req_9')));`,
            expectedOutput: `{"error":{"code":"INVALID_CREDENTIALS","message":"Invalid email or password","requestId":"req_9"}}
{"error":{"code":"FORBIDDEN","message":"You do not have permission to perform this action","requestId":"req_9"}}`,
          },
        },
        {
          kind: 'paragraph',
          text: `/me joins users to employees on user_id. If HR has not linked a profile yet, employeeId is null and leave endpoints that require a profile return 422 PROFILE_REQUIRED. That keeps onboarding flexible without inventing fake employee rows.`,
        },
      ],
    },
    {
      id: 'security-checklist',
      title: `Security checklist for Day 38`,
      blocks: [
        {
          kind: 'list',
          items: [
            `JWT_SECRET from validated config; different values in test vs dev.`,
            `Password hashes: use bcrypt (cost ≥ 10, as in the login sketch) or argon2id with explicit memory/time parameters — never a generic reversible "encryption" of passwords.`,
            `Helmet, CORS allowlist, body size limits from production module habits.`,
            `Rate-limit /auth/login (even in-memory for the project) to slow brute force.`,
            `Log login failures with email domain or hashed email, not raw passwords.`,
            `Integration test: manager token cannot POST /employees.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-38-ex1',
      prompt: `Implement the decision table for login outcomes: unknown user, bad password, inactive, success. What HTTP status for inactive?`,
      solution: {
        explanation: `Unknown and bad password → 401 INVALID_CREDENTIALS (same body). Inactive → 403 INACTIVE (authenticated credentials were correct but account blocked) or 401 with a generic message if you want to avoid revealing status — pick one and test it. Success → 200 with token. This course recommends 403 INACTIVE after successful password verify.`,
      },
    },
    {
      id: 'day-38-ex2',
      prompt: `Why put employeeId in the JWT claims if it can also be loaded from the database on each request?`,
      solution: {
        explanation: `Convenience and fewer joins on hot paths. Trade-off: if HR relinks employee or role changes, old tokens stay valid until expiry. Mitigate with short TTL, or load role from DB in the guard for sensitive admin actions.`,
        example: {
          title: `Claims vs DB reload`,
          language: 'typescript',
          code: `type Claims = { sub: string; role: string; employeeId: string | null };
function actorFromClaims(c: Claims) {
  return { userId: c.sub, role: c.role, employeeId: c.employeeId };
}
console.log(actorFromClaims({
  sub: 'u1', role: 'manager', employeeId: 'e9',
}).employeeId);`,
          expectedOutput: `e9`,
        },
      },
    },
    {
      id: 'day-38-ex3',
      prompt: `Write a Jest-style assertion plan for: employee token GET /employees (list all) must fail.`,
      solution: {
        explanation: `Login as emp@acme.test, GET /employees with Bearer token, expect 403 and error.code FORBIDDEN (or whatever your envelope uses). Also assert no employee rows are returned in the body.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Returning "user not found" vs "wrong password" with different messages or timings.`,
      correction: `Uniform INVALID_CREDENTIALS response; optional dummy bcrypt compare when user missing.`,
    },
    {
      mistake: `Trusting role query parameters or body fields from the client.`,
      correction: `Role comes only from the verified token / server-side user record.`,
    },
    {
      mistake: `Long-lived JWTs without revocation and no password-hash version.`,
      correction: `Short TTL for this project; for production discuss refresh rotation or server-side session lists.`,
    },
    {
      mistake: `Logging Authorization headers or tokens.`,
      correction: `Redact secrets; log requestId and userId only after successful verify.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-38-q1',
      topic: 'express-and-nest',
      question: `Where should JWT verification live in a NestJS app?`,
      answer: `In an AuthGuard (or passport strategy) registered globally or per-controller, with a decorator to mark public routes like login. Controllers receive a typed user from the request context; they do not parse tokens themselves.`,
    },
    {
      id: 'day-38-q2',
      topic: 'http-and-apis',
      question: `Difference between 401 and 403 on an HR API?`,
      answer: `401 means the client failed to authenticate (missing/invalid token). 403 means authentication succeeded but the principal lacks permission for that action or resource.`,
    },
    {
      id: 'day-38-q3',
      topic: 'production',
      question: `How do you store password hashes for the HR system?`,
      answer: `Use bcrypt with cost ≥ 10 (as in the Day 38 sketch) or argon2id with explicit memory/time/parallelism parameters; never reversible encryption for passwords; never log plaintext; seed and test fixtures use the same hashing API as production.`,
    },
    {
      id: 'day-38-q4',
      topic: 'system-design',
      question: `How do permission boundaries interact with resource ownership?`,
      answer: `Coarse role checks gate endpoints; fine-grained ownership (manager of employee) runs after loading the resource. hr_admin may bypass ownership; everyone else must match the reporting relationship.`,
    },
  ],
} satisfies LessonContent;
