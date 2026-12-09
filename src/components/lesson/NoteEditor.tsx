import { Save } from 'lucide-react';
import { useState } from 'react';
import { useProgress } from '../../features/progress/ProgressContext';
import type { LessonId } from '../../types';

/** Draft is local to the editor; commits only on explicit Save. Mount with key={lessonId}. */
export function NoteEditor({ lessonId }: { lessonId: LessonId }) {
  const { state, saveNote } = useProgress();
  const saved = state.notes[lessonId];
  const [draft, setDraft] = useState(saved?.text ?? '');
  const dirty = draft !== (saved?.text ?? '');
  const inputId = `note-${lessonId}`;

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium">
        Your notes
      </label>
      <textarea
        id={inputId}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={5}
        placeholder="Write what you want to remember about this lesson…"
        className="w-full resize-y rounded-lg border border-border bg-panel p-3 text-sm leading-6 text-text placeholder:text-muted focus:border-accent focus:outline-none"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" className="btn" disabled={!dirty} onClick={() => saveNote(lessonId, draft)}>
          <Save className="size-4" aria-hidden="true" />
          Save note
        </button>
        <span className="text-xs text-muted" role="status">
          {dirty
            ? 'Unsaved changes'
            : saved
              ? `Saved ${new Date(saved.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
              : 'No note yet. Saving a blank note removes it.'}
        </span>
      </div>
    </div>
  );
}
