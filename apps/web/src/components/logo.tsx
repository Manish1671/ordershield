/** A parcel inside a shield. */
export function LogoMark({
  className = "size-7",
  inverse = false,
}: {
  className?: string;
  inverse?: boolean;
}) {
  const shield = inverse ? "#ffffff" : "var(--brand)";
  const parcel = inverse ? "#2338a8" : "#ffffff";
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 1.5 28.5 6v9.6c0 7.2-5 12.5-12.5 15-7.5-2.5-12.5-7.8-12.5-15V6Z" fill={shield} />
      <path d="M10 11.5h12v9H10z" fill={parcel} />
      <path d="M14.3 11.5h3.4v4.2L16 14.6l-1.7 1.1z" fill={shield} />
    </svg>
  );
}

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark inverse={inverse} />
      <span className="display text-xl leading-none">OrderShield</span>
    </span>
  );
}
