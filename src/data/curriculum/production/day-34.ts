import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Write a minimal Dockerfile for a Node API using multi-stage builds and a non-root user.`,
    `Explain .dockerignore, layer caching and why copying package manifests before source speeds builds.`,
    `Run typecheck, lint, unit and integration tests in CI on every pull request.`,
    `Pin dependency versions and generate lockfiles; avoid npm install without a lock in CI.`,
    `Build once and promote the same artifact across environments (image digest).`,
    `Keep secrets out of images and CI logs; use registry auth and masked variables.`,
    `Sketch a GitHub Actions workflow that runs npm ci, npm test and docker build.`,
  ],
  sections: [
    {
      id: 'containers',
      title: `Container images for Node APIs`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A container packages your runtime, dependencies and app so every environment runs the same bits. Multi-stage builds compile or prune in a builder stage and copy only production files into a slim runtime image. Run as non-root, set NODE_ENV=production, and prefer npm ci with a lockfile. The sketch below assumes typescript (and other build tools) are devDependencies: npm ci installs them for compile, then npm prune --omit=dev drops them before the runner stage copies node_modules.`,
        },
        {
          kind: 'code',
          example: {
            title: `Multi-stage Dockerfile (text example)`,
            language: 'text',
            code: `FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Assumes typescript is a devDependency so prune removes it after build.
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /app/package.json ./
COPY --from=build /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER app
EXPOSE 3000
CMD ["node", "dist/server.js"]`,
            expectedOutput: `(Dockerfile — build with: docker build -t hr-api:local .)
(Copying package-lock.json into the runner is optional but helps audits and npm ls.)`,
          },
        },
        {
          kind: 'code',
          example: {
            title: `.dockerignore essentials`,
            language: 'text',
            code: `node_modules
dist
.git
.env
*.md
coverage
.cursor`,
            expectedOutput: `(keeps secrets and local junk out of the build context)`,
          },
        },
      ],
    },
    {
      id: 'ci-pipeline',
      title: `CI checks on every PR`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `GitHub Actions workflow sketch`,
            language: 'text',
            code: `name: ci
on:
  pull_request:
  push:
    branches: [main]
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: hr_test
        ports: ['5432:5432']
        # Wait until Postgres accepts connections (avoids flaky "connection refused" on first npm test).
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 5s
          --health-timeout 5s
          --health-retries 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npm test
        env:
          DATABASE_URL: postgres://postgres:postgres@localhost:5432/hr_test
      - run: docker build -t hr-api:$GITHUB_SHA .`,
            expectedOutput: `(CI must be green before merge; same image digest later deploys)`,
          },
        },
        {
          kind: 'list',
          items: [
            `npm ci fails if the lockfile is out of sync—exactly what you want in CI.`,
            `Cache npm dependencies; do not cache node_modules across radically different branches without care.`,
            `Postgres service containers need health options (pg_isready) or an explicit wait step; otherwise tests race the database boot.`,
            `Run migrations against ephemeral DBs in CI, not against shared staging, for PR tests.`,
          ],
        },
      ],
    },
    {
      id: 'artifact-promotion',
      title: `Build once, promote many times`,
      blocks: [
        {
          kind: 'code',
          example: {
            title: `Image reference discipline`,
            language: 'sh',
            code: `IMAGE=ghcr.io/acme/hr-api
DIGEST=$(docker build -q -t $IMAGE:$GIT_SHA .)
echo "built $DIGEST"
# deploy staging and prod by digest, not by floating :latest
echo "deploy $IMAGE@$DIGEST"`,
            expectedOutput: `built sha256:… 
deploy ghcr.io/acme/hr-api@sha256:…`,
          },
        },
        {
          kind: 'paragraph',
          text: `Floating tags like :latest make rollbacks and audits ambiguous. Tag with git SHA and promote digests. Config and secrets remain outside the image (Day 26).`,
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-34-ex1',
      prompt: `Why copy package.json/lock before the full source tree in a Dockerfile?`,
      solution: {
        explanation: `Docker caches layers. Dependency install only re-runs when manifests change, so code-only edits reuse the npm ci layer and build faster.`,
      },
    },
    {
      id: 'day-34-ex2',
      prompt: `A CI job runs npm install without a lockfile. Name two risks.`,
      solution: {
        explanation: `Non-reproducible dependency trees (different versions per run) and silent major upgrades that break production. Use npm ci with a committed lockfile.`,
      },
    },
    {
      id: 'day-34-ex3',
      prompt: `Write a one-line CMD and USER instruction pair for a production Node image running dist/main.js as user app.`,
      solution: {
        example: {
          title: `Runtime user and command`,
          language: 'text',
          code: `USER app
CMD ["node", "dist/main.js"]`,
          expectedOutput: `(non-root, exec-form CMD, no shell)`,
        },
        explanation: `Exec form avoids an extra shell and forwards signals correctly to node.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Baking .env secrets into the image.`,
      correction: `Inject at runtime; add .env to .dockerignore; scan images if needed.`,
    },
    {
      mistake: `Running the container as root.`,
      correction: `Create a dedicated user and USER to it in the final stage.`,
    },
    {
      mistake: `Only building on the deploy machine with untested local changes.`,
      correction: `CI builds the artifact from a clean checkout of the merged commit.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-34-q1',
      topic: 'production',
      question: `What goes into a good CI pipeline for a Node API?`,
      answer: `Clean install from the lockfile, typecheck, lint, unit tests, integration tests with disposable dependencies, and an image build. Optionally security scans. Fail the PR on any red job; promote the same artifact afterward.`,
    },
    {
      id: 'day-34-q2',
      topic: 'production',
      question: `Why multi-stage Docker builds?`,
      answer: `They keep compilers, tests and unused deps out of the runtime image, shrinking attack surface and size, while still using a rich builder stage.`,
    },
    {
      id: 'day-34-q3',
      topic: 'system-design',
      question: `How do you ensure staging and production run the same code?`,
      answer: `Build an immutable image identified by digest from CI, deploy that digest to staging, then promote the same digest to production with environment-specific config only.`,
    },
  ],
} satisfies LessonContent;
