import { PASSWORD_MIN_LENGTH, type User } from "@cucbong/core";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { hasCode } from "../api/errors";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/input";
import { strings } from "../strings";
import { AuthLayout } from "./AuthLayout";
import { readInviteToken } from "./invite-token";

const text = strings.auth.invite;

// The link is /invite#<token>. The token is read once, then removed from the address bar.
export function InvitePage({ onDone }: { onDone: (user: User) => void }) {
  const [token] = useState(() => readInviteToken(window.location.hash));
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const setPassword = useMutation({
    mutationFn: (password: string) => api.setPassword(token ?? "", password),
    onSuccess: onDone,
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password.length < PASSWORD_MIN_LENGTH) return setFormError(text.tooShort(PASSWORD_MIN_LENGTH));
    if (password !== String(form.get("repeat") ?? "")) return setFormError(text.mismatch);
    setFormError(null);
    setPassword.mutate(password);
  }

  const error = setPassword.error;
  const message = formError ?? (!error ? null : hasCode(error, "invite_invalid") ? text.invalid : strings.error(error.message));

  return (
    <AuthLayout title={text.title}>
      {token === null ? (
        <p className="text-sm text-danger">{text.missing}</p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <p className="text-sm text-ink-soft">{text.help(PASSWORD_MIN_LENGTH)}</p>
          <Field label={text.password}>
            <Input name="password" type="password" autoComplete="new-password" required autoFocus />
          </Field>
          <Field label={text.repeat}>
            <Input name="repeat" type="password" autoComplete="new-password" required />
          </Field>
          {message && <p className="text-sm text-danger">{message}</p>}
          <Button type="submit" variant="primary" disabled={setPassword.isPending}>
            {text.submit}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
