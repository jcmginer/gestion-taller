import Link from "next/link";
import { Suspense } from "react";
import { AppNav, AppNavFallback } from "@/components/app-nav";
import { LogoutButton } from "@/components/logout-button";
import { getCurrentWorkshop } from "@/lib/data/workshops";

export default function PrivateLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 print:hidden">
        <div className="flex min-w-0 flex-col">
          <Link href="/" className="flex min-h-11 items-center font-bold">
            Gestión Taller
          </Link>
          <Suspense fallback={<span className="text-sm text-slate-500">Cargando taller…</span>}>
            <WorkshopName />
          </Suspense>
        </div>
        <LogoutButton />
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <Suspense fallback={<AppNavFallback />}>
          <AppNav />
        </Suspense>
        <main className="w-full min-w-0 flex-1 px-4 py-6 pb-24 md:px-8 md:pb-6 print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}

async function WorkshopName() {
  const workshop = await getCurrentWorkshop();
  return (
    <span className="truncate text-sm text-slate-600" data-testid="workshop-name">
      {workshop.name}
    </span>
  );
}
