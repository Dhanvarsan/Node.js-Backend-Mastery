import { Hammer } from 'lucide-react';
import { EmptyState } from '../ui/EmptyState';

/** Shown once for outline lessons instead of empty accordions. */
export function ContentPlanned() {
  return (
    <EmptyState icon={Hammer} title="Content planned">
      This day is on the roadmap with its title, estimate and difficulty, but the lesson material has not been
      written yet. You can already bookmark it, keep notes and mark it complete.
    </EmptyState>
  );
}
