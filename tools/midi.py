# Kleiner MIDI-Leser: Noten je Spur in Vierteln, Takt, Tonart, Tempo.
import struct, sys
from fractions import Fraction as F

def read(path):
    d = open(path, 'rb').read()
    assert d[:4] == b'MThd'
    fmt, ntr, div = struct.unpack('>HHH', d[8:14])
    pos = 14
    tracks = []
    meta = {'timesig': [], 'keysig': [], 'tempo': []}
    for _ in range(ntr):
        assert d[pos:pos+4] == b'MTrk'
        ln = struct.unpack('>I', d[pos+4:pos+8])[0]
        t = d[pos+8:pos+8+ln]; pos += 8 + ln
        i = 0; tick = 0; status = 0; on = {}; notes = []; name = ''
        def vlq():
            nonlocal i
            v = 0
            while True:
                b = t[i]; i += 1
                v = (v << 7) | (b & 0x7f)
                if not b & 0x80: return v
        while i < len(t):
            tick += vlq()
            b = t[i]
            if b == 0xff:
                typ = t[i+1]; i += 2; l = vlq(); data = t[i:i+l]; i += l
                if typ == 0x58: meta['timesig'].append((F(tick, div), data[0], 2 ** data[1]))
                elif typ == 0x59: meta['keysig'].append((F(tick, div), struct.unpack('b', data[:1])[0], data[1]))
                elif typ == 0x51: meta['tempo'].append((F(tick, div), round(60000000 / int.from_bytes(data, 'big'))))
                elif typ == 0x03: name = data.decode('latin1')
                continue
            if b in (0xf0, 0xf7):
                i += 1; l = vlq(); i += l; continue
            if b & 0x80: status = b; i += 1
            hi = status & 0xf0
            if hi in (0x80, 0x90):
                key, vel = t[i], t[i+1]; i += 2
                if hi == 0x90 and vel > 0:
                    on.setdefault(key, []).append(tick)
                elif on.get(key):
                    s = on[key].pop(0)
                    notes.append((F(s, div), F(tick - s, div), key))
            elif hi in (0xc0, 0xd0): i += 1
            else: i += 2
        if notes: tracks.append((name, sorted(notes)))
    return meta, tracks

if __name__ == '__main__':
    for p in sys.argv[1:]:
        meta, tracks = read(p)
        print('==', p.split('/')[-1], 'Takt', meta['timesig'][:2], 'Tonart', meta['keysig'][:2], 'Tempo', meta['tempo'][:1])
        for name, notes in tracks:
            starts = {}
            for s, dur, k in notes: starts.setdefault(s, []).append(k)
            chords = sum(1 for v in starts.values() if len(v) > 1)
            # Überlappung (zweite Stimme): Ton beginnt, während ein anderer noch klingt
            ov = 0; end = F(0)
            for s, dur, k in notes:
                if s < end - F(1, 64): ov += 1
                end = max(end, s + dur)
            odd = sum(1 for s, dur, k in notes if (s * 8).denominator != 1 or (dur * 8).denominator != 1)
            ks = [k for _, _, k in notes]
            total = max(s + dur for s, dur, k in notes)
            print(f'  {name[:18]:18} Töne {len(notes):4} Akkord-Einsätze {chords:3} Überlappungen {ov:3} nicht-binär {odd:3} Umfang {min(ks)}-{max(ks)} Länge {float(total):.2f}')
