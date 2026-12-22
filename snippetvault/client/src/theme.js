import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';

export function useTheme() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'dark');

  // `origin` is the toggle button: the new theme spreads outward from its centre.
  const toggle = useCallback((origin) => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    const apply = () => {
      document.documentElement.dataset.theme = next;
      localStorage.setItem('sv_theme', next);
      flushSync(() => setTheme(next));
    };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || still || !origin) return apply();

    const r = origin.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(apply);
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 750, easing: 'cubic-bezier(.5,0,.15,1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  }, []);
  return [theme, toggle];
}
