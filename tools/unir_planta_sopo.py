"""Une la bodega Planta (DEPT6) dentro de Sopó (DEPT8) en inventario.json.

Uso: python3 -I unir_planta_sopo.py entrada.json salida.json

Regla (pedida por el usuario el 9-dic-2026): en el tablero Planta no aparece aparte;
su inventario y forecast quedan sumados en Sopó, con el nombre de Sopó.
- ex, tr, fcd y costo: se suman (Planta + Sopó).
- dem: desde el 1-dic-2026 Planta y Sopó llevan la demanda de la red (la misma cifra),
  así que se toma una sola vez; antes de diciembre cada una tenía su propio forecast
  y se suman.
- Si la referencia solo existe en Planta, queda como fila de Sopó con sus mismos datos.
El total de unidades (ex, tr) y de costo por corte no cambia: se valida al final.
"""
import json
import sys
from collections import defaultdict

CORTE_RED = '2026-12-01'


def unir(filas):
    out, grupos = [], defaultdict(dict)
    for r in filas:
        if r['bod'] in ('DEPT6', 'DEPT8'):
            grupos[(r['corte'], r['ref'])][r['bod']] = r
        else:
            out.append(r)
    for (corte, ref), d in grupos.items():
        p, s = d.get('DEPT6'), d.get('DEPT8')
        base = dict(s or p)
        base['bod'], base['ciudad'] = 'DEPT8', 'Sopo'
        if p and s:
            for k in ('ex', 'tr', 'fcd', 'costo'):
                base[k] = (p.get(k) or 0) + (s.get(k) or 0)
            if corte >= CORTE_RED:
                if abs(p['dem'] - s['dem']) > 1e-6:
                    raise SystemExit(f'Demanda distinta Planta/Sopó en {corte} ref {ref}: {p["dem"]} vs {s["dem"]}')
                base['dem'] = s['dem']
            else:
                base['dem'] = p['dem'] + s['dem']
        out.append(base)
    return out


def main(a, b):
    filas = json.load(open(a, encoding='utf-8'))
    nuevas = unir(filas)
    # Validación: totales por corte iguales.
    def tot(fs):
        t = defaultdict(lambda: [0.0, 0.0, 0.0])
        for r in fs:
            v = t[r['corte']]; v[0] += r['ex']; v[1] += r['tr']; v[2] += r.get('costo') or 0
        return t
    t0, t1 = tot(filas), tot(nuevas)
    for c in t0:
        if any(abs(x - y) > 1e-3 for x, y in zip(t0[c], t1[c])):
            raise SystemExit(f'NO PUBLICAR: totales distintos en {c}: {t0[c]} vs {t1[c]}')
    if any(r['bod'] == 'DEPT6' for r in nuevas):
        raise SystemExit('NO PUBLICAR: quedaron filas DEPT6')
    orden = {k: i for i, k in enumerate(['corte', 'bod', 'ciudad', 'ref'])}
    nuevas.sort(key=lambda r: (r['corte'], r['bod'], str(r['ref'])))
    json.dump(nuevas, open(b, 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'OK: {len(filas)} filas -> {len(nuevas)} filas; totales por corte iguales en {len(t0)} cortes.')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
