import type { LessonDiagram } from '../../../types';

type Step = string | readonly [string, string];

const step = (s: Step) => (typeof s === 'string' ? { label: s } : { label: s[0], detail: s[1] });

export const flow = (title: string, caption: string, steps: readonly Step[]): LessonDiagram => ({
  kind: 'flow',
  title,
  caption,
  steps: steps.map(step),
});

export const layers = (title: string, caption: string, items: readonly Step[]): LessonDiagram => ({
  kind: 'layers',
  title,
  caption,
  layers: items.map(step),
});

export const compare = (
  title: string,
  caption: string,
  leftTitle: string,
  left: readonly string[],
  rightTitle: string,
  right: readonly string[],
): LessonDiagram => ({
  kind: 'compare',
  title,
  caption,
  left: { title: leftTitle, items: left },
  right: { title: rightTitle, items: right },
});

export const sequence = (
  title: string,
  caption: string,
  actors: readonly string[],
  messages: readonly (readonly [string, string, string])[],
): LessonDiagram => ({
  kind: 'sequence',
  title,
  caption,
  actors,
  messages: messages.map(([from, to, label]) => ({ from, to, label })),
});

export const graph = (
  title: string,
  caption: string,
  nodes: readonly (readonly [string, string, string?])[],
  edges: readonly (readonly [string, string, string])[],
): LessonDiagram => ({
  kind: 'graph',
  title,
  caption,
  nodes: nodes.map(([id, label, detail]) => ({ id, label, detail })),
  edges: edges.map(([from, to, label]) => ({ from, to, label })),
});
