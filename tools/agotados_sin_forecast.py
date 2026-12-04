"""Tablero Supply Chain Don Maíz · regla del usuario (4-dic-2026): desde diciembre de 2026, el nivel de servicio y los agotados
no cuentan las referencias que no tienen forecast en el mes (suma del mes en la hoja Forecast = 0 o no están).
Uso: python -I agotados_sin_forecast.py CARPETA_AGOTADOS Forecast.xlsx [--desde 2026-12]
Lee CARPETA/agotados.json y CARPETA/agotados_estado.json (salida de extraer_agotados.py), quita las filas de esos meses cuya referencia no
tiene forecast, y reescribe los dos archivos. En el estado deja 'sin_forecast' (lo quitado por mes y referencia) y recalcula total y filas.
Si el forecast no tiene la columna de un mes que trae el archivo: 'NO PUBLICAR'."""
import sys, os, json, pandas as pd
carp, fc = sys.argv[1], sys.argv[2]
DESDE = sys.argv[sys.argv.index('--desde') + 1] if '--desde' in sys.argv else '2026-12'
def ref(x):
    t = str(x).strip()
    try: return str(int(float(t)))
    except Exception: return t
f = pd.read_excel(fc, 'Forecast', dtype=str); f['ref'] = f.Cod.map(ref)
rows = json.load(open(os.path.join(carp, 'agotados.json')))
est = json.load(open(os.path.join(carp, 'agotados_estado.json')))
meses = sorted({str(r['mes']) for r in rows if f"{str(r['mes'])[:4]}-{str(r['mes'])[4:]}" >= DESDE})
con, err = {}, []
for m in meses:
    am = f'{m[:4]}-{m[4:]}'
    if am not in f.columns: err.append(f'El forecast no tiene la columna {am}'); continue
    con[m] = set(f[pd.to_numeric(f[am], errors='coerce').fillna(0) > 0].ref)
quit, quedan = {}, []
for r in rows:
    m = str(r['mes'])
    if m in con and r['ref'] not in con[m]:
        k = f"{m}|{r['ref']}"; quit[k] = round(quit.get(k, 0) + r['v'], 2)
    else: quedan.append(r)
e = est[0]
e['sin_forecast'] = dict(desde=DESDE.replace('-', ''), quitado=quit, total_quitado=round(sum(quit.values()), 2))
e['filas'] = len(quedan); e['total'] = round(sum(r['v'] for r in quedan), 2)
e['sin_clasificar'] = round(sum(r['v'] for r in quedan if r['seg'] == 'SIN CLASIFICAR'), 2)
json.dump(quedan, open(os.path.join(carp, 'agotados.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(est, open(os.path.join(carp, 'agotados_estado.json'), 'w'), ensure_ascii=False)
print(f'Quitado por no tener forecast: {len(quit)} referencia-mes, ${sum(quit.values()):,.0f}')
for k, v in sorted(quit.items(), key=lambda kv: -kv[1]): print(f'  {k}: ${v:,.0f}')
if err: print('\n'.join(err)); sys.exit('NO PUBLICAR: falta el forecast de algún mes')
print('ok')
