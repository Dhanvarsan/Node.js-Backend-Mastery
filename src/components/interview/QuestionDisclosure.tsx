import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { InterviewQuestion } from '../../types';

export function QuestionDisclosure({ question, footer }: { question: InterviewQuestion; footer?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = `${question.id}-answer`;
  return (
    <div className="card">
      <button
        type="button"
        className="flex w-full items-start justify-between gap-3 p-4 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="text-[15px] font-medium">{question.question}</span>
        <ChevronDown className={`mt-0.5 size-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="border-t border-border px-4 pb-4 pt-3">
          <p className="whitespace-pre-line text-[15px] leading-7 text-muted">{question.answer}</p>
        </div>
      )}
      {footer && <div className="border-t border-border px-4 py-2 text-xs text-muted">{footer}</div>}
    </div>
  );
}
