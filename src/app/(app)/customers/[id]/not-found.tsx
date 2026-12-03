import { ButtonLink } from "@/components/button-link";

export default function CustomerNotFound() {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-2xl font-bold">Cliente no encontrado</h1>
      <p className="text-slate-600">Este cliente no existe o no pertenece a tu taller.</p>
      <ButtonLink href="/customers" variant="secondary">
        Volver a clientes
      </ButtonLink>
    </div>
  );
}
