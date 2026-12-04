"use client";

import { useActionState, useId } from "react";
import { FormField, TextAreaField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { PRICE_INPUT_MAX_LENGTH } from "@/lib/money";
import {
  WORKSHOP_ADDRESS_MAX_LENGTH,
  WORKSHOP_TAX_ID_INPUT_MAX_LENGTH,
  type WorkshopSettingsFormValues,
} from "@/lib/workshops";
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
        id={`${idPrefix}-name`}
        name="name"
        label="Nombre del taller"
        hint="Sale en la cabecera de la app y en los documentos impresos."
        autoComplete="off"
        defaultValue={values.name}
        errors={fieldErrors?.name}
      />
      <FormField
        id={`${idPrefix}-tax-id`}
        name="taxId"
        label="CIF o NIF (opcional)"
        autoComplete="off"
        maxLength={WORKSHOP_TAX_ID_INPUT_MAX_LENGTH}
        autoCapitalize="characters"
        required={false}
        defaultValue={values.taxId}
        errors={fieldErrors?.taxId}
      />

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

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-lg font-semibold">Datos de contacto</legend>
        <p className="text-sm text-slate-500">
          Salen en los presupuestos y órdenes de reparación impresos. Todos son opcionales.
        </p>
        <TextAreaField
          id={`${idPrefix}-address`}
          name="address"
          label="Dirección (opcional)"
          hint={`Calle, número, código postal y localidad. Hasta ${WORKSHOP_ADDRESS_MAX_LENGTH} caracteres.`}
          rows={2}
          autoComplete="off"
          defaultValue={values.address}
          errors={fieldErrors?.address}
        />
        <FormField
          id={`${idPrefix}-phone`}
          name="phone"
          label="Teléfono (opcional)"
          hint="Número español de 9 dígitos, con o sin +34."
          type="tel"
          inputMode="tel"
          autoComplete="off"
          required={false}
          defaultValue={values.phone}
          errors={fieldErrors?.phone}
        />
        <FormField
          id={`${idPrefix}-email`}
          name="email"
          label="Email (opcional)"
          type="email"
          inputMode="email"
          autoComplete="off"
          required={false}
          defaultValue={values.email}
          errors={fieldErrors?.email}
        />
      </fieldset>

      <div className="flex flex-col gap-3 sm:flex-row">
        <SubmitButton pendingLabel="Guardando…">Guardar ajustes</SubmitButton>
      </div>
    </form>
  );
}
