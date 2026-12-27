import React from 'react';
import { UNITS, UNIT, BASICS } from '../data/path';
import { TOPIC, CLASS_INFO } from '../data/topics';
import { useProgress } from '../lib/store';
import { PASS, STEP_INFO, currentUnit, lessonReactions, stepDone, unitState, unitTitle } from '../lib/scope';
import { A, Icon, LearnTabs } from '../components/ui';
import { Mol3D } from '../components/Ball3D';

const ROW = 128, COL = 54, NODE = 96;
const SWING = [0, 1, 2, 1]; // ирек жол: түйіннің көлденең ығысуы

/** Оқу жолы: барлық тақырып бір жолда. Әр тақырып толық сабақ, тесті өтілгенде ғана келесісі ұсынылады */
export function GuidePage() {
  const prog = useProgress();
  const cur = currentUnit(prog);
  const passed = UNITS.filter((u) => prog.units?.[u.id]?.done).length;
  const groups: { title: string; ids: string[] }[] = [];
  for (const u of UNITS) {
    const t = u.id === BASICS ? 'Бастау' : TOPIC[u.id].group;
    const g = groups[groups.length - 1];
    if (g?.title === t) g.ids.push(u.id); else groups.push({ title: t, ids: [u.id] });
  }
  return (
    <div className="page guide">
      <LearnTabs on="guide" />
      <header className="phead">
        <h1>Оқу жолы</h1>
        <p className="lead">Бір тақырыпты толық бітіріп барып, келесісіне өтесің. Әр сабақ: танысу, атаулар, реакциялар, карталар, тест.</p>
      </header>
      <div className="path-grid">
        <aside className="path-side">
          {cur ? <NowCard id={cur.id} /> : <section className="card"><h2 className="h-card">Жол аяқталды!</h2><p>Барлық тақырыптың тестін өттің. Енді барлық тақырып бойынша аралас жаттығуға көш.</p><A to="practice" className="btn">Жаттығу</A></section>}
          <section className="card path-total">
            <div className="meter-l"><span>Өтілген тақырыптар</span><b>{passed}/{UNITS.length}</b></div>
            <div className="meter-b"><span style={{ width: `${(passed / UNITS.length) * 100}%` }} /></div>
            <p className="muted small">Тақырып тесттен {PASS}% жинағанда өтілді деп саналады. Бұрыннан білетін тақырыбың болса, бірден сол сабақтың тестін тапсыра аласың.</p>
          </section>
          <details className="card teacher-note">
            <summary>Мұғалімге</summary>
            <ul>
              <li>Оқушыға сабақтың сілтемесін жіберіңіз, мысалы <code>{location.origin + location.pathname}#u-alkanes</code>.</li>
              <li>Прогресс оқушының құрылғысында сақталады. Нәтижені «Профиль» бетіндегі прогресс кодымен жібереді.</li>
            </ul>
          </details>
        </aside>
        <div className="path">
          {groups.map((g) => {
            const xy = g.ids.map((_, i) => [NODE / 2 + SWING[i % 4] * COL, ROW * i + NODE / 2 + 8]);
            return (
              <section key={g.title} className="path-group">
                <h2 className="path-h">{g.title}</h2>
                <div className="path-nodes" style={{ height: ROW * g.ids.length }}>
                  <svg className="path-line" width={NODE + COL * 2} height={ROW * g.ids.length} aria-hidden>
                    {xy.slice(1).map(([x, y], i) => { const [a, b] = xy[i], mid = (b + y) / 2; return <path key={i} className={prog.units?.[g.ids[i]]?.done ? 'ok' : ''} d={`M${a} ${b}C${a} ${mid} ${x} ${mid} ${x} ${y}`} />; })}
                  </svg>
                  {g.ids.map((id, i) => <PathNode key={id} id={id} current={cur?.id === id} x={xy[i][0]} y={xy[i][1]} />)}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function PathNode({ id, current, x, y }: { id: string; current: boolean; x: number; y: number }) {
  const prog = useProgress();
  const s = unitState(prog, id);
  const color = id === BASICS ? 'var(--accent)' : CLASS_INFO[TOPIC[id].cls].color;
  const C = 2 * Math.PI * 45;
  const state = s.passed ? `Өтілді · ${prog.units![id].best}%` : s.done ? `${s.done}/${s.total} қадам` : current ? 'Осыдан баста' : id === BASICS ? 'Түбір мен жұрнақ' : `${lessonReactions(id).length} реакция`;
  return (
    <A to={'u-' + id} className={'path-node' + (s.passed ? ' done' : '') + (current ? ' current' : '') + (!s.passed && !current && !s.done ? ' later' : '')} style={{ top: y - NODE / 2 }}>
      <span className="pn-ball" style={{ left: x - NODE / 2, ['--c' as string]: color }}>
        <svg viewBox="0 0 96 96" aria-hidden><circle cx="48" cy="48" r="45" className="pn-track" /><circle cx="48" cy="48" r="45" className="pn-ring" strokeDasharray={`${C * (s.passed ? 1 : s.done / s.total)} ${C}`} transform="rotate(-90 48 48)" /></svg>
        <Mol3D id={UNIT[id].mols[0][0]} still={!current && !s.passed} />
        {s.passed && <span className="pn-ok" aria-hidden>✓</span>}
      </span>
      <span className="pn-text" style={{ left: x + NODE / 2 + 14 }}><b>{unitTitle(id)}</b><small>{state}</small></span>
    </A>
  );
}

/** Қазіргі сабақ карточкасы: оқу жолында да, басты бетте де бірдей */
export function NowCard({ id }: { id: string }) {
  const prog = useProgress();
  const s = unitState(prog, id);
  return (
    <section className="card now">
      <div className="now-mol"><Mol3D id={UNIT[id].mols[0][0]} interactive /></div>
      <div className="now-body">
        <span className="eyebrow">Қазіргі сабақ</span>
        <h2 className="now-t">{unitTitle(id)}</h2>
        <p className="muted">{UNIT[id].idea}</p>
        <ol className="now-steps">
          {s.steps.map((k) => { const ok = stepDone(prog, id, k); return <li key={k} className={ok ? 'ok' : k === s.next ? 'next' : ''}><A to={`u-${id}:${k}`}><span aria-hidden>{ok ? '✓' : ''}</span>{STEP_INFO[k].title}</A></li>; })}
        </ol>
        <A to={'u-' + id} className="btn big">{s.done ? 'Жалғастыру' : 'Сабақты бастау'} <Icon n="arrow" size={16} /></A>
      </div>
    </section>
  );
}
