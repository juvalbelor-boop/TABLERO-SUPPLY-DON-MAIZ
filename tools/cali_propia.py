"""17-dic-2026 (pedido del usuario): desde los cortes de diciembre-2026, Cali (DEPT3) atiende su propio forecast.
Antes la columna Atiende_demanda de Maestros mandaba el forecast de Cali a Medellín (DEPT2). Este proceso recalcula fcd y dem
de DEPT2 y DEPT3 en los cortes >= DESDE del histórico SIN unir (inventario_raw.json), con la misma regla de procesar_planta.py
(forecast del mes ÷ 26). No toca ex, tr, costo ni ABC (la red no cambia), ni las demás bodegas, ni los cortes anteriores.
Uso: python cali_propia.py RAW.json Forecast.xlsx Maestros.xlsx SALIDA.json [--desde 2026-12-01]"""
import json, sys
import pandas as pd

raw, FC, M, out = sys.argv[1:5]
DESDE = sys.argv[sys.argv.index('--desde') + 1] if '--desde' in sys.argv else '2026-12-01'
def n(s): return s.astype(str).str.strip().str.replace(r'\.0$', '', regex=True).str.lstrip('0')
bod = pd.read_excel(M, 'Bodegas'); ciudad = dict(zip(bod.Bodega, bod.Ciudad))
atiende = {b: (a if isinstance(a, str) and a.strip() else b).strip().upper() for b, a in zip(bod.Bodega, bod.get('Atiende_demanda', bod.Bodega))}
atiende['DEPT3'] = 'DEPT3'  # la regla nueva
fc = pd.read_excel(FC, 'Forecast', dtype={'Cod': str}); fc['R'] = n(fc.Cod); fc['B'] = fc.Bodega.astype(str).str.strip().str.upper().map(lambda b: atiende.get(b, b))
H = json.load(open(raw)); antes = {}
for r in H: antes.setdefault(r['corte'], []).append(r)
nuevo = []
for corte, rows in sorted(antes.items()):
    if corte < DESDE: nuevo += rows; continue
    mes = corte[:7]; F = fc[fc.B.isin(['DEPT2', 'DEPT3'])].groupby(['B', 'R'])[mes].sum() / 26
    otros = [r for r in rows if r['bod'] not in ('DEPT2', 'DEPT3')]; base = {r['ref']: r for r in rows}
    cur = {(r['bod'], r['ref']): r for r in rows if r['bod'] in ('DEPT2', 'DEPT3')}
    keys = set(cur) | {k for k, v in F.items() if v != 0}
    for b, ref in sorted(keys):
        f = float(F.get((b, ref), 0)); r = cur.get((b, ref))
        if r is None:
            t = base.get(ref)
            if t is None: continue  # referencia sin ninguna fila en el corte (no pasa con forecast de la red)
            r = dict(t, bod=b, ciudad=ciudad.get(b, b), ex=0.0, tr=0.0, costo=0.0)
        else: r = dict(r)
        r['fcd'] = round(f, 4); r['dem'] = round(f, 4)
        if r['ex'] != 0 or r['tr'] != 0 or r['fcd'] != 0: otros.append(r)
    # validaciones: la red no cambia
    sa = lambda rs, k: round(sum(x[k] for x in rs), 2)
    for k in ('ex', 'tr', 'costo', 'fcd'):
        assert abs(sa(rows, k) - sa(otros, k)) < 0.05, (corte, k, sa(rows, k), sa(otros, k))
    for b in set(x['bod'] for x in rows) - {'DEPT2', 'DEPT3'}:
        assert sorted(json.dumps(x, sort_keys=True) for x in rows if x['bod'] == b) == sorted(json.dumps(x, sort_keys=True) for x in otros if x['bod'] == b), (corte, b)
    d2 = sa([x for x in otros if x['bod'] == 'DEPT2'], 'fcd'); d3 = sa([x for x in otros if x['bod'] == 'DEPT3'], 'fcd')
    print(f"{corte}: demanda diaria Medellín {sa([x for x in rows if x['bod']=='DEPT2'],'fcd')} -> {d2} | Cali {sa([x for x in rows if x['bod']=='DEPT3'],'fcd')} -> {d3}")
    nuevo += otros
json.dump(nuevo, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('OK', len(H), '->', len(nuevo), 'filas')
