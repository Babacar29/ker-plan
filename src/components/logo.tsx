/** Le toit, les murs, et la porte couleur bougainvillier. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
      <path d="M12 34L36 12L60 34" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="34" width="36" height="26" rx="3" stroke="currentColor" strokeWidth="5.5" />
      <rect x="30" y="44" width="12" height="16" fill="#d84f86" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5 text-primary">
      <LogoMark className="size-10" />
      <span className="text-[1.6rem] font-bold tracking-[-0.035em]">Kër Plan</span>
    </div>
  );
}
