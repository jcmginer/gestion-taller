"use client";

import { useActionState } from "react";
import { logout, type LogoutState } from "@/app/(app)/actions";
import { SubmitButton } from "./submit-button";

export function LogoutButton() {
  const [state, formAction] = useActionState<LogoutState>(logout, null);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <SubmitButton
        pendingLabel="Saliendo…"
        className="border border-slate-300 bg-white text-sm hover:bg-slate-100"
      >
        Cerrar sesión
      </SubmitButton>
      {state?.ok === false ? (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
