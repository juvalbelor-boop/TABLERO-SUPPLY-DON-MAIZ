"""Tablero Supply Chain Don Maíz · Presupuesto (cuota) de ventas del mes.
Lee el Excel 'Cuota Ventas por día <MES>' (hoja FORMATO TI: columnas Fecha / C.V x dia; total en J2 y F2), sin modificarlo.
Uso: python -I extraer_presupuesto.py ARCHIVO.xlsx CARPETA_SALIDA
Genera presupuesto.json (una fila por día: fecha, cuota) y presupuesto_estado.json (mes, presupuesto del mes, archivo).
Valida: suma de la cuota por día = total del mes (J2) = total por canal (F2) = Total general de CV GERENCIA. Si no cuadra: 'NO PUBLICAR'."""
import sys, os, json, datetime as dt, openpyxl
xl, out = sys.argv[1], sys.argv[2]
wb = openpyxl.load_workbook(xl, data_only=True, read_only=True)
ws = wb['FORMATO TI']; rows = list(ws.iter_rows(values_only=True))
err = []
if isinstance(rows[0][8], (int, float)) and rows[1][6] == 'Fecha':
    tot_j, tot_f = rows[0][8], rows[0][4]
    dias = [(r[6], r[8]) for r in rows[2:] if isinstance(r[6], dt.datetime) and r[8] is not None]
else:
    tot_j, tot_f = rows[1][9], rows[1][5]
    dias = [(r[7], r[9]) for r in rows[3:] if isinstance(r[7], dt.datetime) and r[9] is not None]
suma = sum(float(c) for _, c in dias)
if abs(suma - float(tot_j)) > 1: err.append(f'Suma por día {suma:,.0f} ≠ total J2 {tot_j:,.0f}')
if abs(float(tot_f) - float(tot_j)) > 1: err.append(f'Total por canal F2 {tot_f:,.0f} ≠ total por día J2 {tot_j:,.0f}')
if 'CV GERENCIA' in wb.sheetnames:
    tg = [r for r in wb['CV GERENCIA'].iter_rows(values_only=True) if r and r[0] == 'Total general']
    if tg and abs(float(tg[0][4]) - float(tot_j)) > 1: err.append(f'CV GERENCIA Total general {tg[0][4]:,.0f} ≠ {tot_j:,.0f}')
meses = {d.strftime('%Y%m') for d, _ in dias}
if len(meses) != 1: err.append('Las fechas no son de un solo mes: ' + str(sorted(meses)))
filas = [dict(fecha=d.strftime('%Y-%m-%d'), cuota=float(c)) for d, c in sorted(dias)]
mod = openpyxl.load_workbook(xl, read_only=True).properties.modified
estado = dict(archivo=os.path.basename(xl), guardado=(mod - dt.timedelta(hours=5)).strftime('%Y-%m-%d') if mod else None,
              mes=sorted(meses)[0] if meses else None, presupuesto_mes=float(tot_j), dias_con_cuota=sum(1 for f in filas if f['cuota'] > 0),
              validacion='OK' if not err else 'ERROR')
os.makedirs(out, exist_ok=True)
json.dump(filas, open(os.path.join(out, 'presupuesto.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(estado, open(os.path.join(out, 'presupuesto_estado.json'), 'w'), ensure_ascii=False)
print(json.dumps(estado, ensure_ascii=False, indent=1))
if err: print('\n'.join(err)); sys.exit('NO PUBLICAR: las cifras no cuadran con el Excel')
