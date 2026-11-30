// Tablero Supply Chain Don Maíz · pestañas y filtros de inventario (sacado de index.html el 30-nov-2026 para liberar espacio).
// Pestañas principales con subpestañas (30-nov-2026): Planeación = Inventario + Agotados; Logística = Gasto logístico + Almacén (materia prima y CAVAS).
const SUBS = ['general', 'resumen'], MAINS = ['supply', 'inventarios', 'agotados', 'mps', 'otif', 'ns', 'ritmo', 'gasto', 'almmp', 'almcav'];
const GRUPOS = { planeacion: ['inventarios', 'agotados'], produccion: ['mps', 'otif'], ns: ['ns', 'ritmo'], logistica: ['gasto', 'almmp', 'almcav'] };
const grupoDe = (sub) => Object.keys(GRUPOS).find((g) => GRUPOS[g].includes(sub));
window.DMlast = window.DMlast || {};
const h0 = location.hash.slice(1);
window.DMmain = SUBS.includes(h0) ? 'inventarios' : h0 === 'almacen' ? 'almmp' : GRUPOS[h0] ? GRUPOS[h0][0] : MAINS.includes(h0) ? h0 : 'supply';
window.DMtab = SUBS.includes(h0) ? h0 : 'general';
const applyTab = () => {
const inv = window.DMmain === 'inventarios';
document.querySelectorAll('.dm-main-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.main === window.DMmain || (GRUPOS[b.dataset.main] || []).includes(window.DMmain))));
document.querySelectorAll('.pr-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.sub === window.DMmain)));
// Barra de subpestañas justo debajo de la pestaña principal activa (30-nov-2026)
// Menú desplegable de subpestañas (30-nov-2026): se abre al hacer clic en la pestaña principal; la pestaña activa muestra la vista elegida.
document.querySelectorAll('.dm-cur').forEach((s) => { s.hidden = s.dataset.for !== window.DMmain; });
document.querySelectorAll('.dm-subbar .dm-sub').forEach((n) => { const open = n.dataset.grupo === window.DMopen; n.hidden = !open;
const mb = document.querySelector(`.dm-main-tab[data-main="${n.dataset.grupo}"]`); if (mb) mb.setAttribute('aria-expanded', String(open)); if (!open || !mb) return;
const bar = n.parentElement, x = mb.getBoundingClientRect().left - bar.getBoundingClientRect().left; n.style.left = Math.max(0, Math.min(x, bar.clientWidth - n.offsetWidth)) + 'px'; });
document.querySelectorAll('.dm-main').forEach((p) => { p.hidden = p.id !== window.DMmain; });
document.querySelectorAll('.dm-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === window.DMtab)));
document.querySelectorAll('.dm-page').forEach((p) => { p.hidden = !inv || p.id !== window.DMtab; });
document.querySelectorAll('.dm-band .dm-filters, .dm-band .dm-take, .dm-band .iv-subnav').forEach((el) => { el.hidden = !inv; });
};
document.querySelectorAll('.dm-main-tab').forEach((b) => b.addEventListener('click', (e) => {
if (GRUPOS[b.dataset.main]) { e.stopPropagation(); window.DMopen = window.DMopen === b.dataset.main ? null : b.dataset.main; applyTab(); return; }
window.DMopen = null; window.DMmain = b.dataset.main; applyTab(); dash.setLink(window.DMmain === 'inventarios' ? window.DMtab : window.DMmain);
}));
document.querySelectorAll('.dm-tab').forEach((b) => b.addEventListener('click', () => { window.DMtab = b.dataset.tab; applyTab(); dash.setLink(b.dataset.tab); }));
document.addEventListener('click', (e) => { if (window.DMopen && !e.target.closest('.dm-subbar')) { window.DMopen = null; applyTab(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && window.DMopen) { window.DMopen = null; applyTab(); } });
document.querySelectorAll('.pr-tab').forEach((b) => b.addEventListener('click', () => { window.DMopen = null; window.DMmain = b.dataset.sub; const g = grupoDe(b.dataset.sub); if (g) window.DMlast[g] = b.dataset.sub; applyTab(); dash.setLink(b.dataset.sub); }));
document.querySelectorAll('.dm-catsel').forEach((s) => s.addEventListener('change', () => dash.setParams({ cat: s.value })));
dash.onData(() => {
applyTab();
const cat = dash.params().cat || 'Nacional';
document.querySelectorAll('.dm-catsel').forEach((s) => { s.value = cat; });
if (window.DMmain === 'inventarios' && window.DMtab === 'general') {
const t = DM.rowsCorte();
document.querySelectorAll('[data-empty]').forEach((p) => { p.hidden = !t || DM.top10(t, p.dataset.empty).length > 0; });
}
});

dash.draw('corte', (s) => {
const c = DM.cortes().slice().reverse();
s.replaceChildren(...c.map((v) => new Option(DM.fDate(v), v)));
s.value = DM.sel().corte || '';
s.onchange = () => dash.setParams({ corte: s.value || null });
});


dash.draw('t-corte', (el) => { const s = DM.sel(); el.textContent = s.corte ? DM.fDate(s.corte) : '—'; });
const kNow = () => { const t = DM.rowsCorte(); return t ? DM.kpis(t) : null; };
dash.draw('t-dias', (el) => { const k = kNow(); el.textContent = k && k.dias != null ? DM.fd(k.dias) : '—'; });
dash.draw('t-crit', (el) => { const k = kNow(); el.textContent = k ? DM.f0.format(k.crit) : '—'; });
dash.draw('t-crita', (el) => { const k = kNow(); el.textContent = k ? DM.f0.format(k.crita) : '—'; });

const closeAll = () => { document.querySelectorAll('.dm-ms-pop').forEach((p) => { p.hidden = true; }); document.querySelectorAll('.dm-ms-btn').forEach((b) => b.setAttribute('aria-expanded', 'false')); };
document.querySelectorAll('#encabezado .dm-ms').forEach((box) => {
const btn = box.querySelector('.dm-ms-btn'), pop = box.querySelector('.dm-ms-pop'), all = box.querySelector('.dm-ms-all');
if (!btn || !pop) return;
btn.addEventListener('click', (e) => { e.stopPropagation(); const open = pop.hidden; closeAll(); pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); });
pop.addEventListener('click', (e) => e.stopPropagation());
if (all) all.addEventListener('click', () => dash.setParams({ [box.dataset.ms]: [] }));
});
document.addEventListener('click', closeAll);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

const msOptions = {
ciudades: (rows) => [...new Set(rows.map((r) => r.ciudad))].sort(DM.byOrder).map((c) => [c, DM.NAME[c] || c]),
bods: (rows) => [...new Set(rows.map((r) => r.bod))].sort().map((b) => [b, b + ' · ' + (DM.NAME[(rows.find((r) => r.bod === b) || {}).ciudad] || '')]),
segs: (rows) => [...new Set(rows.map((r) => r.seg))].sort().map((g) => [g, g.charAt(0) + g.slice(1).toLowerCase()]),
};
const msAll = { ciudades: 'Todas', bods: 'Todas', segs: 'Todos' };
Object.keys(msOptions).forEach((key) => {
dash.draw('ms-' + key, (window.DMms = window.DMms || {})['ms-' + key] = (el) => {
const d = dash.data('puntos');
el.replaceChildren();
if (d.status !== 'ok') return;
const picked = DM.sel()[key];
msOptions[key](d.data).forEach(([v, label]) => {
const lab = document.createElement('label'); lab.className = 'dm-ms-opt';
const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = v; cb.checked = picked.includes(v);
cb.addEventListener('change', () => {
const cur = new Set(DM.sel()[key]); if (cb.checked) cur.add(v); else cur.delete(v);
dash.setParams({ [key]: [...cur] });
});
const t = document.createElement('span'); t.textContent = label;
lab.append(cb, t); el.append(lab);
});
});
dash.draw('msl-' + key, (el) => {
const picked = DM.sel()[key];
if (!picked.length) { el.textContent = msAll[key]; return; }
const d = dash.data('puntos');
const names = d.status === 'ok' ? new Map(msOptions[key](d.data)) : new Map();
el.textContent = picked.length <= 2 ? picked.map((v) => names.get(v) || v).join(', ') : picked.length + ' seleccionados';
});
});
