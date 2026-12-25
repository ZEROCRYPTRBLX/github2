export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="32" cy="32" r="30" fill="#0d1117" stroke="#30363d" strokeWidth="2.5" />
      <rect x="14" y="18" width="36" height="28" rx="5" fill="#161b22" stroke="#e6edf3" strokeWidth="2.8" />
      <path d="M22 27L28 32L22 37" stroke="#e6edf3" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="31" y1="37" x2="39" y2="37" stroke="#58a6ff" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="42" cy="25.5" r="2.6" fill="#3fb950" />
    </svg>
  );
}
