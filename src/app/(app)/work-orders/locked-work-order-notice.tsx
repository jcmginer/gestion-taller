import { ButtonLink } from "@/components/button-link";
import { LOCKED_WORK_ORDER_MESSAGE } from "@/lib/work-order-status";

/**
 * Lo que muestran las pantallas de añadir o editar una línea si la orden está entregada o
 * rechazada (D-29): no hay formulario, solo el motivo y la vuelta a la orden.
 */
export function LockedWorkOrderNotice({ orderHref }: { orderHref: string }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-2xl font-bold">La orden no se puede modificar</h1>
      <p className="text-slate-600">{LOCKED_WORK_ORDER_MESSAGE}</p>
      <ButtonLink href={orderHref} variant="secondary">
        Volver a la orden
      </ButtonLink>
    </div>
  );
}
