import { Search, SearchX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { LessonRow } from '../components/curriculum/LessonRow';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { getModuleForLesson, searchLessons } from '../features/curriculum/selectors';

export function SearchPage() {
  const [params] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const results = searchLessons(q);

  return (
    <>
      <PageHeader
        title="Search"
        description={q ? `${results.length} result${results.length === 1 ? '' : 's'} for “${q}”` : undefined}
      />
      {!q ? (
        <EmptyState icon={Search} title="Search the roadmap">
          Type in the header search box and press Enter. Matches lesson titles, module names, day numbers (try “7” or
          “day 12”) and objectives. Press <kbd className="rounded border border-border px-1 font-mono text-xs">/</kbd>{' '}
          to focus the search box.
        </EmptyState>
      ) : results.length === 0 ? (
        <EmptyState icon={SearchX} title="No matching lessons">
          Nothing matched “{q}”. Try a shorter term, a day number or a module name.
        </EmptyState>
      ) : (
        <ul className="card p-1">
          {results.map((l) => (
            <li key={l.id}>
              <LessonRow lesson={l} moduleLabel={getModuleForLesson(l).title} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
