// Mark: a file with a snipped corner (the snippet) holding a terminal prompt (the code).
export function LogoMark({ size = 26 }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <path fill="currentColor" d="M5 2h12l9 9v12a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" />
      <path className="logo-cut" d="M17 2v6a3 3 0 0 0 3 3h6" fill="none" stroke="var(--bg)" strokeWidth="2" strokeLinejoin="round" />
      <path d="m8 13.5 4.5 3.5L8 20.5" fill="none" stroke="var(--bg)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path className="logo-cursor" d="M15 21h5.5" fill="none" stroke="var(--bg)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ size = 26, className = '' }) {
  return (
    <span className={`logo ${className}`}>
      <LogoMark size={size} />
      <span className="logo-word">snippetvault</span>
    </span>
  );
}
