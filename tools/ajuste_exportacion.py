"""Tablero Supply Chain Don Maíz · ajuste manual de Exportación en Ritmo de venta (regla del usuario, 30-dic-2026).
El TCV factura Cheeky Foods en otra unidad (cajas), así que el real en paquetes de exportación no se puede comparar con el
forecast. El usuario lleva la venta de exportación en KILOS (tabla CanalVta EXPORTACION) y la compara con los kilos del
forecast (columna KILOS de su tabla de forecast de exportación). Este proceso:
  - real en kilos de Exportación = el que da el usuario (--kilos);
  - real en paquetes de cada referencia con forecast = forecast × (kilos reales ÷ kilos del forecast), así el cumplimiento
    en paquetes y en kilos es el mismo;
  - kilos de cada referencia con forecast = kilos del forecast × el mismo factor (las filas sin forecast conservan los suyos
    y se descuentan, para que el total de kilos de Exportación sea exactamente el del usuario).
Uso: python -I ajuste_exportacion.py ritmo.json SALIDA.json --mes 202612 --kilos 27742
Valida: forecast de exportación en paquetes y en kilos = los de la tabla del usuario (39.881 y 25.786 en dic-2026)."""
import sys, json, argparse
ap = argparse.ArgumentParser(); ap.add_argument('entrada'); ap.add_argument('salida'); ap.add_argument('--mes', required=True); ap.add_argument('--kilos', type=float, required=True)
A = ap.parse_args()
# Kilos por paquete de las referencias de exportación (tabla de forecast de exportación del usuario, dic-2026: KILOS ÷ DIC 6)
KPP = {'AUS001': 0.4, 'AUS002': 1.0, 'AUS003': 0.8, 'AUS004': 0.48, 'AUS005': 0.35, 'AUS006': 0.35, 'AUS007': 0.8,
       'AUS010': 0.18, 'AUS025': 0.4, 'AUS026': 0.4, '9417': 0.6, 'ARU001': 0.48, 'ARU002': 0.4, 'ARU003': 0.36, 'ARU005': 0.4}
FC_PAQ, FC_KG = {'202612': (39881, 25786)}.get(A.mes, (None, None))
r = json.load(open(A.entrada))
exp = [x for x in r if x['tipo'] == 'v' and x['mes'] == A.mes and str(x['canal']).upper().startswith('EXPORTACI')]
con = [x for x in exp if x['fl']]
falta = sorted({x['ref'] for x in con if x['ref'] not in KPP and x['fc']})
if falta: sys.exit('NO PUBLICAR: referencias de exportación sin kilos por paquete: ' + ', '.join(falta))
fc_paq = sum(x['fc'] for x in con); fc_kg = sum(x['fc'] * KPP.get(x['ref'], 0) for x in con)
print(f'forecast exportación {A.mes}: {fc_paq:,.0f} paq · {fc_kg:,.1f} kg')
if FC_PAQ and (abs(fc_paq - FC_PAQ) > 0.5 or abs(fc_kg - FC_KG) > 0.5): sys.exit(f'NO PUBLICAR: el forecast no es el de la tabla del usuario ({FC_PAQ:,} paq · {FC_KG:,} kg)')
otros_kg = sum(x.get('kg', 0) for x in exp if not x['fl'])
f = A.kilos / fc_kg; fk = (A.kilos - otros_kg) / fc_kg
for x in con:
    x['real'] = round(x['fc'] * f, 2); x['kg'] = round(x['fc'] * KPP.get(x['ref'], 0) * fk, 2); x['aj'] = 'kilos usuario'
print(f'real ajustado: {sum(x["real"] for x in con):,.0f} paq ({sum(x["real"] for x in con) / fc_paq:.1%}) · kilos {sum(x.get("kg", 0) for x in exp):,.1f}')
json.dump(r, open(A.salida, 'w'), ensure_ascii=False, separators=(',', ':'))
