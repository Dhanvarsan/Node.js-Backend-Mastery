import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, children, action }: Props) {
  return (
    <div className="card flex flex-col items-start gap-3 border-dashed p-6 sm:p-8">
      <span className="grid size-10 place-items-center rounded-lg bg-raised text-accent">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {children && <div className="mt-1 max-w-prose text-sm text-muted">{children}</div>}
      </div>
      {action}
    </div>
  );
}
