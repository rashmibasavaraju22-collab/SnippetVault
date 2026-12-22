import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// Panels catch the light where the pointer is, measured from each panel's own corner
// (fixed backgrounds break inside transformed ancestors such as the animated dialog).
const GLOW = '.list, .detail, .dialog, .empty, .auth, .row-item';
let raf = 0, px = 0, py = 0;
function paintGlow() {
  raf = 0;
  document.querySelectorAll(GLOW).forEach((el) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--x', px - r.left + 'px');
    el.style.setProperty('--y', py - r.top + 'px');
  });
}
addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(paintGlow); });
addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paintGlow); }, true);

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
