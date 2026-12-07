"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClasses, type ButtonVariant } from "./button-link";

type SubmitButtonProps = {
  children: ReactNode;
  /** Texto mientras se envía el formulario. */
  pendingLabel: string;
  variant?: ButtonVariant;
  className?: string;
  /** Deshabilita el botón también fuera del envío de su formulario (p. ej. mientras se envía otro). */
  disabled?: boolean;
};

/** Botón de envío que se deshabilita mientras el formulario se está enviando. */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  className = "",
  disabled = false,
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-disabled={pending || disabled}
      className={`${buttonClasses(variant)} disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
