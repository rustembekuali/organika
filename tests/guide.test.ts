import { describe, it, expect } from 'vitest';
import { UNITS, TOPIC_ORDER, BASICS } from '../src/data/path';
import { TOPICS } from '../src/data/topics';
import { SUB } from '../src/data/substances';
import { REACTIONS, reactionsOf, usable, eqOf } from '../src/data/index';
import { accessible, knownClasses, lessonReactions, namesOf, qualTopic, QUAL_ROWS, scopeCards, scopeFor, currentUnit, unitState, rootCards } from '../src/lib/scope';
import { makeQ, makeScope, scopeKeys, unitTest, MODE_INFO, type Mode, type MCQ } from '../src/lib/quiz';
import mol3d from '../src/data/generated/mol3d.json';
import type { Progress } from '../src/lib/store';

const base = (): Progress => ({ viewed: {}, topics: {}, favorites: [], results: {}, history: [], review: [], theme: 'auto', motion: 'auto', formula: 'sf', custom: [] });
const mols = mol3d.mols as Record<string, { e: string; p: number[]; b: number[] }>;
const rx = mol3d.rx as Record<string, { l: string[]; r: string[]; m: number[] }>;

describe('Оқу жолы', () => {
  it('кіріспе + барлық тақырып, реті бірдей', () => {
    expect(UNITS.map((u) => u.id)).toEqual([BASICS, ...TOPIC_ORDER]);
    expect([...TOPIC_ORDER].sort()).toEqual(TOPICS.map((t) => t.id).filter((t) => t !== 'inorg').sort());
  });
  it('әр сабақтың 3D иллюстрациясы мен реакциялары бар', () => {
    for (const u of UNITS) for (const [m] of u.mols) expect(mols[m], `${u.id}: ${m}`).toBeTruthy();
    for (const t of TOPIC_ORDER) expect(lessonReactions(t).length, t).toBeGreaterThan(2);
  });
  it('сабақта әлі өтілмеген кластың заты бастапқы зат болмайды', () => {
    for (const t of TOPIC_ORDER) { const k = knownClasses([t]); for (const r of lessonReactions(t)) expect(accessible(r, k), `${t}: ${r.id}`).toBe(true); }
    expect(lessonReactions('alkanes').map((r) => r.id)).not.toContain('ethene-h2');
  });
  it('ешбір реакция жоғалмайды: әрқайсысы өз тақырыптарының бірінде ашылады', () => {
    const lost = REACTIONS.filter((r) => usable(r) && !r.at.every((a) => a.startsWith('inorg')) && !TOPIC_ORDER.some((t) => reactionsOf(t).includes(r) && accessible(r, knownClasses([t]))));
    expect(lost.map((r) => r.id)).toEqual([]);
  });
  it('тест өтілгенде ғана келесі сабаққа ауысады', () => {
    const p = base();
    expect(currentUnit(p)!.id).toBe(BASICS);
    p.units = { [BASICS]: { steps: { look: 1, names: 1 }, best: 60 } };
    expect(currentUnit(p)!.id).toBe(BASICS);
    p.units[BASICS].done = 1;
    expect(currentUnit(p)!.id).toBe('alkanes');
    expect(scopeFor(p)).toEqual({ topics: ['alkanes'], easy: true });
    for (const r of lessonReactions('alkanes')) p.viewed[r.id] = 1;
    expect(unitState(p, 'alkanes').done).toBe(1);
  });
});

describe('Тақырып бойынша карталар мен сұрақтар', () => {
  it('сапалық реакциялар кестесінің әр жолының тақырыбы бар', () => {
    for (const [c] of QUAL_ROWS) expect(TOPIC_ORDER, c).toContain(qualTopic(c));
  });
  it('карта id-лері бірегей', () => {
    for (const cards of [rootCards(), scopeCards({ topics: [], easy: false }, ['names', 'rx', 'qual', 'named'])]) {
      const ids = cards.map((c) => c.id);
      expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
    }
  });
  it('әр тақырыптың атаулары мен карталары бар', () => {
    for (const t of TOPIC_ORDER) { expect(namesOf(t).length, t).toBeGreaterThan(0); expect(scopeCards({ topics: [t], easy: true }, ['rx']).length, t).toBeGreaterThan(1); }
  });
  it('сұрақтар дұрыс құралады, өтілмеген класс жауап нұсқасына шықпайды', () => {
    for (const t of TOPIC_ORDER) for (const easy of [true, false]) {
      const s = makeScope({ topics: [t], easy });
      for (const mode of Object.keys(MODE_INFO) as Mode[]) for (const key of scopeKeys(mode, s).slice(0, 40)) {
        const q = makeQ(mode, key, s);
        if (q.type !== 'mcq') continue;
        expect(q.options.length, key).toBeGreaterThan(1);
        expect(q.answer, key).toBeGreaterThanOrEqual(0);
        expect(new Set(q.options.map((o) => o.label)).size, key).toBe(q.options.length);
        if (mode === 'product' || mode === 'identify') for (const o of q.options) expect(s.known.has(SUB[o.id!].cls) || s.prods.has(o.id!), `${t} ${key} ${o.id}`).toBe(true);
      }
    }
  });
  it('әр сабақтың тестінде кемінде 5 түрлі сұрақ бар', () => {
    for (const u of UNITS) { const q = unitTest(u.id); expect(q.length, u.id).toBeGreaterThanOrEqual(5); expect(new Set(q.map((x) => x.key)).size).toBe(q.length); }
  });
  it('алкан тестінде арен де, алкен реакциясы да жоқ', () => {
    for (let i = 0; i < 20; i++) for (const q of unitTest('alkanes')) if (q.type === 'mcq' && q.rid) {
      const r = REACTIONS.find((x) => x.id === q.rid)!;
      expect(eqOf(r)!.left.every((x) => !['alkene', 'arene', 'alkyne'].includes(SUB[x.id].cls)), (q as MCQ).key).toBe(true);
    }
  });
});

describe('3D реакциялар', () => {
  const side = (ids: string[]) => ids.flatMap((s) => mols[s].e.split(' '));
  it('атомдар сақталады және элементі өзгермейді', () => {
    expect(Object.keys(rx).length).toBeGreaterThan(150);
    for (const [id, r] of Object.entries(rx)) {
      const a = side(r.l), b = side(r.r);
      expect([...r.m].sort((x, y) => x - y), id).toEqual(b.map((_, i) => i));
      r.m.forEach((j, i) => expect(b[j], id).toBe(a[i]));
    }
  });
});
