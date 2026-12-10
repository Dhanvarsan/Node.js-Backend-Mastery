import type { DiagramTone, LessonDiagram } from '../../types';

const toneClass: Record<DiagramTone, string> = {
  default: 'border-border bg-raised',
  accent: 'border-accent/70 bg-accent/10',
  success: 'border-success/60 bg-success/10',
  warning: 'border-warning/60 bg-warning/10',
  muted: 'border-border bg-panel text-muted',
};

function Box({
  label,
  detail,
  tone = 'default',
  index,
}: {
  label: string;
  detail?: string;
  tone?: DiagramTone;
  index?: number;
}) {
  return (
    <div className={`min-w-0 rounded-md border px-3 py-2 ${toneClass[tone]}`}>
      <p className="text-sm font-semibold leading-5">
        {index !== undefined && <span className="mr-1.5 text-accent">{index}.</span>}
        {label}
      </p>
      {detail && <p className="mt-0.5 text-xs leading-5 text-muted">{detail}</p>}
    </div>
  );
}

function FlowView({ diagram }: { diagram: Extract<LessonDiagram, { kind: 'flow' }> }) {
  return (
    <ol className="flex flex-col gap-1 md:flex-row md:flex-wrap md:items-stretch md:gap-2">
      {diagram.steps.map((step, i) => (
        <li key={`${step.label}-${i}`} className="flex min-w-0 flex-col items-center gap-1 md:min-w-[8.5rem] md:flex-1 md:flex-row md:items-stretch md:gap-2">
          <div className="w-full min-w-0 flex-1">
            <Box label={step.label} detail={step.detail} tone={step.tone ?? 'accent'} index={i + 1} />
          </div>
          {i < diagram.steps.length - 1 && (
            <span className="hidden self-center text-accent md:inline" aria-hidden="true">
              →
            </span>
          )}
          {i < diagram.steps.length - 1 && (
            <span className="text-accent md:hidden" aria-hidden="true">
              ↓
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function LayersView({ diagram }: { diagram: Extract<LessonDiagram, { kind: 'layers' }> }) {
  return (
    <ol className="space-y-1.5">
      {diagram.layers.map((layer, i) => (
        <li key={`${layer.label}-${i}`}>
          <Box label={layer.label} detail={layer.detail} tone={layer.tone ?? (i === 0 ? 'accent' : 'default')} />
        </li>
      ))}
    </ol>
  );
}

function CompareView({ diagram }: { diagram: Extract<LessonDiagram, { kind: 'compare' }> }) {
  const columns = [diagram.left, diagram.right];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {columns.map((col, i) => (
        <div key={col.title} className={`rounded-md border p-3 ${i === 0 ? 'border-border bg-raised' : 'border-accent/60 bg-accent/10'}`}>
          <p className="mb-2 text-sm font-semibold">{col.title}</p>
          <ul className="list-disc space-y-1 pl-4 text-sm leading-6 marker:text-accent">
            {col.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function SequenceView({ diagram }: { diagram: Extract<LessonDiagram, { kind: 'sequence' }> }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {diagram.actors.map((actor) => (
          <span key={actor} className="rounded-md border border-accent/60 bg-accent/10 px-2.5 py-1 text-xs font-semibold">
            {actor}
          </span>
        ))}
      </div>
      <ol className="space-y-1.5">
        {diagram.messages.map((msg, i) => (
          <li key={`${msg.from}-${msg.to}-${i}`} className="rounded-md border border-border bg-raised px-3 py-2 text-sm leading-6">
            <span className="mr-2 text-xs font-semibold text-accent">{i + 1}</span>
            <span className="font-medium">{msg.from}</span>
            <span className="mx-1.5 text-accent" aria-hidden="true">
              →
            </span>
            <span className="font-medium">{msg.to}</span>
            <span className="text-muted"> — {msg.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function GraphView({ diagram }: { diagram: Extract<LessonDiagram, { kind: 'graph' }> }) {
  const byId = new Map(diagram.nodes.map((n) => [n.id, n.label]));
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {diagram.nodes.map((node) => (
          <Box key={node.id} label={node.label} detail={node.detail} tone={node.tone ?? 'default'} />
        ))}
      </div>
      <ul className="space-y-1 text-sm leading-6">
        {diagram.edges.map((edge, i) => (
          <li key={`${edge.from}-${edge.to}-${i}`} className="rounded-md bg-raised px-3 py-1.5">
            <span className="font-medium">{byId.get(edge.from) ?? edge.from}</span>
            <span className="mx-1.5 text-accent">→</span>
            <span className="font-medium">{byId.get(edge.to) ?? edge.to}</span>
            <span className="text-muted"> · {edge.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Renders authored diagram data as themed HTML. No SVG injection and no execution. */
export function Diagram({ diagram }: { diagram: LessonDiagram }) {
  return (
    <figure className="card my-1 overflow-hidden">
      <figcaption className="border-b border-border px-4 py-2.5">
        <p className="text-xs font-medium uppercase tracking-wide text-accent">Diagram</p>
        <p className="text-sm font-semibold">{diagram.title}</p>
      </figcaption>
      <div className="px-4 py-3">
        {diagram.kind === 'flow' && <FlowView diagram={diagram} />}
        {diagram.kind === 'layers' && <LayersView diagram={diagram} />}
        {diagram.kind === 'compare' && <CompareView diagram={diagram} />}
        {diagram.kind === 'sequence' && <SequenceView diagram={diagram} />}
        {diagram.kind === 'graph' && <GraphView diagram={diagram} />}
        <p className="mt-3 text-xs leading-5 text-muted">{diagram.caption}</p>
      </div>
    </figure>
  );
}
