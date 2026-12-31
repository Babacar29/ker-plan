/** Une pièce vue du dessus, et sa porte ouverte comme sur un plan : le battant et son quart de cercle. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path d="M26 60V30A26 30 0 0 1 52 60Z" fill="var(--soleil)" />
      <path d="M56 60V8H8V56H26V27" stroke="currentColor" strokeWidth="8" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark className="size-10" />
      <span className="text-[1.7rem] leading-none font-bold tracking-[-0.02em]">Kër Plan</span>
    </div>
  );
}
