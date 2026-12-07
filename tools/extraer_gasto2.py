"""Tablero Supply Chain Don Maíz · Gasto logístico, formato del 7-dic-2026 (archivo Gasto_Logistico_2026.xlsx, carpeta 2_Configuracion).
Hojas:
- "Gasto X TON": filas Presupuesto, Real, Ton ppto, Ton real, Gasto x Ton Ppto, Gasto x Ton Real, KILOS FACTURADOS, GASTO X TON FACTURADA…;
  columnas = meses ene-26 … dic-26 (B a M).
- "Gasto Venta": MES, VENTA NETA, GASTO LOGISTICO, % (= gasto ÷ venta), desde ene-2025.
Uso: python -I extraer_gasto2.py ARCHIVO.xlsx CARPETA_SALIDA gasto_publicado.json
Genera gasto.json (mismo formato de antes: mes, ppto, fcst, real, xton_fact, xton_efec, ton_real, ton_ppto, xton_ppto) y gasto_estado.json
(con la lista 'venta': mes, venta, gasto, pct). El archivo nuevo no trae forecast: 'fcst' se conserva del gasto.json publicado.
Valida contra las celdas del Excel: gasto por tonelada (real ÷ ton), gasto por tonelada facturada, % gasto/venta, y que el gasto de la hoja
Gasto Venta de 2026 sea el Real de Gasto X TON. Si algo no cuadra: 'NO PUBLICAR'."""
import sys, os, json, datetime as dt, zipfile, re, openpyxl
xl, out, pub = sys.argv[1], sys.argv[2], sys.argv[3]
wb = openpyxl.load_workbook(xl, data_only=True)
err = []
def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None
# --- Gasto X TON
ws = wb['Gasto X TON']; F = {}
for r in ws.iter_rows(min_row=1, max_row=40, max_col=14, values_only=True):
    if r[0] is not None: F[str(r[0]).strip().upper()] = [num(v) for v in r[1:13]]
def fila(*nom):
    for n in nom:
        if n in F: return F[n]
    err.append('Falta la fila ' + nom[0]); return [None] * 12
ppto, real, tonp, tonr = fila('PRESUPUESTO'), fila('REAL'), fila('TON PPTO'), fila('TON REAL')
xp, xr = fila('GASTO X TON PPTO'), fila('GASTO X TON REAL')
kil, xf = fila('KILOS FACTURADOS'), fila('GASTO X TON FACTURADA')
anterior = {str(r['mes']): r for r in json.load(open(pub))}
rows = []
for i in range(12):
    mes = f'2026{i + 1:02d}'; re_ = real[i] if real[i] else None
    kf = kil[i] if kil[i] and kil[i] > 0 else None
    r = dict(mes=mes, ppto=ppto[i], fcst=anterior.get(mes, {}).get('fcst', ppto[i]), real=re_,
             xton_fact=(re_ / (kf / 1000)) if re_ and kf else None, xton_efec=(re_ / tonr[i]) if re_ and tonr[i] else None,
             ton_real=tonr[i], ton_ppto=tonp[i], xton_ppto=(ppto[i] / tonp[i]) if ppto[i] and tonp[i] else None)
    # Validación contra las celdas calculadas por el Excel
    if re_ and xr[i] and abs(r['xton_efec'] - xr[i]) > 0.5: err.append(f'{mes}: gasto x ton real {r["xton_efec"]:,.0f} ≠ Excel {xr[i]:,.0f}')
    if re_ and xf[i] and abs(r['xton_fact'] - xf[i]) > 0.5: err.append(f'{mes}: gasto x ton facturada {r["xton_fact"]:,.0f} ≠ Excel {xf[i]:,.0f}')
    if xp[i] and r['xton_ppto'] and abs(r['xton_ppto'] - xp[i]) > 0.5: err.append(f'{mes}: gasto x ton ppto ≠ Excel')
    rows.append(r)
# --- Gasto Venta
wv = wb['Gasto Venta']; venta = []
for r in wv.iter_rows(min_row=2, max_col=4, values_only=True):
    if not isinstance(r[0], dt.datetime) or r[1] is None or r[2] is None: continue
    mes = r[0].strftime('%Y%m'); v, g = float(r[1]), float(r[2]); pct = g / v
    if r[3] is not None and abs(pct - float(r[3])) > 1e-9: err.append(f'{mes}: % gasto/venta {pct:.4%} ≠ Excel {float(r[3]):.4%}')
    if mes.startswith('2026'):
        rr = rows[int(mes[4:]) - 1]['real']
        if rr is None or abs(rr - g) > 1: err.append(f'{mes}: gasto de Gasto Venta {g:,.0f} ≠ Real de Gasto X TON {rr}')
    venta.append(dict(mes=mes, venta=round(v, 2), gasto=round(g, 2), pct=pct))
con = [r for r in rows if r['real']]
mm = re.search(r'<dcterms:modified[^>]*>([^<]+)<', zipfile.ZipFile(xl).read('docProps/core.xml').decode())
guardado = (dt.datetime.fromisoformat(mm.group(1).replace('Z', '+00:00')) - dt.timedelta(hours=5)).strftime('%Y-%m-%d') if mm else None
def acum(anio, hasta):
    s = [x for x in venta if x['mes'][:4] == anio and x['mes'][4:] <= hasta]
    return dict(meses=len(s), venta=sum(x['venta'] for x in s), gasto=sum(x['gasto'] for x in s), pct=(sum(x['gasto'] for x in s) / sum(x['venta'] for x in s)) if s else None)
ult_v = max((x['mes'] for x in venta), default=None)
estado = dict(archivo=os.path.basename(xl), guardado=guardado, ultimo_mes_real=con[-1]['mes'] if con else None, meses_real=len(con),
              real_acum=round(sum(r['real'] for r in con), 2), ppto_acum=round(sum(r['ppto'] for r in con), 2),
              prom_real=round(sum(r['real'] for r in con) / len(con), 2) if con else None,
              venta=venta, venta_ultimo_mes=ult_v,
              venta_acum=dict(actual=acum(ult_v[:4], ult_v[4:]), anterior=acum(str(int(ult_v[:4]) - 1), ult_v[4:])) if ult_v else None,
              forecast='El archivo no trae forecast: se conserva el del archivo anterior (ANALISIS 2026 Gasto Logistico total).',
              validacion='OK' if not err else 'ERROR')
os.makedirs(out, exist_ok=True)
json.dump(rows, open(os.path.join(out, 'gasto.json'), 'w'), ensure_ascii=False)
json.dump(estado, open(os.path.join(out, 'gasto_estado.json'), 'w'), ensure_ascii=False)
print(json.dumps({k: v for k, v in estado.items() if k != 'venta'}, ensure_ascii=False, indent=1))
if err: print('\n'.join(err)); sys.exit('NO PUBLICAR: el gasto no cuadra con el Excel')
