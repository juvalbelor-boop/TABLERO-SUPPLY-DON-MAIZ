"""Tablero Supply Chain Don Maíz · módulo Agotados.
Lee AGOTADOS_*.xlsx / Agotados_liviano.xlsx (sin modificarlo), descarta clientes y sucursales y resume el backorder en pesos por
mes, referencia, bodega y canal. Clasifica cada referencia con el maestro de Segmentos (familia AREPAS/SALSAS/EMPANADAS) y
cada bodega con el maestro de Bodegas (ciudad). Valida que cada mes del resumen sume exactamente lo mismo que la hoja.
Uso: python -I extraer_agotados.py AGOTADOS.xlsx Maestros.xlsx CARPETA_SALIDA [agotados_publicado.json]
(Base: asset 24820cc07831716d585bc5ca6c9f278e del 10-nov-2026. Cambios posteriores, rehechos el 28-dic-2026:
 16-dic: el archivo puede venir sin la columna LineaNS; 19-dic: "DESPACHOS PRODUCTO TERMINADO C/MARCA LOT" (DEP18) es Sopó, DEPT8.)"""
import sys, os, json, pandas as pd, openpyxl
xl, maes, out = sys.argv[1:4]
# 4.º argumento opcional: agotados.json publicado. 2024 se conserva tal cual de ahí (decisión del 9-nov-2026: 2024 del archivo AGOTADOS OCT; 2025 en adelante del archivo nuevo).
PUBLICADO = sys.argv[4] if len(sys.argv) > 4 else None
# Regla fija del negocio (confirmada por el usuario el 3-nov-2026): estas referencias van SIEMPRE en cero en estos meses.
AJUSTES = {'4222': ['202609', '202610', '202611'], '1803': ['202609', '202610', '202611'], '4719': ['202609', '202610', '202611']}  # nov agregado el 9-nov-2026
def ref(x):
    s = str(x).strip()
    try: return str(int(float(s)))
    except Exception: return s
_hojas = pd.ExcelFile(xl, engine='calamine').sheet_names
d = pd.read_excel(xl, 'BACKORDER' if 'BACKORDER' in _hojas else _hojas[0], engine='calamine')
d.columns = [str(c) for c in d.columns]
# 16-dic-2026: sin LineaNS, la fila Total general se busca en cualquier columna de texto
_claves = [c for c in ['LineaNS', 'CANAL', 'DescripcionBodega', 'Bodega', 'CodReferencia'] if c in d.columns]
d = d[~d[_claves].astype(str).apply(lambda s: s.str.strip().eq('Total general')).any(axis=1)]
COD_BOD = {'PRODUCTO TERMINADO BOGOTA': 'DEPT1', 'PRODUCTO TERMINADO  MEDELLIN': 'DEPT2', 'PRODUCTO TERMINADO CALI': 'DEPT3', 'PRODUCTO TERMNINADO BARRANQUILLA': 'DEPT4',
           'PRODUCTO TERMINADO EJE': 'DEPT5', 'PRODUCTO TERMINADO PLANTA': 'DEPT6', 'DESPACHOS PRODUCTO TERMINADO B/MANGA': 'DEPT7', 'DESPACHOS PRODUCTO TERMINADO C/MARCA': 'DEPT8',
           'DESPACHOS PRODUCTO TERMINADO C/MARCA LOT': 'DEPT8',  # 19-dic-2026: DEP18 'C/MARCA LOT' es Sopó mal digitado (usuario)
           'DESPACHOS PRODUCTO TERMINADO CONGELADOS': 'DEPT9'}
if 'Bodega' not in d.columns:
    d['Bodega'] = d.DescripcionBodega.astype(str).str.strip().map(COD_BOD)
    assert d.Bodega.notna().all(), 'Bodega sin código: ' + str(sorted(set(d[d.Bodega.isna()].DescripcionBodega)))
meses = [c for c in d.columns if str(c).isdigit() and len(str(c)) == 6]          # 202401…; se excluyen los totales anuales (2024, 2025, 2026)
assert meses, 'No se encontraron columnas de mes AAAAMM en la hoja BACKORDER'
for c in ['CANAL', 'Bodega', 'CodReferencia', 'DescReferencia']: assert c in d.columns, f'Falta la columna {c}'
seg = pd.read_excel(maes, 'Segmentos', dtype=str); segm = dict(zip(seg.SKU.map(ref), seg.Segmento.str.strip()))
bod = pd.read_excel(maes, 'Bodegas'); ciu = dict(zip(bod.Bodega.str.strip(), bod.Ciudad.str.strip()))
FAM = {'BLANCAS': 'AREPAS', 'YUCA': 'AREPAS', 'AMASADAS': 'AREPAS', 'REPLETAS': 'AREPAS', 'OTRAS MASAS': 'AREPAS', 'FUNCIONALES': 'AREPAS', 'SALSAS': 'SALSAS', 'EMPANADAS': 'EMPANADAS'}
d['ref'] = d.CodReferencia.map(ref); d['bod'] = d.Bodega.astype(str).str.strip(); d['canal'] = d.CANAL.astype(str).str.strip()
desc = d.groupby('ref').DescReferencia.first().map(lambda s: ' '.join(str(s).split()))
long = d.melt(id_vars=['ref', 'bod', 'canal'], value_vars=meses, var_name='mes', value_name='v')
long = long[long.v.fillna(0) != 0]
long['mes'] = long.mes.astype(str)
aj = long[[m in AJUSTES.get(r, []) for r, m in zip(long.ref, long.mes)]]
ajustes = {f'{r}|{m}': round(float(v), 2) for (r, m), v in aj.groupby(['ref', 'mes']).v.sum().items()}
long = long.drop(aj.index)
g = long.groupby(['mes', 'ref', 'bod', 'canal'], as_index=False).v.sum()
g['mes'] = g.mes.astype(str); g['seg'] = g.ref.map(segm).fillna('SIN CLASIFICAR'); g['fam'] = g.seg.map(FAM).fillna('OTROS'); g['ciudad'] = g.bod.map(ciu).fillna(g.bod)
hoja = d[meses].sum(); errores = []
for m in meses:
    a = round(float(hoja[m]) - sum(v for k, v in ajustes.items() if k.endswith('|' + str(m))), 2); b = round(float(g[g.mes == str(m)].v.sum()), 2)
    if abs(a - b) > 0.01: errores.append(f'{m}: hoja {a} vs resumen {b}')
mod = openpyxl.load_workbook(xl, read_only=True).properties.modified
guardado = (pd.Timestamp(mod) - pd.Timedelta(hours=5)).strftime('%Y-%m-%d') if mod else None
ult = max(str(m) for m in meses if hoja[m] != 0)
parcial = bool(guardado) and guardado[:7].replace('-', '') <= ult
rows = [dict(mes=r.mes, ref=r.ref, desc=desc.get(r.ref, ''), seg=r.seg, fam=r.fam, bod=r.bod, ciudad=r.ciudad, canal=r.canal, v=round(float(r.v), 2)) for r in g.itertuples()]
estado = dict(archivo=os.path.basename(xl), guardado=guardado, ultimo_mes=ult, ultimo_mes_parcial=parcial, filas=len(rows),
              total=round(float(g.v.sum()), 2), regla_ceros='Refs 4222, 1803 y 4719 en cero en sep, oct y nov 2026', ajustes_aplicados=ajustes, sin_clasificar=round(float(g[g.seg == 'SIN CLASIFICAR'].v.sum()), 2), validacion='OK' if not errores else 'FALLÓ')
os.makedirs(out, exist_ok=True)
if PUBLICADO:
    viejos = [r for r in json.load(open(PUBLICADO)) if str(r['mes']) < '202501']
    if not viejos: sys.exit('NO PUBLICAR: el agotados.json publicado no trae 2024')
    rows = viejos + [r for r in rows if str(r['mes']) >= '202501']
    estado['historia'] = '2024 del archivo publicado (AGOTADOS OCT.xlsx, sin cambios); 2025 en adelante del archivo ' + estado['archivo']
    estado['filas'] = len(rows); estado['total'] = round(sum(r['v'] for r in rows), 2)
    estado['sin_clasificar'] = round(sum(r['v'] for r in rows if r['seg'] == 'SIN CLASIFICAR'), 2)
json.dump(rows, open(os.path.join(out, 'agotados.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump([estado], open(os.path.join(out, 'agotados_estado.json'), 'w'), ensure_ascii=False)
print(json.dumps(estado, ensure_ascii=False, indent=1))
if errores: print('\n'.join(errores)); sys.exit('NO PUBLICAR: el resumen no cuadra con la hoja BACKORDER')
