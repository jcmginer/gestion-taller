import "server-only";
import { type CustomerInput, customerIdSchema, parseCustomerSearch } from "@/lib/customers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUser } from "./auth";
import { getCurrentWorkshopId } from "./workshops";

/** Lo que muestra la lista de clientes. */
export type CustomerListItem = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
};

/** Lo que muestran la ficha y el formulario de edición. */
export type Customer = CustomerListItem & {
  taxId: string | null;
  notes: string | null;
};

export type SaveCustomerResult =
  { ok: true; id: string } | { ok: false; reason: "invalid" | "not_found" | "failed" };

/** Código de Postgres para un `check` que no se cumple. */
const CHECK_VIOLATION = "23514";

const LIST_COLUMNS = "id, name, phone, email";
const DETAIL_COLUMNS = "id, name, phone, email, tax_id, notes";

/**
 * Clientes del taller del usuario, filtrados por nombre o teléfono si hay búsqueda.
 * RLS garantiza que solo se ven los del propio taller.
 */
export async function listCustomers(query: string): Promise<CustomerListItem[]> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const search = parseCustomerSearch(query);
  const args = search
    ? {
        name_term: search.nameTerm,
        ...(search.phoneDigits ? { phone_digits: search.phoneDigits } : {}),
      }
    : {};

  const { data, error } = await supabase.rpc("search_customers", args).select(LIST_COLUMNS);
  if (error) {
    throw new Error("No se han podido cargar los clientes.", { cause: error });
  }
  return data;
}

/** Cliente del taller del usuario, o `null` si no existe o es de otro taller. */
export async function getCustomer(id: string): Promise<Customer | null> {
  await requireUser();
  if (!customerIdSchema.safeParse(id).success) {
    return null;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customers")
    .select(DETAIL_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error("No se ha podido cargar el cliente.", { cause: error });
  }
  if (!data) {
    return null;
  }
  return {
    id: data.id,
    name: data.name,
    phone: data.phone,
    email: data.email,
    taxId: data.tax_id,
    notes: data.notes,
  };
}

/** Da de alta un cliente en el taller del usuario. */
export async function createCustomer(input: CustomerInput): Promise<SaveCustomerResult> {
  const workshopId = await getCurrentWorkshopId();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({ workshop_id: workshopId, ...toRow(input) })
    .select("id")
    .single();
  if (error) {
    return { ok: false, reason: error.code === CHECK_VIOLATION ? "invalid" : "failed" };
  }
  return { ok: true, id: data.id };
}

/** Modifica un cliente del taller del usuario. Si no existe o es de otro taller, no hace nada. */
export async function updateCustomer(
  id: string,
  input: CustomerInput,
): Promise<SaveCustomerResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customers")
    .update(toRow(input))
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    return { ok: false, reason: error.code === CHECK_VIOLATION ? "invalid" : "failed" };
  }
  if (!data) {
    return { ok: false, reason: "not_found" };
  }
  return { ok: true, id: data.id };
}

function toRow(input: CustomerInput) {
  return {
    name: input.name,
    phone: input.phone,
    email: input.email,
    tax_id: input.taxId,
    notes: input.notes,
  };
}
