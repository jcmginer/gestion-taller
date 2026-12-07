"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import type { DeleteWorkOrderLineState } from "./actions";

type DeleteLineButtonProps = {
  action: (state: DeleteWorkOrderLineState) => Promise<DeleteWorkOrderLineState>;
};

/** Botón para borrar una línea de la orden. Si falla, muestra el motivo. */
export function DeleteLineButton({ action }: DeleteLineButtonProps) {
  const [state, formAction] = useActionState<DeleteWorkOrderLineState>(action, null);
  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      {state?.ok === false ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}
      <SubmitButton pendingLabel="Borrando…" variant="secondary" className="text-red-700">
        Borrar línea
      </SubmitButton>
    </form>
  );
}
