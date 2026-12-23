import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Field } from '@/components/form';
import { CouldntLoad, NotSaved } from '@/components/states';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, ask, Failed } from '@/lib/api';
import { EntryFrame } from './entry-frame';
import { Password } from './password';
import { useEnter } from './sign-in';

/** What a one-time link opens: joining a team, the very first account, or a new password. */
export function Join() {
  const { token = '' } = useParams();
  const enter = useEnter();
  const { data: link, error, refetch } = useQuery({ queryKey: ['link', token], queryFn: () => ask(api.links[':token'].$get({ param: { token } })), retry: false, staleTime: Infinity });
  const use = useMutation({ mutationFn: (json: { name: string; email: string; password: string }) => ask(api.links[':token'].$post({ param: { token }, json })), onSuccess: enter });
  const join = useMutation({ mutationFn: () => ask(api.links[':token'].join.$post({ param: { token } })), onSuccess: enter });
  if (error instanceof Failed && error.status === 404) return <EntryFrame title="This link doesn't work any more" about="It has been used or is too old. Ask your admin for a new one."><Link to="/sign-in" className={buttonVariants({ variant: 'outline', size: 'lg' })}>Sign in</Link></EntryFrame>;
  if (error) return <CouldntLoad what="this link" error={error} again={() => void refetch()} />;
  if (!link) return null;
  const title = { join: `Join ${link.project ?? 'the team'}`, first: 'Welcome. Create your account', password: 'Choose a new password' }[link.kind];
  const about = link.kind === 'join' && link.invitedBy ? `${link.invitedBy} invited you to the team.` : link.kind === 'password' ? `For ${link.email}` : undefined;
  if (link.kind === 'join' && link.signedInAs) {
    return (
      <EntryFrame title={title} about={about}>
        {join.error && <NotSaved>{join.error.message}</NotSaved>}
        <Button size="lg" disabled={join.isPending} onClick={() => join.mutate()}>Join as {link.signedInAs.name}</Button>
      </EntryFrame>
    );
  }
  return (
    <EntryFrame title={title} about={about}>
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); use.mutate({ name: String(data.get('name') ?? ''), email: String(data.get('email') ?? ''), password: String(data.get('password')) }); }}>
        {link.kind !== 'password' && (
          <>
            <Field label="Your name">{(field) => <Input {...field} name="name" autoComplete="name" defaultValue={link.name} required maxLength={100} />}</Field>
            <Field label="Email">{(field) => <Input {...field} name="email" type="email" autoComplete="username" spellCheck={false} required maxLength={200} />}</Field>
          </>
        )}
        {link.kind === 'password' && <input type="hidden" name="username" autoComplete="username" value={link.email ?? ''} readOnly />}
        <Field label="Password" help="At least 10 characters">{(field) => <Password {...field} name="password" autoComplete="new-password" required minLength={10} maxLength={200} />}</Field>
        {use.error && <NotSaved>{use.error.message}</NotSaved>}
        <Button type="submit" size="lg" disabled={use.isPending}>{{ join: 'Create account and join', first: 'Create account', password: 'Save and sign in' }[link.kind]}</Button>
      </form>
      {link.kind === 'join' && <p className="text-meta text-faint">Have an account already? <Link to={`/sign-in?to=${encodeURIComponent(`/join/${token}`)}`} className="font-medium text-foreground underline underline-offset-2">Sign in</Link></p>}
    </EntryFrame>
  );
}
