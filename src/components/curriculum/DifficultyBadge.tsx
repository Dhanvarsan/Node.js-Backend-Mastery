import type { Difficulty } from '../../types';
import { Badge } from '../ui/Badge';

const config: Record<Difficulty, { label: string; tone: 'success' | 'accent' | 'warning' }> = {
  beginner: { label: 'Beginner', tone: 'success' },
  intermediate: { label: 'Intermediate', tone: 'accent' },
  advanced: { label: 'Advanced', tone: 'warning' },
};

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const { label, tone } = config[difficulty];
  return <Badge tone={tone}>{label}</Badge>;
}
