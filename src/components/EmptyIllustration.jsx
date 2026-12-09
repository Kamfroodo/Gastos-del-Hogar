/**
 * Ilustraciones simples para estados vacíos (SVG inline: sin descargas, funcionan sin conexión).
 * Decorativas: el mensaje escrito siempre las acompaña.
 */
export default function EmptyIllustration({ kind = 'expenses' }) {
  return (
    <svg
      className="empty-illustration"
      width="96"
      height="80"
      viewBox="0 0 96 80"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="48" cy="72" rx="30" ry="4" className="ill-shadow" />
      {kind === 'expenses' && (
        <>
          <path
            d="M28 10h40a3 3 0 0 1 3 3v52l-6-4-5 4-5-4-5 4-5-4-5 4-5-4-6 4V13a3 3 0 0 1 3-3Z"
            className="ill-paper"
          />
          <path d="M36 24h24M36 34h24M36 44h12" className="ill-line" />
          <circle cx="66" cy="50" r="10" className="ill-accent" />
          <path d="M66 45v10M62 48.5c0-1.5 1.8-2.5 4-2.5s4 1 4 2.5-1.8 2-4 2.5-4 1-4 2.5 1.8 2.5 4 2.5 4-1 4-2.5" className="ill-line-inv" />
        </>
      )}
      {kind === 'search' && (
        <>
          <rect x="22" y="14" width="46" height="8" rx="4" className="ill-paper" />
          <rect x="22" y="28" width="38" height="8" rx="4" className="ill-paper" />
          <circle cx="56" cy="44" r="14" className="ill-paper" />
          <circle cx="56" cy="44" r="14" className="ill-ring" />
          <path d="M66 54l10 10" className="ill-handle" />
          <path d="M51 44h10" className="ill-line" />
        </>
      )}
      {kind === 'chart' && (
        <>
          <rect x="20" y="42" width="14" height="24" rx="3" className="ill-paper" />
          <rect x="40" y="28" width="14" height="38" rx="3" className="ill-accent" />
          <rect x="60" y="48" width="14" height="18" rx="3" className="ill-paper" />
          <path d="M16 66h64" className="ill-line" />
        </>
      )}
    </svg>
  );
}
