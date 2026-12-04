"use client";

import { type ReactNode, useActionState, useEffect, useId, useRef, useState } from "react";
import { buttonClasses, type ButtonVariant } from "@/components/button-link";
import { SubmitButton } from "@/components/submit-button";
import { type StatusAction, statusActions, type WorkOrderStatus } from "@/lib/work-order-status";
import type { ChangeWorkOrderStatusState } from "./actions";

type WorkOrderStatusActionsProps = {
  /** Estado actual de la orden, tal como lo muestra la ficha. */
  status: WorkOrderStatus;
  action: (
    state: ChangeWorkOrderStatusState,
    formData: FormData,
  ) => Promise<ChangeWorkOrderStatusState>;
  /** Lo que se muestra si no hay ninguna acción posible (orden entregada o rechazada). */
  noActions: ReactNode;
};

/** Paso de confirmación abierto: desde qué estado y hacia cuál. */
type Confirming = { from: WorkOrderStatus; to: WorkOrderStatus };

/**
 * Botones para cambiar el estado de la orden: solo los posibles desde el estado actual (D-28).
 * Rechazar y entregar bloquean la orden (D-29), así que antes piden confirmación en la propia
 * página. Si otra pestaña ya cambió el estado, se muestra el error y la ficha llega actualizada.
 */
export function WorkOrderStatusActions({ status, action, noActions }: WorkOrderStatusActionsProps) {
  const idPrefix = useId();
  const [state, formAction, isPending] = useActionState<ChangeWorkOrderStatusState, FormData>(
    action,
    null,
  );
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  // Al cancelar la confirmación, el foco vuelve al botón que la abrió.
  const returnFocusTo = useRef<WorkOrderStatus | null>(null);
  const questionRef = useRef<HTMLParagraphElement>(null);

  const actions = statusActions(status);
  // La confirmación solo vale para el estado en que se abrió: si el estado cambia, se cierra.
  const confirmingAction =
    confirming?.from === status ? actions.find((item) => item.to === confirming.to) : undefined;

  // Solo cuando se abre o se cierra la confirmación (no en cada repintado), se mueve el foco.
  const confirmingTo = confirmingAction?.to ?? null;
  useEffect(() => {
    if (confirmingTo) {
      questionRef.current?.focus();
    } else if (returnFocusTo.current) {
      document.getElementById(`${idPrefix}-${returnFocusTo.current}`)?.focus();
      returnFocusTo.current = null;
    }
  }, [confirmingTo, idPrefix]);

  return (
    <div className="flex flex-col gap-3">
      {state?.ok === false ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}

      {actions.length === 0 ? (
        noActions
      ) : confirmingAction?.confirmation ? (
        <div
          role="group"
          aria-labelledby={`${idPrefix}-question`}
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <p
            id={`${idPrefix}-question`}
            ref={questionRef}
            tabIndex={-1}
            className="font-medium text-amber-950"
          >
            {confirmingAction.confirmation.question}
          </p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button
              type="button"
              className={buttonClasses("secondary")}
              disabled={isPending}
              onClick={() => {
                returnFocusTo.current = confirmingAction.to;
                setConfirming(null);
              }}
            >
              Cancelar
            </button>
            <StatusForm
              status={status}
              item={confirmingAction}
              formAction={formAction}
              label={confirmingAction.confirmation.confirmLabel}
              disabled={isPending}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {actions.map((item, index) =>
            item.confirmation ? (
              <button
                key={item.to}
                id={`${idPrefix}-${item.to}`}
                type="button"
                className={buttonClasses(index === 0 ? "primary" : "secondary")}
                disabled={isPending}
                onClick={() => setConfirming({ from: status, to: item.to })}
              >
                {item.label}
              </button>
            ) : (
              <StatusForm
                key={item.to}
                status={status}
                item={item}
                formAction={formAction}
                label={item.label}
                variant={index === 0 ? "primary" : "secondary"}
                disabled={isPending}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}

/** Formulario de un cambio de estado: manda el estado que se ve (`from`) y el nuevo (`to`). */
function StatusForm({
  status,
  item,
  formAction,
  label,
  variant = "primary",
  disabled,
}: {
  status: WorkOrderStatus;
  item: StatusAction;
  formAction: (formData: FormData) => void;
  label: string;
  variant?: ButtonVariant;
  disabled: boolean;
}) {
  return (
    <form action={formAction} className="flex flex-col">
      <input type="hidden" name="from" value={status} />
      <input type="hidden" name="to" value={item.to} />
      <SubmitButton pendingLabel="Guardando…" variant={variant} disabled={disabled}>
        {label}
      </SubmitButton>
    </form>
  );
}
