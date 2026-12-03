import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-8">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Gestión Taller
        </p>
        <h1 className="text-2xl font-bold">Iniciar sesión</h1>
        <p className="text-sm text-slate-600">
          Entra con el email y la contraseña que te ha dado el administrador.
        </p>
      </div>
      <LoginForm />
    </main>
  );
}
