// Tablero Supply Chain Don Maíz · subpestaña Ritmo de venta (Nivel de servicio). Forecast del mes vs cantidad facturada (dataset ritmo).
// 27-nov-2026: filtros con buscador (canal, cliente, bodega, SKU), tablas por canal (con "Cómo vamos" = % de la cuota del canal acumulada hasta ayer),
// por cliente (+ referencia y bodega) y por SKU (+ cliente y bodega).
window.RT = (() => {
// 16-dic-2026 (pedido del usuario): el canal OTROS se une con ALTERNATIVOS en toda la subpestaña (canal y cliente).
let allK = null, allV = null;
const all = () => { const d = dash.data('ritmo'); if (!(d.status === 'ok' && Array.isArray(d.data))) return null; if (allK !== d.data) { allK = d.data;
allV = d.data.map((r) => (r.canal === 'OTROS' ? { ...r, canal: 'ALTERNATIVOS', cli: r.cli === 'OTROS' ? 'ALTERNATIVOS' : r.cli } : r)); } return allV; };
const V = () => { const a = all(); return a ? a.filter((r) => r.tipo !== 'c') : null; };
const meses = () => [...new Set((V() || []).map((r) => r.mes))].sort();
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const lab = { canal: (r) => NS.nom(r.canal), cli: (r) => NS.nom(r.cli), bod: (r) => r.bod, ref: (r) => r.ref + ' · ' + r.desc };
const KS = ['canal', 'cli', 'bod', 'ref'];
const pasa = (r, p, sin) => KS.every((k) => { if (k === sin) return true; const q = norm(p['rt_' + k]); if (!q) return true; const t = norm(lab[k](r)); return t === q || t.includes(q); });
const sel = (sin) => { const R = V(); if (!R) return null; const ms = meses(), p = dash.params(), cr = ms.filter((m) => R.some((r) => r.mes === m && r.real > 0));
const mes = ms.includes(p.rt_mes) ? p.rt_mes : cr[cr.length - 1] || ms[0];
return { mes, p, R: R.filter((r) => r.mes === mes && pasa(r, p, sin)) }; };
// Real = solo lo facturado en las líneas del forecast del mes (fl = 1), como el comparativo del gerente; lo demás es 'fuera del forecast'.
const sum = (v) => ({ fc: d3.sum(v, (r) => r.fc), real: d3.sum(v, (r) => (r.fl === 0 ? 0 : r.real)), kg: d3.sum(v, (r) => (r.fl === 0 ? 0 : r.kg || 0)), fuera: d3.sum(v, (r) => (r.fl === 0 ? r.real : 0)),
vf: d3.sum(v, (r) => (r.fl === 0 ? 0 : r.vf || 0)), vfFuera: d3.sum(v, (r) => (r.fl === 0 ? r.vf || 0 : 0)), kgFuera: d3.sum(v, (r) => (r.fl === 0 ? r.kg || 0 : 0)),
// MAPE ponderado (WMAPE, aprobado 30-nov): Σ |real − forecast| de cada línea del forecast (cliente + bodega + referencia) ÷ Σ forecast.
ae: d3.sum(v, (r) => (r.fl === 0 ? 0 : Math.abs((r.real || 0) - (r.fc || 0)))) });
const mape = (o) => (o.fc > 0 ? o.ae / o.fc : null);
const mp = (v) => (v == null ? '—' : DM.f1.format(v * 100) + ' %');
const mill = (v) => '$' + DM.f1.format(v / 1e6) + ' mill.';
const pct = (o) => (o.fc > 0 ? o.real / o.fc : null);
const u = (v) => DM.f0.format(Math.round(v)), sg = (v) => (Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : '') + u(Math.abs(v));
const pt = (v) => (v == null ? 'Sin forecast' : DM.f1.format(v * 100) + ' %');
const col = (v) => (v == null ? 'var(--color-fg-muted)' : v >= 0.95 ? 'var(--dm-ok)' : v >= 0.85 ? 'var(--dm-sob)' : 'var(--dm-crit)');
const mesL = (k) => NS.MES[+k.slice(4) - 1] + ' ' + k.slice(0, 4);
// "Cómo vamos": % de la cuota del mes acumulada hasta ayer (hora Colombia). Mes ya cerrado = 100 %; mes futuro = 0 %; sin cuota = null.
const ayer = () => { const d = new Date(Date.now() - 5 * 3600e3 - 864e5); return d.toISOString().slice(0, 10); };
const como = (mes, canales) => { const a = all(); if (!a) return null; const c = a.filter((r) => r.tipo === 'c' && r.mes === mes && (!canales || canales.includes(r.canal)));
const t = d3.sum(c, (r) => r.cv); if (!(t > 0)) return null; const y = ayer(), ym = y.slice(0, 7).replace('-', '');
if (mes < ym) return 1; if (mes > ym) return 0; return d3.sum(c.filter((r) => r.fecha <= y), (r) => r.cv) / t; };
const grp = (R, key) => d3.rollups(R, sum, (r) => r[key]).map(([k, o]) => ({ k, ...o })).sort((a, b) => b.fc - a.fc || b.real - a.real);
const bars = (el, items, label) => {
el.replaceChildren(); if (!items.length) return;
// Barras agrupadas: forecast (naranja) y real (azul), puntas redondeadas, 2 px entre barras, valor encima de cada barra y el % de cumplimiento en una etiqueta de color.
const W = el.clientWidth, H = 360, ml = 56, mt = 46, svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', label);
const tres = items.some((d) => d.deb != null), x0 = d3.scaleBand(items.map((d) => d.k), [ml, W - 8]).paddingInner(tres ? 0.18 : 0.3).paddingOuter(tres ? 0.05 : 0.12), x1 = d3.scaleBand(tres ? ['fc', 'deb', 'real'] : ['fc', 'real'], [0, x0.bandwidth()]).paddingInner(tres ? 0.05 : 0.04);
const rot = Math.max(...items.map((d) => DM.textW(svg, NS.nom(d.k), 'dm-axis-t'))) + 6 > x0.step(), MB = rot ? 80 : 42;
const y = d3.scaleLinear([0, (d3.max(items, (d) => Math.max(d.fc, d.real)) || 1) * 1.08], [H - MB, mt]).nice();
svg.append('g').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - ml - 8)).tickFormat((v) => DM.fc.format(v))).call(DM.cleanAxis).call((g) => g.select('.domain').remove())
.call((g) => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-grid)').style('stroke-dasharray', '3 4'))
.selectAll('text').style('font-weight', 700).style('fill', 'var(--color-fg)');
const g = svg.append('g').attr('transform', `translate(0,${H - MB})`).call(d3.axisBottom(x0).tickSize(0).tickPadding(10).tickFormat((k) => NS.nom(k))).call(DM.cleanAxis);
g.select('.domain').style('stroke', 'var(--color-fg-muted)');
g.selectAll('text').style('font-weight', 800).style('font-size', '13px').style('fill', 'var(--color-fg)');
if (rot) g.selectAll('text').attr('text-anchor', 'end').attr('dx', '-0.4em').attr('dy', '0.5em').attr('transform', 'rotate(-30)');
const top = (x, w, y0, y1) => { const h = y1 - y0, r = Math.min(4, w / 2, h); return `M${x},${y1}V${y0 + r}Q${x},${y0} ${x + r},${y0}H${x + w - r}Q${x + w},${y0} ${x + w},${y0 + r}V${y1}Z`; };
const kfmt = (v) => (v >= 1e4 ? DM.f0.format(Math.round(v / 1e3)) + ' k' : DM.f0.format(Math.round(v)));
// 16-dic-2026 (pedido del usuario, opción C): con "Deberíamos ir a hoy" van tres barras por canal (forecast, deberíamos ir en azul claro y real), cada una con su valor encima.
const lab = (gg, x, yy, t, c, fs) => gg.append('text').attr('text-anchor', 'middle').attr('x', x).attr('y', yy).style('font-size', (fs || 11.5) + 'px').style('font-weight', 700).style('fill', c || 'var(--color-fg-muted)').text(t);
const SER = [['fc', 'var(--dm-orange-2)', 'var(--color-fg-muted)'], ['deb', '#B8BBDF', '#4A4FA8'], ['real', 'var(--dm-green)', 'var(--dm-green)']].filter(([s]) => tres || s !== 'deb');
items.forEach((d) => { const gg = svg.append('g').attr('transform', `translate(${x0(d.k)},0)`), p = pct(d), bw = x1.bandwidth(), fs = bw < 30 ? 10 : 11.5, lmin = tres ? 18 : 26; let ytop = y(0);
SER.forEach(([s, c, tc]) => { if (!(d[s] > 0)) return; gg.append('path').attr('d', top(x1(s), bw, y(d[s]), y(0))).style('fill', c); ytop = Math.min(ytop, y(d[s]));
if (bw >= lmin) lab(gg, x1(s) + bw / 2, y(d[s]) - 6, kfmt(d[s]), tc, fs); });
const yt = ytop - (bw >= lmin ? 24 : 8), txt = p == null ? 'Sin forecast' : DM.f0.format(p * 100) + ' %';
const pw = DM.textW(svg, txt, 'dm-axis-t') * 1.35 + 18, cx = x0.bandwidth() / 2;
gg.append('rect').attr('x', cx - pw / 2).attr('y', yt - 24).attr('width', pw).attr('height', 24).attr('rx', 12).style('fill', col(p));
gg.append('text').attr('text-anchor', 'middle').attr('x', cx).attr('y', yt - 7).style('font-size', '15px').style('font-weight', 800).style('fill', '#fff').text(txt); });
const tip = DM.tipFor(el);
svg.append('g').selectAll('rect').data(items).join('rect').attr('x', (d) => x0(d.k)).attr('width', x0.bandwidth()).attr('y', 0).attr('height', H - MB).attr('fill', 'transparent')
.on('mousemove', (e, d) => DM.showTip(tip, el, x0(d.k) + x0.bandwidth() / 2, 30, [NS.nom(d.k), 'Forecast: ' + u(d.fc), ...(d.deb != null ? ['Deberíamos ir a hoy: ' + u(d.deb)] : []), 'Real: ' + u(d.real), 'Cumplimiento: ' + pt(pct(d)), ...(d.deb > 0 ? ['Real vs. deberíamos ir: ' + pt(d.real / d.deb)] : []), 'Desviación: ' + sg(d.real - d.fc)]))
.on('mouseleave', () => { tip.hidden = true; });
};
// Celdas de una fila: pre() pone las primeras columnas; luego forecast, real, kilos, % y (opcional) desviación.
const celdas = (tr, o, pre, desv) => { const c = (t, k, st) => { const td = document.createElement('td'); if (k) td.className = k; td.textContent = t; if (st) td.style.color = st; tr.append(td); return td; };
pre(c); const p = pct(o), fa = Math.round(o.fc - o.real); c(u(o.fc), 'lc-n'); c(u(o.real), 'lc-n'); c(u(o.kg + (o.kgFuera || 0)), 'lc-n'); c(pt(p), 'lc-n', col(p));
c(o.fc > 0 ? (fa > 0 ? u(fa) : 'Cumplido') : '—', 'lc-n', o.fc > 0 ? (fa > 0 ? 'var(--dm-crit)' : 'var(--dm-ok)') : null); c(o.fuera ? u(o.fuera) : '—', 'lc-n');
if (desv) { const dv = Math.round(o.real - o.fc); c(sg(dv), 'lc-n', dv < 0 ? 'var(--dm-crit)' : dv > 0 ? 'var(--dm-ok)' : null); } return c; };
const btn = (set, key, txt, redraw) => { const open = set.has(key), b = document.createElement('button'); b.type = 'button'; b.className = 'iv-exp'; b.textContent = open ? '−' : '+';
b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', (open ? 'Ocultar ' : 'Ver ') + txt); b.onclick = () => { if (open) set.delete(key); else set.add(key); redraw(); }; return b; };
return { all, V, meses, sel, sum, pct, mape, mp, u, sg, pt, col, mesL, como, grp, bars, celdas, btn, lab, KS, norm, mill };
})();
if (!window.RTopen || !window.RTopen.cli || !window.RTopen.ref || !window.RTopen.cliRef || !window.RTopen.refCan) window.RTopen = { cli: new Set(), ref: new Set(), cliRef: new Set(), refCan: new Set() };
// Detalle en dos niveles: agrupa filas por clave, solo grupos con forecast, de mayor a menor forecast.
const rtGrp = (v, f) => d3.rollups(v, (w) => w, f).map(([k, w]) => ({ k, v: w, ...RT.sum(w) })).filter((o) => o.fc > 0).sort((a, b) => b.fc - a.fc || b.real - a.real);
const rtTr = (cls) => { const t = document.createElement('tr'); t.className = cls; return t; };
// Filtros con buscador: <input type="search" list=…> en la página; aquí se dibujan las opciones (datalist) y se escucha el cambio.
dash.draw('rt-sel-mes', (el) => { const s = RT.sel(); if (!s) { el.replaceChildren(); return; } el.replaceChildren(...RT.meses().map((k) => new Option(RT.mesL(k), k))); el.value = s.mes; el.onchange = () => dash.setParams({ rt_mes: el.value }); });
RT.KS.forEach((k) => dash.draw('rt-l-' + k, (dl) => { const s = RT.sel(k); if (!s) { dl.replaceChildren(); return; }
const ops = [...new Set(s.R.map(RT.lab[k]))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })); dl.replaceChildren(...ops.map((t) => new Option(t)));
document.querySelectorAll(`input.rt-q[data-k="${k}"]`).forEach((i) => { if (document.activeElement !== i) i.value = s.p['rt_' + k] || ''; }); }));
document.querySelectorAll('input.rt-q').forEach((i) => { const set = () => dash.setParams({ ['rt_' + i.dataset.k]: i.value.trim() || null }); i.addEventListener('change', set); i.addEventListener('search', set); });
// 16-dic-2026 (pedido del usuario): tarjeta "Deberíamos ir a hoy" = Σ forecast × % de la cuota del canal acumulada hasta ayer (igual que la columna Deberíamos ir de las tablas), en % del forecast y en paquetes.
const rtDeb = (s, t, tile) => { const q = rtQ(s.R, s.mes), y = new Date(Date.now() - 5 * 3600e3 - 864e5).toISOString().slice(0, 10), ym = y.slice(0, 7).replace('-', '');
const d = q == null ? 'Sin cuota cargada para este mes' : RT.u(q) + ' paquetes · ' + (s.mes < ym ? 'mes cerrado' : s.mes > ym ? 'el mes aún no empieza' : 'cuota al ' + DM.fDate(y));
return tile('Deberíamos ir a hoy', q == null || !(t.fc > 0) ? '—' : RT.pt(q / t.fc), d); };
dash.draw('rt-kpis', (el) => {
const s = RT.sel(); if (!s) { DM.fail(el, dash.data('ritmo').status); return; }
const t = RT.sum(s.R), p = RT.pct(t), e = NS.est(), g = e && e.guardado && e.guardado.slice(0, 7).replace('-', '') === s.mes ? e.guardado : null;
const tile = (l, v, d, c) => { const w = document.createElement('div'); w.className = 'dm-tile'; [[l, 'dm-tile-l'], [v, 'dm-tile-v'], [d, 'dm-tile-d']].forEach(([x, k]) => { const sp = document.createElement('span'); sp.className = k; sp.textContent = x; if (c && k === 'dm-tile-v') sp.style.color = c; w.append(sp); }); return w; };
el.replaceChildren(tile('Total forecast del mes', RT.u(t.fc), 'Paquetes · ' + RT.mesL(s.mes)), tile('Cantidad facturada', RT.u(t.real), (g ? 'Paquetes al ' + DM.fDate(g) + ' · ' : 'Paquetes · ') + 'fuera del forecast: ' + RT.u(t.fuera)),
tile('Cumplimiento del mes', RT.pt(p), 'Desviación: ' + RT.sg(t.real - t.fc) + ' paquetes', RT.col(p)), rtDeb(s, t, tile),
tile('Total kilos facturados', RT.u(t.kg + t.kgFuera) + ' kg', 'Incluye ' + RT.u(t.kgFuera) + ' kg fuera del forecast'),
tile('Total facturado', RT.mill(t.vf + t.vfFuera), 'Incluye ' + RT.mill(t.vfFuera) + ' fuera del forecast'));
});
dash.draw('rt-canal', (el) => { const s = RT.sel(); if (!s) { DM.fail(el, dash.data('ritmo').status); return; }
const lg = el.closest('section') && el.closest('section').querySelector('.dm-legend'); if (lg && !lg.dataset.tres) { lg.dataset.tres = '1';
const it = (st, t) => { const sp = document.createElement('span'), sw = document.createElement('span'); sw.className = 'dm-sw'; sw.style.cssText = st; sp.append(sw, t); return sp; };
lg.replaceChildren(it('background:var(--dm-orange-2)', 'Forecast'), it('background:#B8BBDF', 'Deberíamos ir a hoy'), it('background:var(--dm-green)', 'Real facturado')); }
RT.bars(el, RT.grp(s.R, 'canal').filter((o) => o.fc > 0).map((o) => { const q = RT.como(s.mes, [o.k]); return { ...o, deb: q == null ? null : o.fc * q }; }), 'Forecast, deberíamos ir y real por canal'); });
// Tabla 1 · por canal, con "Cómo vamos" en paquetes (9-dic-2026, pedido del usuario): forecast × % de la cuota del canal acumulada hasta ayer.
// rtQ suma por canal: Σ forecast del canal × cómo vamos del canal; canales sin cuota no suman (si ninguno tiene, '—').
const rtQ = (R, mes) => { let t = 0, ok = false; d3.rollups(R, (v) => d3.sum(v, (r) => r.fc), (r) => r.canal).forEach(([k, f]) => { const p = RT.como(mes, [k]); if (p != null) { t += f * p; ok = true; } }); return ok ? t : null; };
// 9-dic-2026 (pedido del usuario): columna "Deberíamos ir" después de Forecast; la última columna (MAPE) = real ÷ deberíamos ir.
const rtVs = (o, q, c) => { const v = q > 0 ? o.real / q : null; c(RT.mp(v), 'lc-n', v == null ? null : RT.col(v)); };
const rtF1 = (tr, o, nom, q) => { const c = (t, k, st) => { const td = document.createElement('td'); if (k) td.className = k; td.textContent = t; if (st) td.style.color = st; tr.append(td); return td; };
const p = RT.pct(o), fa = Math.round(o.fc - o.real); c(nom, 'lc-ref'); c(RT.u(o.fc), 'lc-n'); c(q == null ? '—' : RT.u(q), 'lc-n'); c(RT.u(o.real), 'lc-n'); c(RT.pt(p), 'lc-n', RT.col(p));
c(fa > 0 ? RT.u(fa) : 'Cumplido', 'lc-n', fa > 0 ? 'var(--dm-crit)' : 'var(--dm-ok)'); c(RT.u(o.kg + o.kgFuera), 'lc-n'); rtVs(o, q, c); };
const rtF2 = (tr, o, pre, R, cv) => { const c = (t, k, st) => { const td = document.createElement('td'); if (k) td.className = k; td.textContent = t; if (st) td.style.color = st; tr.append(td); return td; };
pre(c); const p = RT.pct(o), fa = Math.round(o.fc - o.real), q = cv ? rtQ(R || o.v || [], RT.sel().mes) : null; c(RT.u(o.fc), 'lc-n'); if (cv) c(q == null ? '—' : RT.u(q), 'lc-n'); c(RT.u(o.real), 'lc-n'); c(RT.pt(p), 'lc-n', RT.col(p));
c(o.fc > 0 ? (fa > 0 ? RT.u(fa) : 'Cumplido') : '—', 'lc-n', o.fc > 0 ? (fa > 0 ? 'var(--dm-crit)' : 'var(--dm-ok)') : null); if (cv) rtVs(o, q, c); else { c(RT.u(o.kg + o.kgFuera), 'lc-n'); c(RT.mp(RT.mape(o)), 'lc-n'); } };
dash.draw('rt-t1', (tb) => { tb.replaceChildren(); const s = RT.sel(); if (!s) return;
RT.grp(s.R, 'canal').filter((o) => o.fc > 0).forEach((o) => { const tr = document.createElement('tr'); tr.className = 'lc-row'; rtF1(tr, o, NS.nom(o.k), rtQ(s.R.filter((r) => r.canal === o.k), s.mes)); tb.append(tr); }); });
// Total = todo lo facturado de la selección, igual que las tarjetas (incluye los kilos de canales sin forecast, que no se listan).
dash.draw('rt-t1f', (tf) => { tf.replaceChildren(); const s = RT.sel(); if (!s) return; const tr = document.createElement('tr'), t = RT.sum(s.R), cs = [...new Set(s.R.map((r) => r.canal))];
rtF1(tr, t, 'Total', rtQ(s.R, s.mes)); tf.append(tr); });
// Tabla 2 · por cliente (en Moderno, la cadena; en los demás, el canal) con + por referencia y bodega.
const rtOrd = (a, b) => { const pa = RT.pct(a), pb = RT.pct(b); return (pa == null) - (pb == null) || (pa ?? 0) - (pb ?? 0) || b.fc - a.fc; };
const rtFc = (a, b) => b.fc - a.fc || b.real - a.real;
const rtT2 = (tb) => { tb.replaceChildren(); const s = RT.sel(); if (!s) return; const O = window.RTopen.cli;
// Solo clientes (y líneas del detalle) con forecast, de mayor a menor forecast. Columnas: en vez de kilos va "Cómo vamos" en paquetes (9-dic-2026).
d3.rollups(s.R, (v) => v, (r) => RT.lab.cli(r)).map(([k, v]) => ({ k, v, ...RT.sum(v) })).filter((o) => o.fc > 0).sort(rtFc).forEach((o) => {
const tr = document.createElement('tr'); tr.className = 'lc-row'; rtF2(tr, o, (c) => { c('', 'lc-c').append(RT.btn(O, o.k, 'SKU de ' + o.k, () => rtT2(tb))); c(o.k, 'lc-ref'); }, null, 1); tb.append(tr);
// Cliente → SKU (+) → ciudad/bodega.
if (O.has(o.k)) rtGrp(o.v, (r) => r.ref).forEach((y) => { const ch = rtTr('iv-child'), kk = o.k + '|' + y.k, d = y.v[0].desc, O2 = window.RTopen.cliRef;
rtF2(ch, y, (c) => { c('', 'lc-c').append(RT.btn(O2, kk, 'ciudades de ' + y.k, () => rtT2(tb))); c(y.k + ' · ' + d, 'iv-city').title = d; }, null, 1); tb.append(ch);
if (O2.has(kk)) rtGrp(y.v, (r) => r.bod).forEach((z) => { const g = rtTr('iv-child iv-gchild'); rtF2(g, z, (c) => { c(''); c(z.k, 'iv-city'); }, null, 1); tb.append(g); }); }); }); };
dash.draw('rt-t2', rtT2);
// Total = toda la selección, igual que las tarjetas.
dash.draw('rt-t2f', (tf) => { tf.replaceChildren(); const s = RT.sel(); if (!s) return; const tr = document.createElement('tr'); rtF2(tr, RT.sum(s.R), (c) => { c(''); c('Total'); }, s.R, 1); tf.append(tr); });
// Tabla 3 · por SKU con + por cliente y bodega.
// Filtros de la tabla por SKU: buscador (código o nombre) y segmento.
const rtTq = (s) => { const q = RT.norm(s.p.rt_tq), sg = s.p.rt_ts || ''; const num = /^\d+$/.test(q || '');
return s.R.filter((r) => (!sg || r.seg === sg) && (!q || r.ref.toLowerCase().startsWith(q) || (!num && RT.norm(r.desc).includes(q)))); };
document.querySelectorAll('input.rt-qt').forEach((i) => i.addEventListener('input', () => dash.setParams({ rt_tq: i.value.trim() || null })));
document.querySelectorAll('select.rt-ts').forEach((el) => el.addEventListener('change', () => dash.setParams({ rt_ts: el.value || null })));
dash.draw('rt-ts', (el) => { const s = RT.sel(); if (!s) return; const segs = [...new Set(s.R.filter((r) => r.fc > 0).map((r) => r.seg).filter(Boolean))].sort((a, b) => NS.nom(a).localeCompare(NS.nom(b), 'es'));
el.replaceChildren(new Option('Todos los segmentos', ''), ...segs.map((g) => new Option(NS.nom(g), g))); el.value = segs.includes(s.p.rt_ts) ? s.p.rt_ts : ''; });
const rtT3 = (tb) => { tb.replaceChildren(); const s = RT.sel(); if (!s) return; const O = window.RTopen.ref;
document.querySelectorAll('input.rt-qt').forEach((i) => { if (document.activeElement !== i) i.value = s.p.rt_tq || ''; });
// Solo referencias con forecast (y en el detalle, solo líneas con forecast).
d3.rollups(rtTq(s), (v) => v, (r) => r.ref).map(([k, v]) => ({ k, v, desc: v[0].desc, seg: v[0].seg, ...RT.sum(v) })).filter((o) => o.fc > 0).sort((a, b) => b.fc - a.fc || b.real - a.real).forEach((o) => {
const tr = document.createElement('tr'); tr.className = 'lc-row';
rtF2(tr, o, (c) => { c('', 'lc-c').append(RT.btn(O, o.k, 'canales de ' + o.k, () => rtT3(tb))); c(o.k, 'lc-ref'); c(o.desc, 'rt-prod'); }); tb.append(tr);
// SKU → canal (+) → ciudad/bodega.
if (O.has(o.k)) rtGrp(o.v, (r) => r.canal).forEach((y) => { const ch = rtTr('iv-child'), kk = o.k + '|' + y.k, O2 = window.RTopen.refCan;
rtF2(ch, y, (c) => { c('', 'lc-c').append(RT.btn(O2, kk, 'ciudades de ' + NS.nom(y.k), () => rtT3(tb))); c(NS.nom(y.k), 'iv-city').colSpan = 2; }); tb.append(ch);
if (O2.has(kk)) rtGrp(y.v, (r) => r.bod).forEach((z) => { const g = rtTr('iv-child iv-gchild'); rtF2(g, z, (c) => { c(''); c(z.k, 'iv-city').colSpan = 2; }); tb.append(g); }); }); }); };
dash.draw('rt-t', rtT3);
dash.draw('rt-tot', (tf) => { tf.replaceChildren(); const s = RT.sel(); if (!s) return; const tr = document.createElement('tr');
// Total = toda la selección (con los filtros de la tabla), igual que las tarjetas cuando no hay filtro.
const R = rtTq(s), n = d3.rollups(R, (v) => d3.sum(v, (r) => r.fc), (r) => r.ref).filter(([, f]) => f > 0).length;
rtF2(tr, RT.sum(R), (c) => { c(''); c('Total · ' + n + ' referencias').colSpan = 2; }); tf.append(tr); });
// Mes en los títulos.
['rt-mes-t', 'rt-mes-t2', 'rt-mes-t3'].forEach((n) => dash.draw(n, (el) => { const s = RT.sel(); el.textContent = s ? RT.mesL(s.mes) : ''; }));

// Gasto logístico ÷ venta neta (hoja Gasto Venta del archivo de gasto; en gasto_estado.venta). Año actual vs anterior, mes a mes.
const GV = () => { const e = GL.est(); const v = e && Array.isArray(e.venta) ? e.venta.filter((r) => r.venta > 0) : []; if (!v.length) return null;
const ult = v.reduce((a, r) => (r.mes > a ? r.mes : a), ''); const a1 = ult.slice(0, 4), a0 = String(+a1 - 1);
const por = (a) => v.filter((r) => r.mes.slice(0, 4) === a).map((r) => ({ ...r, m: +r.mes.slice(4) }));
const acum = (a) => { const s = por(a).filter((r) => r.m <= +ult.slice(4)); const g = d3.sum(s, (r) => r.gasto), ve = d3.sum(s, (r) => r.venta); return s.length ? { g, ve, p: g / ve, n: s.length } : null; };
return { ult, a1, a0, s1: por(a1), s0: por(a0), c1: acum(a1), c0: acum(a0) }; };
const gvPct = (p) => DM.f1.format(p * 100) + ' %';
const gvPp = (d) => (d >= 0 ? '+' : '−') + DM.f1.format(Math.abs(d * 100)) + ' pp';
dash.draw('gv-kpis', (el) => {
const G = GV(); el.replaceChildren(); if (!G) { el.textContent = '—'; return; }
const m = +G.ult.slice(4), r1 = G.s1.find((r) => r.m === m), r0 = G.s0.find((r) => r.m === m);
const tile = (lab, val, del, cls) => { const t = document.createElement('div'); t.className = 'dm-tile';
t.innerHTML = '<span class="dm-tile-l"></span><span class="dm-tile-v"></span><span class="dm-tile-d"></span>';
t.children[0].textContent = lab; t.children[1].textContent = val; t.children[2].textContent = del || ''; if (cls) t.children[2].classList.add(cls); el.append(t); };
const rg = GL.MC[0] + '–' + GL.MC[m - 1];
if (G.c1) { const d = G.c0 ? G.c1.p - G.c0.p : null;
tile('Gasto ÷ venta acumulado ' + G.a1 + ' (' + rg + ')', gvPct(G.c1.p), d == null ? '' : (d > 0 ? '▲ ' : '▼ ') + gvPp(d) + ' vs ' + G.a0 + ' (' + gvPct(G.c0.p) + ')', d == null ? '' : d > 0 ? 'dm-down' : 'dm-up'); }
if (r1) { const d = r0 ? r1.pct - r0.pct : null;
tile('Último mes (' + GL.mTxt(G.ult) + ')', gvPct(r1.pct), d == null ? '' : (d > 0 ? '▲ ' : '▼ ') + gvPp(d) + ' vs ' + GL.MC[m - 1] + ' ' + G.a0 + ' (' + gvPct(r0.pct) + ')', d == null ? '' : d > 0 ? 'dm-down' : 'dm-up'); }
if (G.c1) tile('Gasto y venta neta ' + G.a1 + ' (' + rg + ')', GL.mill(G.c1.g), 'Venta neta ' + GL.mill(G.c1.ve));
});
dash.draw('gv-ley', (el) => { const G = GV(); el.replaceChildren(); if (!G) return;
el.innerHTML = '<span><span class="dm-sw" style="background: var(--cds-chart-muted)"></span>' + G.a0 + '</span><span><span class="dm-sw dm-sw-g"></span>' + G.a1 + '</span>'; });
dash.draw('gv', (el) => {
const G = GV(); if (!G) { DM.fail(el, dash.data('gasto_estado').status); return; }
el.replaceChildren();
// Columnas por mes: año anterior (gris) y año actual (azul, con el % encima). Eje desde 0.
const W = el.clientWidth, H = W < 600 ? 300 : 360, mb = 30, mt = 26;
const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Gasto logístico sobre la venta neta por mes, ' + G.a0 + ' y ' + G.a1);
const vmax = d3.max([...G.s1, ...G.s0], (r) => r.pct) || 0.15;
const y = d3.scaleLinear([0, Math.max(0.15, vmax * 1.12)], [H - mb, mt]).nice();
const ml = DM.textW(svg, '00 %', 'dm-axis-t') + 12, mr = 8;
const x0 = d3.scaleBand(d3.range(1, 13), [ml, W - mr]).paddingInner(0.22).paddingOuter(0.1);
const x1 = d3.scaleBand([G.a0, G.a1], [0, x0.bandwidth()]).padding(0.08);
svg.append('g').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - ml - mr)).tickFormat((v) => DM.f0.format(v * 100) + ' %')).call(DM.cleanAxis).call((g) => g.select('.domain').remove());
svg.append('g').attr('transform', `translate(0,${H - mb})`).call(d3.axisBottom(x0).tickSize(0).tickPadding(8).tickFormat((m) => (x0.step() < 40 ? GL.MC[m - 1].charAt(0).toUpperCase() : GL.MC[m - 1]))).call(DM.cleanAxis);
const bars = (S, an, fill) => svg.append('g').selectAll('rect').data(S).join('rect').attr('x', (r) => x0(r.m) + x1(an)).attr('width', x1.bandwidth()).attr('y', (r) => y(r.pct)).attr('height', (r) => y(0) - y(r.pct)).attr('rx', 3).style('fill', fill);
bars(G.s0, G.a0, 'var(--cds-chart-muted)'); bars(G.s1, G.a1, 'var(--dm-green)');
const full = x1.bandwidth() >= DM.textW(svg, '00,0 %', 'dm-val') + 2, mid = x1.bandwidth() >= DM.textW(svg, '00,0', 'dm-val');
// % encima de cada barra, de los dos años (2025 en gris oscuro, 2026 en negro).
const lab = (S, an, col) => svg.append('g').selectAll('text').data(S).join('text').attr('class', 'dm-val dm-halo').attr('text-anchor', 'middle').attr('x', (r) => x0(r.m) + x1(an) + x1.bandwidth() / 2).attr('y', (r) => y(r.pct) - 6)
.style('font-weight', 700).style('fill', col).style('font-size', full ? '13px' : mid ? '11px' : '9px').text((r) => DM.f1.format(r.pct * 100) + ' %');
lab(G.s0, G.a0, 'var(--color-fg-muted)'); lab(G.s1, G.a1, null);
const tip = DM.tipFor(el);
svg.append('g').selectAll('rect.hit').data(d3.range(1, 13)).join('rect').attr('x', (m) => x0(m)).attr('width', x0.bandwidth()).attr('y', 0).attr('height', H - mb).attr('fill', 'transparent')
.on('mousemove', (e, m) => { const a = G.s1.find((r) => r.m === m), b = G.s0.find((r) => r.m === m);
const L = (r, an) => (r ? [an + ': ' + gvPct(r.pct), '   Gasto ' + GL.mill(r.gasto) + ' · venta neta ' + GL.mill(r.venta)] : [an + ': sin dato']);
DM.showTip(tip, el, x0(m) + x0.bandwidth() / 2, 40, [GL.MC[m - 1].toUpperCase(), ...L(a, G.a1), ...L(b, G.a0), ...(a && b ? ['Diferencia: ' + gvPp(a.pct - b.pct)] : [])]); })
.on('mouseleave', () => { tip.hidden = true; });
});

// ===== Planeación · Alertas de críticos (15-dic-2026, pedido del usuario) =====
// Va en Inventario → Data, en lugar de la tabla de referencias críticas (pedido del usuario, 15-dic). Sigue el corte, la categoría y los filtros de ciudad, bodega y segmento de Inventario.
// Por bodega y referencia: días = (existencia + tránsito) ÷ demanda diaria, igual que Inventarios.
// P1 Urgente = A o B, menos de 3 días y con agotado del mes en esa bodega; P2 = A con menos de 3 días; P3 = B o C con menos de 3 días; Vigilar = 3 a menos de 5 días.
// Agotado del mes (dataset agotados, mes del corte): Cali se atiende desde Medellín (forecast de Cali en Medellín) y Planta va dentro de Sopó.
// Acción: Sopó (bodega central) con 5 días o más de la referencia = Trasladar desde Sopó; entre 3 y 5 = Trasladar y producir (traslado parcial); menos de 3 = Producir.
// Faltan = paquetes para llegar a 5 días en esa bodega. "En alerta desde" = primer corte seguido con menos de 3 días.
window.AL = (() => {
const META = 5, CRIT = 3, W = { A: 3, B: 2, C: 1 }, NIV = ['P1', 'P2', 'P3', 'Vigilar'];
const NOMN = { P1: 'P1 · Urgente', P2: 'P2 · Crítico A', P3: 'P3 · Crítico B/C', Vigilar: 'Vigilar' };
const AGB = { DEPT3: 'DEPT2', DEPT6: 'DEPT8' };
let memo = null, memoK = null, memoS = null;
const calc = () => {
const pd = dash.data('puntos'), ag = dash.data('agotados'); if (pd.status !== 'ok') return null;
const S = DM.sel(), sk = JSON.stringify(S);
if (memo && memoK === pd.data && memoK2 === (ag.status === 'ok' ? ag.data : null) && memoS === sk) return memo;
const P = pd.data.filter((r) => S.cat === 'Todas' || r.cat === S.cat), cs0 = [...new Set(P.map((r) => r.corte))].sort(), ic = cs0.includes(S.corte) ? cs0.indexOf(S.corte) : cs0.length - 1;
const cs = cs0.slice(0, ic + 1), c = cs[cs.length - 1], c0 = cs[cs.length - 2];
const vis = (r) => (!S.ciudades.length || S.ciudades.includes(r.ciudad)) && (!S.bods.length || S.bods.includes(r.bod)) && (!S.segs.length || S.segs.includes(r.seg));
const mes = c.slice(0, 7).replace('-', ''), agm = new Map();
if (ag.status === 'ok') ag.data.forEach((r) => { if (r.mes !== mes) return; const k = ((r.bod === 'DEPT3' && mes >= '202612' ? null : AGB[r.bod]) || r.bod) + '|' + r.ref; /* 17-dic-2026: desde dic-2026 Cali tiene su propia demanda */ agm.set(k, (agm.get(k) || 0) + (r.v || 0)); });
const byC = d3.group(P, (r) => r.corte), hoy = byC.get(c) || [], ant = new Map((byC.get(c0) || []).map((r) => [r.bod + '|' + r.ref, r]));
const hist = cs.map((k) => new Map((byC.get(k) || []).map((r) => [r.bod + '|' + r.ref, r])));
const sopo = new Map(hoy.filter((r) => r.bod === 'DEPT8').map((r) => [r.ref, r]));
const out = [];
hoy.forEach((r) => {
if (!(r.dem > 0) || r.dias >= META || !vis(r) || window.DM_POR_PEDIDO.has(String(r.ref))) return;
const k = r.bod + '|' + r.ref, a = agm.get(k) || 0, ab = r.abc || 'C';
const n = r.dias < CRIT ? (a > 0 && (ab === 'A' || ab === 'B') ? 'P1' : ab === 'A' ? 'P2' : 'P3') : 'Vigilar';
let desde = null; if (r.dias < CRIT) { for (let i = cs.length - 1; i >= 0; i--) { const x = hist[i].get(k); if (x && x.dem > 0 && x.dias < CRIT) desde = cs[i]; else break; } }
const s = sopo.get(r.ref), sd = s && s.dem > 0 ? s.dias : null, p = ant.get(k);
const acc = r.bod === 'DEPT8' ? 'Producir' : sd == null || sd < CRIT ? 'Producir' : sd >= META ? 'Trasladar desde Sopó' : 'Trasladar y producir';
out.push({ n, ref: r.ref, desc: r.desc, abc: ab, ciudad: r.ciudad, bod: r.bod, dias: r.dias, d0: p && p.dem > 0 ? p.dias : null, desde, ag: a, sd, acc,
falta: Math.max(0, Math.ceil(META * r.dem - r.inv)), score: (W[ab] || 1) * (META - r.dias) * r.dem });
});
out.sort((x, y) => NIV.indexOf(x.n) - NIV.indexOf(y.n) || y.score - x.score);
memo = { c, c0, mes, rows: out }; memoK = pd.data; memoS = sk; memoK2 = ag.status === 'ok' ? ag.data : null; return memo;
};
let memoK2 = null;
const filt = () => { const m = calc(); if (!m) return null; const p = dash.params(), nz = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const q = nz(p.al_q).trim(); return m.rows.filter((o) => (!p.al_n || o.n === p.al_n) && (!p.al_a || o.acc === p.al_a) && (!q || String(o.ref).toLowerCase().startsWith(q) || nz(o.desc).includes(q))); };
return { calc, filt, NIV, NOMN, META, CRIT };
})();
dash.draw('al-corte', (el) => { const m = AL.calc(); el.textContent = m ? '· corte ' + DM.fDay(m.c) + (m.c0 ? ' vs. ' + DM.fDay(m.c0) : '') : '—'; });
dash.draw('al-kpis', (el) => {
const m = AL.calc(); el.replaceChildren(); if (!m) { DM.fail(el, dash.data('puntos').status); return; }
const p = dash.params(), cnt = d3.rollup(m.rows, (v) => v.length, (o) => o.n);
const t = (lab, val, cls, nivel) => { const d = document.createElement('button'); d.type = 'button'; d.className = 'dm-tile al-tile ' + (cls || '') + (nivel && p.al_n === nivel ? ' al-on' : '');
const l = document.createElement('span'); l.className = 'dm-tile-l'; l.textContent = lab; const v = document.createElement('span'); v.className = 'dm-tile-v'; v.textContent = val; d.append(l, v);
if (nivel) d.addEventListener('click', () => dash.setParams({ al_n: p.al_n === nivel ? null : nivel })); else d.disabled = true; el.append(d); };
AL.NIV.forEach((k) => t(AL.NOMN[k], DM.f0.format(cnt.get(k) || 0), 'al-' + k.toLowerCase(), k));
const crit = m.rows.filter((o) => o.n !== 'Vigilar');
t('Agotado del mes en estas alertas', '$' + DM.f1.format(d3.sum(crit, (o) => o.ag) / 1e6) + ' mill.', 'al-neutro');
t('Paquetes que faltan en ciudades para 5 días (P1 a P3)', DM.f0.format(d3.sum(crit.filter((o) => o.bod !== 'DEPT8'), (o) => o.falta)), 'al-neutro');
});
dash.draw('al-fil', (el) => {
const m = AL.calc(); if (!m) return; const p = dash.params(); el.replaceChildren();
const mk = (key, lab, opts) => { const w = document.createElement('label'); w.className = 'al-f'; const s = document.createElement('span'); s.textContent = lab;
const sl = document.createElement('select'); sl.className = 'dm-select al-sel'; [['', 'Todas'], ...opts].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; if ((p[key] || '') === v) o.selected = true; sl.append(o); });
sl.addEventListener('change', () => dash.setParams({ [key]: sl.value || null })); w.append(s, sl); el.append(w); };
mk('al_n', 'Nivel', AL.NIV.map((k) => [k, AL.NOMN[k]]));
mk('al_a', 'Acción', ['Producir', 'Trasladar desde Sopó', 'Trasladar y producir'].map((a) => [a, a]));
const q = document.createElement('input'); q.type = 'search'; q.className = 'dm-select al-q'; q.placeholder = 'Buscar ref o producto'; q.setAttribute('aria-label', 'Buscar referencia o producto'); q.value = p.al_q || '';
q.addEventListener('change', () => dash.setParams({ al_q: q.value.trim() || null })); el.append(q);
});
dash.draw('al-n', (el) => { const v = AL.filt(); el.textContent = v ? DM.f0.format(v.length) + ' alertas' : '—'; });
dash.draw('al-tabla', (tb) => {
const v = AL.filt(); tb.replaceChildren(); if (!v) return;
const dTxt = (d) => (d == null ? '—' : DM.f1.format(d));
const dCol = (d) => (d == null ? null : d < AL.CRIT ? 'var(--dm-crit)' : d < AL.META ? 'var(--dm-sob)' : 'var(--dm-ok)');
v.forEach((o) => { const tr = document.createElement('tr'); tr.className = 'lc-row';
const c = (t, k, st) => { const td = document.createElement('td'); if (k) td.className = k; td.textContent = t; if (st) td.style.color = st; tr.append(td); return td; };
const b = document.createElement('span'); b.className = 'al-badge al-' + o.n.toLowerCase(); b.textContent = o.n === 'Vigilar' ? 'Vigilar' : o.n; const tdN = c('', 'lc-c'); tdN.append(b); tdN.title = AL.NOMN[o.n];
c(o.ref, 'lc-ref'); c(o.desc).title = o.desc; c(o.abc, 'lc-c'); c(DM.NAME[o.ciudad] || o.ciudad, 'lc-city');
c(dTxt(o.dias), 'lc-n', dCol(o.dias)).style.fontWeight = '700';
const tend = o.d0 == null ? '' : o.dias > o.d0 + 0.05 ? ' ↑' : o.dias < o.d0 - 0.05 ? ' ↓' : ' =';
c(o.d0 == null ? '—' : dTxt(o.d0) + tend, 'lc-n', o.d0 == null ? null : o.dias < o.d0 - 0.05 ? 'var(--dm-crit)' : o.dias > o.d0 + 0.05 ? 'var(--dm-ok)' : null);
c(o.desde ? DM.fDay(o.desde) : '—', 'lc-n');
c(o.ag > 0 ? '$' + DM.f1.format(o.ag / 1e6) + ' mill.' : '—', 'lc-n', o.ag > 0 ? 'var(--dm-crit)' : null);
c(o.bod === 'DEPT8' ? '—' : dTxt(o.sd), 'lc-n', o.bod === 'DEPT8' ? null : dCol(o.sd));
c(DM.f0.format(o.falta), 'lc-n');
c(o.acc, 'al-acc' + (o.acc === 'Producir' ? ' al-acc-p' : ' al-acc-t'));
tb.append(tr); });
if (!v.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 12; td.className = 'lc-c'; td.textContent = 'Sin alertas con estos filtros.'; tr.append(td); tb.append(tr); }
});
/* 18-dic-2026 (usuario): debajo de Arepas, días por segmento; debajo de Salsas, días por referencia. Días = Σ inv ÷ Σ fcd (demanda de la red una sola vez; solo Sopó: su dem de red). */
[['AREPAS', 'sg-AREPAS', (r) => r.seg || 'SIN SEGMENTO', 5, 'var(--iv-arepas)', 'segmento'], ['SALSAS', 'sk-SALSAS', (r) => r.ref, 15, 'var(--iv-salsas)', 'referencia']].forEach(([fam, id, by, META, col, que]) => {
dash.draw(id, (el) => {
const d = dash.data('puntos');
if (d.status !== 'ok') { DM.fail(el, d.status); return; }
el.replaceChildren();
const t = DM.rowsCorte(); if (!t) return;
const items = d3.rollups(t.filter((r) => r.fam === fam && r.dem > 0), (v) => {
const dem = v.every((r) => r.bod === 'DEPT8') ? d3.sum(v, (r) => r.dem) : d3.sum(v, (r) => r.fcd); const inv = d3.sum(v, (r) => r.inv);
return { inv, dem, dias: dem > 0 ? inv / dem : null, desc: v[0].desc };
}, by).map(([k, o]) => ({ k, ...o, name: fam === 'SALSAS' ? k + ' · ' + o.desc : k.charAt(0) + k.slice(1).toLowerCase() })).filter((o) => o.dias != null).sort((a, b) => a.dias - b.dias);
if (!items.length) { const p = document.createElement('p'); p.className = 'dm-note'; p.textContent = 'Sin datos en este corte.'; el.append(p); return; }
const W = el.clientWidth, rowH = 36, mt = 24, mb = 6, H = mt + items.length * rowH + mb;
const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Días de inventario de ' + fam.toLowerCase() + ' por ' + que);
const maxL = W * 0.42, cut = (s) => { let x = s; while (x.length > 4 && DM.textW(svg, x, 'dm-axis-t') > maxL) x = x.slice(0, -2); return x === s ? s : x.trim() + '…'; };
items.forEach((i) => { i.lab = cut(i.name); });
const ml = Math.max(...items.map((i) => DM.textW(svg, i.lab, 'dm-axis-t'))) + 12, mr = 52;
const x = d3.scaleLinear([0, Math.max(META * 1.2, Math.min(d3.max(items, (i) => i.dias), META * 3) * 1.05)], [ml, W - mr]);
const xc = (v) => x(Math.min(v, x.domain()[1]));
const y = d3.scaleBand(items.map((i) => i.k), [mt, H - mb]).padding(0.32);
svg.append('g').selectAll('text').data(items).join('text').attr('class', 'dm-axis-t').attr('text-anchor', 'end').attr('x', ml - 8).attr('y', (i) => y(i.k) + y.bandwidth() / 2).attr('dy', '0.35em').style('fill', 'var(--color-fg)').style('font-weight', 600).text((i) => i.lab);
svg.append('g').selectAll('rect').data(items).join('rect').attr('x', ml).attr('y', (i) => y(i.k)).attr('height', y.bandwidth()).attr('width', (i) => Math.max(2, xc(i.dias) - ml)).attr('rx', 4).style('fill', (i) => (i.dias < DM.LIM_CRIT ? 'var(--dm-crit)' : col));
svg.append('g').selectAll('text').data(items).join('text').attr('class', 'dm-val').attr('x', (i) => xc(i.dias) + 6).attr('y', (i) => y(i.k) + y.bandwidth() / 2).attr('dy', '0.35em').text((i) => DM.f1.format(i.dias) + (i.dias > x.domain()[1] ? ' ›' : ''));
svg.append('line').attr('class', 'dm-ref dm-ref-bad').attr('x1', x(META)).attr('x2', x(META)).attr('y1', mt - 4).attr('y2', H - mb);
svg.append('text').attr('class', 'dm-reft').attr('text-anchor', 'middle').attr('x', x(META)).attr('y', mt - 10).style('fill', 'var(--dm-crit)').style('font-weight', 700).text('Meta ' + META + ' días');
const tip = DM.tipFor(el);
svg.append('g').selectAll('rect').data(items).join('rect').attr('x', 0).attr('width', W).attr('y', (i) => y(i.k) - (y.step() - y.bandwidth()) / 2).attr('height', y.step()).attr('fill', 'transparent')
.on('mousemove', (e, i) => DM.showTip(tip, el, xc(i.dias), y(i.k), [i.name, 'Días de inventario: ' + DM.fd(i.dias), 'Inventario + tránsito: ' + DM.f0.format(i.inv), 'Demanda diaria: ' + DM.f1.format(i.dem)]))
.on('mouseleave', () => { tip.hidden = true; });
});
});
/* 18-dic-2026 (usuario): devoluciones por mes (TCV_NS_DM_DEVOLUCIONES, hoja BASE: total × 1.000.000 y en positivo) y % de devolución sobre la venta facturada (dataset ventas, la misma venta del tablero). */
dash.draw('pp-dev', (el) => {
const d = dash.data('devoluciones');
if (d.status !== 'ok' || !Array.isArray(d.data)) { DM.fail(el, d.status); return; }
el.replaceChildren();
const vd = dash.data('ventas'), ven = new Map();
if (vd.status === 'ok' && Array.isArray(vd.data)) vd.data.forEach((r) => ven.set(String(r.mes), (ven.get(String(r.mes)) || 0) + +r.venta));
const hoy = new Date(), kHoy = String(hoy.getFullYear()) + String(hoy.getMonth() + 1).padStart(2, '0');
const pts = d3.rollups(d.data, (v) => d3.sum(v, (r) => +r.dev), (r) => String(r.mes)).sort((a, b) => d3.ascending(a[0], b[0]))
.map(([k, dev]) => { const vt = ven.get(k); return { k, dev, vt, pct: vt > 0 ? dev / vt : null, parcial: k === kHoy }; });
if (!pts.length) return;
const MC = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DEVC = { 2024: '#B3B3B3', 2025: '#378ADD', 2026: '#0A0F9A' }; /* 18-dic-2026 (usuario): un color por año */
const W = el.clientWidth, H = 452, ml = 46, mr = 8, mb = 42, bTop = 40, bH = 78;
const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Devoluciones por mes y porcentaje sobre la venta facturada');
const x = d3.scaleBand(pts.map((p) => p.k), [ml, W - mr]).padding(0.22);
const yb = d3.scaleLinear([0, d3.max(pts, (p) => p.dev / 1e6) * 1.1], [H - mb, bTop + bH + 56]).nice();
const yp = d3.scaleLinear([0, (d3.max(pts, (p) => p.pct || 0) || 0.01) * 1.05], [bTop + bH, bTop + 18]);
svg.append('rect').attr('x', ml).attr('width', W - ml - mr).attr('y', bTop - 6).attr('height', bH + 14).attr('rx', 6).style('fill', 'var(--dm-bg-soft, #F4F5FB)');
svg.append('text').attr('class', 'dm-axis-t').attr('x', ml).attr('y', bTop - 14).style('fill', 'var(--dm-orange)').style('font-weight', 700).text('% devolución sobre la venta facturada');
svg.append('g').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(yb).ticks(4).tickSize(-(W - ml - mr)).tickFormat((v) => DM.f0.format(v))).call(DM.cleanAxis).call((g) => g.select('.domain').remove());
svg.append('text').attr('class', 'dm-axis-t').attr('x', 4).attr('y', yb.range()[1] - 12).text('$ millones');
const yr = pts.filter((p, i) => i > 0 && p.k.slice(4) === '01');
svg.append('g').selectAll('line').data(yr).join('line').attr('x1', (p) => x(p.k) - x.step() * x.paddingInner() / 2).attr('x2', (p) => x(p.k) - x.step() * x.paddingInner() / 2).attr('y1', bTop - 6).attr('y2', H - mb + 30).style('stroke', 'var(--cds-chart-axis)').attr('stroke-dasharray', '3 3');
const xa = svg.append('g').selectAll('text').data(pts).join('text').attr('class', 'dm-axis-t').attr('text-anchor', 'middle').attr('x', (p) => x(p.k) + x.bandwidth() / 2).attr('y', H - mb + 16);
const fitM0 = x.step() >= DM.textW(svg, 'may', 'dm-axis-t') + 2, fitM = fitM0 || x.step() >= DM.textW(svg, 'may', 'dm-axis-t') * 0.85 + 1; /* en pantallas angostas solo el año */
xa.append('tspan').style('font-size', fitM0 ? null : '10.5px').text((p) => (fitM ? MC[+p.k.slice(4) - 1] + (p.parcial ? '*' : '') : ''));
xa.filter((p) => p.k.slice(4) === '01' || p === pts[0]).append('tspan').attr('x', (p) => x(p.k) + x.bandwidth() / 2).attr('dy', fitM ? 15 : 0).style('font-weight', 700).style('fill', 'var(--color-fg)').text((p) => p.k.slice(0, 4));
svg.append('g').selectAll('rect').data(pts).join('rect').attr('x', (p) => x(p.k)).attr('width', x.bandwidth()).attr('y', (p) => yb(p.dev / 1e6)).attr('height', (p) => yb(0) - yb(p.dev / 1e6)).attr('rx', 3).style('fill', (p) => DEVC[p.k.slice(0, 4)] || 'var(--dm-green)');
const fitV = x.step() >= DM.textW(svg, '000', 'dm-val') + 4, fitP = x.step() >= DM.textW(svg, '0,0 %', 'ag-var') + 4;
const fitV0 = fitV; const fitVs = !fitV0 && x.step() >= DM.textW(svg, '000', 'dm-val') * 0.82 + 1;
if (fitV0 || fitVs) svg.append('g').selectAll('text').data(pts).join('text').attr('class', 'dm-val').style('font-size', fitV0 ? null : '10.5px').attr('text-anchor', 'middle').attr('x', (p) => x(p.k) + x.bandwidth() / 2).attr('y', (p) => yb(p.dev / 1e6) - 5).text((p) => DM.f0.format(p.dev / 1e6));
/* 18-dic-2026 (gerente): cajón pequeño de una línea sobre cada año, borde del color del año: promedio mes de devolución (meses con dato, como PROM MES del Excel) y % de devolución del año (Σ devolución ÷ Σ venta facturada). Sin comparativos ni línea punteada. */
d3.groups(pts, (p) => p.k.slice(0, 4)).forEach(([yy, v]) => {
const avg = d3.mean(v, (p) => p.dev), vv = v.filter((p) => p.vt > 0), pa = vv.length ? d3.sum(vv, (p) => p.dev) / d3.sum(vv, (p) => p.vt) : null;
const x0 = x(v[0].k), x1 = x(v[v.length - 1].k) + x.bandwidth(), cx = (x0 + x1) / 2, cy = bTop + bH + 26;
const opts = ['$' + DM.f1.format(avg / 1e6) + ' M' + (pa != null ? ' · ' + DM.f1.format(pa * 100) + ' %' : ''), '$' + DM.f0.format(avg / 1e6) + ' M' + (pa != null ? ' · ' + DM.f1.format(pa * 100) + '%' : ''), '$' + DM.f0.format(avg / 1e6) + ' M'];
const txt = opts.find((t) => DM.textW(svg, t, 'dm-axis-t') + 22 <= x1 - x0) || opts[2], tw = DM.textW(svg, txt, 'dm-axis-t') + 18;
const gp = svg.append('g');
gp.append('rect').attr('x', cx - tw / 2).attr('y', cy - 10).attr('width', tw).attr('height', 20).attr('rx', 3).style('fill', 'var(--color-panel, #fff)').style('stroke', DEVC[yy] || 'var(--dm-green)').attr('stroke-width', 1.5);
gp.append('text').attr('class', 'dm-axis-t').attr('text-anchor', 'middle').attr('x', cx).attr('y', cy).attr('dy', '0.35em').style('fill', 'var(--color-fg)').text(txt);
gp.append('title').text('Promedio mes de devolución ' + yy + ': $' + DM.f0.format(avg) + (pa != null ? ' · % devolución del año: ' + DM.f1.format(pa * 100) + ' %' : ''));
});
const lp = pts.filter((p) => p.pct != null);
svg.append('path').datum(lp).attr('fill', 'none').style('stroke', 'var(--dm-orange)').attr('stroke-width', 2).attr('stroke-linejoin', 'round').attr('d', d3.line((p) => x(p.k) + x.bandwidth() / 2, (p) => yp(p.pct)));
svg.append('g').selectAll('circle').data(lp).join('circle').attr('cx', (p) => x(p.k) + x.bandwidth() / 2).attr('cy', (p) => yp(p.pct)).attr('r', 3.5).style('fill', 'var(--dm-orange)').style('stroke', 'var(--color-panel)').attr('stroke-width', 1.5);
/* 18-dic-2026: en pantallas medianas (p. ej. 1366 px) el % va más pequeño y sin espacio para que se vean todos; solo en celular queda el último */
const fitS = !fitP && x.step() >= DM.textW(svg, '0,0%', 'ag-var') * 0.82 + 1;
svg.append('g').selectAll('text').data(fitP || fitS ? lp : lp.slice(-1)).join('text').attr('class', 'ag-var dm-halo').style('font-size', fitS ? '10.5px' : null).attr('text-anchor', 'middle').attr('x', (p) => x(p.k) + x.bandwidth() / 2).attr('y', (p) => yp(p.pct) - 8).text((p) => DM.f1.format(p.pct * 100) + (fitS ? '%' : ' %'));
const tip = DM.tipFor(el), mTxt = (k) => MC[+k.slice(4) - 1] + ' ' + k.slice(0, 4);
svg.append('g').selectAll('rect').data(pts).join('rect').attr('x', (p) => x(p.k) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', bTop - 6).attr('height', H - mb - bTop + 6).attr('fill', 'transparent')
.on('mousemove', (e, p) => DM.showTip(tip, el, x(p.k) + x.bandwidth() / 2, yb(p.dev / 1e6), [mTxt(p.k) + (p.parcial ? ' (mes en curso)' : ''), 'Devolución: $' + DM.f0.format(p.dev), 'Venta facturada: ' + (p.vt != null ? '$' + DM.f0.format(p.vt) : 'sin dato'), '% devolución: ' + (p.pct != null ? DM.f1.format(p.pct * 100) + ' %' : '—')]))
.on('mouseleave', () => { tip.hidden = true; });
});
/* 23-dic-2026 (usuario): programación de la semana por referencia, día y turno (OTIF hoja DIAS; real de SIESA), al final de MPS. Semana: la elegida en MPS si tiene programación, si no la última cargada. Respeta día, categoría, horno y mercado de MPS. */
(() => {
const PRG = () => { const d = dash.data('programa'); return d.status === 'ok' && Array.isArray(d.data) ? d.data : null; };
const selP = () => {
const rs = PRG() || [], ws = [...new Set(rs.map((r) => r.s))].sort(), p = dash.params(), s = MO.sel('mps_');
const w = s && ws.includes(s.w) ? s.w : (p.mps_sem && ws.includes(p.mps_sem) ? p.mps_sem : ws[ws.length - 1]);
const exp = (r) => (/^[A-Za-z]/.test(String(r.ref || '').trim()) ? 'exp' : 'nal');
return { w, rs: rs.filter((r) => r.s === w && (!s.dia || r.dia === s.dia) && (!s.cat || r.cat === s.cat) && (!s.horno || r.horno === s.horno) && (!s.ori || exp(r) === s.ori)) };
};
const COL = { Cumplido: ['lc-ok'], Corto: ['lc-warn'], 'En curso': ['lc-warn'], 'No hecho': [''], Pendiente: ['', '#E4E6F2', '#2E3163'], 'No programado': ['', '#B8BBDF', '#1C1F5C'] };
dash.draw('mps-prog-n', (el) => {
const d = dash.data('programa'); if (d.status !== 'ok') { el.textContent = 'Sin programación cargada.'; return; }
const { w, rs } = selP(); if (!w) { el.textContent = 'Sin programación cargada.'; return; }
const sum = (f) => rs.reduce((a, r) => a + (+r[f] || 0), 0), ult = (PRG() || []).filter((r) => r.real > 0).map((r) => r.f).sort().pop();
const fin = rs.map((r) => r.f).sort().pop() || w;
const fs = [...new Set(rs.map((r) => r.f))].sort();
el.textContent = 'Semana del ' + DM.fDay(w) + (fs.length === 1 ? ' · ' + String(rs[0].dia) + ' ' + DM.fDay(fs[0]) : '') + ' · programado ' + DM.f0.format(sum('prog')) + ' · producido ' + DM.f0.format(sum('real')) + ' · falta por producir ' + DM.f0.format(sum('falt')) + ' paquetes. La noche cuenta en el día en que empieza (10 p. m.). Real según SIESA hasta el ' + (ult ? DM.fDay(ult) : '—') + '; lo que no tiene reporte sale como pendiente.';
});
dash.draw('mps-prog', (tb) => {
tb.replaceChildren(); if (!PRG()) return;
const { rs } = selP();
if (!rs.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 9; td.className = 'lc-c'; td.textContent = 'Sin programación con estos filtros.'; tr.append(td); tb.append(tr); return; }
let prev = '';
rs.forEach((o) => {
const tr = document.createElement('tr'); tr.className = 'lc-row';
const c = (t, cls) => { const td = document.createElement('td'); if (cls) td.className = cls; td.textContent = t; tr.append(td); return td; };
const dl = o.f !== prev ? String(o.dia).slice(0, 3) + ' ' + DM.fDay(o.f) : ''; prev = o.f;
c(dl, 'lc-city'); c(o.turno); c(String(o.horno).replace(/^Horno\s+/i, 'H')); c(o.ref, 'lc-ref'); const d = c(o.desc); d.title = o.desc;
c(o.prog ? DM.f0.format(o.prog) : '—', 'lc-n'); c(o.real ? DM.f0.format(o.real) : '—', 'lc-n'); c(DM.f0.format(o.falt), 'lc-n');
const td = c(''), p = document.createElement('span'), k = COL[o.estado] || [''];
p.className = 'lc-pill' + (k[0] ? ' ' + k[0] : ''); if (k[1]) { p.style.background = k[1]; p.style.color = k[2]; } p.textContent = o.estado; p.style.whiteSpace = 'nowrap'; td.append(p);
tb.append(tr);
});
});
})();
