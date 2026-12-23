import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router';
import { Field } from '@/components/form';
import { NotSaved } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { meQuery } from '@/features/project';
import { api, ask } from '@/lib/api';
import { EntryFrame } from './entry-frame';
import { Password } from './password';

/** Where someone goes after getting in: what they came for, or their project when they have only one. */
export function useEnter() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return async () => {
    client.clear();
    const { projects } = await client.fetchQuery(meQuery);
    const to = params.get('to');
    // Only an address of ours, so a crafted link can't lead somewhere else after signing in.
    await navigate(to && /^\/(?:p|join)\/[\w-]+(?:[/?]|$)/.test(to) ? to : projects.length === 1 ? `/p/${projects[0]!.id}` : '/', { replace: true });
  };
}

export function SignIn() {
  const enter = useEnter();
  const signIn = useMutation({ mutationFn: (json: { email: string; password: string }) => ask(api['sign-in'].$post({ json })), onSuccess: enter });
  return (
    <EntryFrame title="Sign in">
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); signIn.mutate({ email: String(data.get('email')), password: String(data.get('password')) }); }}>
        <Field label="Email">{(field) => <Input {...field} name="email" type="email" autoComplete="username" spellCheck={false} required autoFocus />}</Field>
        <Field label="Password" help="Forgot it? Ask the project's admin for a new link.">{(field) => <Password {...field} name="password" autoComplete="current-password" required />}</Field>
        {signIn.error && <NotSaved>{signIn.error.message}</NotSaved>}
        <Button type="submit" size="lg" disabled={signIn.isPending}>Sign in</Button>
      </form>
    </EntryFrame>
  );
}
