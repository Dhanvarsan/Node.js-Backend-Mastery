/** Framework-free curriculum contracts. Stable IDs are persisted; slugs are URLs. */
export type ModuleId =
  | 'node-fundamentals'
  | 'express-nestjs'
  | 'postgresql'
  | 'production'
  | 'final-project';

export type LessonId = `day-${string}`; // day-01 … day-45
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type InterviewTopic =
  | 'node-runtime'
  | 'http-and-apis'
  | 'express-and-nest'
  | 'sql-and-data'
  | 'production'
  | 'system-design';

export interface Module {
  id: ModuleId;
  title: string;
  sidebarLabel: string;
  description: string;
  startDay: number;
  endDay: number; // inclusive
}

export interface CodeExample {
  title: string;
  language: 'javascript' | 'typescript' | 'sql' | 'sh' | 'json' | 'text';
  code: string;
  expectedOutput: string; // May describe an observable result for commands with no stdout.
}

export type SectionBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: readonly string[] }
  | { kind: 'code'; example: CodeExample };

export interface Section {
  id: string; // unique anchor within a lesson
  title: string;
  blocks: readonly SectionBlock[];
}

export interface Exercise {
  id: string;
  prompt: string;
  solution: { explanation: string; example?: CodeExample };
}

export interface InterviewQuestion {
  id: string; // globally unique, e.g. day-03-q1
  topic: InterviewTopic;
  question: string;
  answer: string;
}

export interface LessonMeta {
  id: LessonId;
  day: number;
  moduleId: ModuleId;
  slug: string;
  title: string;
  estimatedMinutes: number;
  difficulty: Difficulty;
}

export interface LessonContent {
  objectives: readonly string[];
  sections: readonly Section[];
  exercises: readonly Exercise[];
  commonMistakes: readonly { mistake: string; correction: string }[];
  interviewQuestions: readonly InterviewQuestion[];
}

export interface Lesson extends LessonMeta, LessonContent {
  contentStatus: 'outline' | 'published';
}

export type QuizId = `quiz-${ModuleId}`;

export interface QuizQuestion {
  id: string;
  prompt: string;
  choices: readonly { id: string; text: string }[];
  correctChoiceId: string; // single select; reference a choice by id, never index
  explanation: string;
}

export interface Quiz {
  id: QuizId;
  moduleId: ModuleId;
  title: string;
  version: number; // increment if the set of questions or answers changes
  questions: readonly QuizQuestion[];
}
