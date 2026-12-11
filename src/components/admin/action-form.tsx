"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonProps } from "@/components/ui/button";
import { type ActionState, initialActionState } from "@/lib/validation/common";

const Ctx = createContext<ActionState>(initialActionState);
const PendingCtx = createContext(false);

export function useActionResult() {
  return useContext(Ctx);
}

/**
 * Form bound to a server action with inline status and field errors.
 * Works without JavaScript (plain form post); with JS it shows pending state
 * and an optional browser confirmation before destructive actions.
 */
export function ActionForm({
  action,
  children,
  className,
  confirmMessage,
  resetOnSuccess = false,
  testId,
  encType,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
  testId?: string;
  encType?: "multipart/form-data";
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <Ctx.Provider value={state}>
      <PendingCtx.Provider value={pending}>
        <form
          ref={ref}
          action={formAction}
          className={className}
          data-testid={testId}
          encType={encType}
          noValidate
          onSubmit={(e) => {
            // With JavaScript, submit manually so React does not clear what the
            // user typed when the server returns validation errors. Without
            // JavaScript the browser posts the form to the action as usual.
            e.preventDefault();
            if (confirmMessage && !window.confirm(confirmMessage)) return;
            const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
            startTransition(() => formAction(fd));
          }}
        >
          <ActionStatus />
          {children}
        </form>
      </PendingCtx.Provider>
    </Ctx.Provider>
  );
}

export function ActionStatus() {
  const state = useActionResult();
  if (!state.message) return null;
  return (
    <Alert variant={state.ok ? "success" : "danger"} className="mb-3">
      <span data-testid="action-message">{state.message}</span>
    </Alert>
  );
}

export function FieldErrorFor({ name }: { name: string }) {
  const state = useActionResult();
  const msg = state.fieldErrors?.[name];
  if (!msg) return null;
  return (
    <p id={`${name}-error`} className="text-sm font-medium text-danger" role="alert">
      {msg}
    </p>
  );
}

export function SubmitButton({ children, pendingLabel, ...props }: ButtonProps & { pendingLabel?: string }) {
  const status = useFormStatus();
  const pending = useContext(PendingCtx) || status.pending;
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
