import type { User } from "@cucbong/core";
import { useMutation } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { api } from "../api/client";
import { hasCode } from "../api/errors";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/input";
import { strings } from "../strings";
import { AuthLayout } from "./AuthLayout";

const text = strings.auth;

export function SignInPage({ expired, onSignedIn }: { expired: boolean; onSignedIn: (user: User) => void }) {
  const signIn = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => api.signIn(email, password),
    onSuccess: onSignedIn,
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    signIn.mutate({ email: String(form.get("email") ?? ""), password: String(form.get("password") ?? "") });
  }

  const error = signIn.error;
  const message = !error ? null : hasCode(error, "rate_limited") ? text.tooMany : hasCode(error, "unauthorized") ? text.wrongCredentials : strings.error(error.message);

  return (
    <AuthLayout title={text.signInTitle}>
      {expired && !error && <p className="text-sm text-ink-soft">{text.expired}</p>}
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label={text.email}>
          <Input name="email" type="email" autoComplete="username" required autoFocus />
        </Field>
        <Field label={text.password}>
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        {message && <p className="text-sm text-danger">{message}</p>}
        <Button type="submit" variant="primary" disabled={signIn.isPending}>
          {signIn.isPending ? text.signingIn : text.signIn}
        </Button>
      </form>
      <p className="text-xs text-ink-soft">{text.noAccount}</p>
    </AuthLayout>
  );
}
