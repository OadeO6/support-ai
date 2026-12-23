import { AssistantMark } from '@/components/marks';
import { Checkbox } from '@/components/ui/checkbox';
import type { FullIssue } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useChange } from './data';
import { Editable } from './editable';
import { readable, TICK } from './written';

/** What the problem is. The assistant's paragraphs are marked only once a person has written in it too. */
export function Description({ issue }: { issue: FullIssue }) {
  const change = useChange();
  const { description } = issue;
  const text = readable(description);
  const people = description.some((w) => w.by !== null);
  const tick = (index: number) => change.mutate({ number: issue.number, patch: { version: issue.version, description: readable(description.map((w, i) => (i === index ? { ...w, text: w.text.replace(TICK, (_, lead: string, on: string) => `${lead}[${on === ' ' ? 'x' : ' '}] `) } : w))) } });
  return (
    <Editable number={issue.number} field="description" label="description" text={text} version={issue.version} className="flex flex-col gap-3 text-body">
      {description.length === 0 && <p className="text-faint">Add a description</p>}
      {description.map((written, index) => {
        const box = written.text.match(TICK);
        const added = people && written.by === null && index > 0 && description[index - 1]!.by !== null;
        return (
          <div key={`${index} ${written.text}`} className={cn(box && index > 0 && TICK.test(description[index - 1]!.text) && '-mt-2')}>
            {added && <p className="flex items-center gap-1.5 text-meta text-muted-foreground"><AssistantMark className="size-3.5" />Added by the assistant</p>}
            {box ? (
              // Above the area that opens the text for writing, so it can be ticked without that.
              <label className="relative z-10 flex w-fit items-start gap-2.5 max-md:min-h-11 max-md:items-center" style={{ marginInlineStart: `${Math.min(box[1]!.search(/\S/), 8) * 0.6}rem` }}>
                <Checkbox className="mt-1" checked={box[2] !== ' '} onCheckedChange={() => tick(index)} />
                <span className={cn('whitespace-pre-wrap', box[2] !== ' ' && 'text-muted-foreground line-through')}>{written.text.replace(TICK, '')}</span>
              </label>
            ) : <p className="whitespace-pre-wrap">{written.text}</p>}
          </div>
        );
      })}
    </Editable>
  );
}
