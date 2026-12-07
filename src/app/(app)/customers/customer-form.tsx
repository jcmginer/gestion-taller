"use client";

import { useActionState, useId } from "react";
import { ButtonLink } from "@/components/button-link";
import { FormField, TextAreaField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import type { CustomerFormValues } from "@/lib/customers";
import type { CustomerFormState } from "./actions";

type CustomerFormProps = {
  action: (state: CustomerFormState, formData: FormData) => Promise<CustomerFormState>;
  /** Valores iniciales (vacíos en el alta, los del cliente en la edición). */
  initialValues: CustomerFormValues;
  submitLabel: string;
  pendingLabel: string;
  /** Adónde lleva «Cancelar». */
  cancelHref: string;
};

/** Formulario de alta y edición de clientes. Valida en el servidor y muestra los errores junto a cada campo. */
export function CustomerForm({
  action,
  initialValues,
  submitLabel,
  pendingLabel,
  cancelHref,
}: CustomerFormProps) {
  // Ids únicos: Next.js conserva oculta la pantalla anterior y no deben repetirse.
  const idPrefix = useId();
  const [state, formAction] = useActionState<CustomerFormState, FormData>(action, null);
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
        id={`${idPrefix}-name`}
        name="name"
        label="Nombre"
        autoComplete="off"
        maxLength={120}
        defaultValue={values.name}
        errors={fieldErrors?.name}
      />
      <FormField
        id={`${idPrefix}-phone`}
        name="phone"
        label="Teléfono"
        hint="Número español de 9 dígitos, con o sin +34."
        type="tel"
        inputMode="tel"
        autoComplete="off"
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
      <FormField
        id={`${idPrefix}-taxId`}
        name="taxId"
        label="NIF, NIE o CIF (opcional)"
        autoComplete="off"
        autoCapitalize="characters"
        required={false}
        defaultValue={values.taxId}
        errors={fieldErrors?.taxId}
      />
      <TextAreaField
        id={`${idPrefix}-notes`}
        name="notes"
        label="Notas (opcional)"
        maxLength={2000}
        defaultValue={values.notes}
        errors={fieldErrors?.notes}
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
