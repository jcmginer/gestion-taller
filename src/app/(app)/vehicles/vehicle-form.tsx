"use client";

import { useActionState, useId } from "react";
import { ButtonLink } from "@/components/button-link";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import {
  VEHICLE_MAKE_MAX_LENGTH,
  VEHICLE_MODEL_MAX_LENGTH,
  VIN_LENGTH,
  type VehicleFormValues,
} from "@/lib/vehicles";
import type { VehicleFormState } from "./actions";

type VehicleFormProps = {
  action: (state: VehicleFormState, formData: FormData) => Promise<VehicleFormState>;
  /** Valores iniciales (vacíos en el alta, los del vehículo en la edición). */
  initialValues: VehicleFormValues;
  submitLabel: string;
  pendingLabel: string;
  /** Adónde lleva «Cancelar». */
  cancelHref: string;
};

/** Formulario de alta y edición de vehículos. Valida en el servidor y muestra los errores junto a cada campo. */
export function VehicleForm({
  action,
  initialValues,
  submitLabel,
  pendingLabel,
  cancelHref,
}: VehicleFormProps) {
  // Ids únicos: Next.js conserva oculta la pantalla anterior y no deben repetirse.
  const idPrefix = useId();
  const [state, formAction] = useActionState<VehicleFormState, FormData>(action, null);
  const fieldErrors = state?.ok === false ? state.fieldErrors : undefined;
  // Tras un envío fallido el formulario se vacía; los valores escritos vuelven con la respuesta.
  const values = state?.ok === false && state.values ? state.values : initialValues;

  return (
    <form action={formAction} noValidate className="flex max-w-xl flex-col gap-4">
      {state?.ok === false ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}

      <FormField
        id={`${idPrefix}-plate`}
        name="plate"
        label="Matrícula"
        hint="Con o sin espacios y guiones. También antiguas o extranjeras."
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        defaultValue={values.plate}
        errors={fieldErrors?.plate}
      />
      <FormField
        id={`${idPrefix}-make`}
        name="make"
        label="Marca"
        autoComplete="off"
        maxLength={VEHICLE_MAKE_MAX_LENGTH}
        defaultValue={values.make}
        errors={fieldErrors?.make}
      />
      <FormField
        id={`${idPrefix}-model`}
        name="model"
        label="Modelo"
        autoComplete="off"
        maxLength={VEHICLE_MODEL_MAX_LENGTH}
        defaultValue={values.model}
        errors={fieldErrors?.model}
      />
      <FormField
        id={`${idPrefix}-year`}
        name="year"
        label="Año (opcional)"
        inputMode="numeric"
        autoComplete="off"
        required={false}
        defaultValue={values.year}
        errors={fieldErrors?.year}
      />
      <FormField
        id={`${idPrefix}-vin`}
        name="vin"
        label="Bastidor (VIN) (opcional)"
        hint={`${VIN_LENGTH} letras o números, sin I, O ni Q.`}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        required={false}
        defaultValue={values.vin}
        errors={fieldErrors?.vin}
      />
      <FormField
        id={`${idPrefix}-mileage`}
        name="mileage"
        label="Último kilometraje (opcional)"
        hint="En kilómetros, sin decimales."
        inputMode="numeric"
        autoComplete="off"
        required={false}
        defaultValue={values.mileage}
        errors={fieldErrors?.mileage}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <ButtonLink href={cancelHref} variant="secondary">
          Cancelar
        </ButtonLink>
        <SubmitButton pendingLabel={pendingLabel}>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
