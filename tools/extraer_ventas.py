"""Tablero Supply Chain Don Maíz · Venta efectiva mensual por canal.
Lee el Excel de venta efectiva (copia en valores del TCV: columna CanalVta y una columna por mes AAAAMM; puede venir con el detalle de
línea, cliente, sucursal y referencia, o resumido solo por canal), sin modificarlo.
Uso: python -I extraer_ventas.py ARCHIVO.xlsx CARPETA_SALIDA [venta_mensual.json]
Genera ventas.json (una fila por mes y canal: mes, canal, venta) y ventas_estado.json.
Valida: la suma de las filas = la fila 'Total general' en cada mes; y, si se pasa venta_mensual.json (tabla del gerente), que los meses
cerrados que están en las dos fuentes sean iguales. Si algo no cuadra: 'NO PUBLICAR'.
(Copia del asset 12051b834f449733496acf401616cbf7 del 12-nov-2026, guardada en el repositorio el 28-dic-2026.)"""
import sys, os, json, datetime as dt, zipfile, re
import pandas as pd
xl, out = sys.argv[1], sys.argv[2]; ref = sys.argv[3] if len(sys.argv) > 3 else None
d = pd.read_excel(xl, engine='calamine')
d.columns = [str(c).strip() for c in d.columns]
meses = [c for c in d.columns if re.fullmatch(r'20\d{4}', c)]
if 'CanalVta' not in d.columns or not meses: sys.exit('NO PUBLICAR: el archivo no tiene la columna CanalVta y columnas de mes AAAAMM')
claves = [c for c in d.columns if c not in meses and c != 'Total general']
es_total = d[claves].astype(str).apply(lambda s: s.str.strip().str.lower().eq('total general')).any(axis=1)
tot, det = d[es_total], d[~es_total]
err = []
if len(tot) != 1: err.append(f'Se esperaba una fila Total general y hay {len(tot)}')
for m in meses: det[m] = pd.to_numeric(det[m], errors='coerce').fillna(0)
enteros = all((det[m] % 1 == 0).all() for m in meses)
TOL = max(1.0, 0.5 * len(det)) if enteros else 1.0
if len(tot) == 1:
    for m in meses:
        t = float(pd.to_numeric(tot[m].iloc[0], errors='coerce') or 0)
        if abs(det[m].sum() - t) > TOL: err.append(f'{m}: suma de filas {det[m].sum():,.0f} ≠ Total general {t:,.0f}')
det = det[det.CanalVta.notna()]
g = det.groupby('CanalVta')[meses].sum()
rows = [dict(mes=m, canal=str(c).strip().upper(), venta=round(float(g.loc[c, m]), 2)) for m in meses for c in g.index if abs(g.loc[c, m]) > 0.004]
if ref:
    vm = {str(r['mes']): float(r['venta']) for r in json.load(open(ref))}
    for m in meses[:-1]:
        if m in vm and abs(det[m].sum() - vm[m]) > TOL: err.append(f'{m}: venta {det[m].sum():,.0f} ≠ tabla del gerente {vm[m]:,.0f}')
core = zipfile.ZipFile(xl).read('docProps/core.xml').decode()
mm = re.search(r'<dcterms:modified[^>]*>([^<]+)<', core)
guardado = (dt.datetime.fromisoformat(mm.group(1).replace('Z', '+00:00')) - dt.timedelta(hours=5)).strftime('%Y-%m-%d %H:%M') if mm else None
estado = dict(archivo=os.path.basename(xl), guardado=guardado, primer_mes=meses[0], ultimo_mes=meses[-1],
              venta_ultimo_mes=round(float(det[meses[-1]].sum()), 2), validacion='OK' if not err else 'ERROR')
os.makedirs(out, exist_ok=True)
json.dump(rows, open(os.path.join(out, 'ventas.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(estado, open(os.path.join(out, 'ventas_estado.json'), 'w'), ensure_ascii=False)
print(json.dumps(estado, ensure_ascii=False, indent=1), len(rows), 'filas')
if err: print('\n'.join(err)); sys.exit('NO PUBLICAR: las cifras no cuadran')
