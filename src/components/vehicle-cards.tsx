import Link from "next/link";

export type VehicleCardItem = {
  id: string;
  plate: string;
  make: string;
  model: string;
  customer: { name: string };
};

type VehicleCardsProps = {
  vehicles: VehicleCardItem[];
  /** Adónde lleva cada tarjeta (la ficha del vehículo, abrir una orden...). */
  hrefFor: (vehicle: VehicleCardItem) => string;
  className?: string;
};

/** Vehículos en tarjetas (matrícula, marca y modelo, y cliente), sin scroll horizontal en móvil. */
export function VehicleCards({ vehicles, hrefFor, className = "" }: VehicleCardsProps) {
  return (
    <ul className={`flex flex-col gap-2 ${className}`}>
      {vehicles.map((vehicle) => (
        <li key={vehicle.id}>
          <Link
            href={hrefFor(vehicle)}
            className="flex min-h-11 flex-col gap-1 rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50"
          >
            <span className="font-mono text-lg font-semibold break-all">{vehicle.plate}</span>
            <span className="break-words text-slate-700">
              {vehicle.make} {vehicle.model}
            </span>
            <span className="text-sm break-words text-slate-500">
              Cliente: {vehicle.customer.name}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
