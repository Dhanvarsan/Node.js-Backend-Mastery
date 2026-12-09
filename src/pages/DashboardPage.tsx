import { ContinueCard } from '../components/dashboard/ContinueCard';
import { ProgressSummary } from '../components/dashboard/ProgressSummary';
import { UpcomingLessons } from '../components/dashboard/UpcomingLessons';
import { WeeklyActivity } from '../components/dashboard/WeeklyActivity';
import { ModuleCard } from '../components/curriculum/ModuleCard';
import { PageHeader } from '../components/ui/PageHeader';
import { getModules } from '../features/curriculum/selectors';

export function DashboardPage() {
  return (
    <>
      <PageHeader
        eyebrow="Node.js Backend Mastery"
        title="Dashboard"
        description="A 45-day path from frontend developer to production-ready backend engineer."
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <ProgressSummary />
          <WeeklyActivity />
        </div>
        <div className="space-y-4">
          <ContinueCard />
          <UpcomingLessons />
        </div>
      </div>
      <h2 className="mb-3 mt-10 text-lg font-semibold">Modules</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {getModules().map((m, i) => (
          <ModuleCard key={m.id} module={m} index={i} />
        ))}
      </div>
    </>
  );
}
