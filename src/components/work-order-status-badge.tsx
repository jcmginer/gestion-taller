import { WORK_ORDER_STATUS_LABELS, type WorkOrderStatus } from "@/lib/work-orders";

const STATUS_CLASSES: Record<WorkOrderStatus, string> = {
  quoted: "bg-amber-100 text-amber-900",
  approved: "bg-blue-100 text-blue-900",
  rejected: "bg-slate-200 text-slate-800",
  in_progress: "bg-indigo-100 text-indigo-900",
  ready: "bg-green-100 text-green-900",
  delivered: "bg-slate-100 text-slate-700",
};

/** Estado de una orden en una etiqueta de color, con su nombre en español. */
export function WorkOrderStatusBadge({ status }: { status: WorkOrderStatus }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-sm font-medium ${STATUS_CLASSES[status]}`}
    >
      {WORK_ORDER_STATUS_LABELS[status]}
    </span>
  );
}
