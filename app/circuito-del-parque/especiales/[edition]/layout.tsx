export default function EdicionEspecialLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Cabecera, pie, colores y modo claro/oscuro: el contenedor del Circuito (circuito-shell.tsx).
  return <main className="min-h-dvh bg-mm-bg text-mm-text">{children}</main>
}
