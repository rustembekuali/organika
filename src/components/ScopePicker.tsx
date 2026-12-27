import React, { useState } from 'react';
import { TOPIC, CLASS_INFO } from '../data/topics';
import { TOPIC_ORDER } from '../data/path';
import { setScope, useProgress } from '../lib/store';
import { currentUnit, scopeFor, scopeLabel } from '../lib/scope';

/** Жаттығу мен карталарға ортақ таңдау: қай тақырыптар және қай деңгей */
export function ScopePicker() {
  const prog = useProgress();
  const s = scopeFor(prog);
  const [open, setOpen] = useState(false);
  const cur = currentUnit(prog)?.id;
  const passed = TOPIC_ORDER.filter((t) => prog.units?.[t]?.done);
  const toggle = (t: string) => setScope({ ...s, topics: s.topics.includes(t) ? s.topics.filter((x) => x !== t) : TOPIC_ORDER.filter((x) => x === t || s.topics.includes(x)) });
  const groups = [...new Set(TOPIC_ORDER.map((t) => TOPIC[t].group))];
  return (
    <section className="card scope" aria-label="Тақырып таңдау">
      <div className="scope-head">
        <div>
          <span className="eyebrow">Таңдалған тақырып</span>
          <div className="scope-now">{scopeLabel(s)}</div>
        </div>
        <div className="row gap wrap">
          <div className="seg" role="group" aria-label="Деңгей">
            <button className={s.easy ? 'on' : ''} aria-pressed={s.easy} onClick={() => setScope({ ...s, easy: true })}>Оңай</button>
            <button className={!s.easy ? 'on' : ''} aria-pressed={!s.easy} onClick={() => setScope({ ...s, easy: false })}>Барлық реакция</button>
          </div>
          <button className="btn ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Жабу' : 'Тақырыпты өзгерту'}</button>
        </div>
      </div>
      {open && (
        <div className="scope-body">
          <div className="chips">
            <button className={'chip' + (s.topics.length ? '' : ' on')} aria-pressed={!s.topics.length} onClick={() => setScope({ ...s, topics: [] })}>Барлық тақырып</button>
            {passed.length > 0 && <button className="chip" onClick={() => setScope({ ...s, topics: passed })}>Өткендерім ({passed.length})</button>}
            {cur && TOPIC[cur] && <button className="chip" onClick={() => setScope({ ...s, topics: [cur] })}>Қазіргі сабағым</button>}
          </div>
          {groups.map((g) => (
            <div key={g} className="scope-row">
              <span className="muted small">{g}</span>
              <div className="chips">
                {TOPIC_ORDER.filter((t) => TOPIC[t].group === g).map((t) => (
                  <button key={t} className={'chip cls' + (s.topics.includes(t) ? ' on' : '')} aria-pressed={s.topics.includes(t)} style={{ ['--c' as string]: CLASS_INFO[TOPIC[t].cls].color }} onClick={() => toggle(t)}><span className="dot" aria-hidden />{TOPIC[t].name}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
