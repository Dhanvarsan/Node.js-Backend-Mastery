import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl pt-8">
      <EmptyState
        icon={Compass}
        title="Page not found"
        action={
          <Link to="/roadmap" className="btn btn-primary">
            Go to the roadmap
          </Link>
        }
      >
        That page, module or lesson does not exist. Check the link, or pick a day from the roadmap.
      </EmptyState>
    </div>
  );
}
