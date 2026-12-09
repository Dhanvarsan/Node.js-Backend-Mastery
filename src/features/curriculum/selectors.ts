import { lessons, modules, quizzes } from '../../data/curriculum';
import type {
  InterviewQuestion,
  InterviewTopic,
  Lesson,
  LessonId,
  Module,
  ModuleId,
  Quiz,
} from '../../types';

/** Pure curriculum lookups. No React, router, storage or DOM imports. */

const lessonsInOrder: readonly Lesson[] = [...lessons].sort((a, b) => a.day - b.day);
const lessonById = new Map<LessonId, Lesson>(lessonsInOrder.map((l) => [l.id, l]));
const lessonBySlug = new Map<string, Lesson>(lessonsInOrder.map((l) => [l.slug, l]));
const moduleById = new Map<ModuleId, Module>(modules.map((m) => [m.id, m]));

export function getLessonsInOrder(): readonly Lesson[] {
  return lessonsInOrder;
}

export function getModules(): readonly Module[] {
  return modules;
}

export function getModule(id: string | undefined): Module | undefined {
  return id ? moduleById.get(id as ModuleId) : undefined;
}

export function getLessonBySlug(slug: string | undefined): Lesson | undefined {
  return slug ? lessonBySlug.get(slug) : undefined;
}

export function getLessonById(id: LessonId | null | undefined): Lesson | undefined {
  return id ? lessonById.get(id) : undefined;
}

export function getModuleForLesson(lesson: Pick<Lesson, 'moduleId'>): Module {
  const found = moduleById.get(lesson.moduleId);
  if (!found) throw new Error(`Unknown module ${lesson.moduleId}`);
  return found;
}

export function getLessonsForModule(moduleId: ModuleId): readonly Lesson[] {
  return lessonsInOrder.filter((l) => l.moduleId === moduleId);
}

export function getQuizForModule(moduleId: ModuleId): Quiz | undefined {
  return quizzes.find((q) => q.moduleId === moduleId);
}

export function getQuizById(id: string): Quiz | undefined {
  return quizzes.find((q) => q.id === id);
}

/** Global day order, so 7→8, 17→18, 25→26 and 35→36 cross module boundaries. */
export function getNeighbors(lesson: Pick<Lesson, 'day'>): { prev?: Lesson; next?: Lesson } {
  const index = lessonsInOrder.findIndex((l) => l.day === lesson.day);
  if (index === -1) return {};
  return { prev: lessonsInOrder[index - 1], next: lessonsInOrder[index + 1] };
}

/**
 * Case-insensitive match on lesson title, module title, day number, slug and objectives.
 * Results are returned in day order. A blank query returns no results.
 */
export function searchLessons(query: string): Lesson[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const dayMatch = /^(?:day\s*)?(\d{1,2})$/.exec(q);
  const day = dayMatch ? Number(dayMatch[1]) : null;
  return lessonsInOrder.filter((lesson) => {
    if (day !== null && lesson.day === day) return true;
    const mod = moduleById.get(lesson.moduleId);
    return (
      lesson.title.toLowerCase().includes(q) ||
      lesson.slug.includes(q) ||
      (mod?.title.toLowerCase().includes(q) ?? false) ||
      (mod?.sidebarLabel.toLowerCase().includes(q) ?? false) ||
      lesson.objectives.some((o) => o.toLowerCase().includes(q))
    );
  });
}

export const interviewTopics: readonly { id: InterviewTopic; label: string }[] = [
  { id: 'node-runtime', label: 'Node runtime' },
  { id: 'http-and-apis', label: 'HTTP & APIs' },
  { id: 'express-and-nest', label: 'Express & NestJS' },
  { id: 'sql-and-data', label: 'SQL & data' },
  { id: 'production', label: 'Production' },
  { id: 'system-design', label: 'System design' },
];

export function parseInterviewTopic(value: string | null): InterviewTopic | undefined {
  return interviewTopics.find((t) => t.id === value)?.id;
}

export function getInterviewTopicLabel(topic: InterviewTopic): string {
  return interviewTopics.find((t) => t.id === topic)?.label ?? topic;
}

export interface IndexedInterviewQuestion {
  question: InterviewQuestion;
  lesson: Lesson;
}

/** Interview questions from every lesson, in day order, optionally filtered by topic. */
export function getInterviewQuestions(topic?: InterviewTopic): IndexedInterviewQuestion[] {
  const out: IndexedInterviewQuestion[] = [];
  for (const lesson of lessonsInOrder) {
    for (const question of lesson.interviewQuestions) {
      if (!topic || question.topic === topic) out.push({ question, lesson });
    }
  }
  return out;
}

export function countInterviewQuestionsByTopic(): Record<InterviewTopic, number> {
  const counts = Object.fromEntries(interviewTopics.map((t) => [t.id, 0])) as Record<
    InterviewTopic,
    number
  >;
  for (const { question } of getInterviewQuestions()) counts[question.topic] += 1;
  return counts;
}
