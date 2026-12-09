import { Moon, Sun } from 'lucide-react';
import { useProgress } from '../../features/progress/ProgressContext';

export function ThemeToggle() {
  const { state, setTheme } = useProgress();
  const dark = state.preferences.theme === 'dark';
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      {dark ? <Sun className="size-[18px]" aria-hidden="true" /> : <Moon className="size-[18px]" aria-hidden="true" />}
    </button>
  );
}
