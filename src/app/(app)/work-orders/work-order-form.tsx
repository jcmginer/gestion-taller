"use client";

import { useActionState, useId } from "react";
import { ButtonLink } from "@/components/button-link";
import { FormField, TextAreaField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import {
  MILEAGE_INPUT_MAX_LENGTH,
  WORK_ORDER_DESCRIPTION_MAX_LENGTH,
  type WorkOrderFormValues,
} from "@/lib/work-orders";
import type { WorkOrderFormState } from "./actions";

type WorkOrderFormProps = {
  action: (state: WorkOrderFormState, formData: FormData) => Promise<WorkOrderFormState>;
  initialValues: WorkOrderFormValues;
  /** Último kilometraje registrado del vehículo, ya formateado («120.000 km»), o `null`. */
  lastMileage: string | null;
  /** Adónde lleva «Cancelar». */
  cancelHref: string;
};

/**
 * Formulario de alta de una orden. Valida en el servidor y muestra los errores junto a cada campo.
 * Si los kilómetros son menos que los últimos registrados, el servidor lo avisa y aparece una
 * casilla para confirmarlos (D-30).
 */
export function WorkOrderForm({
  action,
  initialValues,
  lastMileage,
  cancelHref,
}: WorkOrderFormProps) {
  // Ids únicos: Next.js conserva oculta la pantalla anterior y no deben repetirse.
  const idPrefix = useId();
  const [state, formAction] = useActionState<WorkOrderFormState, FormData>(action, null);
  const fieldErrors = state?.ok === false ? state.fieldErrors : undefined;
  // Tras un envío fallido el formulario se vacía; los valores escritos vuelven con la respuesta.
  const values = state?.ok === false && state.values ? state.values : initialValues;
  const showConfirmation =
    (state?.ok === false && state.mileageConfirmationRequired === true) ||
    values.confirmLowerMileage === "on";
  const confirmId = `${idPrefix}-confirm-lower-mileage`;

  return (
    <form action={formAction} noValidate className="flex max-w-xl flex-col gap-4">
      {state?.ok === false ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}

      <TextAreaField
        id={`${idPrefix}-description`}
        name="description"
        label="Avería o trabajo a realizar"
        hint="Lo que cuenta el cliente o lo que hay que revisar."
        required
        maxLength={WORK_ORDER_DESCRIPTION_MAX_LENGTH}
        defaultValue={values.description}
        errors={fieldErrors?.description}
      />
      <FormField
        id={`${idPrefix}-mileage`}
        name="mileage"
        label="Kilómetros"
        hint={
          lastMileage
            ? `Los que marca ahora el cuentakilómetros. Último registrado: ${lastMileage}.`
            : "Los que marca ahora el cuentakilómetros, sin decimales."
        }
        inputMode="numeric"
        autoComplete="off"
        maxLength={MILEAGE_INPUT_MAX_LENGTH}
        defaultValue={values.mileage}
        errors={fieldErrors?.mileage}
      />

      {showConfirmation ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
          <label
            htmlFor={confirmId}
            className="flex min-h-11 items-center gap-3 text-sm font-medium"
          >
            <input
              id={confirmId}
              name="confirmLowerMileage"
              type="checkbox"
              defaultChecked={values.confirmLowerMileage === "on"}
              className="size-6 shrink-0 accent-slate-900"
            />
            Confirmo que los kilómetros son correctos aunque sean menos que los últimos registrados.
          </label>
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <ButtonLink href={cancelHref} variant="secondary">
          Cancelar
        </ButtonLink>
        <SubmitButton pendingLabel="Guardando…">Crear orden</SubmitButton>
      </div>
    </form>
  );
}
