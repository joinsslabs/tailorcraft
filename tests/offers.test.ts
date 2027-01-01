import { expect, it } from 'vitest';
import { acceptMessage, askMessage, compareOffers, convert, declineMessage, proofsFrom, stillToAsk, timeMessage, yearly } from '../src/engine/offers';
import { nextStep } from '../src/engine/tracker';
import type { Offer, SavedSession } from '../src/types';

const offer = (o: Partial<Offer> = {}): Offer => ({ currency: 'GBP', per: 'year', ...o });
const app = (o: Partial<Offer> = {}, name = 'Nurse — Trust') =>
  ({ id: name, name, status: 'offer', updatedAt: 0, jobDescription: '', offer: offer(o), resume: { name: 'Ada', experience: [{ role: 'Nurse', company: 'X', bullets: [{ id: '1', text: 'Patient care' }, { id: '2', text: 'Trained new staff' }, { id: '3', text: 'Cut waits by 40%.' }] }] } }) as unknown as SavedSession;
const cells = (rows: ReturnType<typeof compareOffers>, name: string) => rows.find((r) => r.name === name)?.cells;

it('turns any pay into a year, and says so when it can’t', () => {
  expect(yearly(offer({ pay: 3000, per: 'month' }))).toBe(36000);
  expect(yearly(offer({ pay: 20, per: 'hour', hours: 37.5 }))).toBe(39000);
  expect(yearly(offer({ pay: 20, per: 'hour' }))).toBeNull();
  expect(yearly(offer())).toBeNull();
});

it('compares across currencies only with a rate, and marks a winner only when every figure is known', () => {
  const two = [app({ pay: 40000, holiday: 25 }), app({ pay: 50000, currency: 'EUR', holiday: 25 }, 'Nurse — Klinik')];
  expect(cells(compareOffers(two, 'GBP', {}), 'Basic pay a year')?.map((c) => c.best)).toEqual([false, false]);
  const rows = compareOffers(two, 'GBP', { 'EUR>GBP': 0.85 });
  expect(cells(rows, 'Basic pay a year')).toMatchObject([{ best: false }, { best: true, text: expect.stringContaining('42,500'), note: expect.stringContaining('50,000') }]);
  expect(cells(rows, 'Paid holiday')?.some((c) => c.best)).toBe(false); // a tie
  expect(cells(rows, 'Visa')).toBeUndefined();
  const bonus = cells(compareOffers([app({ pay: 40000, bonus: 10 }), app({ pay: 50000 }, 'B — C')], 'GBP', {}), 'With full bonus');
  expect(bonus).toMatchObject([{ text: expect.stringContaining('44,000'), best: false }, { text: null, best: false }]);
  expect(convert(85, 'GBP', 'EUR', { 'EUR>GBP': 0.85 })).toBeCloseTo(100);
});

it('asks only about what’s missing', () => {
  const all = stillToAsk(offer(), true);
  expect(all[0]).toMatch(/basic pay/);
  expect(all.join()).toMatch(/visa/);
  expect(stillToAsk(offer(), false).join()).not.toMatch(/visa/);
  expect(stillToAsk(offer({ pay: 1, hours: 37, bonus: 0, holiday: 0, pension: 0, remote: 0, visa: 'unneeded', start: '2027-02-01', replyBy: '2027-01-10' }), true)).toEqual([]);
});

it('writes a request from known facts and brackets the rest', () => {
  const s = app({ pay: 40000 });
  const bare = askMessage(s, { asks: ['pay', 'visa'], otherOffer: false });
  expect(bare).toContain('- Basic pay of [amount] a year, rather than £40,000');
  expect(bare).not.toMatch(/another offer|recent work/);
  const full = askMessage(s, { asks: ['pay'], target: 44000, proof: proofsFrom(s, [])[0], otherOffer: true });
  expect(full).toContain('In my recent work, I cut waits by 40%, and');
  expect(full).toContain('Could you consider basic pay of £44,000 a year');
  expect(full).toContain('another offer');
  expect(proofsFrom(s, [])).toEqual(['I cut waits by 40%', 'I trained new staff']);
});

it('accepts only the terms that were entered', () => {
  const text = acceptMessage(app({ pay: 40000, visa: 'no', remote: 2, start: '2027-03-01' }));
  expect(text).toMatch(/£40,000 a year[\s\S]*2 days a week[\s\S]*Starting on/);
  expect(text).not.toMatch(/visa|bonus|holiday/i);
  expect(text).toContain('written contract');
  expect(acceptMessage(app())).not.toContain('My understanding');
  expect(timeMessage(app())).toContain('[date]');
  expect(declineMessage(app())).toContain('Nurse role at Trust');
});

it('warns as the deadline gets close', () => {
  const now = new Date(2027, 0, 10, 12).getTime();
  expect(nextStep(app({ replyBy: '2027-01-11' }), now)).toMatchObject({ text: 'Answer them by tomorrow', due: true });
  expect(nextStep(app({ replyBy: '2027-01-20' }), now)).toMatchObject({ text: '10 days left to answer', due: false });
  expect(nextStep(app({ replyBy: '2027-01-09' }), now)).toMatchObject({ text: 'Your answer was due 1 day ago', due: true });
});
