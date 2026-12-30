export function Flecha({ left = false }: { left?: boolean }) {
  return (
    <svg className="cdp-flecha" viewBox="0 0 32 24" aria-hidden="true">
      <path d={left ? "M31 12H3M13 2 3 12l10 10" : "M1 12h28M19 2l10 10-10 10"} />
    </svg>
  )
}
