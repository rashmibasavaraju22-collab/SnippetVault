import { useId } from 'react';

// One shape that morphs: a disc with a mask circle sliding across it (sun to crescent moon),
// while the rays turn and shrink away.
export default function ThemeToggle({ theme, onToggle }) {
  const id = useId();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button className="ghost icon" onClick={(e) => onToggle(e.currentTarget)}
      aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      <svg className="theme-icon" data-theme-icon={theme} viewBox="0 0 24 24" width="18" height="18"
        fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <mask id={id}>
          <rect x="0" y="0" width="24" height="24" fill="#fff" stroke="none" />
          <circle className="bite" cx="30" cy="0" r="8" fill="#000" stroke="none" />
        </mask>
        <circle className="body" cx="12" cy="12" r="5" mask={`url(#${id})`} />
        <g className="rays" fill="none">
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </g>
      </svg>
    </button>
  );
}
