"""Tablero Supply Chain Don Maíz · devoluciones (18-dic-2026, pedido del usuario).

Lee la hoja BASE de TCV_NS_DM_DEVOLUCIONES.xlsx (tabla dinámica "Suma de DevolMVTA": CanalVta, Linea, f_bodega y una
columna por PeriodoVta AAAAMM, en millones de pesos y con signo negativo). Suma por canal y mes, multiplica por 1.000.000
y cambia el signo (devolución en pesos, positiva).

Validación: la suma de todas las filas debe dar la fila "Total general" de cada mes (tolerancia 1 peso).
Uso: python -I extraer_devoluciones.py ARCHIVO.xlsx SALIDA/   → devoluciones.json y devoluciones_estado.json
"""
import json, os, re, sys
import pandas as pd

arch, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
d = pd.read_excel(arch, sheet_name='BASE', header=1)
meses = [c for c in d.columns if re.fullmatch(r'\d{6}', str(c))]
canal = d['CanalVta'].astype(str).str.strip()
tot = d[canal.str.startswith('Total general')]
if len(tot) != 1:
    sys.exit('No se encontró una sola fila "Total general" en BASE')
body = d[~canal.str.startswith('Total')].copy()
body['CanalVta'] = body['CanalVta'].ffill().astype(str).str.strip()   # la tabla dinámica deja el canal solo en la primera fila
body = body[body['CanalVta'].ne('') & body['CanalVta'].ne('nan')]
vals = body[meses].apply(pd.to_numeric, errors='coerce').fillna(0)

filas, errores = [], []
for m in meses:
    t = -float(pd.to_numeric(tot[m], errors='coerce').fillna(0).iloc[0]) * 1e6
    s = -float(vals[m].sum()) * 1e6
    if abs(s - t) > 1:
        errores.append(f'{m}: filas {s:,.0f} vs Total general {t:,.0f}')
    g = (-vals[m] * 1e6).groupby(body['CanalVta']).sum()
    for c, v in g.items():
        if abs(v) >= 0.005:
            filas.append({'mes': str(m), 'canal': c, 'dev': round(float(v), 2)})

json.dump(filas, open(os.path.join(out, 'devoluciones.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
tm = {str(m): round(-float(pd.to_numeric(tot[m], errors='coerce').fillna(0).iloc[0]) * 1e6, 2) for m in meses}
json.dump([{'archivo': os.path.basename(arch), 'hoja': 'BASE', 'primer_mes': str(meses[0]), 'ultimo_mes': str(meses[-1]),
            'total_por_mes': tm, 'validacion': 'OK' if not errores else 'FALLÓ', 'errores': errores}],
          open(os.path.join(out, 'devoluciones_estado.json'), 'w'), ensure_ascii=False, indent=1)
print('validación', 'OK' if not errores else errores, '| filas', len(filas), '| meses', meses[0], '→', meses[-1])
