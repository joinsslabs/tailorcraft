import type { Offer, SavedSession } from '../types';
import { firstPerson } from './interviewPrep';
import { relevantBullets } from './kitGenerator';
import { titleOf } from './tracker';

export const CURRENCIES = ['GBP', 'EUR', 'USD', 'AED', 'AUD', 'CAD', 'CHF', 'DKK', 'GHS', 'INR', 'KES', 'NGN', 'NOK', 'NZD', 'PLN', 'QAR', 'SAR', 'SEK', 'SGD', 'ZAR'];
export const PERIODS: Record<Offer['per'], string> = { year: 'a year', month: 'a month', week: 'a week', day: 'a day', hour: 'an hour' };
export const VISAS: Record<NonNullable<Offer['visa']>, string> = {
  paid: 'They sponsor and pay',
  part: 'They sponsor, you pay some',
  no: 'Not offered',
  unneeded: 'I don’t need one',
};

export const emptyOffer = (): Offer => ({ currency: 'GBP', per: 'year' });

export const money = (amount: number, currency: string) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: Math.abs(amount) < 1000 && amount % 1 ? 2 : 0 }).format(amount);

/** Basic pay for a full year before tax, or null when something needed is missing. */
export function yearly(o: Offer | undefined): number | null {
  if (!o?.pay) return null;
  if (o.per === 'hour') return o.hours ? o.pay * o.hours * 52 : null;
  return o.pay * { year: 1, month: 12, week: 52, day: 260 }[o.per];
}

/** Basic pay plus the yearly bonus, if it's paid in full. Null while the bonus isn't known; 0 means there is none. */
export const withBonus = (o: Offer | undefined) => {
  const base = yearly(o);
  return base === null || o?.bonus === undefined ? null : base * (1 + o.bonus / 100);
};

/** Rates are typed in by the person, keyed "EUR>GBP". Null when one is still needed. */
export function convert(amount: number | null, from: string, to: string, rates: Record<string, number>): number | null {
  if (amount === null || from === to) return amount;
  const direct = rates[`${from}>${to}`];
  const back = rates[`${to}>${from}`];
  return direct ? amount * direct : back ? amount / back : null;
}

export interface Row {
  name: string;
  cells: { text: string | null; note?: string; best: boolean }[];
}

/** Marks the single highest value. A tie, or a gap in the figures, marks nothing. */
function best(values: (number | null | undefined)[]): number {
  if (values.length < 2 || values.some((v) => v === null || v === undefined)) return -1;
  const top = Math.max(...(values as number[]));
  return values.filter((v) => v === top).length === 1 ? values.indexOf(top) : -1;
}

const day = (date: string) => new Date(`${date}T00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export function compareOffers(sessions: SavedSession[], currency: string, rates: Record<string, number>): Row[] {
  const offers = sessions.map((s) => s.offer ?? emptyOffer());
  const figures = (pick: (o: Offer) => number | null) => offers.map((o) => convert(pick(o), o.currency, currency, rates));
  const row = (name: string, text: (o: Offer, i: number) => string | null | undefined, values?: (number | null | undefined)[], note?: (o: Offer, i: number) => string | undefined): Row => {
    const top = values ? best(values) : -1;
    return { name, cells: offers.map((o, i) => ({ text: text(o, i) ?? null, note: note?.(o, i), best: i === top })) };
  };
  const pay = (name: string, pick: (o: Offer) => number | null) => {
    const values = figures(pick);
    return row(
      name,
      (o, i) => (values[i] !== null ? money(values[i], currency) : pick(o) !== null ? money(pick(o)!, o.currency) : null),
      values,
      (o, i) => (o.currency !== currency && values[i] !== null ? money(pick(o)!, o.currency) : undefined)
    );
  };
  const some = (n: number | undefined, unit: string) => (n === undefined ? null : `${n}${unit}`);
  const rows = [
    pay('Basic pay a year', yearly),
    ...(offers.some((o) => o.bonus) ? [pay('With full bonus', withBonus)] : []),
    ...(offers.some((o) => o.hours) ? [pay('Pay per hour worked', (o) => (yearly(o) !== null && o.hours ? yearly(o)! / (o.hours * 52) : null))] : []),
    ...(offers.some((o) => o.signing) ? [pay('Joining payment, once', (o) => o.signing ?? null)] : []),
    row('Employer pension', (o) => some(o.pension, '%'), offers.map((o) => o.pension)),
    row('Paid holiday', (o) => some(o.holiday, ' days'), offers.map((o) => o.holiday)),
    row('Hours a week', (o) => some(o.hours, '')),
    row('Days at home', (o) => (o.remote === undefined ? null : o.remote === 5 ? 'Every day' : o.remote === 0 ? 'None' : `${o.remote} a week`)),
    row('Visa', (o) => o.visa && VISAS[o.visa]),
    row('Start date', (o) => o.start && day(o.start)),
    row('Reply by', (o) => o.replyBy && day(o.replyBy)),
  ];
  return rows.filter((r) => r.cells.some((c) => c.text !== null));
}

/** What to find out before answering: only things not filled in yet, the costly ones first. */
export function stillToAsk(o: Offer, needsVisa: boolean): string[] {
  return [
    !o.pay && 'What is the basic pay, before tax?',
    o.per === 'hour' && !o.hours && 'How many hours a week are guaranteed?',
    !o.visa && needsVisa && 'Will you sponsor my visa, and which of the fees will you pay, including for my family?',
    o.visa === 'part' && 'Which visa costs would I pay myself, and would I owe anything back if I left early?',
    o.bonus ? 'What decides the bonus, and how much of it was paid last year?' : o.bonus === undefined && 'Is there a bonus, and is it guaranteed?',
    o.hours === undefined && o.per !== 'hour' && 'What are the contracted hours, and is overtime paid?',
    o.holiday === undefined && 'How many days of paid holiday, and do they include public holidays?',
    o.pension === undefined && 'What do you pay into a pension?',
    o.remote === undefined && 'How many days can I work from home, and is that in the contract?',
    !o.start && 'When would I start, and can it move if my notice period needs it?',
    !o.replyBy && 'When do you need my answer?',
  ].filter((q): q is string => Boolean(q));
}

export type Ask = 'pay' | 'signing' | 'visa' | 'remote' | 'holiday' | 'start';
export interface AskDetails {
  asks: Ask[];
  /** The pay they want, for the same period and currency as the offer. */
  target?: number;
  signing?: number;
  remote?: number;
  holiday?: number;
  start?: string;
  /** One line from their resume to back it up. */
  proof?: string;
  otherOffer: boolean;
}

const longDay = (date?: string) => (date ? new Date(`${date}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : '[date]');
const a = (n: number | undefined, text: (n: number) => string, gap: string) => (n ? text(n) : gap);

function openings(s: SavedSession) {
  const { title, company } = titleOf(s);
  return { role: `the ${title} role${company ? ` at ${company}` : ''}`, hello: 'Hello [name],', bye: `\n\nKind regards,\n${s.resume.name || '[your name]'}` };
}

/** A polite request that states nothing the person hasn't told the app. */
export function askMessage(s: SavedSession, d: AskDetails): string {
  const o = s.offer ?? emptyOffer();
  const { role, hello, bye } = openings(s);
  const lines: Record<Ask, string> = {
    pay: `basic pay of ${a(d.target, (n) => money(n, o.currency), '[amount]')} ${PERIODS[o.per]}${o.pay ? `, rather than ${money(o.pay, o.currency)}` : ''}`,
    signing: `a one-off joining payment of ${a(d.signing, (n) => money(n, o.currency), '[amount]')}`,
    visa: 'the visa and related fees to be paid by the company, and confirmed in writing',
    remote: `working from home ${a(d.remote, (n) => (n >= 5 ? 'full time' : n === 1 ? 'one day a week' : `${n} days a week`), '[number] days a week')}`,
    holiday: `${a(d.holiday, String, '[number]')} days of paid holiday`,
    start: `a start date of ${longDay(d.start)}`,
  };
  const asks = d.asks.map((k) => lines[k]);
  const list = asks.length === 1 ? `Could you consider ${asks[0]}?` : `Could you consider the following?\n\n${asks.map((x) => `- ${x[0].toUpperCase()}${x.slice(1)}`).join('\n')}`;
  const because = [
    d.proof && `In my recent work, ${d.proof}, and I’d bring the same to this role.`,
    d.otherOffer && 'I also have another offer that I’m weighing up.',
  ].filter(Boolean);
  return [
    hello,
    `Thank you for offering me ${role}. I’m pleased to have it, and I’d like to find a way to say yes.`,
    because.join(' '),
    asks.length ? list : 'Could we talk through [what you’d like to change]?',
    `I’m happy to talk it through on a call if that’s easier.${o.replyBy ? ` I know you need my answer by ${longDay(o.replyBy)}.` : ''}`,
  ]
    .filter(Boolean)
    .join('\n\n') + bye;
}

export const timeMessage = (s: SavedSession, until?: string) => {
  const { role, hello, bye } = openings(s);
  return `${hello}\n\nThank you for offering me ${role}. I want to give it proper thought before I answer. Could I let you know by ${longDay(until)}?${bye}`;
};

export const acceptMessage = (s: SavedSession) => {
  const o = s.offer ?? emptyOffer();
  const { role, hello, bye } = openings(s);
  const terms = [
    o.pay && `Basic pay of ${money(o.pay, o.currency)} ${PERIODS[o.per]}`,
    o.bonus && `A bonus of up to ${o.bonus}%`,
    o.signing && `A one-off joining payment of ${money(o.signing, o.currency)}`,
    o.holiday && `${o.holiday} days of paid holiday`,
    o.remote && (o.remote >= 5 ? 'Working from home full time' : `Working from home ${o.remote === 1 ? 'one day' : `${o.remote} days`} a week`),
    o.visa === 'paid' && 'Visa sponsorship, with the fees paid by the company',
    o.visa === 'part' && 'Visa sponsorship, with the costs split as we agreed: [who pays what]',
    o.start && `Starting on ${longDay(o.start)}`,
  ].filter(Boolean);
  return `${hello}\n\nThank you. I’m delighted to accept ${role}.${terms.length ? ` My understanding of what we’ve agreed is:\n\n${terms.map((t) => `- ${t}`).join('\n')}` : ''}\n\nCould you send the written contract so I can check it and sign? Once that’s done I’ll hand in my notice.${bye}`;
};

export const declineMessage = (s: SavedSession) => {
  const { role, hello, bye } = openings(s);
  return `${hello}\n\nThank you for offering me ${role}, and for the time you spent with me. After careful thought, I’ve decided not to take it.\n\nI enjoyed meeting the team and I’d be glad to stay in touch.${bye}`;
};

/** Resume lines that can back up a request, those with a number first. */
export function proofsFrom(s: SavedSession, skills: string[]): string[] {
  return relevantBullets(s.resume, skills)
    .map((b) => firstPerson(b.text))
    .filter((t): t is string => Boolean(t))
    .sort((x, y) => Number(/\d/.test(y)) - Number(/\d/.test(x)))
    .slice(0, 6);
}
