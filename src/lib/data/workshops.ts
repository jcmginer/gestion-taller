import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUser } from "./auth";

/** Datos del taller que necesita la interfaz. */
export type Workshop = {
  name: string;
  taxId: string | null;
  defaultHourlyRateCents: number;
};

/** Código de Postgres para una clave foránea que no existe. */
const FOREIGN_KEY_VIOLATION = "23503";

const WORKSHOP_COLUMNS = "id, name, tax_id, default_hourly_rate_cents";

type WorkshopRow = {
  id: string;
  name: string;
  tax_id: string | null;
  default_hourly_rate_cents: number;
};

/**
 * Taller del usuario de la sesión. Si aún no tiene, se crea con los valores
 * por defecto (un taller por usuario, garantizado por la base de datos).
 * Sin sesión, redirige a /login.
 */
export async function getCurrentWorkshop(): Promise<Workshop> {
  return toWorkshop(await loadCurrentWorkshop());
}

/**
 * Identificador del taller del usuario de la sesión, para asociarle datos nuevos.
 * Solo se usa en el servidor: no se envía al navegador.
 */
export async function getCurrentWorkshopId(): Promise<string> {
  return (await loadCurrentWorkshop()).id;
}

const loadCurrentWorkshop = cache(async (): Promise<WorkshopRow> => {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const existing = await supabase
    .from("workshops")
    .select(WORKSHOP_COLUMNS)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (existing.error) {
    throw new Error("No se ha podido cargar el taller.", { cause: existing.error });
  }
  if (existing.data) {
    return existing.data;
  }

  // Primer acceso: se crea el taller. Si otra petición lo crea a la vez,
  // la restricción única de owner_id evita el duplicado y se lee el existente.
  const created = await supabase
    .from("workshops")
    .upsert({ owner_id: user.id }, { onConflict: "owner_id", ignoreDuplicates: true })
    .select(WORKSHOP_COLUMNS)
    .maybeSingle();
  // El usuario ya no existe (lo ha borrado el administrador) aunque su token siga vigente.
  // Vuelve a /login: allí proxy.ts confirma con Auth que la sesión no vale y borra sus cookies.
  if (created.error?.code === FOREIGN_KEY_VIOLATION) {
    redirect("/login");
  }
  if (created.error) {
    throw new Error("No se ha podido crear el taller.", { cause: created.error });
  }
  if (created.data) {
    return created.data;
  }

  const raced = await supabase
    .from("workshops")
    .select(WORKSHOP_COLUMNS)
    .eq("owner_id", user.id)
    .single();
  if (raced.error) {
    throw new Error("No se ha podido cargar el taller.", { cause: raced.error });
  }
  return raced.data;
});

function toWorkshop(row: WorkshopRow): Workshop {
  return {
    name: row.name,
    taxId: row.tax_id,
    defaultHourlyRateCents: row.default_hourly_rate_cents,
  };
}
