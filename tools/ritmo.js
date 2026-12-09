// Tablero Supply Chain Don Maíz · subpestaña Ritmo de venta (Nivel de servicio). Forecast del mes vs cantidad facturada (dataset ritmo).
// 27-nov-2026: filtros con buscador (canal, cliente, bodega, SKU), tablas por canal (con "Cómo vamos" = % de la cuota del canal acumulada hasta ayer),
// por cliente (+ referencia y bodega) y por SKU (+ cliente y bodega).
window.RT = (() => {
const all = () => { const d = dash.data('ritmo'); return d.status === 'ok' && Array.isArray(d.data) ? d.data : null; };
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
const x0 = d3.scaleBand(items.map((d) => d.k), [ml, W - 8]).paddingInner(0.3).paddingOuter(0.12), x1 = d3.scaleBand(['fc', 'real'], [0, x0.bandwidth()]).paddingInner(0.04);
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
items.forEach((d) => { const gg = svg.append('g').attr('transform', `translate(${x0(d.k)},0)`), p = pct(d), bw = x1.bandwidth();
[['fc', 'var(--dm-orange-2)'], ['real', 'var(--dm-green)']].forEach(([s, c]) => { if (!(d[s] > 0)) return;
gg.append('path').attr('d', top(x1(s), bw, y(d[s]), y(0))).style('fill', c);
if (bw >= 26) gg.append('text').attr('text-anchor', 'middle').attr('x', x1(s) + bw / 2).attr('y', y(d[s]) - 6).style('font-size', '11.5px').style('font-weight', 700).style('fill', 'var(--color-fg-muted)').text(kfmt(d[s])); });
const yt = y(Math.max(d.fc, d.real)) - (bw >= 26 ? 24 : 8), txt = p == null ? 'Sin forecast' : DM.f0.format(p * 100) + ' %';
const pw = DM.textW(svg, txt, 'dm-axis-t') * 1.35 + 18, cx = x0.bandwidth() / 2;
gg.append('rect').attr('x', cx - pw / 2).attr('y', yt - 24).attr('width', pw).attr('height', 24).attr('rx', 12).style('fill', col(p));
gg.append('text').attr('text-anchor', 'middle').attr('x', cx).attr('y', yt - 7).style('font-size', '15px').style('font-weight', 800).style('fill', '#fff').text(txt); });
const tip = DM.tipFor(el);
svg.append('g').selectAll('rect').data(items).join('rect').attr('x', (d) => x0(d.k)).attr('width', x0.bandwidth()).attr('y', 0).attr('height', H - MB).attr('fill', 'transparent')
.on('mousemove', (e, d) => DM.showTip(tip, el, x0(d.k) + x0.bandwidth() / 2, 30, [NS.nom(d.k), 'Forecast: ' + u(d.fc), 'Real: ' + u(d.real), 'Cumplimiento: ' + pt(pct(d)), 'Desviación: ' + sg(d.real - d.fc)]))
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
dash.draw('rt-kpis', (el) => {
const s = RT.sel(); if (!s) { DM.fail(el, dash.data('ritmo').status); return; }
const t = RT.sum(s.R), p = RT.pct(t), e = NS.est(), g = e && e.guardado && e.guardado.slice(0, 7).replace('-', '') === s.mes ? e.guardado : null;
const tile = (l, v, d, c) => { const w = document.createElement('div'); w.className = 'dm-tile'; [[l, 'dm-tile-l'], [v, 'dm-tile-v'], [d, 'dm-tile-d']].forEach(([x, k]) => { const sp = document.createElement('span'); sp.className = k; sp.textContent = x; if (c && k === 'dm-tile-v') sp.style.color = c; w.append(sp); }); return w; };
el.replaceChildren(tile('Total forecast del mes', RT.u(t.fc), 'Paquetes · ' + RT.mesL(s.mes)), tile('Cantidad facturada', RT.u(t.real), (g ? 'Paquetes al ' + DM.fDate(g) + ' · ' : 'Paquetes · ') + 'fuera del forecast: ' + RT.u(t.fuera)),
tile('Cumplimiento del mes', RT.pt(p), 'Desviación: ' + RT.sg(t.real - t.fc) + ' paquetes', RT.col(p)),
tile('Total kilos facturados', RT.u(t.kg + t.kgFuera) + ' kg', 'Incluye ' + RT.u(t.kgFuera) + ' kg fuera del forecast'),
tile('Total facturado', RT.mill(t.vf + t.vfFuera), 'Incluye ' + RT.mill(t.vfFuera) + ' fuera del forecast'));
});
dash.draw('rt-canal', (el) => { const s = RT.sel(); if (!s) { DM.fail(el, dash.data('ritmo').status); return; } RT.bars(el, RT.grp(s.R, 'canal').filter((o) => o.fc > 0), 'Forecast vs real por canal'); });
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
