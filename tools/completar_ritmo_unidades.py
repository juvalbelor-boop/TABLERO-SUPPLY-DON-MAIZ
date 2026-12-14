"""Completa en ritmo.json el real de las referencias que la consulta de nivel de servicio del TCV no trae.

Uso: python3 -I completar_ritmo_unidades.py ritmo.json "TCV JB.xlsx" "Nivel de servicio por canal.xlsx" Maestros.xlsx pesos.json SALIDA.json --mes 202612

Regla (aprobada por el usuario el 14-dic-2026): si una referencia tiene forecast en el mes y NO aparece
ni una vez en la hoja de nivel de servicio (Hoja2) de ese mes, su real se toma de la hoja 'Unidades' del TCV
(consulta de ventas BI_VENTAS: Suma de Cantvtas por CanalVta, RazonSocial, f_bodega y CodItem):
- Solo filas positivas (sin restar devoluciones, igual que nivel de servicio) y sin la bodega BJPT1 (Bajas PT).
- Cliente como en ritmo: en MODERNO la razón social; en los demás canales, el canal. Bodega con el nombre del maestro.
- Si la línea cliente-bodega-referencia está en el forecast, se llena su real; si no, se agrega con fc 0 y fl 0 (fuera del forecast).
- kg = real × peso de pesos.json. vf (valor) queda en 0 porque esa hoja no trae valor por línea. Las filas llevan 'fu': 'Unidades'.
Las referencias que sí están en nivel de servicio no se tocan.
"""
import argparse
import json
import pandas as pd

ap = argparse.ArgumentParser()
ap.add_argument('ritmo'); ap.add_argument('tcv'); ap.add_argument('ns'); ap.add_argument('maestros'); ap.add_argument('pesos'); ap.add_argument('salida')
ap.add_argument('--mes', required=True)
A = ap.parse_args()
ref = lambda x: str(x).strip().lstrip('0') or '0'
MESES = {1: 'ENERO', 2: 'FEBRERO', 3: 'MARZO', 4: 'ABRIL', 5: 'MAYO', 6: 'JUNIO', 7: 'JULIO', 8: 'AGOSTO', 9: 'SEPTIEMBRE', 10: 'OCTUBRE', 11: 'NOVIEMBRE', 12: 'DICIEMBRE'}
anio, mm = A.mes[:4], MESES[int(A.mes[4:])]

R = json.load(open(A.ritmo, encoding='utf-8'))
V = [r for r in R if r['tipo'] == 'v' and r['mes'] == A.mes]
fc_ref = {}
for r in V:
    fc_ref[r['ref']] = fc_ref.get(r['ref'], 0) + (r['fc'] or 0)

h = pd.read_excel(A.ns, 'Hoja2', dtype=str)
h = h[h.iloc[:, 0].astype(str).str.startswith(anio) & (h.iloc[:, 1].astype(str).str.upper().str.strip() == mm)]
en_ns = set(h.CodReferencia.map(ref))

u = pd.read_excel(A.tcv, 'Unidades', header=12, dtype=str)
u.columns = ['canal', 'cli', 'bod', 'ref', 'q', 'tot'][:len(u.columns)]
if str(pd.read_excel(A.tcv, 'Unidades', header=None, dtype=str).iloc[12, 4]).strip() != A.mes:
    raise SystemExit(f'NO PUBLICAR: la hoja Unidades no tiene el periodo {A.mes} en la columna E')
u = u[u.canal.astype(str).str.strip() != 'Total general'].copy()
u[['canal', 'cli']] = u[['canal', 'cli']].ffill()
u['q'] = pd.to_numeric(u.q).fillna(0); u['ref'] = u.ref.map(ref)
u['canal'] = u.canal.str.strip().str.upper(); u['cli'] = u.cli.str.strip(); u['bod'] = u.bod.fillna('').str.strip()

faltan = sorted(k for k, f in fc_ref.items() if f > 0 and k not in en_ns)
x = u[u.ref.isin(faltan) & (u.q > 0) & (u.bod != 'BJPT1') & (u.bod != '')]
bm = pd.read_excel(A.maestros, 'Bodegas', dtype=str); bnom = dict(zip(bm.Bodega.str.strip(), bm.Nombre.str.strip()))
peso = {ref(k): v for k, v in json.load(open(A.pesos)).items()} if isinstance(json.load(open(A.pesos)), dict) else {}
x = x.assign(cli=[c if cn == 'MODERNO' else cn for c, cn in zip(x.cli, x.canal)], bod=[bnom.get(b, b) for b in x.bod])
g = x.groupby(['canal', 'cli', 'bod', 'ref']).q.sum()

idx = {(r['canal'], r['cli'], r['bod'], r['ref']): r for r in V}
plantilla = {r['ref']: r for r in V}
nuevas, llenas = [], 0
for (cn, cl, bd, rf), q in g.items():
    r = idx.get((cn, cl, bd, rf))
    if r is not None:
        if r['real']:
            raise SystemExit(f'NO PUBLICAR: {rf} ya tiene real en {cn}/{cl}/{bd}')
        r['real'] = float(q); r['kg'] = round(q * peso.get(rf, 0), 3); r['fu'] = 'Unidades'; llenas += 1
    else:
        t = plantilla[rf]
        nuevas.append(dict(tipo='v', mes=A.mes, canal=cn, cli=cl, bod=bd, ref=rf, desc=t['desc'], seg=t['seg'], fc=0.0,
                           real=float(q), kg=round(q * peso.get(rf, 0), 3), vf=0.0, fl=0, fu='Unidades'))
R.extend(nuevas)
tot = {rf: float(g[g.index.get_level_values('ref') == rf].sum()) for rf in faltan}
json.dump(R, open(A.salida, 'w', encoding='utf-8'), ensure_ascii=False)
print(json.dumps({'mes': A.mes, 'referencias_sin_ns': faltan, 'unidades_por_ref': tot, 'lineas_llenadas': llenas,
                  'lineas_nuevas_fuera_forecast': len(nuevas), 'peso_faltante': [rf for rf in faltan if rf not in peso]}, ensure_ascii=False, indent=1))
