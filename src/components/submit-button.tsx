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
};

/** Botón de envío que se deshabilita mientras el formulario se está enviando. */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  className = "",
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={`${buttonClasses(variant)} disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
