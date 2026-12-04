import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Gestión Taller", template: "%s · Gestión Taller" },
  description: "Gestión de clientes, vehículos y órdenes de reparación para talleres mecánicos",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body className="min-h-dvh bg-slate-50 text-slate-900 antialiased print:bg-white">
        {children}
      </body>
    </html>
  );
}
