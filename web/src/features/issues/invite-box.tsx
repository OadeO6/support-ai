import { useState } from 'react';
import { Box } from '@/components/box';
import { Actions, Field } from '@/components/form';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useInvite } from './data';

/** Makes a link for someone new. The page can't send it, so the admin does, in whatever way reaches them. */
export function InviteBox({ name: suggested, onClose }: { name: string; onClose: () => void }) {
  const [name, setName] = useState(suggested);
  const [copied, setCopied] = useState(false);
  const invite = useInvite();
  const link = invite.data && `${window.location.origin}${invite.data.path}`;
  const copy = async () => { if (link) { await navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false)); } };
  return (
    <Box title="Invite to the team" open onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (!link) invite.mutate({ name: name.trim() }); }}>
        <Field label="Name">{(field) => <Input {...field} required maxLength={100} value={name} disabled={link !== undefined} onChange={(e) => setName(e.target.value)} />}</Field>
        {link && (
          <Field label="Their link" help={`Works once, for 7 days. Send it to ${invite.data!.person.name} yourself.`}>
            {(field) => <div className="flex gap-2"><Input {...field} readOnly value={link} className="border-transparent bg-quiet text-muted-foreground" onFocus={(e) => e.target.select()} /><Button type="button" size="lg" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</Button></div>}
          </Field>
        )}
        {invite.error && <NotSaved>{invite.error.message}</NotSaved>}
        {link ? <Button type="button" variant="outline" className="self-end" onClick={onClose}>Done</Button> : <Actions onCancel={onClose} disabled={invite.isPending}>Make a link</Actions>}
      </form>
    </Box>
  );
}
