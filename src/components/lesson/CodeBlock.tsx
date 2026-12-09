import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CodeExample } from '../../types';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

/** Code and output are displayed as text only; nothing is executed or injected as HTML. */
export function CodeBlock({ example }: { example: CodeExample }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onCopy = async () => {
    const ok = await copyText(example.code);
    setState(ok ? 'copied' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1800);
  };

  return (
    <figure className="my-4 overflow-hidden rounded-lg border border-border bg-code">
      <figcaption className="flex items-center justify-between gap-3 border-b border-border bg-panel px-3 py-1.5">
        <span className="flex min-w-0 items-center gap-2 text-xs">
          <span className="truncate font-medium">{example.title}</span>
          <span className="shrink-0 rounded border border-border px-1.5 py-px font-mono text-[11px] uppercase text-muted">
            {example.language}
          </span>
        </span>
        <button type="button" onClick={onCopy} className="btn btn-ghost min-h-7 px-2 text-xs" aria-label={`Copy code: ${example.title}`}>
          {state === 'copied' ? (
            <Check className="size-3.5 text-success" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
          <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'}</span>
        </button>
      </figcaption>
      <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-[13px] leading-6">
        <code className={`language-${example.language}`}>{example.code}</code>
      </pre>
      {example.expectedOutput && (
        <div className="border-t border-border">
          <p className="px-4 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Expected output</p>
          <pre tabIndex={0} className="overflow-x-auto px-4 pb-3 pt-1 font-mono text-[13px] leading-6 text-success">
            <code>{example.expectedOutput}</code>
          </pre>
        </div>
      )}
    </figure>
  );
}
