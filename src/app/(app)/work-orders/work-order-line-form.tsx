"use client";

import { useActionState, useId } from "react";
import { ButtonLink } from "@/components/button-link";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { PRICE_INPUT_MAX_LENGTH } from "@/lib/money";
import {
  LINE_DESCRIPTION_MAX_LENGTH,
  LINE_REFERENCE_MAX_LENGTH,
  QUANTITY_INPUT_MAX_LENGTH,
  type WorkOrderLineFormValues,
  type WorkOrderLineKind,
} from "@/lib/work-orders";
import type { WorkOrderLineFormState } from "./actions";

type WorkOrderLineFormProps = {
  kind: WorkOrderLineKind;
  action: (state: WorkOrderLineFormState, formData: FormData) => Promise<WorkOrderLineFormState>;
  initialValues: WorkOrderLineFormValues;
  /** Ayuda bajo el precio (p. ej. de dónde sale el precio por hora). */
  priceHint?: string;
  submitLabel: string;
  cancelHref: string;
};

/** Textos del formulario según el tipo de línea. */
const KIND_TEXTS: Record<
  WorkOrderLineKind,
  {
    description: string;
    descriptionHint: string;
    quantity: string;
    quantityHint: string;
    price: string;
  }
> = {
  labour: {
    description: "Trabajo",
    descriptionHint: "Por ejemplo: cambio de pastillas de freno.",
    quantity: "Horas",
    quantityHint: "Con hasta 2 decimales: 0,5 o 1,25.",
    price: "Precio por hora, sin IVA",
  },
  part: {
    description: "Recambio",
    descriptionHint: "Por ejemplo: aceite 5W30.",
    quantity: "Cantidad",
    quantityHint: "Unidades, litros... con hasta 2 decimales: 4,5.",
    price: "Precio por unidad, sin IVA",
  },
};

/** Formulario de una línea de mano de obra o de recambio (alta y edición). */
export function WorkOrderLineForm({
  kind,
  action,
  initialValues,
  priceHint,
  submitLabel,
  cancelHref,
}: WorkOrderLineFormProps) {
  const idPrefix = useId();
  const [state, formAction] = useActionState<WorkOrderLineFormState, FormData>(action, null);
  const fieldErrors = state?.ok === false ? state.fieldErrors : undefined;
  const values = state?.ok === false && state.values ? state.values : initialValues;
  const texts = KIND_TEXTS[kind];

  return (
    <form action={formAction} noValidate className="flex max-w-xl flex-col gap-4">
      {state?.ok === false ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}

      <FormField
        id={`${idPrefix}-description`}
        name="description"
        label={texts.description}
        hint={texts.descriptionHint}
        autoComplete="off"
        maxLength={LINE_DESCRIPTION_MAX_LENGTH}
        defaultValue={values.description}
        errors={fieldErrors?.description}
      />
      {kind === "part" ? (
        <FormField
          id={`${idPrefix}-reference`}
          name="reference"
          label="Referencia (opcional)"
          autoComplete="off"
          spellCheck={false}
          required={false}
          maxLength={LINE_REFERENCE_MAX_LENGTH}
          defaultValue={values.reference}
          errors={fieldErrors?.reference}
        />
      ) : null}
      <FormField
        id={`${idPrefix}-quantity`}
        name="quantity"
        label={texts.quantity}
        hint={texts.quantityHint}
        inputMode="decimal"
        autoComplete="off"
        maxLength={QUANTITY_INPUT_MAX_LENGTH}
        defaultValue={values.quantity}
        errors={fieldErrors?.quantity}
      />
      <FormField
        id={`${idPrefix}-unit-price`}
        name="unitPrice"
        label={texts.price}
        hint={priceHint ?? "En euros, por ejemplo 12,50."}
        inputMode="decimal"
        autoComplete="off"
        maxLength={PRICE_INPUT_MAX_LENGTH}
        defaultValue={values.unitPrice}
        errors={fieldErrors?.unitPrice}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <ButtonLink href={cancelHref} variant="secondary">
          Cancelar
        </ButtonLink>
        <SubmitButton pendingLabel="Guardando…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
