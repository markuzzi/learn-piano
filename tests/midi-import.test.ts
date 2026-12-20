import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { midiToSong, parseMidi } from '../src/midi-import';
import { MUTOPIA } from '../src/mutopia-songs';
import { validateDef } from '../src/own-songs';
import { parseMelody } from '../src/songs';

// Gemeinfreie MIDI-Dateien des Mutopia-Projekts (Bach-Gesellschaft-Ausgabe, Setzer Allen Garvin)
const load = (f: string) => {
  const b = readFileSync(`tests/fixtures/${f}.mid`);
  return parseMidi(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
};
const seq = (text: string) => parseMelody(text).map((n) => `${n.midi}@${n.start}+${n.dur}`);

describe('MIDI-Import', () => {
  it('liest Spuren, Takt, Tonart und Tempo', () => {
    const d = load('anna-magdalena-22');
    expect(d.tracks).toHaveLength(2);
    expect(d.timeSigs[0]).toMatchObject({ num: 2, den: 4 });
    expect(d.keySigs[0]).toMatchObject({ sf: 2, minor: false });
    expect(d.tempos[0].bpm).toBe(120);
  });

  it.each([
    ['anna-magdalena-22', 'musette'],
    ['bach-invention-13', 'invention13'],
    ['anna-magdalena-04', 'menuett'],
    ['bach-invention-04', 'invention4'],
  ])('%s: gleiche Töne wie die eingebaute Fassung', (file, id) => {
    const ref = MUTOPIA.find((m) => m.id === id)!;
    const { def } = midiToSong(load(file), 'Test');
    expect(def.beatsPerBar).toBe(ref.beatsPerBar);
    expect(def.meter).toBe(ref.meter);
    expect(seq(def.right)).toEqual(seq(ref.right));
    expect(seq(def.left!)).toEqual(seq(ref.left));
    expect(validateDef({ ...def, id: 'x' })).toBeNull();
  });

  it('Tonart und Hinweise', () => {
    expect(midiToSong(load('anna-magdalena-22'), 'M').def.key).toBe('D');
    expect(midiToSong(load('bach-invention-04'), 'I').def).toMatchObject({ key: 'Dm', meter: '3/8', beatsPerBar: 3 });
    expect(midiToSong(load('anna-magdalena-04'), 'M').notes.join(' ')).toMatch(/Akkorde/);
  });

  it('lehnt andere Dateien ab', () => {
    expect(() => parseMidi(new TextEncoder().encode('{"songs":[]}').buffer as ArrayBuffer)).toThrow(/Keine MIDI/);
  });
});
