import type { Difficulty, Lesson, LessonContent, LessonId, Module, ModuleId, Quiz } from '../../types';
import { content as day01 } from './node-fundamentals/day-01';
import { content as day02 } from './node-fundamentals/day-02';
import { content as day03 } from './node-fundamentals/day-03';
import { content as day04 } from './node-fundamentals/day-04';
import { content as day05 } from './node-fundamentals/day-05';
import { content as day06 } from './node-fundamentals/day-06';
import { content as day07 } from './node-fundamentals/day-07';
import { quiz as nodeFundamentalsQuiz } from './node-fundamentals/quiz';
import { content as day08 } from './express-nestjs/day-08';
import { content as day09 } from './express-nestjs/day-09';
import { content as day10 } from './express-nestjs/day-10';
import { content as day11 } from './express-nestjs/day-11';
import { content as day12 } from './express-nestjs/day-12';
import { content as day13 } from './express-nestjs/day-13';
import { content as day14 } from './express-nestjs/day-14';
import { content as day15 } from './express-nestjs/day-15';
import { content as day16 } from './express-nestjs/day-16';
import { content as day17 } from './express-nestjs/day-17';
import { quiz as expressNestjsQuiz } from './express-nestjs/quiz';
import { content as day18 } from './postgresql/day-18';
import { content as day19 } from './postgresql/day-19';
import { content as day20 } from './postgresql/day-20';
import { content as day21 } from './postgresql/day-21';
import { content as day22 } from './postgresql/day-22';
import { content as day23 } from './postgresql/day-23';
import { content as day24 } from './postgresql/day-24';
import { content as day25 } from './postgresql/day-25';
import { quiz as postgresqlQuiz } from './postgresql/quiz';
import { content as day26 } from './production/day-26';
import { content as day27 } from './production/day-27';
import { content as day28 } from './production/day-28';
import { content as day29 } from './production/day-29';
import { content as day30 } from './production/day-30';
import { content as day31 } from './production/day-31';
import { content as day32 } from './production/day-32';
import { content as day33 } from './production/day-33';
import { content as day34 } from './production/day-34';
import { content as day35 } from './production/day-35';
import { quiz as productionQuiz } from './production/quiz';
import { content as day36 } from './final-project/day-36';
import { content as day37 } from './final-project/day-37';
import { content as day38 } from './final-project/day-38';
import { content as day39 } from './final-project/day-39';
import { content as day40 } from './final-project/day-40';
import { content as day41 } from './final-project/day-41';
import { content as day42 } from './final-project/day-42';
import { content as day43 } from './final-project/day-43';
import { content as day44 } from './final-project/day-44';
import { content as day45 } from './final-project/day-45';
import { quiz as finalProjectQuiz } from './final-project/quiz';
import { getSectionDiagram } from './diagrams';

export const modules: readonly Module[] = [
  {
    id: 'node-fundamentals', title: 'Node.js Fundamentals', sidebarLabel: 'Node.js Fundamentals',
    description: 'Move from browser JavaScript to the Node.js runtime and its core APIs.',
    startDay: 1, endDay: 7,
  },
  {
    id: 'express-nestjs', title: 'API Development with Express and NestJS', sidebarLabel: 'Express/NestJS',
    description: 'Build and test HTTP APIs with middleware, services and dependency injection.',
    startDay: 8, endDay: 17,
  },
  {
    id: 'postgresql', title: 'PostgreSQL for Backend Developers', sidebarLabel: 'PostgreSQL',
    description: 'Model relational data, query it efficiently and preserve correctness under concurrency.',
    startDay: 18, endDay: 25,
  },
  {
    id: 'production', title: 'Production Concepts', sidebarLabel: 'Production Concepts',
    description: 'Operate a backend with dependable configuration, telemetry and delivery practices.',
    startDay: 26, endDay: 35,
  },
  {
    id: 'final-project', title: 'Final Project: HR Management System', sidebarLabel: 'Final Project',
    description: 'Deliver an HR API covering employees, departments, leave requests and approvals.',
    startDay: 36, endDay: 45,
  },
];

function outline(
  day: number, moduleId: ModuleId, slug: string, title: string,
  estimatedMinutes: number, difficulty: Difficulty,
): Lesson {
  return {
    id: `day-${String(day).padStart(2, '0')}`,
    day, moduleId, slug, title, estimatedMinutes, difficulty, contentStatus: 'outline',
    objectives: [], sections: [], exercises: [], commonMistakes: [], interviewQuestions: [],
  };
}

/**
 * Internal manifest: global teaching order, one entry per independently routable lesson.
 * Rows keep ID, day, slug, estimate and difficulty; bodies are joined in below.
 */
const lessonManifest: readonly Lesson[] = [
  outline(1, 'node-fundamentals', 'node-runtime', 'From the Browser to Node.js', 40, 'beginner'),
  outline(2, 'node-fundamentals', 'modules-and-packages', 'ES Modules, CommonJS and Package Boundaries', 45, 'beginner'),
  outline(3, 'node-fundamentals', 'event-loop', 'The Event Loop and Asynchronous I/O', 55, 'intermediate'),
  outline(4, 'node-fundamentals', 'filesystem-and-paths', 'Working with Files and Paths', 45, 'beginner'),
  outline(5, 'node-fundamentals', 'streams-and-buffers', 'Buffers, Streams and Backpressure', 60, 'intermediate'),
  outline(6, 'node-fundamentals', 'errors-and-cancellation', 'Errors, Timeouts and Cancellation', 50, 'intermediate'),
  outline(7, 'node-fundamentals', 'native-http', 'Build an HTTP Server with Node Core', 60, 'intermediate'),

  outline(8, 'express-nestjs', 'express-routing', 'Express Routes and Request Lifecycles', 45, 'beginner'),
  outline(9, 'express-nestjs', 'express-middleware', 'Compose Express Middleware', 50, 'intermediate'),
  outline(10, 'express-nestjs', 'resource-contracts', 'Design REST Resources and Response Contracts', 50, 'intermediate'),
  outline(11, 'express-nestjs', 'request-validation', 'Validate Input and Shape API Errors', 55, 'intermediate'),
  outline(12, 'express-nestjs', 'express-services', 'Separate Express Handlers from Domain Services', 55, 'intermediate'),
  outline(13, 'express-nestjs', 'nest-modules', 'NestJS Modules and Controllers', 50, 'beginner'),
  outline(14, 'express-nestjs', 'nest-providers', 'Providers and Dependency Injection', 55, 'intermediate'),
  outline(15, 'express-nestjs', 'nest-request-pipeline', 'Pipes, Guards and Exception Filters', 60, 'intermediate'),
  outline(16, 'express-nestjs', 'identity-and-access', 'Authentication and Role-Based Access', 65, 'advanced'),
  outline(17, 'express-nestjs', 'api-testing', 'Test API Contracts and Service Boundaries', 60, 'intermediate'),

  outline(18, 'postgresql', 'relational-modeling', 'Relational Modeling and Keys', 50, 'beginner'),
  outline(19, 'postgresql', 'constraints-and-migrations', 'Schema Constraints and Migrations', 55, 'intermediate'),
  outline(20, 'postgresql', 'querying-data', 'Filter, Sort and Aggregate Data', 50, 'beginner'),
  outline(21, 'postgresql', 'joins-and-relationships', 'Joins and Relationship Queries', 55, 'intermediate'),
  outline(22, 'postgresql', 'node-postgres', 'Connection Pools and Parameterized Queries', 60, 'intermediate'),
  outline(23, 'postgresql', 'transactions', 'Transactions and Isolation', 65, 'advanced'),
  outline(24, 'postgresql', 'indexes-and-query-plans', 'Read Query Plans and Choose Indexes', 60, 'advanced'),
  outline(25, 'postgresql', 'pagination', 'Stable Pagination for List Endpoints', 55, 'intermediate'),

  outline(26, 'production', 'runtime-configuration', 'Runtime Configuration and Secrets', 45, 'intermediate'),
  outline(27, 'production', 'structured-logging', 'Structured Logs and Request Correlation', 50, 'intermediate'),
  outline(28, 'production', 'metrics-and-traces', 'Request Metrics and Distributed Traces', 60, 'advanced'),
  outline(29, 'production', 'caching', 'Cache Policy and Invalidation', 60, 'advanced'),
  outline(30, 'production', 'background-jobs', 'Queues and Background Jobs', 60, 'intermediate'),
  outline(31, 'production', 'idempotency-and-retries', 'Idempotent Operations and Bounded Retries', 65, 'advanced'),
  outline(32, 'production', 'api-hardening', 'API Hardening and Rate Limits', 55, 'intermediate'),
  outline(33, 'production', 'graceful-shutdown', 'Health Checks and Graceful Shutdown', 50, 'intermediate'),
  outline(34, 'production', 'containers-and-ci', 'Container Builds and CI Checks', 60, 'intermediate'),
  outline(35, 'production', 'release-and-recovery', 'Deployments, Rollbacks and Recovery', 65, 'advanced'),

  outline(36, 'final-project', 'hr-domain', 'HR System: Scope, Roles and API Contract', 60, 'intermediate'),
  outline(37, 'final-project', 'hr-database', 'HR System: Schema, Migrations and Seed Data', 75, 'intermediate'),
  outline(38, 'final-project', 'hr-access', 'HR System: Sign-In and Permission Boundaries', 75, 'advanced'),
  outline(39, 'final-project', 'hr-employees', 'HR System: Employee Profiles and Directory', 70, 'intermediate'),
  outline(40, 'final-project', 'hr-departments', 'HR System: Departments and Reporting Lines', 65, 'intermediate'),
  outline(41, 'final-project', 'hr-leave-requests', 'HR System: Leave Requests and Balances', 75, 'advanced'),
  outline(42, 'final-project', 'hr-approvals', 'HR System: Transactional Leave Approvals', 80, 'advanced'),
  outline(43, 'final-project', 'hr-audit', 'HR System: Audit History and Reports', 70, 'advanced'),
  outline(44, 'final-project', 'hr-acceptance-tests', 'HR System: End-to-End Acceptance Tests', 75, 'advanced'),
  outline(45, 'final-project', 'hr-release', 'HR System: Release Checklist and Project Demo', 60, 'advanced'),
];

/** Authored lesson bodies. A missing key means the lesson is still an outline. */
const lessonBodies: Partial<Record<LessonId, LessonContent>> = {
  'day-01': day01,
  'day-02': day02,
  'day-03': day03,
  'day-04': day04,
  'day-05': day05,
  'day-06': day06,
  'day-07': day07,
  'day-08': day08,
  'day-09': day09,
  'day-10': day10,
  'day-11': day11,
  'day-12': day12,
  'day-13': day13,
  'day-14': day14,
  'day-15': day15,
  'day-16': day16,
  'day-17': day17,
  'day-18': day18,
  'day-19': day19,
  'day-20': day20,
  'day-21': day21,
  'day-22': day22,
  'day-23': day23,
  'day-24': day24,
  'day-25': day25,
  'day-26': day26,
  'day-27': day27,
  'day-28': day28,
  'day-29': day29,
  'day-30': day30,
  'day-31': day31,
  'day-32': day32,
  'day-33': day33,
  'day-34': day34,
  'day-35': day35,
  'day-36': day36,
  'day-37': day37,
  'day-38': day38,
  'day-39': day39,
  'day-40': day40,
  'day-41': day41,
  'day-42': day42,
  'day-43': day43,
  'day-44': day44,
  'day-45': day45,
};

function withSectionDiagrams(lessonId: LessonId, body: LessonContent): LessonContent {
  return {
    ...body,
    sections: body.sections.map((section) => {
      const diagram = getSectionDiagram(lessonId, section.id);
      if (!diagram || section.blocks.some((block) => block.kind === 'diagram')) return section;
      return { ...section, blocks: [{ kind: 'diagram', diagram }, ...section.blocks] };
    }),
  };
}

/** Public catalogue: manifest rows joined with their body; outline when no body exists. */
export const lessons: readonly Lesson[] = lessonManifest.map((row) => {
  const body = lessonBodies[row.id];
  return body ? { ...row, ...withSectionDiagrams(row.id, body), contentStatus: 'published' as const } : row;
});

/** Authored quizzes by module. Modules without one get an empty (planned, never scored) quiz. */
const authoredQuizzes: Partial<Record<ModuleId, Quiz>> = {
  'node-fundamentals': nodeFundamentalsQuiz,
  'express-nestjs': expressNestjsQuiz,
  postgresql: postgresqlQuiz,
  production: productionQuiz,
  'final-project': finalProjectQuiz,
};

export const quizzes: readonly Quiz[] = modules.map(({ id, sidebarLabel }) =>
  authoredQuizzes[id] ?? { id: `quiz-${id}`, moduleId: id, title: `${sidebarLabel} Quiz`, version: 1, questions: [] },
);
