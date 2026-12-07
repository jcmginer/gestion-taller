import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

type FieldBaseProps = {
  id: string;
  name: string;
  label: string;
  /** Texto de ayuda bajo la etiqueta (p. ej. el formato esperado). */
  hint?: string;
  /** Errores de validación del campo, que se muestran justo debajo. */
  errors?: string[];
};

type FormFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name"> & FieldBaseProps;

type TextAreaFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "name"> &
  FieldBaseProps;

const CONTROL_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3 text-base aria-invalid:border-red-600";

/** Campo de formulario con su etiqueta y sus errores junto al campo. */
export function FormField({ id, name, label, hint, errors, ...inputProps }: FormFieldProps) {
  const a11y = fieldA11y(id, hint, errors);
  return (
    <FieldShell id={id} label={label} hint={hint} errors={errors}>
      <input
        id={id}
        name={name}
        required
        {...a11y}
        className={`min-h-11 ${CONTROL_CLASS}`}
        {...inputProps}
      />
    </FieldShell>
  );
}

/** Área de texto con su etiqueta y sus errores junto al campo. */
export function TextAreaField({
  id,
  name,
  label,
  hint,
  errors,
  ...textAreaProps
}: TextAreaFieldProps) {
  const a11y = fieldA11y(id, hint, errors);
  return (
    <FieldShell id={id} label={label} hint={hint} errors={errors}>
      <textarea
        id={id}
        name={name}
        rows={4}
        {...a11y}
        className={`min-h-24 py-2 ${CONTROL_CLASS}`}
        {...textAreaProps}
      />
    </FieldShell>
  );
}

function hasErrors(errors: string[] | undefined): errors is string[] {
  return Boolean(errors && errors.length > 0);
}

function fieldA11y(id: string, hint: string | undefined, errors: string[] | undefined) {
  const describedBy = [hint ? `${id}-hint` : null, hasErrors(errors) ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  return {
    "aria-invalid": hasErrors(errors),
    "aria-describedby": describedBy || undefined,
  };
}

function FieldShell({
  id,
  label,
  hint,
  errors,
  children,
}: Omit<FieldBaseProps, "name"> & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-slate-500">
          {hint}
        </p>
      ) : null}
      {children}
      {hasErrors(errors) ? (
        <p id={`${id}-error`} className="text-sm text-red-700">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}
