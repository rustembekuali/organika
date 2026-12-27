// Тақырып ауқымы: оқушы таңдаған (немесе өтіп жатқан) тақырыптарға сай реакция, карта және сұрақ таңдау.
// Негізгі ереже: оқушы әлі өтпеген кластың заты бастапқы зат ретінде де, жауап нұсқасы ретінде де шықпайды.
import { REACTIONS, reactionsOf, eqOf, usable, isOrganic } from '../data/index';
import { SUB, SUBSTANCES } from '../data/substances';
import { TOPIC, CLASS_INFO } from '../data/topics';
import { NAME_GROUPS, ROOTS, ENDINGS } from '../data/names';
import { SCHOOL } from '../data/school';
import { NAMED } from '../data/named';
import { TOPIC_ORDER, UNITS, BASICS } from '../data/path';
import type { Card } from '../data/cards';
import type { ClassId, Reaction } from '../data/types';
import type { Progress } from './store';
import { formulaText, shortName } from './format';
import mol3d from '../data/generated/mol3d.json';

export interface StudyScope {
  /** Бос тізім — барлық тақырып */
  topics: string[];
  /** Тек базалық реакциялар */
  easy: boolean;
}

/** Бұл кластар жеке тақырып болғанша да кездесе береді (алканды хлорлау өнімі, тұздар, т.б.) */
const ALWAYS: ClassId[] = ['inorg', 'salt', 'halo', 'nitro', 'other', 'polymer'];

/** Таңдалған тақырыптардың ең соңғысына дейін өтілген кластар */
export function knownClasses(topics: string[]): Set<ClassId> {
  const last = topics.length ? Math.max(...topics.map((t) => TOPIC_ORDER.indexOf(t))) : TOPIC_ORDER.length - 1;
  return new Set([...ALWAYS, ...TOPIC_ORDER.slice(0, last + 1).map((t) => TOPIC[t].cls)]);
}

/** Реакцияның бастапқы заттары оқушыға таныс па */
export function accessible(r: Reaction, known: Set<ClassId>): boolean {
  const e = eqOf(r);
  return !e || e.left.every((t) => known.has(SUB[t.id].cls));
}

/** Аз атомды, айырылу емес реакция бірінші: негізгі қасиеттен бастаған түсінікті */
const weight = (r: Reaction) => atomCount(r) + (r.ty === 'decomp' ? 25 : 0);
const atomCount = (r: Reaction) => (mol3d.rx as Record<string, { m: number[] }>)[r.id]?.m.length ?? 200;

/** Сабақтағы реакциялар: алдымен қасиеттер (қарапайымынан), сосын сапалық, соңында алыну жолдары */
export function lessonReactions(topic: string): Reaction[] {
  const known = knownClasses([topic]);
  const all = reactionsOf(topic).filter((r) => usable(r) && accessible(r, known));
  let pick = all.filter((r) => r.lv === 'base');
  for (const lv of ['ubt', 'adv']) if (pick.length < 4) pick = [...pick, ...all.filter((r) => r.lv === lv)];
  return pick.sort((a, b) => partRank(a, topic) - partRank(b, topic) || weight(a) - weight(b));
}
const PARTS = ['Химиялық қасиеті', 'Сапалық реакция', 'Алыну жолы'];
const partRank = (r: Reaction, topic: string) => (r.q ? 1 : r.at.includes(topic + ':prop') ? 0 : 2);
export const lessonPart = (r: Reaction, topic: string) => PARTS[partRank(r, topic)];

/** Жаттығу мен карталарға арналған реакциялар */
export function scopeReactions(s: StudyScope): Reaction[] {
  const topics = s.topics.length ? s.topics : TOPIC_ORDER;
  const out = new Map<string, Reaction>();
  for (const t of topics) {
    const known = knownClasses(s.topics.length ? s.topics : []);
    const rs = s.easy ? lessonReactions(t) : reactionsOf(t).filter((r) => usable(r) && accessible(r, known));
    for (const r of rs) out.set(r.id, r);
  }
  return [...out.values()];
}

// ───────── Атаулар
export interface NameEntry { topic: string; f: string; sys: string; triv?: string; rule: string }
const GROUP_TOPIC: Record<string, string> = { radicals: 'alkanes', 'higher-acids': 'acids', diacids: 'acids', aniline: 'amines' };
const carbTopic = (f: string) => (/n|ₙ/.test(f) ? 'poly' : f.startsWith('C12') ? 'di' : 'mono');

const NAMES_BY_TOPIC: Record<string, NameEntry[]> = {};
for (const g of NAME_GROUPS) for (const x of g.items) {
  const topic = g.id === 'carbs' ? carbTopic(x.f) : GROUP_TOPIC[g.id] ?? g.id;
  (NAMES_BY_TOPIC[topic] ??= []).push({ topic, f: x.f, sys: x.sys, triv: x.triv, rule: g.rule });
}
// Атаулар кестесі жоқ немесе өте қысқа тақырыптар: осы тақырыптың реакцияларында кездесетін сол кластың заттары
for (const topic of TOPIC_ORDER) {
  const have = (NAMES_BY_TOPIC[topic] ??= []);
  if (have.length >= 4) continue;
  const cls = TOPIC[topic].cls;
  const used = new Set(reactionsOf(topic).filter(usable).flatMap((r) => { const e = eqOf(r); return e ? [...e.left, ...e.right].map((t) => t.id) : []; }));
  for (const s of SUBSTANCES) {
    if (have.length >= 12) break;
    if (s.cls !== cls || !used.has(s.id)) continue;
    const f = formulaText(s.id), sys = shortName(s.id);
    if (Object.values(NAMES_BY_TOPIC).some((l) => l.some((n) => n.sys === sys && n.topic !== topic))) continue; // глюкоза дисахаридтер тізімінде қайталанбасын
    if (have.some((n) => n.sys === sys || n.triv === sys || n.f === f)) continue;
    have.push({ topic, f, sys, rule: `${CLASS_INFO[cls].name}: ${s.name}` });
  }
}
export const namesOf = (topic: string): NameEntry[] => NAMES_BY_TOPIC[topic] ?? [];
export const nameRule = (topic: string): string | undefined => NAME_GROUPS.find((g) => (g.id === 'carbs' ? false : (GROUP_TOPIC[g.id] ?? g.id) === topic))?.rule;

// ───────── Карталар
export type CardKind = 'names' | 'rx' | 'qual' | 'named';
export const CARD_KINDS: Record<CardKind, { title: string; desc: string }> = {
  names: { title: 'Атаулар', desc: 'формула → атау' },
  rx: { title: 'Реакциялар', desc: 'реагенттер → өнім' },
  qual: { title: 'Сапалық реакциялар', desc: 'реактив → белгі' },
  named: { title: 'Атаулы реакциялар', desc: 'атауы → схемасы' },
};

const QUAL: [RegExp, string][] = [
  [/^Алкандар/, 'alkanes'], [/^Алкендер/, 'alkenes'], [/^Алкиндер/, 'alkynes'], [/^Бензол/, 'arenes'], [/^Фенол/, 'phenols'],
  [/^Спирттер/, 'alcohols'], [/^Көпатомды/, 'polyols'], [/^Альдегид/, 'aldehydes'], [/^(Карбон|Құмырсқа)/, 'acids'], [/^Олеин/, 'unsat_acids'],
  [/^(Аминдер|Анилин)/, 'amines'], [/^Глюкоза/, 'mono'], [/^Крахмал/, 'poly'], [/^Нәруыз/, 'proteins'],
];
export const qualTopic = (cls: string) => QUAL.find(([re]) => re.test(cls))?.[1];
export const QUAL_ROWS = SCHOOL.find((s) => s.id === 'qual-table')?.blocks.find((b) => b.table)?.table?.rows ?? [];

const side = (ts: { k: string; id: string }[]) => ts.map((t) => (t.k ?? '') + formulaText(t.id)).join(' + ');

export function scopeCards(s: StudyScope, kinds: CardKind[]): Card[] {
  const topics = s.topics.length ? s.topics : TOPIC_ORDER;
  const rx = scopeReactions(s);
  const out: Card[] = [];
  if (kinds.includes('names')) for (const t of topics) for (const n of namesOf(t)) {
    out.push({ id: `name:${n.f}|${n.sys}`, front: n.f, hint: `${TOPIC[t].name} · атауы қандай?`, back: n.sys, extra: n.triv && `Тривиал атауы: ${n.triv}`, rev: true });
  }
  if (kinds.includes('rx')) for (const r of rx) {
    const e = eqOf(r);
    if (!e) continue;
    out.push({ id: `rx:${r.id}`, front: `${side(e.left)} → ?`, hint: r.c ? `Шарты: ${r.c}. Не түзіледі?` : 'Не түзіледі?', back: side(e.right), extra: `${r.t}. ${r.x.split(/(?<=\.)\s/)[0]}` });
  }
  if (kinds.includes('qual')) for (const [cls, reag, sign] of QUAL_ROWS) {
    if (topics.includes(qualTopic(cls) ?? '')) out.push({ id: `qual:${cls}|${reag}`, front: `${cls} + ${reag}`, hint: 'Не байқалады?', back: sign });
  }
  if (kinds.includes('named')) for (const n of scopeNamed(s)) {
    out.push({ id: `named:${n.id}`, front: n.name, hint: 'Схемасы қандай?', back: n.scheme, extra: `${n.scientist} · ${n.memo}` });
  }
  return out;
}

/** Ауқымдағы реакцияларда кездесетін атаулы реакциялар мен ережелер */
export function scopeNamed(s: StudyScope) {
  if (!s.topics.length) return NAMED;
  const ids = new Set(scopeReactions({ ...s, easy: false }).flatMap((r) => [r.nm, r.rule]));
  return NAMED.filter((n) => ids.has(n.id));
}

export const rootCards = (): Card[] => [
  ...ROOTS.slice(1).map((r, i) => ({ id: `root:${r}`, front: `${r}-`, hint: 'Неше көміртек атомы?', back: `${i + 1} көміртек`, extra: `Мысалы: ${r}ан — C${i ? i + 1 : ''}H${2 * i + 4}` })),
  ...ENDINGS.filter((e) => ['Алкан', 'Алкен', 'Алкин', 'Біратомды спирт', 'Спирт', 'Альдегид', 'Амин'].includes(e.cls)).map((e) => ({ id: `ending:${e.cls}`, front: e.ending, hint: 'Бұл жұрнақ қай класты білдіреді?', back: e.cls, extra: `${e.group}. ${e.example}` })),
];

// ───────── Оқу жолындағы орны
export type StepId = 'look' | 'names' | 'react' | 'cards' | 'test';
export const STEP_INFO: Record<StepId, { title: string; ic: string }> = {
  look: { title: 'Танысу', ic: 'home' }, names: { title: 'Атаулар', ic: 'book' }, react: { title: 'Реакциялар', ic: 'flask' },
  cards: { title: 'Карталар', ic: 'cards' }, test: { title: 'Тест', ic: 'target' },
};
export const PASS = 70; // тесттен өту шегі, %

export function unitSteps(id: string): StepId[] {
  if (id === BASICS) return ['look', 'names', 'test'];
  return namesOf(id).length ? ['look', 'names', 'react', 'cards', 'test'] : ['look', 'react', 'cards', 'test'];
}
export function stepDone(p: Progress, id: string, s: StepId): boolean {
  if (s === 'react') return lessonReactions(id).every((r) => p.viewed[r.id]);
  if (s === 'test') return !!p.units?.[id]?.done;
  return !!p.units?.[id]?.steps[s];
}
export function unitState(p: Progress, id: string) {
  const steps = unitSteps(id);
  const done = steps.filter((s) => stepDone(p, id, s)).length;
  return { steps, done, total: steps.length, passed: !!p.units?.[id]?.done, next: steps.find((s) => !stepDone(p, id, s)) ?? steps[0] };
}
/** Тесті әлі өтілмеген бірінші сабақ; бәрі біткен болса — undefined */
export const currentUnit = (p: Progress) => UNITS.find((u) => !p.units?.[u.id]?.done);

/** Оқушы өзі таңдамаса — қазіргі сабақтың тақырыбы, оңай деңгей */
export function scopeFor(p: Progress): StudyScope {
  if (p.scope) return { easy: p.scope.easy, topics: p.scope.topics.filter((t) => TOPIC_ORDER.includes(t)) };
  const cur = currentUnit(p)?.id;
  return { topics: cur ? [cur === BASICS ? 'alkanes' : cur] : [], easy: true };
}
export const scopeLabel = (s: StudyScope) =>
  s.topics.length === 0 ? 'Барлық тақырып' : s.topics.length <= 3 ? s.topics.map((t) => TOPIC[t].name).join(', ') : `${s.topics.length} тақырып`;

export const unitTitle = (id: string) => (id === BASICS ? 'Кіріспе: атау қалай құралады' : TOPIC[id].name);
export { REACTIONS, isOrganic };
