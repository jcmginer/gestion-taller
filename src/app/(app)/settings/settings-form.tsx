"use client";

import { useActionState, useId } from "react";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { PRICE_INPUT_MAX_LENGTH } from "@/lib/money";
import type { WorkshopSettingsFormValues } from "@/lib/workshops";
import { updateWorkshopSettingsAction, type WorkshopSettingsFormState } from "./actions";

/** Formulario «Ajustes del taller». Valida en el servidor y muestra los errores junto al campo. */
export function SettingsForm({ initialValues }: { initialValues: WorkshopSettingsFormValues }) {
  const idPrefix = useId();
  const [state, formAction] = useActionState<WorkshopSettingsFormState, FormData>(
    updateWorkshopSettingsAction,
    null,
  );
  const fieldErrors = state?.ok === false ? state.fieldErrors : undefined;
  const values = state?.values ?? initialValues;

  return (
    <form action={formAction} noValidate className="flex max-w-xl flex-col gap-4">
      {state?.ok === false ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}
      {state?.ok === true ? (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {state.data.message}
        </p>
      ) : null}

      <FormField
        id={`${idPrefix}-hourly-rate`}
        name="hourlyRate"
        label="Precio por hora, sin IVA (opcional)"
        hint="En euros, por ejemplo 45 o 42,50. Se propone al añadir mano de obra a una orden. Déjalo vacío si no quieres usar un precio fijo."
        inputMode="decimal"
        autoComplete="off"
        required={false}
        maxLength={PRICE_INPUT_MAX_LENGTH}
        defaultValue={values.hourlyRate}
        errors={fieldErrors?.hourlyRate}
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <SubmitButton pendingLabel="Guardando…">Guardar ajustes</SubmitButton>
      </div>
    </form>
  );
}
