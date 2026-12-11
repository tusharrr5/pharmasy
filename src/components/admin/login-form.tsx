"use client";

import { useActionState } from "react";
import { login } from "@/app/admin/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { initialActionState } from "@/lib/validation/common";

export function LoginForm({ labels }: { labels: { email: string; password: string; submit: string; loading: string } }) {
  const [state, action, pending] = useActionState(login, initialActionState);
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message ? <Alert variant="danger">{state.message}</Alert> : null}
      <div className="space-y-1">
        <Label htmlFor="email">{labels.email}</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required inputMode="email" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="password">{labels.password}</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? labels.loading : labels.submit}
      </Button>
    </form>
  );
}
