import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DECKS, DECK_BY_ID, type Card, type Deck } from '../data/cards';
import { useProgress, rateCard, update, type Progress } from '../lib/store';
import { CARD_KINDS, scopeCards, scopeFor, scopeLabel, type CardKind } from '../lib/scope';
import { ScopePicker } from '../components/ScopePicker';
import { F } from '../lib/format';
import { A, Icon, go } from '../components/ui';

const KNOWN = 2; // осы қорапқа жеткен карта «меңгерілді» деп саналады

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const boxOf = (p: Progress, id: string) => p.cards?.[id]?.box;

function deckStats(p: Progress, d: Pick<Deck, 'cards'>) {
  let known = 0, weak = 0, seen = 0;
  for (const c of d.cards) {
    const b = boxOf(p, c.id);
    if (b === undefined) continue;
    seen++;
    if (b >= KNOWN) known++; else if (b === 0) weak++;
  }
  return { known, weak, seen, total: d.cards.length, toRepeat: d.cards.length - known };
}

export function CardsPage({ deck }: { deck?: string }) {
  const id = deck?.replace(/:.*$/, '');
  const weak = !!deck?.endsWith(':weak');
  if (id === 'mix') return <MixSession onlyWeak={weak} />;
  const d = id ? DECK_BY_ID[id] : undefined;
  if (d) return <CardSession title={d.title} cards={d.cards} onlyWeak={weak} page />;
  return <DeckList />;
}

const ALL_KINDS = Object.keys(CARD_KINDS) as CardKind[];
const kindsOf = (p: Progress): CardKind[] => { const k = ALL_KINDS.filter((x) => p.cardKinds?.includes(x)); return k.length ? k : ALL_KINDS; };

function MixSession({ onlyWeak }: { onlyWeak: boolean }) {
  const prog = useProgress();
  const [set] = useState(() => { const s = scopeFor(prog); return { title: scopeLabel(s), cards: scopeCards(s, kindsOf(prog)) }; });
  return <CardSession title={set.title} cards={set.cards} onlyWeak={onlyWeak} page />;
}

function DeckList() {
  const prog = useProgress();
  const scope = scopeFor(prog);
  const kinds = kindsOf(prog);
  const by = ALL_KINDS.map((k) => ({ k, cards: scopeCards(scope, [k]) }));
  const cards = by.filter((x) => kinds.includes(x.k)).flatMap((x) => x.cards);
  const s = deckStats(prog, { cards });
  const toggle = (k: CardKind) => update((p) => { const n = kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k]; p.cardKinds = n.length ? n : ALL_KINDS; });
  return (
    <div className="page cards">
      <header className="phead">
        <h1>Флэш-карталар</h1>
        <p className="lead">Тақырыпты да, карта түрін де өзің таңда. Таңдағаныңнан артық ештеңе шықпайды.</p>
      </header>
      <ScopePicker />
      <section className="card mix">
        <div className="mix-kinds" role="group" aria-label="Карта түрлері">
          {by.map(({ k, cards: c }) => (
            <button key={k} className={'mix-kind' + (kinds.includes(k) && c.length ? ' on' : '')} aria-pressed={kinds.includes(k)} disabled={!c.length} onClick={() => toggle(k)}>
              <span className="mk-check" aria-hidden>{kinds.includes(k) && c.length ? '✓' : ''}</span><b>{CARD_KINDS[k].title}</b><small>{c.length ? CARD_KINDS[k].desc : 'бұл тақырыпта жоқ'}</small><span className="mk-n">{c.length}</span>
            </button>
          ))}
        </div>
        <div className="mix-go">
          <div className="meter">
            <div className="meter-l"><span>Меңгерілді: {s.known}/{s.total}</span>{s.weak > 0 && <span className="deck-weak">Білмейтінім: {s.weak}</span>}</div>
            <div className="meter-b"><span style={{ width: `${s.total ? (s.known / s.total) * 100 : 0}%` }} /></div>
          </div>
          <div className="row gap wrap">
            <button className="btn big" disabled={!cards.length} onClick={() => go('cards-mix')}>{cards.length} картаны бастау <Icon n="arrow" size={16} /></button>
            {s.seen > 0 && s.toRepeat > 0 && <A to="cards-mix:weak" className="btn ghost">Тек меңгерілмегендер ({s.toRepeat})</A>}
          </div>
        </div>
      </section>
      <details className="card ready-decks">
        <summary>Дайын колодалар (барлық тақырып аралас)</summary>
        <ul className="plain">
          {DECKS.map((d) => { const t = deckStats(prog, d); return <li key={d.id}><A to={'cards-' + d.id}><b>{d.title}</b></A> <span className="muted small">{d.desc} · {t.known}/{t.total}</span></li>; })}
        </ul>
      </details>
      <section className="card tips">
        <h2 className="h-card">Қалай жаттаған тиімді?</h2>
        <ul>
          <li>Жауапты көрмес бұрын <b>дауыстап айт</b> немесе қағазға жаз.</li>
          <li>Карта екі рет қатарынан «Білемін» деп белгіленсе, меңгерілді деп саналады. Ертеңіне «Тек меңгерілмегендер» түймесімен қайтала.</li>
          <li>Пернетақта: <kbd>Бос орын</kbd> — аудару, <kbd>→</kbd> — білемін, <kbd>←</kbd> — білмедім. Телефонда картаны оңға немесе солға сырғыт.</li>
        </ul>
      </section>
    </div>
  );
}

interface SessionProps {
  title: string;
  cards: Card[];
  onlyWeak?: boolean;
  /** Жеке бет ретінде (сабақ ішінде емес) */
  page?: boolean;
  /** Сабақ ішінде: карталар біткенде (немесе өткізіп жібергенде) келесі қадам */
  done?: { label: string; go: () => void };
}
export function CardSession({ title, cards, onlyWeak = false, page, done: after }: SessionProps) {
  const prog = useProgress();
  const canReverse = cards.length > 0 && cards.every((c) => c.rev);
  const [rev, setRev] = useState(false);
  const build = () => {
    const pool = onlyWeak ? cards.filter((c) => (boxOf(prog, c.id) ?? 0) < KNOWN) : cards;
    return shuffle(pool.length ? pool : cards);
  };
  const [queue, setQueue] = useState<Card[]>(build);
  const [pos, setPos] = useState(0);
  const [flip, setFlip] = useState(false);
  const [res, setRes] = useState({ known: 0, again: 0 });
  const [missed, setMissed] = useState<Card[]>([]);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const total = useMemo(() => new Set(queue.map((c) => c.id)).size, [queue]);
  const card = queue[pos];
  const done = pos >= queue.length;

  const restart = (only?: Card[]) => { setQueue(shuffle(only ?? cards)); setPos(0); setFlip(false); setRes({ known: 0, again: 0 }); setMissed([]); };
  const rate = (known: boolean) => {
    if (!card || !flip) return;
    rateCard(card.id, known);
    setRes((r) => ({ known: r.known + (known ? 1 : 0), again: r.again + (known ? 0 : 1) }));
    if (!known) {
      setMissed((m) => (m.some((x) => x.id === card.id) ? m : [...m, card]));
      // білмеген карта 3 картадан кейін қайта шығады
      setQueue((q) => { const n = [...q]; n.splice(Math.min(pos + 4, n.length), 0, card); return n; });
    }
    setFlip(false); setDrag(0); setPos((p) => p + 1);
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || done) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setFlip((f) => !f); }
      if (e.key === 'ArrowRight') rate(true);
      if (e.key === 'ArrowLeft') rate(false);
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });

  const front = card ? (rev ? card.back : card.front) : '';
  const back = card ? (rev ? card.front : card.back) : '';
  const hint = card ? (rev ? 'Формуласы қандай?' : card.hint) : '';
  const left = queue.length - pos;

  return (
    <div className={(page ? 'page ' : '') + 'cards session'}>
      <header className="sess-head">
        <div>
          {page && <span className="page-kicker">Флэш-карталар{onlyWeak ? ' · меңгерілмегендер' : ''}</span>}
          {page ? <h1 className="sess-t">{title}</h1> : <h2 className="sess-t">{title}</h2>}
        </div>
        {canReverse && (
          <div className="seg" role="group" aria-label="Бағыты">
            <button className={!rev ? 'on' : ''} onClick={() => { setRev(false); setFlip(false); }}>Формула → атау</button>
            <button className={rev ? 'on' : ''} onClick={() => { setRev(true); setFlip(false); }}>Атау → формула</button>
          </div>
        )}
      </header>

      {done ? (
        <section className="card sess-done">
          <div className="sd-score"><b>{res.known}</b> білдің · <b className="bad">{missed.length}</b> қайталау керек</div>
          <p>{missed.length === 0 ? 'Тамаша! Бұл колоданың барлық картасын білдің.' : 'Төмендегі карталарды тағы бір қайтала — ертең оларды «Тек меңгерілмегендер» арқылы ашуға болады.'}</p>
          {missed.length > 0 && <ul className="plain">{missed.map((c) => <li key={c.id}><F s={rev ? c.back : c.front} /> → <b><F s={rev ? c.front : c.back} /></b></li>)}</ul>}
          <div className="row gap wrap">
            {after && <button className="btn big" onClick={after.go}>{after.label} <Icon n="arrow" size={16} /></button>}
            {missed.length > 0 && <button className={'btn' + (after ? ' ghost' : '')} onClick={() => restart(missed)}>Қателерді қайталау ({missed.length})</button>}
            <button className={'btn' + (missed.length || after ? ' ghost' : '')} onClick={() => restart()}>Колоданы қайта бастау</button>
            {page && <button className="btn ghost" onClick={() => go('cards')}>Басқа карталар</button>}
          </div>
        </section>
      ) : (
        <>
          <div className="sess-bar">
            <div className="meter-b"><span style={{ width: `${(pos / queue.length) * 100}%` }} /></div>
            <span className="muted small">{pos + 1}/{queue.length} · білдің: {res.known} · қайталау: {res.again}{queue.length > total ? ` · ${queue.length - total} қайталанған` : ''}</span>
          </div>
          <div className="fc-wrap">
            <div
              className={'fc' + (flip ? ' flipped' : '') + (drag > 60 ? ' to-know' : drag < -60 ? ' to-again' : '')}
              role="button" tabIndex={0} aria-label={flip ? `Жауап: ${back}. Бағалау үшін төмендегі батырмаларды бас.` : `Сұрақ: ${front}. Жауабын көру үшін бас.`}
              style={drag ? { transform: `translateX(${drag}px) rotate(${drag / 18}deg)` } : undefined}
              onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; }}
              onPointerMove={(e) => { if (start.current && flip && e.pointerType !== 'mouse') setDrag(e.clientX - start.current.x); }}
              onPointerUp={(e) => {
                const s = start.current; start.current = null;
                if (!s) return;
                const dx = e.clientX - s.x, dy = e.clientY - s.y;
                if (flip && Math.abs(dx) > 90) { rate(dx > 0); return; }
                setDrag(0);
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) setFlip((f) => !f);
              }}
              onPointerCancel={() => { start.current = null; setDrag(0); }}
            >
              <div className="fc-inner">
                <div className="fc-face fc-front">
                  <span className="fc-hint">{hint}</span>
                  <div className={'fc-main' + (front.length > 18 ? ' long' : '')}><F s={front} /></div>
                  <span className="fc-tap">Жауабын көру үшін бас</span>
                </div>
                <div className="fc-face fc-back">
                  <span className="fc-hint">Жауабы</span>
                  <div className={'fc-main' + (back.length > 18 ? ' long' : '')}><F s={back} /></div>
                  {card?.extra && <p className="fc-extra"><F s={card.extra} /></p>}
                </div>
              </div>
            </div>
          </div>
          <div className="fc-actions">
            {flip ? (
              <>
                <button className="fc-btn again" onClick={() => rate(false)}><span aria-hidden>✗</span> Білмедім</button>
                <button className="fc-btn know" onClick={() => rate(true)}><span aria-hidden>✓</span> Білемін</button>
              </>
            ) : (
              <button className="btn big" onClick={() => setFlip(true)}>Жауабын көру</button>
            )}
          </div>
          <p className="muted small center">{flip ? 'Шынымен білдің бе? Өзіңе адал бол — білмеген карта кейін қайта келеді.' : `Ойланып көр, сосын картаны бас. Қалды: ${left}`}</p>
          {after && <p className="center"><button className="linkish" onClick={after.go}>Бұларды білемін, өткізіп жіберу</button></p>}
        </>
      )}
    </div>
  );
}
