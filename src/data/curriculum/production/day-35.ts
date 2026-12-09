import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Plan deployments that minimize downtime: rolling updates, readiness gates and compatible migrations.`,
    `Distinguish backward-compatible schema changes from breaking ones, and sequence expand/contract migrations.`,
    `Execute rollbacks of application images quickly, and know when DB rollbacks are unsafe.`,
    `Write a release checklist covering migrations, feature flags, monitors and communication.`,
    `Use feature flags to decouple deploy from release.`,
    `Define a basic incident recovery path: detect, mitigate, communicate, fix, postmortem.`,
    `Tie together configuration, health, CI and observability from earlier production days into a go-live practice.`,
  ],
  sections: [
    {
      id: 'deploy-strategies',
      title: `Rolling deploys and compatibility`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A rolling deploy replaces instances gradually. Old and new code run together, so every change must be compatible with the previous version for one release window: APIs, DB schema and message payloads. Readiness probes (Day 33) keep unready pods out of the pool; graceful shutdown drains them.`,
        },
        {
          kind: 'list',
          items: [
            `Blue/green: two full environments, switch traffic; fast rollback, higher cost.`,
            `Canary: send a small % of traffic to the new version; watch error/latency SLOs.`,
            `Feature flags: ship dark code, enable for cohorts later.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `Compatibility check for concurrent versions`,
            language: 'typescript',
            code: `// Teaching metaphor for one additive column flag — not a general schema-diff algorithm.
type Version = { canReadColumnNickname: boolean; writesNickname: boolean };

function rollingSafe(oldV: Version, newV: Version): boolean {
  // During rollout, old instances must tolerate anything new writes, and vice versa for reads they share
  if (newV.writesNickname && !oldV.canReadColumnNickname) return false;
  return true;
}

console.log(rollingSafe(
  { canReadColumnNickname: false, writesNickname: false },
  { canReadColumnNickname: true, writesNickname: true },
));
console.log(rollingSafe(
  { canReadColumnNickname: true, writesNickname: false },
  { canReadColumnNickname: true, writesNickname: true },
));`,
            expectedOutput: `false
true`,
          },
        },
        {
          kind: 'paragraph',
          text: `rollingSafe only models one boolean column flag as a metaphor for expand/contract thinking. Real migrations involve many objects, defaults, dual-writes and data backfills — use expand/contract checklists and review, not this helper as a schema-diff engine.`,
        },
      ],
    },
    {
      id: 'expand-contract',
      title: `Expand/contract migrations`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Never deploy a breaking schema with the code that requires it in one step. Expand: add nullable columns, new tables, dual-write. Migrate data. Deploy readers/writers. Contract: remove old columns after all instances understand the new shape. Rollbacks stay possible during expand.`,
        },
        {
          kind: 'code',
          example: {
            title: `Migration sequencing (SQL sketches)`,
            language: 'sql',
            code: `-- Release N (expand): add column nullable
ALTER TABLE employees ADD COLUMN preferred_name text;

-- Release N+1 app: write both name and preferred_name; read coalesce(preferred_name, name)

-- Backfill
UPDATE employees SET preferred_name = name WHERE preferred_name IS NULL;

-- Release N+2 (contract): drop unused column only after old code is gone
-- ALTER TABLE employees DROP COLUMN legacy_display_name;`,
            expectedOutput: `(sequence — each step independently deployable)`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `Release checklist as data`,
            language: 'typescript',
            code: `const checklist = [
  'CI green on the release commit',
  'Migrations expand-only or already applied',
  'Feature flags default safe',
  'Dashboards: error rate, p99, saturation',
  'Rollback image digest known',
  'On-call aware; silence windows documented',
];
console.log(checklist.length + ' gates');
console.log(checklist[0]);`,
            expectedOutput: `6 gates
CI green on the release commit`,
          },
        },
      ],
    },
    {
      id: 'rollback-recovery',
      title: `Rollback and recovery`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Application rollback: redeploy the previous image digest and let readiness take over. Database rollback: often impossible if destructive migrations ran—forward-fix instead. Keep backups and tested restore procedures for true disasters. Incidents: mitigate first (rollback, flag off, scale), then diagnose.`,
        },
        {
          kind: 'code',
          example: {
            title: `Feature flag kill switch`,
            language: 'typescript',
            code: `type Flags = { newPayrollExport: boolean };
function exportPayroll(flags: Flags): string {
  if (!flags.newPayrollExport) return 'legacy-export';
  return 'v2-export';
}
console.log(exportPayroll({ newPayrollExport: true }));
console.log(exportPayroll({ newPayrollExport: false }));`,
            expectedOutput: `v2-export
legacy-export`,
          },
        },
        {
          kind: 'list',
          items: [
            `Detect: alerts on burn rate / error spikes (Day 28).`,
            `Mitigate: rollback or flag off within minutes.`,
            `Communicate: status page / stakeholder note.`,
            `Fix forward and write a short blameless postmortem with action items.`,
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-35-ex1',
      prompt: `You need to rename employees.full_name to display_name. Outline expand/contract steps across three releases.`,
      solution: {
        explanation: `R1: ADD display_name, dual-write both, read COALESCE(display_name, full_name). R2: backfill, switch reads to display_name only. R3: stop writing full_name, DROP full_name after old app versions are gone.`,
      },
    },
    {
      id: 'day-35-ex2',
      prompt: `Production error rate spikes after a deploy. What do you do in the first 15 minutes?`,
      solution: {
        explanation: `Confirm via dashboards/traces, roll back to last good digest or disable the flag, verify recovery, notify stakeholders, then investigate with request ids. Do not hot-patch production blindly while users burn.`,
      },
    },
    {
      id: 'day-35-ex3',
      prompt: `Why is "migration DOWN in the same release as UP" often a false safety net?`,
      solution: {
        explanation: `DOWN may destroy data, and if the new app already wrote incompatible rows, reverting the app without a careful data plan fails. Prefer expand/contract and forward fixes; test restores from backups separately.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Deploying a DROP COLUMN in the same release as the code that stops using it while old pods still run.`,
      correction: `Remove code usage first (or keep dual-read), then drop in a later release.`,
    },
    {
      mistake: `No known previous digest to roll back to.`,
      correction: `Record digests in the release system; ban :latest for production.`,
    },
    {
      mistake: `Treating feature flags as permanent dead code.`,
      correction: `Remove flags after the change is stable to avoid combinatorial explosion.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-35-q1',
      topic: 'production',
      question: `How do you deploy database changes without downtime?`,
      answer: `Use expand/contract: additive migrations first, dual-write/dual-read through a compatibility window, backfill, then remove old structures once no instance depends on them. Never break the previous app version mid-rollout.`,
    },
    {
      id: 'day-35-q2',
      topic: 'system-design',
      question: `What is your rollback strategy?`,
      answer: `Prefer redeploying the last known-good image digest behind readiness checks. Keep schema changes backward compatible so app rollback remains possible. For data disasters, restore from backup into a new instance and fail over after verification.`,
    },
    {
      id: 'day-35-q3',
      topic: 'production',
      question: `How do feature flags improve release safety?`,
      answer: `They separate code deploy from user-visible release, enable canaries and instant kill switches without rebuilding, and reduce the need for emergency rollbacks when the mitigation is "turn it off".`,
    },
    {
      id: 'day-35-q4',
      topic: 'production',
      question: `What belongs on a pre-release checklist for a backend API?`,
      answer: `Green CI on the exact commit, migration plan, flag defaults, dashboards and alerts watched, rollback digest identified, load/perf notes if relevant, and on-call awareness. After release, verify RED metrics and a smoke test of critical paths.`,
    },
  ],
} satisfies LessonContent;
