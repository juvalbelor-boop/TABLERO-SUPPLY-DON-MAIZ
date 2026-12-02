"""Tablero Supply Chain Don Maíz · arma el archivo de venta efectiva a partir del TCV (hoja "Canal"), sin tocar el original.
Uso: python -I tcv_a_ventas.py "TCV JB.xlsx" "SALIDA/Venta_Efectiva_liviana.xlsx"
La hoja "Canal" del TCV es una tabla dinámica de Power BI: filas CanalVta, columnas PeriodoVta (AAAAMM), valores Suma de VentasMil
(arreglada así el 2-dic-2026; antes la venta se subía aparte en Venta_Efectiva_liviana.xlsx).
Escribe el mismo formato que usa extraer_ventas.py: columna CanalVta, una columna por mes desde 202401 y la fila 'Total general'.
Valida: cada mes, la suma de los canales = Total general de la tabla dinámica. Si no cuadra: 'NO PUBLICAR'."""
import sys, os, re, pandas as pd, openpyxl
src, out = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
if 'Canal' not in wb.sheetnames: sys.exit('NO PUBLICAR: el TCV no tiene la hoja "Canal"')
rows = list(wb['Canal'].iter_rows(values_only=True))
hi = next((i for i, r in enumerate(rows) if r and str(r[0]).strip() in ('Etiquetas de fila', 'CanalVta')), None)
if hi is None: sys.exit('NO PUBLICAR: no encontré la tabla de la hoja "Canal" (fila "Etiquetas de fila")')
if not any(r and 'VentasMil' in str(r[0]) for r in rows[max(0, hi - 2):hi]): sys.exit('NO PUBLICAR: la hoja "Canal" no muestra Suma de VentasMil')
per = [str(x).strip() if x is not None else '' for x in rows[hi][1:]]
cols = [(j, p) for j, p in enumerate(per) if re.fullmatch(r'20\d{4}', p) and p >= '202401']
if not cols: sys.exit('NO PUBLICAR: la hoja "Canal" no tiene los meses en columnas (PeriodoVta)')
det, tot = [], None
for r in rows[hi + 1:]:
    if not r or r[0] is None and all(x is None for x in r[1:]): continue
    nom = '' if r[0] is None else str(r[0]).strip()
    vals = [float(r[1 + j]) if isinstance(r[1 + j], (int, float)) else 0.0 for j, _ in cols]
    if nom.lower() == 'total general': tot = vals
    else: det.append([nom or '0'] + vals)
if tot is None: sys.exit('NO PUBLICAR: la hoja "Canal" no tiene fila Total general')
d = pd.DataFrame(det, columns=['CanalVta'] + [p for _, p in cols])
err = [f'{p}: canales {d[p].sum():,.2f} ≠ Total general {t:,.2f}' for (_, p), t in zip(cols, tot) if abs(d[p].sum() - t) > 1]
d.loc[len(d)] = ['Total general'] + tot
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
d.to_excel(out, index=False)
print(f'{len(det)} canales · meses {cols[0][1]} a {cols[-1][1]} · último mes {tot[-1]:,.0f}')
if err: print('\n'.join(err)); sys.exit('NO PUBLICAR: la hoja "Canal" no cuadra')
print('ok')
