"use client";

import Form from "next/form";
import { useSearchParams } from "next/navigation";
import { type InputHTMLAttributes, type RefObject, Suspense, useEffect, useRef } from "react";
import { readSearchQuery, SEARCH_QUERY_MAX_LENGTH } from "@/lib/search";
import { buttonClasses } from "./button-link";

type SearchFormProps = {
  /** Ruta de la lista: la búsqueda viaja en su `?q=`. */
  action: string;
  /** Id del cuadro de búsqueda (para su `<label>`). */
  id: string;
  label: string;
  autoCapitalize?: InputHTMLAttributes<HTMLInputElement>["autoCapitalize"];
};

/**
 * Cuadro de búsqueda de una lista. Navega a `action?q=…` sin recargar la página.
 *
 * El cuadro no depende de la URL para pintarse, así que forma parte de la carcasa estática de
 * la página y no se sustituye al terminar de cargar: lo que el usuario escriba mientras tanto
 * no se pierde. La búsqueda de la URL se copia al cuadro después, con `SyncQueryFromUrl`.
 */
export function SearchForm({ action, id, label, autoCapitalize }: SearchFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Form action={action} role="search" className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          id={id}
          name="q"
          type="search"
          defaultValue=""
          maxLength={SEARCH_QUERY_MAX_LENGTH}
          autoComplete="off"
          autoCapitalize={autoCapitalize}
          className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base"
        />
        <button type="submit" className={`${buttonClasses()} shrink-0`}>
          Buscar
        </button>
      </div>
      {/* La URL solo se conoce al recibir la petición: se lee aparte, sin tocar el cuadro. */}
      <Suspense fallback={null}>
        <SyncQueryFromUrl inputRef={inputRef} />
      </Suspense>
    </Form>
  );
}

/**
 * Muestra en el cuadro la búsqueda de la URL (`?q=`) al cargar y al cambiar de búsqueda
 * (p. ej. «Ver todos» vuelve a dejarlo vacío). Si el usuario ha cambiado el texto desde la
 * última vez que se copió, se respeta lo que ha escrito.
 */
function SyncQueryFromUrl({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const query = readSearchQuery(useSearchParams().get("q") ?? undefined);
  // Lo último copiado de la URL; al principio, el valor con el que se pinta el cuadro.
  const lastSynced = useRef("");

  useEffect(() => {
    const input = inputRef.current;
    if (!input) {
      return;
    }
    if (input.value === lastSynced.current) {
      input.value = query;
    }
    lastSynced.current = query;
  }, [inputRef, query]);

  return null;
}
