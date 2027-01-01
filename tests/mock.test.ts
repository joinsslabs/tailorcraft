import { afterEach, describe, expect, it, vi } from 'vitest';
import { askFollowUp, reviewInterview } from '../src/engine/aiEnhancer';
import type { PrepGroup, PrepQuestion } from '../src/engine/interviewPrep';
import { delivery, pickQuestions, plainFeedback, plainFollowUp, plainReport, readFollowUp, readReport, type Turn } from '../src/engine/mockInterview';

const q = (id: string, group: PrepGroup): PrepQuestion => ({ id, group, question: id, why: '', draft: '' });
const all = [q('me', 'opening'), q('why', 'opening'), q('s1', 'skills'), q('s2', 'skills'), q('g1', 'gaps'), q('w1', 'work'), q('w2', 'work'), q('pay', 'practical'), q('own-x', 'practical')];
const turn = (answer: string, over: Partial<Turn> = {}): Turn => ({ questionId: 'w1', group: 'work', question: 'Tell me about a time.', followUp: false, answer, seconds: null, ...over });
const GOOD = 'When I was a nurse at St Mary’s we had long waits at night, so I wrote a short triage sheet and trained the new starters to use it, and waits fell from 50 to 30 minutes within a month.';

describe('pickQuestions', () => {
  it('opens the usual way, mixes topics and never repeats', () => {
    for (const count of [3, 5, 8, 20]) {
      const ids = pickQuestions(all, [], count).map((x) => x.id);
      expect(ids[0]).toBe('me');
      expect(new Set(ids).size).toBe(Math.min(count, all.length));
    }
    expect(new Set(pickQuestions(all, [], 5).map((x) => x.group)).size).toBeGreaterThanOrEqual(3);
    expect(pickQuestions([], [], 5)).toEqual([]);
  });
  it('favours what isn’t ready', () => {
    for (let i = 0; i < 20; i++) expect(pickQuestions(all, ['w1', 's1'], 3).map((x) => x.id)).toEqual(expect.arrayContaining(['w2', 's2']));
  });
});

describe('without AI', () => {
  it('asks for what an answer is missing', () => {
    expect(plainFollowUp(turn('I am good with people.'))).toMatch(/real example/);
    expect(plainFollowUp(turn(GOOD))).toBeNull();
    const noEnd = 'When I was at the clinic there was a long queue at night and I wrote a short triage sheet for everyone and then I trained the new starters to use it on each shift.';
    expect(plainFollowUp(turn(noEnd))).toBe('What was the result?');
    expect(plainFollowUp(turn('When we were short of staff at the clinic we wrote a sheet and we trained people and we met each week and we kept it going and then we fixed the waits for good by June.'))).toMatch(/your own part/);
    expect(plainFollowUp(turn('£30,000.', { group: 'practical' }))).toBeNull();
    expect(plainFollowUp(turn(''))).toBeNull();
  });
  it('matches the feedback to the gap', () => {
    expect(plainFeedback(turn(GOOD)).verdict).toBe('strong');
    expect(plainFeedback(turn('')).verdict).toBe('off');
    expect(plainReport([turn(GOOD), turn('I am good.')]).summary).toMatch(/^1 of 2/);
  });
  it('counts pace and filler words', () => {
    const words = Array(60).fill('word').join(' ');
    expect(delivery(turn(words, { seconds: 15 }))[0]).toMatchObject({ good: false, text: expect.stringContaining('240 words') });
    expect(delivery(turn(words, { seconds: 26 }))[0].good).toBe(true);
    expect(delivery(turn(words))).toEqual([]);
    expect(delivery(turn('Um I basically, you know, did it'))[0].text).toMatch(/^3 filler/);
  });
});

describe('with AI', () => {
  const item = (over = {}) => ({ verdict: 'vague', good: 'g', fix: 'f', quote: 'I am good', better: 'b', ...over });
  it('drops quotes that were never said, and verdicts it doesn’t know', () => {
    const turns = [turn('Well, I am good with people.'), turn('I am good.'), turn('')];
    const r = readReport(`Sure! ${JSON.stringify({ summary: 's', answers: [item(), item({ quote: 'I led a team of 40', verdict: 'amazing' }), item({ verdict: 'strong' })] })}`, turns)!;
    expect(r.turns[0].quote).toBe('I am good');
    expect(r.turns[1]).toMatchObject({ quote: '', verdict: 'vague' });
    expect(r.turns[2].verdict).toBe('off');
    expect(readReport('{"answers": []}', turns)).toBeNull();
    expect(readReport('sorry', turns)).toBeNull();
  });
  it('reads a follow-up, a pass, and nonsense apart', () => {
    expect(readFollowUp('{"followUp":"Why?"}')).toBe('Why?');
    expect(readFollowUp('```json\n{"followUp": null}\n```')).toBeNull();
    expect(readFollowUp('Why?')).toBeUndefined();
  });

  afterEach(() => vi.unstubAllGlobals());
  it('sends the conversation and uses the reply', async () => {
    const sent: string[] = [];
    let reply = '{"followUp":"How did you train them?"}';
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body).messages[0].content);
      return Response.json({ choices: [{ message: { content: reply } }] });
    });
    const job = { title: 'Nurse', company: 'Trust', description: 'advert text' };
    const ai = { provider: 'groq', apiKey: 'k', model: 'm' } as const;
    expect(await askFollowUp(job, [turn(GOOD)], ai)).toBe('How did you train them?');
    expect(sent[0]).toContain('triage sheet');
    await expect(reviewInterview('resume text', job, [turn(GOOD)], ai)).rejects.toThrow(/usable feedback/);
    reply = JSON.stringify({ summary: 's', answers: [item({ verdict: 'strong', quote: '' })] });
    expect((await reviewInterview('resume text', job, [turn(GOOD)], ai)).turns[0].verdict).toBe('strong');
  });
});
