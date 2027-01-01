import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { analyzeResumeAgainstJD } from '../engine/analyzer';
import {
  acceptMessage, askMessage, compareOffers, convert, CURRENCIES, declineMessage, emptyOffer, money, PERIODS, proofsFrom, stillToAsk, timeMessage, VISAS, yearly,
  type Ask, type AskDetails,
} from '../engine/offers';
import { nextStep, titleOf } from '../engine/tracker';
import type { Offer, SavedSession } from '../types';

interface OffersPanelProps {
  sessions: SavedSession[];
  openId: string | null;
  needsVisa: boolean;
  rates: Record<string, number>;
  now: number;
  onRates: (rates: Record<string, number>) => void;
  onOpenId: (id: string) => void;
  onOffer: (id: string, offer: Offer) => void;
  onBoard: () => void;
  onNotify: (msg: string) => void;
}

type Kind = 'ask' | 'time' | 'accept' | 'decline';
const KINDS: Record<Kind, string> = { ask: 'Ask for more', time: 'Ask for time', accept: 'Accept', decline: 'Turn it down' };
const ASKS: Record<Ask, string> = { pay: 'Higher pay', signing: 'A joining payment', visa: 'Visa fees paid', remote: 'Days at home', holiday: 'More holiday', start: 'A different start date' };

function NumberBox({ label, value, unit, onChange }: { label: string; value?: number; unit?: string; onChange: (n: number | undefined) => void }) {
  return (
    <label>
      {label}
      <span className="offer-unit">
        <input
          className="input-base"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value ?? ''}
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            onChange(Number.isFinite(n) && n >= 0 ? n : undefined);
          }}
        />
        {unit && <i>{unit}</i>}
      </span>
    </label>
  );
}

function OfferForm({ offer, onChange }: { offer: Offer; onChange: (change: Partial<Offer>) => void }) {
  return (
    <div className="offer-form">
      <NumberBox label="Basic pay before tax" value={offer.pay} onChange={(pay) => onChange({ pay })} />
      <label>
        Currency
        <select className="input-base" value={offer.currency} onChange={(e) => onChange({ currency: e.target.value })}>
          {CURRENCIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Paid
        <select className="input-base" value={offer.per} onChange={(e) => onChange({ per: e.target.value as Offer['per'] })}>
          {Object.entries(PERIODS).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <NumberBox label="Hours a week" value={offer.hours} onChange={(hours) => onChange({ hours })} />
      <NumberBox label="Bonus" unit="%" value={offer.bonus} onChange={(bonus) => onChange({ bonus })} />
      <NumberBox label="Joining payment" value={offer.signing} onChange={(signing) => onChange({ signing })} />
      <NumberBox label="Employer pension" unit="%" value={offer.pension} onChange={(pension) => onChange({ pension })} />
      <NumberBox label="Paid holiday" unit="days" value={offer.holiday} onChange={(holiday) => onChange({ holiday })} />
      <label>
        Days at home
        <select className="input-base" value={offer.remote ?? ''} onChange={(e) => onChange({ remote: e.target.value === '' ? undefined : Number(e.target.value) })}>
          <option value="">Not sure</option>
          <option value={0}>None</option>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n} a week
            </option>
          ))}
          <option value={5}>Every day</option>
        </select>
      </label>
      <label>
        Visa
        <select className="input-base" value={offer.visa ?? ''} onChange={(e) => onChange({ visa: (e.target.value || undefined) as Offer['visa'] })}>
          <option value="">Not sure</option>
          {Object.entries(VISAS).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Start date
        <input type="date" className="input-base" value={offer.start ?? ''} onChange={(e) => onChange({ start: e.target.value || undefined })} />
      </label>
      <label>
        Reply by
        <input type="date" className="input-base" value={offer.replyBy ?? ''} onChange={(e) => onChange({ replyBy: e.target.value || undefined })} />
      </label>
    </div>
  );
}

function Messages({ session, others, onNotify }: { session: SavedSession; others: boolean; onNotify: (msg: string) => void }) {
  const offer = session.offer ?? emptyOffer();
  const proofs = useMemo(() => {
    const skills = session.jobDescription.trim()
      ? analyzeResumeAgainstJD(session.resume, session.jobDescription, new Map(), []).keywords.filter((k) => k.presentInResume && k.category !== 'action').map((k) => k.term)
      : [];
    return proofsFrom(session, skills);
  }, [session]);
  const [kind, setKind] = useState<Kind>('ask');
  const [until, setUntil] = useState('');
  const [d, setD] = useState<AskDetails>(() => ({ asks: ['pay'], proof: proofs[0], otherOffer: false }));
  /** Null until they change it, so the message keeps following their choices. */
  const [edited, setEdited] = useState<string | null>(null);

  const written = kind === 'ask' ? askMessage(session, { ...d, otherOffer: d.otherOffer && others }) : kind === 'time' ? timeMessage(session, until) : kind === 'accept' ? acceptMessage(session) : declineMessage(session);
  const text = edited ?? written;
  const gaps = (text.match(/\[[^\]]+\]/g) ?? []).length;
  const more = d.target && offer.pay ? (d.target / offer.pay - 1) * 100 : null;
  const has = (k: Ask) => d.asks.includes(k);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(gaps ? 'Copied. Fill in the parts in [brackets] before you send it.' : 'Copied. Read it once more before you send it.');
    } catch {
      onNotify('Your browser blocked copying. Allow clipboard access and try again.');
    }
  };

  return (
    <section className="progress-card">
      <h4>Write to them</h4>
      <div className="finder-tabs offer-kinds" role="group" aria-label="Kind of message">
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === kind}
            onClick={() => {
              if (k === kind || (edited !== null && !window.confirm('Your changes to this message will be lost. Continue?'))) return;
              setEdited(null);
              setKind(k);
            }}
          >
            {KINDS[k]}
          </button>
        ))}
      </div>
      <div className="offer-write">
        {(kind === 'ask' || kind === 'time') && (
          <fieldset disabled={edited !== null}>
            {kind === 'time' ? (
              <label>
                Answer them by
                <input type="date" className="input-base" value={until} onChange={(e) => setUntil(e.target.value)} />
              </label>
            ) : (
              <>
                <legend>What would you like? One or two things work better than a long list.</legend>
                <div className="offer-asks">
                  {(Object.keys(ASKS) as Ask[]).map((k) => (
                    <label key={k} className="offer-tick">
                      <input type="checkbox" checked={has(k)} onChange={(e) => setD({ ...d, asks: e.target.checked ? [...d.asks, k] : d.asks.filter((x) => x !== k) })} /> {ASKS[k]}
                    </label>
                  ))}
                </div>
                {has('pay') && <NumberBox label={`Pay you’d like, ${PERIODS[offer.per]}`} unit={offer.currency} value={d.target} onChange={(target) => setD({ ...d, target })} />}
                {has('pay') && more !== null && (
                  <p className={more <= 0 ? 'offer-warn' : undefined}>
                    {more <= 0 ? 'That isn’t more than they’ve offered.' : `${more.toFixed(more < 10 ? 1 : 0)}% above their offer. Check it against adverts for similar jobs, because this app has no salary data.`}
                  </p>
                )}
                {has('signing') && <NumberBox label="Joining payment" unit={offer.currency} value={d.signing} onChange={(signing) => setD({ ...d, signing })} />}
                {has('remote') && <NumberBox label="Days at home each week" value={d.remote} onChange={(remote) => setD({ ...d, remote })} />}
                {has('holiday') && <NumberBox label="Days of holiday" value={d.holiday} onChange={(holiday) => setD({ ...d, holiday })} />}
                {has('start') && (
                  <label>
                    Start date
                    <input type="date" className="input-base" value={d.start ?? ''} onChange={(e) => setD({ ...d, start: e.target.value })} />
                  </label>
                )}
                {proofs.length > 0 && (
                  <label>
                    Back it up with
                    <select className="input-base" value={d.proof ?? ''} onChange={(e) => setD({ ...d, proof: e.target.value || undefined })}>
                      {proofs.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                      <option value="">Nothing</option>
                    </select>
                  </label>
                )}
                {others && (
                  <label className="offer-tick">
                    <input type="checkbox" checked={d.otherOffer} onChange={(e) => setD({ ...d, otherOffer: e.target.checked })} /> Say I have another offer
                  </label>
                )}
              </>
            )}
          </fieldset>
        )}
        <div>
          <textarea className="textarea-base" aria-label="Message" rows={16} value={text} onChange={(e) => setEdited(e.target.value)} />
          <div className="offer-copy">
            <button type="button" className="btn btn-primary" onClick={copy}>
              <Copy size={15} /> Copy message
            </button>
            {edited !== null && (
              <button type="button" className="link-button" onClick={() => setEdited(null)}>
                Undo my changes
              </button>
            )}
            {gaps > 0 && <span className="offer-warn">{gaps === 1 ? 'One part' : `${gaps} parts`} in [brackets] to fill in</span>}
          </div>
        </div>
      </div>
    </section>
  );
}

export function OffersPanel({ sessions, openId, needsVisa, rates, now, onRates, onOpenId, onOffer, onBoard, onNotify }: OffersPanelProps) {
  const offers = sessions.filter((s) => s.status === 'offer');
  const [base, setBase] = useState<string | null>(null);
  const open = offers.find((s) => s.id === openId) ?? offers[0];

  if (!open) {
    return (
      <div className="finder-empty">
        <h4>No offers yet</h4>
        <p>When one arrives, move that job to Offer on the board. You can then compare it, see what to ask, and write your reply.</p>
        <button type="button" className="btn btn-primary" onClick={onBoard}>
          Go to the board
        </button>
      </div>
    );
  }

  const offer = open.offer ?? emptyOffer();
  const { title, company } = titleOf(open);
  const questions = stillToAsk(offer, needsVisa);
  const year = yearly(offer);
  const step = nextStep(open, now);
  const currencies = [...new Set(offers.map((s) => s.offer?.currency).filter((c): c is string => Boolean(c)))];
  const currency = base && currencies.includes(base) ? base : (currencies[0] ?? 'GBP');
  const rows = offers.length > 1 ? compareOffers(offers, currency, rates) : [];

  return (
    <div className="progress offers">
      <div className="compare-verdict">
        <div>
          <strong>{[title, company].filter(Boolean).join(', ')}</strong>
          <p>
            {year === null ? 'Add what they’ve offered to see it as a yearly figure.' : `${money(year, offer.currency)} a year before tax.`} {step.text}.
          </p>
        </div>
        {offers.length > 1 && (
          <label className="progress-goal">
            Offer
            <select className="select-sm" value={open.id} onChange={(e) => onOpenId(e.target.value)}>
              {offers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="offer-top">
        <section className="progress-card">
          <h4>What they’ve offered</h4>
          <OfferForm key={open.id} offer={offer} onChange={(change) => onOffer(open.id, { ...offer, ...change })} />
          {offer.per === 'hour' && offer.pay && !offer.hours && <p className="offer-warn">Add the hours a week to see a yearly figure.</p>}
          {offer.per === 'day' && offer.pay && <p>The yearly figure assumes five paid days every week, with no unpaid time off.</p>}
        </section>
        <section className="progress-card">
          <h4>{questions.length ? 'Ask before you answer' : 'You have the full picture'}</h4>
          {questions.length > 0 && (
            <ul className="offer-list">
              {questions.slice(0, 5).map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          )}
          <h5>Before you resign</h5>
          <ul className="offer-list">
            <li>Have the signed contract, with everything you agreed in it.</li>
            {(offer.visa === 'paid' || offer.visa === 'part') && <li>Have the visa approved, not just promised.</li>}
            <li>Know whether the offer still depends on references or checks.</li>
          </ul>
        </section>
      </div>

      {rows.length > 0 && (
        <section className="progress-card offer-compare">
          <h4>Side by side</h4>
          {currencies.length > 1 && (
            <div className="offer-rates">
              <label>
                Compare in
                <select className="select-sm" value={currency} onChange={(e) => setBase(e.target.value)}>
                  {currencies.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              {currencies
                .filter((c) => c !== currency)
                .map((c) => (
                  <label key={`${c}>${currency}`}>
                    1 {c} =
                    <input
                      className="input-base"
                      type="number"
                      min={0}
                      step="any"
                      value={rates[`${c}>${currency}`] ?? (convert(1, c, currency, rates) === null ? '' : Number(convert(1, c, currency, rates)!.toPrecision(5)))}
                      onChange={(e) => {
                        const next = { ...rates };
                        delete next[`${currency}>${c}`];
                        delete next[`${c}>${currency}`];
                        if (e.target.valueAsNumber > 0) next[`${c}>${currency}`] = e.target.valueAsNumber;
                        onRates(next);
                      }}
                    />
                    {currency}
                  </label>
                ))}
              <p>Enter today’s rate from your bank or a currency site.</p>
            </div>
          )}
          <div className="compare-scroll">
            <table className="compare-table">
              <thead>
                <tr>
                  <td />
                  {offers.map((s) => (
                    <th key={s.id} scope="col">
                      <span className="compare-name">{titleOf(s).title}</span>
                      <span className="compare-company">{titleOf(s).company}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    {r.cells.map((c, i) => (
                      <td key={offers[i].id}>
                        {c.best ? (
                          <span className="compare-has">
                            <Check size={15} aria-label="Highest" /> {c.text}
                          </span>
                        ) : (
                          (c.text ?? <span className="compare-off">Not known</span>)
                        )}
                        {c.note && <small>{c.note}</small>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>All pay is before tax. Tax and living costs differ a lot between countries, so the highest figure isn’t always the most money left over.</p>
        </section>
      )}

      <Messages key={open.id} session={open} others={offers.length > 1} onNotify={onNotify} />
    </div>
  );
}
