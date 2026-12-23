import { UserRoundPlus, UserRoundX } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Face } from '@/components/person';
import { Pop } from '@/components/pop';
import { contains, SearchMenu } from '@/components/search-menu';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { useProject } from '@/features/project';
import type { Card, Who } from '@/lib/api';
import { numberText } from '@/lib/words';
import { useAssign, useAssignable } from './data';
import { InviteBox } from './invite-box';

type Props = {
  trigger: ReactElement;
  /** Such as "Assign #053 to...". */
  placeholder: string;
  /** The issue's labels, to suggest who fixed ones like it. */
  labels: string[];
  /** Whoever is chosen already. Choosing again takes them off. */
  chosen: string[];
  onChoose: (person: Who | null) => void;
  /** Adds "Nobody", for an issue that has someone. */
  nobody?: boolean;
  /** People who can't be chosen here, such as whoever has the issue when choosing helpers. */
  without?: string[];
  align?: 'start' | 'end';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** What Escape does, when that is more than closing. */
  escape?: string | undefined;
};

/** Who has this issue. Choosing someone gives it to them at once. */
export function AssignIssue({ card, ...props }: Pick<Props, 'trigger' | 'align' | 'open' | 'onOpenChange' | 'escape'> & { card: Pick<Card, 'number' | 'status' | 'labels' | 'assignee'> }) {
  const assign = useAssign();
  return <AssignMenu {...props} placeholder={`Assign ${numberText(card.number)} to...`} labels={card.labels} chosen={card.assignee ? [card.assignee.id!] : []} nobody={card.assignee !== null} onChoose={(person) => assign(card, person)} />;
}

/** Choosing someone on the team, the same everywhere: you, then who fixed most like this, then everyone with how many they have open. */
export function AssignMenu({ trigger, placeholder, labels, chosen, onChoose, nobody = false, without = [], align = 'start', open: given, onOpenChange, escape }: Props) {
  const { me } = useProject();
  const [own, setOwn] = useState(false);
  const [search, setSearch] = useState('');
  const [inviting, setInviting] = useState<string | null>(null);
  const open = given ?? own;
  const change = (next: boolean) => { setOwn(next); if (next) setSearch(''); onOpenChange?.(next); };
  const { data = [] } = useAssignable(labels, open);
  const team = data.filter((p) => !without.includes(p.id));
  const suggested = team.filter((p) => p.fixed > 0 && p.id !== me.id).sort((a, b) => b.fixed - a.fixed).slice(0, 2);
  const others = team.filter((p) => p.id !== me.id && !suggested.includes(p)).sort((a, b) => a.name.localeCompare(b.name));
  const mine = team.find((p) => p.id === me.id);
  const none = search.trim() !== '' && !team.some((p) => contains(p.id === me.id ? `Me ${p.name}` : p.name, search));

  const row = (person: (typeof team)[number], name = person.name) => (
    <CommandItem key={person.id} value={`${name === person.name ? name : `${name} ${person.name}`} ${person.id}`} aria-checked={chosen.includes(person.id)} onSelect={() => { onChoose({ id: person.id, name: person.name }); change(false); }}>
      <Face name={person.name} />
      <span className="truncate">{name}</span>
      {chosen.includes(person.id) ? <span className="text-meta text-faint">Has it now</span> : person.fixed > 0 && person.id !== me.id && <span className="truncate text-meta text-faint">Fixed {person.fixed} like this</span>}
      <span className="ml-auto text-meta text-faint" title={`${person.open} open`}>{person.open}</span>
    </CommandItem>
  );
  return (
    <>
      <Pop title={placeholder.replace(/\.+$/, '')} trigger={trigger} align={align} open={open} onOpenChange={change}>
        {() => (
          <SearchMenu placeholder={placeholder} search={search} onSearch={setSearch} enter={none ? 'Invite' : 'Assign'} escape={escape}>
            {none ? (
              <CommandGroup>
                <p className="px-2.5 py-2 text-sm text-muted-foreground">Nobody called {search.trim()} on the team</p>
                {me.admin && <CommandItem value={`invite ${search}`} onSelect={() => { setInviting(search.trim()); change(false); }}><UserRoundPlus />Invite {search.trim()} to the team</CommandItem>}
              </CommandGroup>
            ) : (
              <>
                {mine && <CommandGroup>{row(mine, 'Me')}</CommandGroup>}
                {nobody && <CommandGroup><CommandItem value="Nobody" onSelect={() => { onChoose(null); change(false); }}><UserRoundX className="mx-[3px]" />Nobody</CommandItem></CommandGroup>}
                {suggested.length > 0 && <CommandGroup heading={<span className="flex justify-between">Suggested<span>Open issues</span></span>}>{suggested.map((p) => row(p))}</CommandGroup>}
                {others.length > 0 && <CommandGroup heading={<span className="flex justify-between">{suggested.length > 0 ? `Everyone else, ${others.length}` : `Everyone, ${others.length}`}{suggested.length === 0 && <span>Open issues</span>}</span>}>{others.map((p) => row(p))}</CommandGroup>}
              </>
            )}
          </SearchMenu>
        )}
      </Pop>
      {inviting !== null && <InviteBox name={inviting} onClose={() => setInviting(null)} />}
    </>
  );
}
