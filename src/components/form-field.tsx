import type { InputHTMLAttributes } from "react";

type FormFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name"> & {
  id: string;
  name: string;
  label: string;
  /** Errores de validación del campo, que se muestran justo debajo. */
  errors?: string[];
};

/** Campo de formulario con su etiqueta y sus errores junto al campo. */
export function FormField({ id, name, label, errors, ...inputProps }: FormFieldProps) {
  const errorId = `${id}-error`;
  const hasErrors = Boolean(errors && errors.length > 0);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        required
        aria-invalid={hasErrors}
        aria-describedby={hasErrors ? errorId : undefined}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base aria-invalid:border-red-600"
        {...inputProps}
      />
      {hasErrors ? (
        <p id={errorId} className="text-sm text-red-700">
          {errors?.join(" ")}
        </p>
      ) : null}
    </div>
  );
}
