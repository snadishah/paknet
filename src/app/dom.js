// Small helpers for making page elements.
export const $ = q => document.querySelector(q);
export function h(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) if (v != null && v !== false) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return e; }
const I = { pause: '<path d="M8 5.5v13M16 5.5v13" stroke-width="3.4"/>', play: '<path d="M7 4.5v15l12-7.5z"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', down: '<path d="M5 9l7 7 7-7"/>', back: '<path d="M15 5l-7 7 7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', save: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>', again: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4.5V9h4.5"/>', step: '<path d="M6 5v14l9-7zM18 5v14"/>' };
export const icon = n => h('svg-', { html: `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>` }).firstChild;
export const ms = t => (t < 1 ? t.toFixed(2) : t < 100 ? t.toFixed(1) : Math.round(t).toLocaleString('en')) + ' ms';
export const size = n => (n < 1000 ? n + ' bytes' : n < 1e6 ? (n / 1000).toFixed(n < 1e4 ? 1 : 0) + ' KB' : (n / 1e6).toFixed(1) + ' MB');
// the key of "new" things a person has done is kept in this browser only
export const memory = { get(k) { try { return JSON.parse(localStorage.getItem('paknet2.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('paknet2.' + k, JSON.stringify(v)); } catch { /* private window: nothing to remember */ } } };
