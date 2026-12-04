import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { WorkshopSettingsInput } from "@/lib/workshops";
import { requireUser } from "./auth";
import { PG_CHECK_VIOLATION, PG_FOREIGN_KEY_VIOLATION } from "./postgres-errors";

/** Datos del taller que necesita la interfaz. */
export type Workshop = {
  name: string;
  taxId: string | null;
  /** Precio por hora de la mano de obra, en céntimos y sin IVA; `null` si no se ha fijado. */
  defaultHourlyRateCents: number | null;
  /** Datos de contacto (opcionales) que salen en los documentos impresos. */
  address: string | null;
  /** Teléfono español normalizado (9 dígitos). */
  phone: string | null;
  email: string | null;
};

const WORKSHOP_COLUMNS = "id, name, tax_id, default_hourly_rate_cents, address, phone, email";

type WorkshopRow = {
  id: string;
  name: string;
  tax_id: string | null;
  default_hourly_rate_cents: number | null;
  address: string | null;
  phone: string | null;
  email: string | null;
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
  if (created.error?.code === PG_FOREIGN_KEY_VIOLATION) {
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
    address: row.address,
    phone: row.phone,
    email: row.email,
  };
}

export type SaveWorkshopResult = { ok: true } | { ok: false; reason: "invalid" | "failed" };

/**
 * Guarda los ajustes del taller del usuario: nombre, CIF/NIF, precio por hora y datos de contacto
 * (`null` deja cada uno sin fijar). La entrada llega ya validada con `workshopSettingsSchema`.
 */
export async function updateWorkshopSettings(
  input: WorkshopSettingsInput,
): Promise<SaveWorkshopResult> {
  const workshopId = await getCurrentWorkshopId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("workshops")
    .update({
      name: input.name,
      tax_id: input.taxId,
      default_hourly_rate_cents: input.hourlyRate,
      address: input.address,
      phone: input.phone,
      email: input.email,
    })
    .eq("id", workshopId)
    .select("id")
    .maybeSingle();
  if (error) {
    return { ok: false, reason: error.code === PG_CHECK_VIOLATION ? "invalid" : "failed" };
  }
  return data ? { ok: true } : { ok: false, reason: "failed" };
}
