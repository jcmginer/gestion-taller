"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { FormField } from "@/components/form-field";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, formAction] = useActionState<LoginState, FormData>(login, null);
  const fieldErrors = state?.ok === false ? state.fieldErrors : undefined;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      {state?.ok === false && !fieldErrors ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}

      <FormField
        id="email"
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        // Tras un envío fallido el formulario se vacía; el email vuelve con la respuesta.
        defaultValue={state?.email ?? ""}
        errors={fieldErrors?.email}
      />
      <FormField
        id="password"
        name="password"
        label="Contraseña"
        type="password"
        autoComplete="current-password"
        errors={fieldErrors?.password}
      />

      <SubmitButton pendingLabel="Entrando…" className="bg-slate-900 text-white hover:bg-slate-700">
        Entrar
      </SubmitButton>
    </form>
  );
}
