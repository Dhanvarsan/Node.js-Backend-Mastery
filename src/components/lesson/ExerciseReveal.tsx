import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import type { Exercise } from '../../types';
import { CodeBlock } from './CodeBlock';

export function ExerciseReveal({ exercise, index }: { exercise: Exercise; index: number }) {
  const [open, setOpen] = useState(false);
  const panelId = `${exercise.id}-solution`;
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">Exercise {index + 1}</p>
      <p className="mt-1 whitespace-pre-line text-[15px] leading-7">{exercise.prompt}</p>
      <button
        type="button"
        className="btn mt-3"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        {open ? 'Hide solution' : 'Show solution'}
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="mt-3 border-t border-border pt-3">
          <p className="whitespace-pre-line text-[15px] leading-7">{exercise.solution.explanation}</p>
          {exercise.solution.example && <CodeBlock example={exercise.solution.example} />}
        </div>
      )}
    </div>
  );
}
