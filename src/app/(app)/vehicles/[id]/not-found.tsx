import { ButtonLink } from "@/components/button-link";

export default function VehicleNotFound() {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-2xl font-bold">Vehículo no encontrado</h1>
      <p className="text-slate-600">Este vehículo no existe o no pertenece a tu taller.</p>
      <ButtonLink href="/vehicles" variant="secondary">
        Volver a vehículos
      </ButtonLink>
    </div>
  );
}
