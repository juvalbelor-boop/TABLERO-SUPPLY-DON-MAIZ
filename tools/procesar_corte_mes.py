"""Tablero Supply Chain Don Maíz · agrega un corte de inventario dentro de un mes que ya tiene cortes publicados.
Uso: python -I procesar_corte_mes.py FISICO.xlsx TRANSITO.xlsx AAAA-MM-DD Maestros.xlsx inventario.json SALIDA.json --base AAAA-MM-DD

Rehecho el 28-dic-2026 (el procesar_planta.py de w18 se perdió). En vez de volver a leer el forecast, toma del corte BASE
(publicado, del mismo mes) el forecast diario (fcd), la demanda (dem) y el ABC de cada bodega y referencia. Así quedan
iguales a los cortes anteriores todas las reglas del mes: diciembre ÷ 23 (18-dic), Cali con demanda propia (17-dic),
Sopó con la demanda de la red y Planta (DEPT6) unida dentro de Sopó (9-dic). Del archivo nuevo solo cambian
existencia (ex), tránsito (tr) y costo.
Reglas del archivo: DEP18 ('C/MARCA LOT') = DEPT8 Sopó (19-dic); DEPT6 se suma en DEPT8; tránsito = Cant. Salida en la
bodega de entrada; solo bodegas con Incluir = SI en Maestros.
Valida: total del físico y del tránsito por bodega = archivo (bodegas incluidas) y que el corte BASE sea del mismo mes."""
import sys, json, argparse
import pandas as pd
ap = argparse.ArgumentParser(); [ap.add_argument(a) for a in ('fis', 'tra', 'corte', 'maes', 'hist', 'out')]; ap.add_argument('--base', required=True)
A = ap.parse_args()
if A.base[:7] != A.corte[:7]: sys.exit('NO PUBLICAR: el corte base debe ser del mismo mes')
def n(s): return s.astype(str).str.strip().str.replace(r'\.0$', '', regex=True).str.lstrip('0')
UNE = {'DEP18': 'DEPT8', 'DEPT6': 'DEPT8'}
bod = pd.read_excel(A.maes, 'Bodegas'); inc = set(bod[bod.Incluir == 'SI'].Bodega.str.strip().str.upper()) - set(UNE)
ciudad = dict(zip(bod.Bodega.str.strip().str.upper(), bod.Ciudad))
seg = pd.read_excel(A.maes, 'Segmentos', dtype=str); seg['SKU'] = n(seg.SKU); segm = dict(zip(seg.SKU, seg.Segmento.str.strip()))
emb = pd.read_excel(A.maes, 'Embalajes', dtype={'SKU': str}); emb['SKU'] = n(emb.SKU); embm = dict(zip(emb.SKU, emb.Embalaje))
FAM = {'BLANCAS': 'AREPAS', 'YUCA': 'AREPAS', 'AMASADAS': 'AREPAS', 'REPLETAS': 'AREPAS', 'OTRAS MASAS': 'AREPAS', 'FUNCIONALES': 'AREPAS', 'SALSAS': 'SALSAS', 'EMPANADAS': 'EMPANADAS'}
inv = pd.read_excel(A.fis); inv['R'] = n(inv.Referencia); inv['B0'] = inv.Bodega.astype(str).str.strip().str.upper(); inv['B'] = inv.B0.map(lambda b: UNE.get(b, b))
tr = pd.read_excel(A.tra); tr['R'] = n(tr.Referencia); tr['B0'] = tr['Bod. entrada'].astype(str).str.strip().str.upper(); tr['B'] = tr.B0.map(lambda b: UNE.get(b, b))
hist = json.load(open(A.hist)); base = [r for r in hist if r['corte'] == A.base]
if not base: sys.exit(f'NO PUBLICAR: no hay corte {A.base} publicado')
BK = {(r['bod'], r['ref']): r for r in base}; net = {}
for r in base:
    if r['bod'] == 'DEPT8': net[r['ref']] = r['dem']
abc = {r['ref']: r['abc'] for r in base}
desc = {r['ref']: r['desc'] for r in base}
for rr, d in inv[['R', 'Desc. item']].values.tolist() + tr[['R', 'Desc. item']].values.tolist(): desc.setdefault(rr, ' '.join(str(d).split()))
I = inv[inv.B.isin(inc)].groupby(['B', 'R']).agg(ex=('Existencia', 'sum'), costo=('Costo prom. tot. (ins)', 'sum'))
T = tr[tr.B.isin(inc)].groupby(['B', 'R']).agg(tr=('Cant. Salida', 'sum'))
keys = set(I.index) | set(T.index) | {k for k, r in BK.items() if r['fcd'] != 0 or r['dem'] != 0}
rows = []
for b, rf in sorted(keys):
    ex = float(I.ex.get((b, rf), 0)); co = float(I.costo.get((b, rf), 0)); t = float(T.tr.get((b, rf), 0))
    p = BK.get((b, rf))
    fcd = p['fcd'] if p else 0.0; dem = p['dem'] if p else (net.get(rf, 0.0) if b == 'DEPT8' else 0.0)
    if ex == 0 and t == 0 and fcd == 0 and dem == 0: continue
    sg = p['seg'] if p else segm.get(rf, 'SIN CLASIFICAR'); em = p['emb'] if p else embm.get(rf)
    rows.append(dict(corte=A.corte, bod=b, ciudad=p['ciudad'] if p else ciudad.get(b, b), ref=rf, desc=desc.get(rf, ''), seg=sg,
                     fam=p['fam'] if p else FAM.get(sg, 'OTROS'), cat='Nacional' if rf[:1].isdigit() else 'Exportaciones',
                     ex=round(ex, 2), tr=round(t, 2), fcd=fcd, dem=dem, costo=round(co, 2), abc=abc.get(rf, 'C'),
                     emb=None if em is None or (isinstance(em, float) and pd.isna(em)) else int(em)))
err = []
for col, df, v in (('ex', inv, 'Existencia'), ('tr', tr, 'Cant. Salida')):
    a = df[df.B.isin(inc)].groupby('B')[v].sum(); s = pd.Series([r[col] for r in rows], index=[r['bod'] for r in rows]).groupby(level=0).sum()
    for b in set(a.index) | set(s.index):
        if abs(a.get(b, 0) - s.get(b, 0)) > 0.01: err.append(f'{col} {b}: archivo {a.get(b, 0)} vs corte {s.get(b, 0)}')
fuera = {c: sorted(set(df.B0) - inc - set(UNE)) for c, df in (('fisico', inv), ('transito', tr))}
hist = [r for r in hist if r['corte'] != A.corte] + rows
json.dump(hist, open(A.out, 'w'), ensure_ascii=False, separators=(',', ':'))
nac = [r for r in rows if r['cat'] == 'Nacional' and r['bod'] != 'DESE1']
print(json.dumps(dict(corte=A.corte, base=A.base, filas=len(rows), fisico=round(sum(r['ex'] for r in rows), 2), transito=round(sum(r['tr'] for r in rows), 2),
      bodegas_fuera=fuera, sin_clasificar=sorted({r['ref'] for r in rows if r['seg'] == 'SIN CLASIFICAR'}), validacion='OK' if not err else 'ERROR'), ensure_ascii=False))
if err: print('\n'.join(err)); sys.exit('NO PUBLICAR')
