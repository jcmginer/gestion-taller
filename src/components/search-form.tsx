import Form from "next/form";
import type { InputHTMLAttributes } from "react";
import { SEARCH_QUERY_MAX_LENGTH } from "@/lib/search";
import { buttonClasses } from "./button-link";

type SearchFormProps = {
  /** Ruta de la lista: la búsqueda viaja en su `?q=`. */
  action: string;
  /** Id del cuadro de búsqueda (para su `<label>`). */
  id: string;
  label: string;
  /** Búsqueda actual (la de la URL). */
  query: string;
  autoCapitalize?: InputHTMLAttributes<HTMLInputElement>["autoCapitalize"];
};

/** Cuadro de búsqueda de una lista. Navega a `action?q=…` sin recargar la página. */
export function SearchForm({ action, id, label, query, autoCapitalize }: SearchFormProps) {
  return (
    <Form action={action} role="search" className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          // Se vuelve a montar al cambiar la búsqueda para que el cuadro muestre la de la URL.
          key={query}
          id={id}
          name="q"
          type="search"
          defaultValue={query}
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          autoComplete="off"
          autoCapitalize={autoCapitalize}
          className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base"
        />
        <button type="submit" className={`${buttonClasses()} shrink-0`}>
          Buscar
        </button>
      </div>
    </Form>
  );
}
