"""Tablero Supply Chain Don Maíz · arma el archivo liviano de nivel de servicio a partir del TCV (TCV_DM_1_1.xlsx), sin tocar el original.
Uso: python -I tcv_a_ns.py TCV_DM_1_1.xlsx "SALIDA/Nivel de servicio por canal.xlsx"
Lee la tabla dinámica de la hoja "Nivel de Servicio Cliente" (AñoFacturaNS, MesEntregaLetrasNSNC, Bodega, CANAL, RasonSocialNS, CodReferencia,
DescReferencia, Suma de Cant_Facturada, Suma de Cant_Pedida, NSCA, Suma de Cant_Pendiente, Suma de ValorFacturadoPedido, NSVA, Suma de Vlr_Pendiente,
con fila Total general) y escribe un Excel con dos hojas, igual al formato que ya usan los procesos:
  - "Nivel de Servicio": sin bodega (año, mes, canal, cliente, referencia), agrupado; NSCA = facturada ÷ pedida y NSVA = valor facturado ÷ valor pedido,
    con valor pedido = Σ (ValorFacturadoPedido ÷ NSVA) fila a fila (Vlr_Pendiente si NSVA = 0), así extraer_ns.py da lo mismo que con el detalle.
  - "Hoja2": con bodega, tal cual el TCV (la usa extraer_ritmo.py).
Valida: la suma de las filas = Total general del TCV (cantidades y valores). Avisa si la tabla trae un solo canal (filtro de CANAL puesto).
Opcional (regla del usuario, 4-dic-2026): --sin-forecast Forecast.xlsx --desde 2026-12 → desde ese mes, la hoja "Nivel de Servicio" deja por fuera las
referencias que no tienen forecast en el mes (suma del mes en la hoja Forecast = 0 o no están). Hoja2 (ritmo) queda completa. Escribe al lado
"sin_forecast.json" con lo que se quitó por mes y referencia."""
import sys, os, json, pandas as pd, openpyxl
src, out = sys.argv[1], sys.argv[2]
FC = sys.argv[sys.argv.index('--sin-forecast') + 1] if '--sin-forecast' in sys.argv else None
DESDE = sys.argv[sys.argv.index('--desde') + 1] if '--desde' in sys.argv else '2026-12'
MESES = {m: i + 1 for i, m in enumerate(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'])}
def ref(x):
    t = str(x).strip()
    try: return str(int(float(t)))
    except Exception: return t
wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
if 'Nivel de Servicio Cliente' not in wb.sheetnames: sys.exit('NO PUBLICAR: el TCV no tiene la hoja "Nivel de Servicio Cliente"')
rows = list(wb['Nivel de Servicio Cliente'].iter_rows(values_only=True))
hi = next(i for i, r in enumerate(rows) if r and str(r[0]).strip() == 'AñoFacturaNS')
head = [str(x).strip() for x in rows[hi] if x is not None]
d = pd.DataFrame([r[:len(head)] for r in rows[hi + 1:]], columns=head)
d = d[d.iloc[:, 0].notna()]
es_tot = d.iloc[:, 0].astype(str).str.strip().str.upper().str.startswith('TOTAL'); tot = d[es_tot]; d = d[~es_tot].copy()
N = ['Suma de Cant_Facturada', 'Suma de Cant_Pedida', 'Suma de Cant_Pendiente', 'Suma de ValorFacturadoPedido', 'NSVA', 'Suma de Vlr_Pendiente']
for c in N: d[c] = pd.to_numeric(d[c]).fillna(0)
err = []
if len(tot) != 1: err.append('No encontré la fila Total general')
else:
    t = tot.iloc[0]
    for c in ['Suma de Cant_Facturada', 'Suma de Cant_Pedida', 'Suma de ValorFacturadoPedido', 'Suma de Vlr_Pendiente']:
        if abs(d[c].sum() - float(t[c])) > 1: err.append(f'{c}: filas {d[c].sum():,.0f} ≠ Total general {float(t[c]):,.0f}')
canales = sorted(d.CANAL.dropna().astype(str).unique())
if len(canales) <= 1: err.append(f'La tabla trae un solo canal ({", ".join(canales)}): quite el filtro de CANAL en la hoja "Nivel de Servicio Cliente" del TCV')
d['vp'] = [vf / nv if nv > 0 else vpd for vf, nv, vpd in zip(d['Suma de ValorFacturadoPedido'], d['NSVA'], d['Suma de Vlr_Pendiente'])]
h2 = pd.concat([d[head], tot[head]])          # Hoja2 completa (ritmo), antes de cualquier filtro
quitado = []
if FC:
    f = pd.read_excel(FC, 'Forecast', dtype=str); f['ref'] = f.Cod.map(ref)
    d['_am'] = [f"{str(a).strip()[:4]}-{MESES.get(str(m).strip().lower(), 0):02d}" for a, m in zip(d['AñoFacturaNS'], d['MesEntregaLetrasNSNC'])]
    d['_ref'] = d.CodReferencia.map(ref); fuera = pd.Series(False, index=d.index)
    for am in sorted(x for x in d._am.unique() if x >= DESDE):
        if am not in f.columns: err.append(f'El forecast no tiene la columna {am}: no se puede saber qué referencias tienen forecast ese mes'); continue
        con = set(f[pd.to_numeric(f[am], errors='coerce').fillna(0) > 0].ref)
        m = (d._am == am) & ~d._ref.isin(con); fuera |= m
        for r, x in d[m].groupby('_ref'):
            quitado.append(dict(mes=am.replace('-', ''), ref=r, desc=' '.join(str(x.DescReferencia.iloc[0]).split()), ped=float(x['Suma de Cant_Pedida'].sum()),
                                fact=float(x['Suma de Cant_Facturada'].sum()), vf=round(float(x['Suma de ValorFacturadoPedido'].sum()), 2), vp=round(float(x.vp.sum()), 2)))
    d = d[~fuera].drop(columns=['_am', '_ref'])
    json.dump(quitado, open(os.path.join(os.path.dirname(os.path.abspath(out)), 'sin_forecast.json'), 'w'), ensure_ascii=False)
    print(f'Sin forecast desde {DESDE}: {len(quitado)} referencia-mes quitadas, {sum(q["ped"] for q in quitado):,.0f} unidades pedidas')
K = ['AñoFacturaNS', 'MesEntregaLetrasNSNC', 'CANAL', 'RasonSocialNS', 'CodReferencia', 'DescReferencia']
g = d.groupby(K, dropna=False, sort=False)[['Suma de Cant_Facturada', 'Suma de Cant_Pedida', 'Suma de Cant_Pendiente', 'Suma de ValorFacturadoPedido', 'vp', 'Suma de Vlr_Pendiente']].sum().reset_index()
g['NSCA'] = [f / p if p else 0 for f, p in zip(g['Suma de Cant_Facturada'], g['Suma de Cant_Pedida'])]
g['NSVA'] = [vf / vp if vp else 0 for vf, vp in zip(g['Suma de ValorFacturadoPedido'], g['vp'])]
g = g[K + ['Suma de Cant_Facturada', 'Suma de Cant_Pedida', 'NSCA', 'Suma de Cant_Pendiente', 'Suma de ValorFacturadoPedido', 'NSVA', 'Suma de Vlr_Pendiente']]
tf, tp, tvf, tvp = d['Suma de Cant_Facturada'].sum(), d['Suma de Cant_Pedida'].sum(), d['Suma de ValorFacturadoPedido'].sum(), d['vp'].sum()
g.loc[len(g)] = ['Total general', None, None, None, None, None, tf, tp, tf / tp if tp else 0, d['Suma de Cant_Pendiente'].sum(), tvf,
                 float(tot.iloc[0]['NSVA']) if len(tot) and not quitado else (tvf / tvp if tvp else 0), d['Suma de Vlr_Pendiente'].sum()]
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
with pd.ExcelWriter(out, engine='openpyxl') as w:
    g.to_excel(w, sheet_name='Nivel de Servicio', index=False)
    h2.to_excel(w, sheet_name='Hoja2', index=False)
print(f'filas con bodega {len(d):,} · sin bodega {len(g) - 1:,} · canales {", ".join(canales)} · último {d.iloc[-1, 0]} {d.iloc[-1, 1]}')
if err: print('\n'.join(err)); sys.exit('NO PUBLICAR: revisar el TCV')
print('ok')
