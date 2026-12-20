# Mutopia-MIDI → Liedtext der App (ein Ton je Hand), mit Prüfbericht.
import sys, re, json
from fractions import Fraction as F
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from midi import read

G = F(1, 8)  # Raster: 32stel (in Vierteln)
SHARP = {1: 'Cis', 3: 'Dis', 6: 'Fis', 8: 'Gis', 10: 'Ais'}
FLAT = {1: 'Des', 3: 'Es', 6: 'Ges', 8: 'As', 10: 'B'}
NAT = {0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'H'}
LY = {1: ('cis', 'des'), 3: ('dis', 'ees|es'), 6: ('fis', 'ges'), 8: ('gis', 'aes|as'), 10: ('ais', 'bes')}
LY_EN = {1: ('cs', 'df'), 3: ('ds', 'ef'), 6: ('fs', 'gf'), 8: ('gs', 'af'), 10: ('as', 'bf')}
KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#']
FKEYS = ['C', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb']
MKEYS = {0: 'Am', 1: 'Em', 2: 'Bm', 3: 'F#m', 4: 'C#m', -1: 'Dm', -2: 'Gm', -3: 'Cm', -4: 'Fm'}

def spelling(ly, sf):
    english = 'english.ly' in ly
    body = ly[ly.find('relative') if 'relative' in ly else 0:]
    out = {}
    for pc, (s, f) in (LY_EN if english else LY).items():
        cnt = lambda n: len(re.findall(r"(?<![A-Za-z\\])(?:%s)(?=[,'\d\s~()\[\]!?\-_^|.<>}])" % n, body))
        cs, cf = cnt(s), cnt(f)
        if cs == cf == 0: use_flat = sf < 0
        else: use_flat = cf > cs
        out[pc] = (FLAT if use_flat else SHARP)[pc]
        out[('n', pc)] = (cs, cf)
    return out

def name(k, sp):
    pc = k % 12
    return (NAT.get(pc) or sp[pc]) + str(k // 12 - 1)

def fmt(x):
    x = F(x)
    return str(x.numerator) if x.denominator == 1 else ('%g' % float(x))

def convert(mid, ly, ident, title, info, bpm_factor=0.6):
    meta, tracks = read(mid)
    lytext = open(ly, encoding='utf-8', errors='replace').read()
    assert len(tracks) == 2, [t[0] for t in tracks]
    _, num, den = meta['timesig'][0]
    assert len(set((n, d) for _, n, d in meta['timesig'])) == 1, meta['timesig']
    sf, minor = (meta['keysig'][0][1], meta['keysig'][0][2]) if meta['keysig'] else (0, 0)
    key = MKEYS[sf] if minor else (KEYS[sf] if sf >= 0 else FKEYS[-sf])
    sp = spelling(lytext, sf)
    barq = F(num * 4, den)
    unit = F(4, den) if den == 8 else F(1)        # ein App-Schlag in Vierteln
    beats_per_bar = int(barq / unit)
    tr = sorted(tracks, key=lambda t: -sum(k for _, _, k in t[1]) / len(t[1]))
    report = []; texts = []; ranges = []
    for hand, (tname, notes) in zip(('rechts', 'links'), tr):
        # Vorschläge/Verzierungen (kürzer als ein 32stel, neben dem Raster) weglassen
        kept = []
        for s, d, k in notes:
            if d < G and (s / G).denominator != 1 or d < F(1, 16) and (d / G).denominator != 1:
                report.append(f'{hand}: Vorschlag {name(k, sp)} bei Viertel {float(s):.2f} weggelassen'); continue
            kept.append((s, d, k))
        # gleichzeitige Töne: rechts der höchste, links der tiefste
        by = {}
        for s, d, k in kept:
            s2 = round(s / G) * G
            by.setdefault(s2, []).append((d, k))
        seq = []
        for s in sorted(by):
            c = by[s]
            if len(c) > 1:
                report.append(f'{hand}: Akkord in Takt {int(s // barq) + 1} ({" ".join(name(k, sp) for _, k in sorted(c, key=lambda x: x[1]))}) → ein Ton')
            d, k = max(c, key=lambda x: x[1]) if hand == 'rechts' else min(c, key=lambda x: x[1])
            seq.append([s, d, k])
        toks = []; t = F(0); bars = 0
        def emit(tok_name, dur, start):
            toks.append((start, tok_name, dur))
        for i, (s, d, k) in enumerate(seq):
            nxt = seq[i + 1][0] if i + 1 < len(seq) else None
            end = s + d
            if (end / G).denominator != 1:        # durch Vorschlag verkürzt → bis zum nächsten Rasterpunkt/Einsatz
                end = -(-end // G) * G
                if nxt is not None and nxt - end <= F(1, 4): end = nxt
            if nxt is not None and end > nxt:
                if d - (nxt - s) > G: report.append(f'{hand}: {name(k, sp)} in Takt {int(s // barq) + 1} klingt im Original weiter (gehalten), hier bis zum nächsten Ton')
                end = nxt
            if s > t: emit('P', s - t, t)
            emit(name(k, sp), end - s, s); t = end
        total = t
        if (total / barq).denominator != 1:
            pad = -(-total // barq) * barq - total
            emit('P', pad, t); t += pad
        # Text mit Taktstrichen
        out = []; line = []
        for start, nm, dur in toks:
            if start > 0 and (start / barq).denominator == 1 and line:
                out.append(' '.join(line)); line = []
            b = dur / unit
            line.append(nm if b == 1 and nm != 'P' else f'{nm}:{fmt(b)}')
        out.append(' '.join(line))
        texts.append(' | '.join(out))
        ks = [k for _, _, k in seq]; ranges.append((min(ks), max(ks)))
        assert all((s / G).denominator == 1 for s, _, _ in toks), 'nicht im Raster'
        report.append(f'{hand}: {len(seq)} Töne, {float(t / barq):g} Takte, Umfang {name(min(ks), sp)}–{name(max(ks), sp)}')
    tempo = meta['tempo'][0][1] if meta['tempo'] else 80
    bpm = tempo * bpm_factor / float(unit)
    bpm = int(max(40, min(140, round(bpm / 5) * 5)))
    return {'id': ident, 'title': title, 'info': info, 'bpm': bpm, 'beatsPerBar': beats_per_bar, 'meter': f'{num}/{den}', 'key': key,
            'right': texts[0], 'left': texts[1]}, report, sp, ranges

PIECES = [
    ('wtk1-prelude1', 'praeludium', 'Präludium in C', 'Johann Sebastian Bach, Wohltemperiertes Klavier I, BWV 846 (vollständig)', 0.7),
    ('anna-magdalena-04', 'menuett', 'Menuett in G', 'Christian Petzold, BWV Anh. 114, aus dem Notenbüchlein für Anna Magdalena Bach (vollständig)', 0.6),
    ('anna-magdalena-05', 'menuett-g-moll', 'Menuett in g-Moll', 'Christian Petzold, BWV Anh. 115, aus dem Notenbüchlein für Anna Magdalena Bach', 0.6),
    ('anna-magdalena-22', 'musette', 'Musette in D', 'Notenbüchlein für Anna Magdalena Bach, BWV Anh. 126', 0.6),
    ('BWV-119', 'polonaise', 'Polonaise in g-Moll', 'Notenbüchlein für Anna Magdalena Bach, BWV Anh. 119', 1.0),
    ('bach-invention-04', 'invention4', 'Invention Nr. 4 in d-Moll', 'Johann Sebastian Bach, BWV 775', 0.6),
    ('bach-invention-08', 'invention8', 'Invention Nr. 8 in F', 'Johann Sebastian Bach, BWV 779', 0.6),
    ('bach-invention-13', 'invention13', 'Invention Nr. 13 in a-Moll', 'Johann Sebastian Bach, BWV 784', 0.5),
    ('bach-invention-14', 'invention14', 'Invention Nr. 14 in B', 'Johann Sebastian Bach, BWV 785', 0.6),
]
if __name__ == '__main__':
    D = sys.argv[1]
    defs = []
    for f, ident, title, info, fac in PIECES:
        d, rep, sp, rg = convert(f'{D}/{f}.mid', f'{D}/{f}.ly', ident, title, info, fac)
        maint = re.search(r'maintainer\s*=\s*"([^"]+)"', open(f'{D}/{f}.ly', errors='replace').read())
        d['info'] += f' · Notensatz: Mutopia-Projekt ({maint.group(1).title() if maint else "?"}), gemeinfrei'
        defs.append(d)
        print(f'== {title}: {d["meter"]} {d["key"]} Tempo {d["bpm"]}; Schreibweise', {k: v for k, v in sp.items() if isinstance(k, int)}, {k[1]: v for k, v in sp.items() if not isinstance(k, int)})
        for r in rep: print('   ', r)
    json.dump(defs, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
