type SectionPlaceholderProps = { title: string };

/** Marcador para secciones que aún no tienen contenido. */
export function SectionPlaceholder({ title }: SectionPlaceholderProps) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-slate-600">
        Esta sección estará disponible próximamente.
      </p>
    </div>
  );
}
