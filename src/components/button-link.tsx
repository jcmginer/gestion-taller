import Link from "next/link";
import type { ComponentProps } from "react";

export type ButtonVariant = "primary" | "secondary";

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: ButtonVariant };

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-slate-900 text-white hover:bg-slate-700",
  secondary: "border border-slate-300 bg-white hover:bg-slate-100",
};

/** Clases de botón con área táctil de al menos 44 × 44 px, para enlaces y botones. */
export function buttonClasses(variant: ButtonVariant = "primary"): string {
  return `inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-4 font-medium ${VARIANT_CLASSES[variant]}`;
}

/** Enlace con aspecto de botón y área táctil de al menos 44 × 44 px. */
export function ButtonLink({ variant = "primary", className = "", ...linkProps }: ButtonLinkProps) {
  return <Link className={`${buttonClasses(variant)} ${className}`} {...linkProps} />;
}
