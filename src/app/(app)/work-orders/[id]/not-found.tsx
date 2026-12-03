import { ButtonLink } from "@/components/button-link";

export default function WorkOrderNotFound() {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-2xl font-bold">Orden no encontrada</h1>
      <p className="text-slate-600">Esta orden no existe o no pertenece a tu taller.</p>
      <ButtonLink href="/work-orders" variant="secondary">
        Volver a órdenes
      </ButtonLink>
    </div>
  );
}
