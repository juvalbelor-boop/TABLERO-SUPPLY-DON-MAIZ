"""Tablero Supply Chain Don Maíz · programación de la semana por referencia, día y turno (23-dic-2026, pedido del usuario).

Lee del OTIF (copia, solo lectura):
  - DIAS: la programación (Fecha, LINEA, SKU, descripción, NOCHE / MAÑANA / TARDE PAQUETES, Semana, Segmento,
    Linea Siesa, Categoria, Dia). Una fila por día, horno y referencia; se abre en un renglón por turno con cantidad.
  - SIESA: lo producido (Fecha inicio, Item O.P. Referencia, Cant. Completa, O.P. Referencia1 = turno TM/TT/TN,
    Desc. C. Trabajo = horno, Semana, Segmento, Categoria, Dia).
Real de un renglón = Cant. Completa de SIESA del mismo día, referencia y turno (todas las órdenes y hornos de ese
turno). Lo que SIESA tiene y DIAS no tenía programado sale como "No programado".

Noches (regla del usuario, 23-dic-2026): la noche se cuenta en el día en que EMPIEZA (la que planta, SIESA y DIAS fechan
el martes, de 10 p. m. del lunes a 6 a. m. del martes, es del lunes). Se corre un día hacia atrás, en el plan y en el real; la
noche que fechan el lunes (empieza el domingo) queda en el domingo, en la semana anterior.

Estado: día ya pasado → Cumplido (real ≥ programado), Corto (real < programado) o No hecho (real 0);
día de hoy → En curso (con real) o Pendiente; días que vienen, o sin reporte de SIESA todavía → Pendiente.
Validación: la suma de los turnos de cada fila de DIAS debe dar su TOTAL PQTES PROGRAMADOS, y el real del archivo
debe ser igual a la Cant. Completa de SIESA de esas semanas.

Uso: python -I extraer_programa.py OTIF.xlsx SALIDA/ [--hoy AAAA-MM-DD] [--semanas N]
     → programa.json (últimas N semanas con programa, por defecto 2) y programa_estado.json
"""
import argparse, collections, datetime as dt, json, os, re, sys
import openpyxl

ap = argparse.ArgumentParser()
ap.add_argument('otif'); ap.add_argument('salida')
ap.add_argument('--hoy', default=dt.date.today().isoformat())
ap.add_argument('--semanas', type=int, default=2)
a = ap.parse_args()
os.makedirs(a.salida, exist_ok=True)
HOY = a.hoy
TURNOS = (('Noche', 6, 'TN'), ('Mañana', 8, 'TM'), ('Tarde', 10, 'TT'))
TURNO_DE = {'TN': 'Noche', 'TM': 'Mañana', 'TT': 'Tarde'}
DIAS_SEM = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

def fecha(v):
    if isinstance(v, dt.datetime): return v.date().isoformat()
    if isinstance(v, dt.date): return v.isoformat()
    return None

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return 0.0

def ref(v):
    s = str(v).strip() if v is not None else ''
    return s[:-2] if s.endswith('.0') else s

def menos1(f):
    return (dt.date.fromisoformat(f) - dt.timedelta(days=1)).isoformat()

def lunes(f):
    d = dt.date.fromisoformat(f); return (d - dt.timedelta(days=d.weekday())).isoformat()

def horno(v, linea=None):
    s = str(v or '').strip()
    if s.upper().startswith(('HORNO', 'LINEA', 'LÍNEA', 'SALSA')): return s.title()
    l = str(linea or '').strip().upper()   # DIAS: LINEA 'H2' cuando la orden aún no existe en SIESA
    if l[:1] == 'H' and l[1:].isdigit(): return 'Horno ' + l[1:]
    return l.title() if l else s.title()

wb = openpyxl.load_workbook(a.otif, read_only=True, data_only=True)
dias = [r for r in wb['DIAS'].iter_rows(min_row=2, values_only=True) if r and fecha(r[0])]
siesa = [r for r in wb['SIESA'].iter_rows(min_row=2, values_only=True) if r and r[0] and fecha(r[2])]

# 29-dic-2026 (usuario): la noche se MUESTRA en el día en que empieza, pero queda en la semana de la fecha de planta/Siesa (día en que termina).
# Así la noche del domingo 10 p. m. (que abre la semana) sale como Domingo dentro de la semana que empieza el lunes siguiente.
semanas = sorted({lunes(fecha(r[0])) for r in dias if fecha(r[0])})[-a.semanas:]
errores = []
filas = []
plan_keys = set()
for r in dias:
    f0 = fecha(r[0]); rf = ref(r[2]); tot = num(r[4])
    if lunes(f0) not in semanas: continue
    suma = sum(num(r[c]) for _, c, _ in TURNOS)
    if abs(suma - tot) > 0.5:
        errores.append(f'DIAS {f} {r[1]} {rf}: turnos {suma:.0f} ≠ total {tot:.0f}')
    for nombre, c, cod in TURNOS:
        q = num(r[c])
        if q <= 0: continue
        f = menos1(f0) if nombre == 'Noche' else f0; s = lunes(f0)
        if s not in semanas: continue
        filas.append({'s': s, 'f': f, 'dia': DIAS_SEM[dt.date.fromisoformat(f).weekday()], 'turno': nombre,
                      'horno': horno(None, r[1]) if re.fullmatch(r'H\d+', str(r[1] or '').strip().upper()) else horno(r[19], r[1]), 'ref': rf, 'desc': str(r[3] or '').strip(), 'seg': str(r[18] or '').strip(),
                      'cat': str(r[34] or '').strip(), 'prog': q})
        plan_keys.add((f, rf, nombre))

real = collections.defaultdict(float); real_h = collections.defaultdict(float); info = {}
for r in siesa:
    tu = TURNO_DE.get(str(r[16] or '').strip().upper(), 'Sin turno'); f = menos1(fecha(r[2])) if tu == 'Noche' else fecha(r[2]); s = lunes(fecha(r[2]))
    if s not in semanas: continue
    k = (f, ref(r[1]), tu)
    real[k] += num(r[7]); real_h[k + (horno(r[5]),)] += num(r[7])
    info.setdefault(k, {'s': s, 'horno': horno(r[5]), 'desc': str(r[4] or '').split(' ', 1)[-1].strip(), 'seg': str(r[23] or '').strip(),
                        'cat': str(r[25] or '').strip(), 'dia': DIAS_SEM[dt.date.fromisoformat(f).weekday()]})

# reparte el real de un turno entre los renglones del plan de ese turno (cuando hay dos hornos con la misma ref)
cuenta = collections.Counter((x['f'], x['ref'], x['turno']) for x in filas)
progk = collections.defaultdict(float)
for x in filas: progk[(x['f'], x['ref'], x['turno'])] += x['prog']
# 28-dic-2026: el real se cruza por horno (SIESA trae el horno de cada orden); lo de un horno que no estaba en el plan de ese
# turno sale como "No programado" en ese horno. Si en el turno ningún renglón del plan coincide por horno, se reparte como antes.
plan_h = {(x['f'], x['ref'], x['turno'], x['horno']) for x in filas}
por_horno = {k[:3] for k in real_h if k in plan_h}
for x in filas:
    k = (x['f'], x['ref'], x['turno'])
    if k in por_horno: x['real'] = round(real_h.get(k + (x['horno'],), 0.0), 2)
    else: x['real'] = round(real.get(k, 0.0) * (x['prog'] / progk[k]) if progk[k] else 0.0, 2)
for k4, v in real_h.items():
    k = k4[:3]
    if k not in por_horno or k4 in plan_h or v <= 0: continue
    i = info[k]
    filas.append({'s': i['s'], 'f': k[0], 'dia': i['dia'] or DIAS_SEM[dt.date.fromisoformat(k[0]).weekday()], 'turno': k[2], 'horno': k4[3],
                  'ref': k[1], 'desc': i['desc'], 'seg': i['seg'], 'cat': i['cat'], 'prog': 0.0, 'real': round(v, 2)})
for k, v in real.items():
    if k in plan_keys or v <= 0: continue
    i = info[k]
    filas.append({'s': i['s'], 'f': k[0], 'dia': i['dia'] or DIAS_SEM[dt.date.fromisoformat(k[0]).weekday()], 'turno': k[2], 'horno': i['horno'],
                  'ref': k[1], 'desc': i['desc'], 'seg': i['seg'], 'cat': i['cat'], 'prog': 0.0, 'real': round(v, 2)})

SIESA_HASTA = max((fecha(r[2]) for r in siesa), default='')
rep = lambda x: (dt.date.fromisoformat(x['f']) + dt.timedelta(days=1)).isoformat() if x['turno'] == 'Noche' else x['f']
for x in filas:
    x['falt'] = round(max(x['prog'] - x['real'], 0.0), 2)
    if x['prog'] == 0: x['estado'] = 'No programado'
    elif x['f'] > HOY or (rep(x) > SIESA_HASTA and x['real'] <= 0): x['estado'] = 'Pendiente'  # sin reporte de Siesa todavía (la noche se reporta el día siguiente)
    elif x['f'] == HOY: x['estado'] = 'En curso' if x['real'] > 0 else 'Pendiente'
    elif x['real'] >= x['prog']: x['estado'] = 'Cumplido'
    elif x['real'] <= 0: x['estado'] = 'No hecho'
    else: x['estado'] = 'Corto'

orden = {'Mañana': 0, 'Tarde': 1, 'Noche': 2, 'Sin turno': 3}  # la noche empieza a las 10 p. m.: va al final del día
filas.sort(key=lambda x: (x['f'], orden.get(x['turno'], 9), x['horno'], x['ref']))

# validación del real contra SIESA
tot_siesa = sum(num(r[7]) for r in siesa if lunes(fecha(r[2])) in semanas)
tot_real = sum(x['real'] for x in filas)
if abs(tot_siesa - tot_real) > 1:
    errores.append(f'real {tot_real:,.0f} ≠ SIESA {tot_siesa:,.0f}')

json.dump(filas, open(os.path.join(a.salida, 'programa.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
porsem = {s: {'prog': round(sum(x['prog'] for x in filas if x['s'] == s)), 'real': round(sum(x['real'] for x in filas if x['s'] == s)),
              'falta': round(sum(x['falt'] for x in filas if x['s'] == s))} for s in semanas}
est = [{'archivo': os.path.basename(a.otif), 'hoy': HOY, 'semanas': semanas, 'siesa_hasta': max((fecha(r[2]) for r in siesa), default=None),
        'plan_hasta': max((x['f'] for x in filas if x['prog'] > 0), default=None), 'por_semana': porsem,
        'validacion': 'OK' if not errores else 'FALLÓ', 'errores': errores[:20]}]
json.dump(est, open(os.path.join(a.salida, 'programa_estado.json'), 'w'), ensure_ascii=False, indent=1)
print('validación', 'OK' if not errores else errores[:5], '| filas', len(filas), '|', porsem)
