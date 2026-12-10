import type { Section } from '../../types';
import { CodeBlock } from './CodeBlock';
import { Diagram } from './Diagram';

export function SectionRenderer({ section }: { section: Section }) {
  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-20">
      <h2 id={`${section.id}-title`} className="mb-3 text-xl font-semibold tracking-tight">
        {section.title}
      </h2>
      <div className="space-y-3 text-[15px] leading-7">
        {section.blocks.map((block, i) => {
          switch (block.kind) {
            case 'paragraph':
              return (
                <p key={i} className="whitespace-pre-line">
                  {block.text}
                </p>
              );
            case 'list':
              return (
                <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-accent">
                  {block.items.map((item, j) => (
                    <li key={j}>{item}</li>
                  ))}
                </ul>
              );
            case 'code':
              return <CodeBlock key={i} example={block.example} />;
            case 'diagram':
              return <Diagram key={i} diagram={block.diagram} />;
          }
        })}
      </div>
    </section>
  );
}
