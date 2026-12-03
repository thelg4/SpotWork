export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const db = (method, ...args) => window.bullpen.db(method, ...args);
export const mediaUrl = file => 'media://video/' + encodeURIComponent(file);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmtDate = (d, year = true) => d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric', ...(year && {year:'numeric'})}) : '';
export const handLabel = t => t === 'L' ? 'LHP' : 'RHP';
export const basename = p => p.split(/[\\/]/).pop();

// Pitch overlay ('all' | 'timeline' | 'single') and color ('type' | 'command'): kept across sessions and
// launches; the Session menu's items follow them. Show All Pitches turned off becomes Single.
const OVERLAY = 'bullpen.overlay', SHOW_ALL = 'bullpen.showAll', COLOR_BY = 'bullpen.colorBy';
export function overlayPref(v){
  try{
    if(v !== undefined) localStorage.setItem(OVERLAY, v);
    const m = localStorage.getItem(OVERLAY);
    if(['all', 'timeline', 'single'].includes(m)) return m;
    return localStorage.getItem(SHOW_ALL) === '0' ? 'single' : 'all';
  }catch{ return v ?? 'all'; }
}
export function colorByPref(v){
  try{
    if(v !== undefined) localStorage.setItem(COLOR_BY, v);
    return localStorage.getItem(COLOR_BY) === 'command' ? 'command' : 'type';
  }catch{ return v ?? 'type'; }
}
// Set the menu's radio and checkbox to the kept choices (also undoes a native flip the page didn't act on).
export function syncOverlayMenu(){
  window.bullpen.menuState('overlay-' + overlayPref(), true); // a radio: Electron unchecks the rest of its group
  window.bullpen.menuState('color-command', colorByPref() === 'command');
}

// Show Ball Paths: kept the same way, default on.
const SHOW_PATHS = 'bullpen.showPaths';
export function showPathsPref(v){
  try{
    if(v !== undefined) localStorage.setItem(SHOW_PATHS, v ? '1' : '0');
    return localStorage.getItem(SHOW_PATHS) !== '0';
  }catch{ return v ?? true; }
}

// Show Mitt Paths: kept the same way, default on.
const SHOW_MITT = 'bullpen.showMitt';
export function showMittPref(v){
  try{
    if(v !== undefined) localStorage.setItem(SHOW_MITT, v ? '1' : '0');
    return localStorage.getItem(SHOW_MITT) !== '0';
  }catch{ return v ?? true; }
}

// Auto (the model finds the glove): kept the same way, default off until the user picks it.
const AUTO = 'bullpen.auto';
export function autoPref(v){
  try{
    if(v !== undefined) localStorage.setItem(AUTO, v ? '1' : '0');
    return localStorage.getItem(AUTO) === '1';
  }catch{ return v ?? false; }
}

let toastT;
export function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2400);
}
