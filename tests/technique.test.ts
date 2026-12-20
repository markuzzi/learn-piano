import { describe, expect, it } from 'vitest';
import { ARPEGGIOS, HANON, HANON_FIGURES, IMPROV, SCALES, TECHNIQUE_GROUPS, hanon } from '../src/technique';
import { CLASSICS, FlowSession, SONGS, SongSession, autoFinger, barErrors, blendErrors, notesForHand, parseMelody, worstRange } from '../src/songs';
import { PATHS, nextStep, stepState } from '../src/path';
import { buildMeasures } from '../src/notation';

const hand = (s: { notes: { hand: string }[] }, h: string) => s.notes.filter((n) => n.hand === h) as (typeof SONGS)[0]['notes'];
const NAMES = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];
const pcs = (s: (typeof SONGS)[0], h: string, n: number) => hand(s, h).slice(0, n).map((x) => NAMES[x.midi % 12]).join(' ');

describe('Tonleitern und Akkordbrechungen', () => {
  it('Töne der Tonleitern', () => {
    const get = (id: string) => SCALES.find((s) => s.id === `scale:${id}`)!;
    expect(pcs(get('c'), 'right', 8)).toBe('C D E F G A H C');
    expect(pcs(get('g'), 'right', 8)).toBe('G A H C D E Fis G');
    expect(pcs(get('a'), 'right', 8)).toBe('A H Cis D E Fis Gis A');
    expect(pcs(get('f'), 'right', 8)).toBe('F G A B C D E F');
    expect(pcs(get('b'), 'right', 8)).toBe('B C D Dis F G A B'); // Dis = Es (Klang)
    expect(pcs(get('am'), 'right', 8)).toBe('A H C D E F Gis A');
    expect(pcs(get('dm'), 'right', 8)).toBe('D E F G A B Cis D');
    // Schreibweise: B-Dur mit ♭, harmonisches Moll mit erhöhter 7. Stufe
    expect(hand(get('b'), 'right').slice(0, 4).map((n) => n.alt)).toEqual([-1, 0, 0, -1]);
    expect(hand(get('dm'), 'right')[5].alt).toBe(-1);
    expect(hand(get('dm'), 'right')[6].alt).toBe(1);
  });
  it('auf und ab, linke Hand eine Oktave tiefer, Fingersatz', () => {
    for (const s of SCALES) {
      const r = hand(s, 'right');
      const l = hand(s, 'left');
      expect(r.length).toBe(15);
      expect(r.map((n) => n.midi)).toEqual([...r.map((n) => n.midi)].reverse());
      expect(l.map((n) => n.midi)).toEqual(r.map((n) => n.midi - 12));
      expect(r.reduce((a, n) => a + n.dur, 0)).toBe(8);
      for (const n of s.notes) {
        expect(n.finger).toBeGreaterThanOrEqual(1);
        expect(n.finger).toBeLessThanOrEqual(5);
      }
    }
    const c = SCALES[0];
    expect(hand(c, 'right').slice(0, 8).map((n) => n.finger)).toEqual([1, 2, 3, 1, 2, 3, 4, 5]);
    expect(hand(c, 'left').slice(0, 8).map((n) => n.finger)).toEqual([5, 4, 3, 2, 1, 3, 2, 1]);
    expect(hand(SCALES.find((s) => s.id === 'scale:f')!, 'right').slice(0, 8).map((n) => n.finger)).toEqual([1, 2, 3, 4, 1, 2, 3, 4]);
  });
  it('Akkordbrechungen', () => {
    const get = (id: string) => ARPEGGIOS.find((s) => s.id === `arp:${id}`)!;
    expect(pcs(get('c'), 'right', 7)).toBe('C E G C G E C');
    expect(pcs(get('d'), 'right', 4)).toBe('D Fis A D');
    expect(pcs(get('am'), 'right', 4)).toBe('A C E A');
    expect(pcs(get('dm'), 'right', 4)).toBe('D F A D');
    expect(hand(get('c'), 'right').map((n) => n.finger)).toEqual([1, 2, 3, 5, 3, 2, 1]);
    expect(hand(get('c'), 'left').map((n) => n.finger)).toEqual([5, 4, 2, 1, 2, 4, 5]);
    for (const s of ARPEGGIOS) expect(hand(s, 'right').reduce((a, n) => a + n.dur, 0)).toBe(8);
  });
  it('Improvisations-Skalen', () => {
    const get = (id: string) => IMPROV.find((s) => s.id === `improv:${id}`)!;
    expect(pcs(get('cpent'), 'right', 6)).toBe('C D E G A C');
    expect(pcs(get('apent'), 'right', 6)).toBe('A C D E G A');
    expect(pcs(get('ablues'), 'right', 7)).toBe('A C D Dis E G A');
    expect(pcs(get('cblues'), 'right', 7)).toBe('C Dis F Fis G B C');
  });
});

describe('Hanon', () => {
  it('Nr. 1: Figur, Fingersatz, Form', () => {
    const s = HANON[0];
    expect(s.id).toBe('hanon:1');
    expect(pcs(s, 'right', 16)).toBe('C E F G A G F E D F G A H A G F');
    const r = hand(s, 'right');
    const l = hand(s, 'left');
    expect(r[0].midi).toBe(60);
    expect(l[0].midi).toBe(48);
    expect(r.slice(0, 8).map((n) => n.finger)).toEqual([1, 2, 3, 4, 5, 4, 3, 2]);
    expect(l.slice(0, 8).map((n) => n.finger)).toEqual([5, 4, 3, 2, 1, 2, 3, 4]);
    // 7 Takte aufwärts, dann abwärts ab G5: G E D C H C D E
    expect(r.slice(56, 64).map((n) => NAMES[n.midi % 12]).join(' ')).toBe('G E D C H C D E');
    expect(r[56].midi).toBe(79);
    expect(r.slice(56, 64).map((n) => n.finger)).toEqual([5, 4, 3, 2, 1, 2, 3, 4]);
    expect(r[r.length - 1].midi).toBe(60);
    expect(r[r.length - 1].dur).toBe(2);
  });
  it('Nr. 2 beginnt C E A G F G F E', () => {
    expect(pcs(HANON[1], 'right', 8)).toBe('C E A G F G F E');
  });
  it('alle Übungen: Stammtöne, Oktavabstand, volle Takte, auf der Bildschirm-Klaviatur', () => {
    for (const s of HANON) {
      const r = hand(s, 'right');
      const l = hand(s, 'left');
      expect(l.map((n) => n.midi)).toEqual(r.map((n) => n.midi - 12));
      expect([...r, ...l].every((n) => [0, 2, 4, 5, 7, 9, 11].includes(n.midi % 12))).toBe(true);
      expect(Math.min(...l.map((n) => n.midi))).toBeGreaterThanOrEqual(36);
      expect(Math.max(...r.map((n) => n.midi))).toBeLessThanOrEqual(88);
      expect(r.reduce((a, n) => a + n.dur, 0) % 2).toBe(0);
      // benachbarte Töne nie mit demselben Finger
      for (let i = 1; i < r.length - 1; i++) if (r[i].midi !== r[i - 1].midi) expect(r[i].finger, `${s.id} Ton ${i}`).not.toBe(r[i - 1].finger);
    }
  });
  it('Originalgestalt über zwei Oktaven', () => {
    const s = hanon(HANON_FIGURES[0], 2, 36);
    const r = hand(s, 'right');
    expect(r.length).toBe(29 * 8 + 1);
    expect(r[0].midi).toBe(48);
    expect(r[14 * 8].midi).toBe(79); // Abstieg beginnt auf G5
  });
  it('alle Technik-Stücke lassen sich als Notenblatt setzen', () => {
    for (const s of TECHNIQUE_GROUPS.flatMap((g) => g.songs)) {
      const ms = buildMeasures(notesForHand(s, 'both'), s);
      expect(ms.length).toBeGreaterThan(1);
    }
  });
});

describe('Fingersatz automatisch', () => {
  it('Fünf-Finger-Lage bekommt Finger, größere Lagen nicht', () => {
    const five = autoFinger(parseMelody('C4 D4 E4 F4 G4 E4 C4'));
    expect(five.map((n) => n.finger)).toEqual([1, 2, 3, 4, 5, 3, 1]);
    const left = autoFinger(parseMelody('C3 D3 E3 F3 G3', 'left'));
    expect(left.map((n) => n.finger)).toEqual([5, 4, 3, 2, 1]);
    const g = autoFinger(parseMelody('G4 A4 H4 C5 D5'));
    expect(g.map((n) => n.finger)).toEqual([1, 2, 3, 4, 5]);
    expect(autoFinger(parseMelody('C4 D4 E4 F4 G4 A4')).every((n) => n.finger === undefined)).toBe(true);
    // vorhandener Fingersatz bleibt
    const given = autoFinger([{ midi: 60, start: 0, dur: 1, hand: 'right' as const, finger: 3 }]);
    expect(given[0].finger).toBe(3);
    // einhändiges Lied links gespielt: Finger der linken Hand
    const ode = SONGS.find((s) => s.id === 'ode')!;
    const lh = autoFinger(notesForHand(ode, 'left'));
    expect(lh.find((n) => n.midi === 48)?.finger ?? 5).toBe(5);
  });
});

describe('Fehlerstellen', () => {
  it('Wartemodus: Fehlgriffe je Takt', () => {
    const s = new SongSession(parseMelody('C4 D4 E4 F4 | G4 A4 H4 C5 | C5 H4 A4 G4'), 0);
    for (const m of [60, 62, 64, 65]) s.play(m);
    s.play(61); // Fehler in Takt 2
    s.play(61);
    for (const m of [67, 69, 71, 72]) s.play(m);
    s.play(60); // Fehler in Takt 3
    expect(barErrors(s, 4)).toEqual([0, 2, 1]);
    expect(worstRange(barErrors(s, 4))).toEqual({ from: 2, to: 3, errors: 3 });
  });
  it('Durchlauf: verpasst zählt 1, früh/spät 0,5', () => {
    const f = new FlowSession(parseMelody('C4 D4 E4 F4 | G4 A4 H4 C5'), 0);
    f.play(60, 0, 60);
    f.play(62, 1.25, 60); // 250 ms zu spät
    f.advance(10, 60); // Rest verpasst
    const e = barErrors(f, 4);
    expect(e[0]).toBe(0.5 + 2);
    expect(e[1]).toBe(4);
    expect(worstRange(e)!.from).toBe(1);
    expect(worstRange([0, 0, 0])).toBeNull();
    expect(worstRange([0, 0.5, 0])).toBeNull();
    expect(worstRange([1, 1, 3, 1, 1, 1, 0, 2], 4)).toEqual({ from: 1, to: 4, errors: 6 });
  });
  it('Merken: Altes verblasst', () => {
    expect(blendErrors([4, 0], [0, 2])).toEqual([2, 2]);
    expect(blendErrors(undefined, [1, 0])).toEqual([1, 0]);
  });
});

describe('Lernpfade', () => {
  it('alle Lieder der Pfade gibt es, Hand passt', () => {
    const all = [...SONGS, ...CLASSICS, ...TECHNIQUE_GROUPS.flatMap((g) => g.songs)];
    for (const p of PATHS) {
      expect(p.steps.length).toBeGreaterThan(5);
      for (const st of p.steps) {
        if (st.kind !== 'song') continue;
        const s = all.find((x) => x.id === st.song);
        expect(s, `${p.id}: ${st.song}`).toBeDefined();
        if (st.hand === 'both') expect(s!.twoHands).toBe(true);
      }
    }
  });
  it('nächster Schritt folgt den Rekorden', () => {
    const p = PATHS[0];
    expect(nextStep(p, { best: {}, songBest: {} })).toBe(0);
    const ctx = { best: { 'five/treble/namen': 12, 'five/bass/namen': 4 }, songBest: { 'haenschen/right/warten': 3 } };
    expect(stepState(p.steps[0], ctx).done).toBe(true);
    expect(stepState(p.steps[1], ctx).text).toBe('Serie 4/10');
    expect(stepState(p.steps[2], ctx).done).toBe(true);
    expect(nextStep(p, ctx)).toBe(1);
    const sprint = p.steps.find((s) => s.kind === 'sprint')!;
    expect(stepState(sprint, { best: { 'sprint/five/mixed/ohne': 22 }, songBest: {} }).done).toBe(true);
    const acc = p.steps.find((s) => s.kind === 'read' && s.exercise === 'acc')!;
    expect(stepState(acc, { best: { 'octave/mixed/ohne/acc': 10 }, songBest: {} }).done).toBe(true);
  });
});
