import type { Metadata } from "next"

// Los paneles admin quedan siempre en claro (plan-refactor-visual.md §3.4).
// noindex también en /login: Next fusiona la metadata en forma superficial, y la página de acceso
// solo define `title`, así que hereda `robots` del layout.
export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function PanelInterparqueLayout({ children }: { children: React.ReactNode }) {
  return <div className="theme-light min-h-dvh bg-background text-foreground">{children}</div>
}
