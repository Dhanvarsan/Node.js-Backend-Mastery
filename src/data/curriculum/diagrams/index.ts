import type { LessonDiagram, LessonId } from '../../../types';
import { module1Diagrams } from './module-1';
import { module2Diagrams } from './module-2';
import { module3Diagrams } from './module-3';
import { module4Diagrams } from './module-4';
import { module5Diagrams } from './module-5';

const byLesson: Record<string, Record<string, LessonDiagram>> = {
  ...module1Diagrams,
  ...module2Diagrams,
  ...module3Diagrams,
  ...module4Diagrams,
  ...module5Diagrams,
};

export function getSectionDiagram(lessonId: LessonId, sectionId: string): LessonDiagram | undefined {
  return byLesson[lessonId]?.[sectionId];
}
