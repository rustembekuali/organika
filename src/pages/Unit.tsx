import React, { useEffect, useMemo, useState } from 'react';
import { UNITS, UNIT, BASICS } from '../data/path';
import { TOPIC } from '../data/topics';
import { useProgress, markStep, markViewed, recordTest, setScope } from '../lib/store';
import { PASS, STEP_INFO, lessonPart, lessonReactions, nameRule, rootCards, scopeCards, stepDone, unitState, unitTitle, type StepId } from '../lib/scope';
import { unitTest } from '../lib/quiz';
import { F } from '../lib/format';
import { A, Icon, go } from '../components/ui';
import { Mol3D, Reaction3D, hasRx3D } from '../components/Ball3D';
import { Film, hasScene } from '../components/Film';
import { Equation } from '../components/Reaction';
import { QuizBlock } from '../components/Quiz';
import { CardSession } from './Cards';

/** Бір тақырыптың толық сабағы: танысу → атаулар → реакциялар → карталар → тест */
export function UnitPage({ id, step }: { id: string; step?: string }) {
  const prog = useProgress();
  const u = UNIT[id];
  const st = u ? unitState(prog, id) : null;
  const [entry] = useState(() => st?.next); // сабаққа кіргенде — тоқтаған жерден
  if (!u || !st) return <div className="page">Сабақ табылмады.</div>;
  const cur = (st.steps.includes(step as StepId) ? step : entry) as StepId;
  const idx = st.steps.indexOf(cur);
  const next = st.steps[idx + 1];
  const no = UNITS.indexOf(u);
  const goStep = (s: StepId) => go(`u-${id}:${s}`);
  const finish = () => { markStep(id, cur); if (next) goStep(next); };
  return (
    <div className="page unit">
      <nav className="crumbs"><A to="guide">Оқу жолы</A><span>{no + 1}-сабақ / {UNITS.length}</span></nav>
      <header className="unit-head">
        <h1>{unitTitle(id)}</h1>
        {st.passed && <span className="badge lv-base">✓ Өтілді · {prog.units![id].best}%</span>}
      </header>
      <ol className="unit-steps" aria-label="Сабақ қадамдары">
        {st.steps.map((s, i) => {
          const ok = stepDone(prog, id, s);
          return (
            <li key={s} className={(ok ? 'ok ' : '') + (s === cur ? 'on' : '')}>
              <button onClick={() => goStep(s)} aria-current={s === cur ? 'step' : undefined}><span className="us-n" aria-hidden>{ok ? '✓' : i + 1}</span><span>{STEP_INFO[s].title}</span></button>
            </li>
          );
        })}
      </ol>
      <div key={id + cur}>
        {cur === 'look' && <Look id={id} onNext={finish} />}
        {cur === 'names' && <Names id={id} onNext={finish} nextTitle={next && STEP_INFO[next].title} />}
        {cur === 'react' && <ReactStep id={id} onNext={finish} />}
        {cur === 'cards' && <RxCards id={id} onNext={finish} />}
        {cur === 'test' && <Test id={id} />}
      </div>
    </div>
  );
}

function Look({ id, onNext }: { id: string; onNext: () => void }) {
  const u = UNIT[id];
  const [m, setM] = useState(0);
  return (
    <>
      <section className="look">
        <div className="look-stage">
          <Mol3D id={u.mols[m][0]} interactive />
          <div className="look-cap"><b>{u.mols[m][1]}</b><span className="muted small">Сүйреп айналдырып көр</span></div>
          <div className="chips look-tabs">
            {u.mols.map(([k, l], i) => <button key={k} className={'chip' + (i === m ? ' on' : '')} aria-pressed={i === m} onClick={() => setM(i)}>{l.split(':')[0]}</button>)}
          </div>
        </div>
        <div className="look-text">
          <p className="look-idea"><F s={u.idea} /></p>
          <dl className="look-facts">{u.facts.map(([t, d]) => <div key={t}><dt>{t}</dt><dd><F s={d} /></dd></div>)}</dl>
          <button className="btn big" onClick={onNext}>Түсіндім, атауларға көшу <Icon n="arrow" size={16} /></button>
          {id === BASICS && <p className="small"><A to="s-valence">Толығырақ: көміртек неге төрт байланыс түзеді?</A></p>}
        </div>
      </section>
    </>
  );
}

function Names({ id, onNext, nextTitle }: { id: string; onNext: () => void; nextTitle?: string }) {
  const cards = useMemo(() => (id === BASICS ? rootCards() : scopeCards({ topics: [id], easy: true }, ['names'])), [id]);
  const rule = id === BASICS ? 'Түбір көміртек санын, жұрнақ заттың класын көрсетеді: проп (3) + ан (алкан) = пропан.' : nameRule(id);
  return (
    <>
      {rule && <p className="unit-rule"><b>Ереже.</b> <F s={rule} /></p>}
      <CardSession title={`Атаулар · ${cards.length} карта`} cards={cards} done={{ label: `Келесі қадам: ${nextTitle}`, go: onNext }} />
    </>
  );
}

function RxCards({ id, onNext }: { id: string; onNext: () => void }) {
  const cards = useMemo(() => scopeCards({ topics: [id], easy: true }, ['rx', 'qual', 'named']), [id]);
  return <CardSession title={`Реакция карталары · ${cards.length}`} cards={cards} done={{ label: 'Келесі қадам: Тест', go: onNext }} />;
}

function ReactStep({ id, onNext }: { id: string; onNext: () => void }) {
  const prog = useProgress();
  const rs = useMemo(() => lessonReactions(id), [id]);
  const [i, setI] = useState(() => Math.max(0, rs.findIndex((r) => !prog.viewed[r.id])));
  const [view, setView] = useState<'3d' | '2d'>('3d');
  const r = rs[i];
  useEffect(() => { markViewed(r.id); }, [r.id]);
  const can3 = hasRx3D(r.id), can2 = hasScene(r.id);
  const v = view === '3d' && can3 ? '3d' : can2 ? '2d' : can3 ? '3d' : null;
  const last = i === rs.length - 1;
  const seen = rs.filter((x) => prog.viewed[x.id]).length;
  return (
    <section className="lesson">
      <div className="lesson-main">
        <div className="lesson-top">
          <div><span className="eyebrow">{lessonPart(r, id)} · {i + 1}/{rs.length}</span><h2 className="lesson-t">{r.t}</h2></div>
          {can3 && can2 && (
            <div className="seg" role="group" aria-label="Анимация түрі">
              <button className={v === '3d' ? 'on' : ''} aria-pressed={v === '3d'} onClick={() => setView('3d')}>3D</button>
              <button className={v === '2d' ? 'on' : ''} aria-pressed={v === '2d'} onClick={() => setView('2d')}>Қадамдап</button>
            </div>
          )}
        </div>
        {v === '3d' && <Reaction3D key={r.id} rid={r.id} />}
        {v === '2d' && <Film key={r.id} steps={[{ rid: r.id }]} autoplay simple />}
        <div className="lesson-eq"><Equation r={r} big /></div>
        <p className="lesson-x"><F s={r.x} /></p>
        {(r.ob || r.b || r.m) && (
          <dl className="lesson-notes">
            {r.b && <div><dt>Не өзгерді?</dt><dd><F s={r.b} /></dd></div>}
            {r.ob && <div><dt>Не байқалады?</dt><dd><F s={r.ob} /></dd></div>}
            {r.m && <div className="bad"><dt>Абайла</dt><dd><F s={r.m} /></dd></div>}
          </dl>
        )}
        <div className="lesson-nav">
          <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>← Алдыңғы</button>
          {last
            ? <button className="btn" onClick={() => { const miss = rs.findIndex((x) => !prog.viewed[x.id]); if (miss >= 0 && miss !== i) setI(miss); else onNext(); }}>{seen < rs.length ? 'Қаралмағанына өту' : 'Келесі қадам: Карталар'} <Icon n="arrow" size={16} /></button>
            : <button className="btn" onClick={() => setI(i + 1)}>Келесі реакция <Icon n="arrow" size={16} /></button>}
        </div>
      </div>
      <ol className="lesson-list" aria-label="Сабақтағы реакциялар">
        {rs.map((x, k) => (
          <React.Fragment key={x.id}>
            {(k === 0 || lessonPart(rs[k - 1], id) !== lessonPart(x, id)) && <li className="ll-h">{lessonPart(x, id)}</li>}
            <li><button className={(k === i ? 'on ' : '') + (prog.viewed[x.id] ? 'ok' : '')} aria-current={k === i} onClick={() => setI(k)}><span aria-hidden>{prog.viewed[x.id] ? '✓' : ''}</span>{x.t}</button></li>
          </React.Fragment>
        ))}
      </ol>
    </section>
  );
}

function Test({ id }: { id: string }) {
  const prog = useProgress();
  const [qs, setQs] = useState<ReturnType<typeof unitTest> | null>(null);
  const [n, setN] = useState(0);
  const [ok, setOk] = useState(0);
  const st = unitState(prog, id);
  const missing = st.steps.filter((s) => s !== 'test' && !stepDone(prog, id, s));
  const nextU = UNITS[UNITS.indexOf(UNIT[id]) + 1];
  const best = prog.units?.[id]?.best ?? 0;
  const start = () => { setQs(unitTest(id)); setN(0); setOk(0); };
  if (!qs) return (
    <section className="card test-intro">
      <h2 className="h-card">Тақырыпты бекіту тесті</h2>
      <p>Сұрақтар тек осы тақырыптан және бұрын өткеніңнен алынады. {PASS}% жинасаң, тақырып өтілді деп саналады да, оқу жолы келесісіне көшеді.{best > 0 && <> Ең жақсы нәтижең: <b>{best}%</b>.</>}</p>
      {TOPIC[id] && <><h3 className="h-sm">Бастамас бұрын: жиі қателер</h3><ul className="notes">{TOPIC[id].mistakes.map((m) => <li key={m}><F s={m} /></li>)}</ul></>}
      {missing.length > 0 && <p className="warn">Әлі өтілмеген қадамдар: {missing.map((s, i) => <React.Fragment key={s}>{i > 0 && ', '}<A to={`u-${id}:${s}`}>{STEP_INFO[s].title.toLowerCase()}</A></React.Fragment>)}. Тестке солардан кейін кірген оңай.</p>}
      <button className="btn big" onClick={start}>Тестті бастау <Icon n="arrow" size={16} /></button>
    </section>
  );
  if (n >= qs.length) {
    const pct = Math.round((ok / qs.length) * 100), pass = pct >= PASS;
    return (
      <section className={'card test-end ' + (pass ? 'pass' : '')}>
        {pass && <div className="test-mol"><Mol3D id={UNIT[id].mols[0][0]} /></div>}
        <div>
          <div className="test-score">{ok}/{qs.length} <small>{pct}%</small></div>
          <p>{pass ? `«${unitTitle(id)}» тақырыбын бітірдің!` : `Өту үшін ${PASS}% керек. Қате кеткен сұрақтарың қайталау тізімінде тұр. Реакцияларды тағы бір қарап шығып, қайта тапсыр.`}</p>
          <div className="row gap wrap">
            {pass && nextU && <A to={'u-' + nextU.id} className="btn big">Келесі тақырып: {unitTitle(nextU.id)} <Icon n="arrow" size={16} /></A>}
            {!pass && id !== BASICS && <A to={`u-${id}:react`} className="btn">Реакцияларды қайталау</A>}
            <button className={'btn' + (pass || id !== BASICS ? ' ghost' : '')} onClick={start}>Қайта тапсыру</button>
            {TOPIC[id] && <button className="btn ghost" onClick={() => { setScope({ topics: [id], easy: false }); go('practice'); }}>Күрделірек жаттығу</button>}
            <A to="guide" className="btn ghost">Оқу жолы</A>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="card">
      <div className="sess-bar"><div className="meter-b"><span style={{ width: `${(n / qs.length) * 100}%` }} /></div><span className="muted small">{n + 1}/{qs.length} · дұрыс: {ok}</span></div>
      <QuizBlock key={qs[n].key} q={qs[n]} onAnswer={(right) => {
        const total = ok + (right ? 1 : 0);
        setOk(total);
        if (n === qs.length - 1) recordTest(id, Math.round((total / qs.length) * 100), PASS);
      }} onNext={() => setN(n + 1)} nextLabel={n === qs.length - 1 ? 'Нәтижені көру' : undefined} />
    </section>
  );
}

