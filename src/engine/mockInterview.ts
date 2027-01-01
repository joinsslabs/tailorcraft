import { checkAnswer, type PrepGroup, type PrepQuestion } from './interviewPrep';

/** One thing the interviewer said and what came back. */
export interface Turn {
  questionId: string;
  group: PrepGroup;
  question: string;
  /** Set when this was asked because of the answer before it. */
  followUp: boolean;
  answer: string;
  /** How long they spoke for, when the answer was spoken and not edited afterwards. */
  seconds: number | null;
}

export type Verdict = 'strong' | 'vague' | 'unproven' | 'off';
export const VERDICTS: Record<Verdict, string> = {
  strong: 'Strong',
  vague: 'Too vague',
  unproven: 'Needs proof',
  off: 'Didn’t answer it',
};

export interface Feedback {
  verdict: Verdict;
  good: string;
  fix: string;
  /** Their own words that the advice is about. */
  quote: string;
  better: string;
}
export interface Report {
  summary: string;
  turns: Feedback[];
}

/** The order a real interview tends to run in. */
const RUNNING_ORDER: PrepGroup[] = ['opening', 'work', 'skills', 'opening', 'gaps', 'skills', 'work', 'practical', 'gaps', 'skills'];

/** A different mix each time, starting with "Tell me about yourself" and favouring what isn't ready yet. */
export function pickQuestions(all: PrepQuestion[], ready: string[], count: number, random = Math.random): PrepQuestion[] {
  const [first, ...rest] = all;
  if (!first) return [];
  const waiting = rest
    .map((q) => ({ q, rank: random() + (ready.includes(q.id) ? 2 : 0) - (q.id.startsWith('own-') ? 1 : 0) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ q }) => q);
  const chosen = [first];
  const take = (group?: PrepGroup) => {
    const at = waiting.findIndex((q) => !group || q.group === group);
    if (at >= 0) chosen.push(...waiting.splice(at, 1));
  };
  for (const group of RUNNING_ORDER.slice(1)) if (chosen.length < count) take(group);
  while (chosen.length < count && waiting.length) take();
  return chosen;
}

const wordsIn = (text: string) => text.match(/[\p{L}\p{N}’'-]+/gu) ?? [];
const RESULT = /\d|\b(result(ed|s)?|led to|so that|which meant|saved|cut|reduced|increased|improved|grew|won|finished|delivered|launched|faster|fewer|on time|thanked|promoted|award)\b/i;
const EXAMPLE = /\b(when|once|last (year|month|week)|for example|for instance|one time|in my (last|current|previous)|at my (last|current)|there was)\b/i;
/** Questions whose answer needs a real event behind it. */
const needsStory = (t: Pick<Turn, 'group' | 'question'>) => t.group === 'work' || (t.group === 'skills' && !/describe your level/i.test(t.question));

/** What a listening interviewer would ask next, going only by simple signs in the answer. Null when it stands up. */
export function plainFollowUp(turn: Turn): string | null {
  const text = turn.answer;
  const words = wordsIn(text);
  if (!words.length || turn.group === 'practical') return null;
  const count = (re: RegExp) => (text.match(re) ?? []).length;
  if (needsStory(turn)) {
    if (words.length < 30 || !EXAMPLE.test(text)) return 'Can you walk me through one real example of that?';
    if (count(/\bwe\b/gi) > count(/\bI\b/g)) return 'You said “we”. What was your own part in it?';
    if (!RESULT.test(text)) return 'What was the result?';
    return null;
  }
  return words.length < 15 ? 'Could you tell me a bit more about that?' : null;
}

const MUMBLES = /\b(um+|uh+|er+m?|basically|you know|kind of|sort of|i mean)\b/gi;

/** Facts about how it was said. These are counted, not judged. */
export function delivery(turn: Turn): { good: boolean; text: string }[] {
  const words = wordsIn(turn.answer).length;
  const notes: { good: boolean; text: string }[] = [];
  if (turn.seconds && turn.seconds >= 15 && words >= 25) {
    const pace = Math.round((words / turn.seconds) * 6) * 10;
    notes.push({
      good: pace >= 100 && pace <= 180,
      text: `About ${pace} words a minute${pace > 180 ? '. Slow down a little' : pace < 100 ? '. Fewer pauses would help' : ', easy to follow'}`,
    });
  }
  const mumbles: string[] = turn.answer.match(MUMBLES) ?? [];
  if (mumbles.length >= 3) notes.push({ good: false, text: `${mumbles.length} filler words, such as “${mumbles[0].toLowerCase()}”. A short pause sounds better` });
  return notes;
}

/** Feedback that needs no AI: only what can be seen in the words themselves. */
export function plainFeedback(turn: Turn): Feedback {
  const words = wordsIn(turn.answer).length;
  const blank = { quote: '', better: '' };
  if (!words) return { ...blank, verdict: 'off', good: '', fix: 'You skipped this one. Try it again, even if the answer is short.' };
  const missing = plainFollowUp(turn);
  if (!missing) {
    const problem = checkAnswer(turn.answer).find((c) => !c.good);
    return { ...blank, verdict: 'strong', good: needsStory(turn) ? 'You gave a real example and said how it turned out.' : 'You gave a full answer.', fix: problem ? `${problem.text}.` : '' };
  }
  if (/result/.test(missing)) return { ...blank, verdict: 'unproven', good: 'You gave a real example.', fix: 'Say how it ended: a number, a saving, or what someone said afterwards.' };
  if (/own part/.test(missing)) return { ...blank, verdict: 'vague', good: 'You gave a real example.', fix: 'Say “I” for the parts that were yours. They’re hiring you, not the team.' };
  return { ...blank, verdict: 'vague', good: '', fix: needsStory(turn) ? 'Pick one real event: where you were, what you did, and how it turned out.' : 'Say more. One reason and one fact about you is enough.' };
}

/** Plain feedback for every answer. A follow-up that fixed the gap counts for the answer before it. */
export function plainReport(turns: Turn[]): Report {
  const feedback = turns.map(plainFeedback);
  const strong = feedback.filter((f) => f.verdict === 'strong').length;
  return {
    summary: strong === turns.length ? 'Every answer had what it needed.' : `${strong} of ${turns.length} answers had what they needed. Start with the ones marked below.`,
    turns: feedback,
  };
}

const plain = (text: string) => wordsIn(text.toLowerCase()).join(' ').replace(/[’']/g, '');

/** Checks what a model sent back, and drops any quote the person never said. Null when it can't be used. */
export function readReport(raw: string, turns: Turn[]): Report | null {
  try {
    const data = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? '') as { summary?: unknown; answers?: unknown };
    if (!Array.isArray(data.answers) || data.answers.length !== turns.length) return null;
    const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 1200) : '');
    return {
      summary: text(data.summary),
      turns: data.answers.map((item, i): Feedback => {
        const a = (item ?? {}) as Record<string, unknown>;
        if (!turns[i].answer.trim()) return plainFeedback(turns[i]);
        const quote = text(a.quote);
        return {
          verdict: typeof a.verdict === 'string' && a.verdict in VERDICTS ? (a.verdict as Verdict) : plainFeedback(turns[i]).verdict,
          good: text(a.good),
          fix: text(a.fix),
          quote: plain(quote) && plain(turns[i].answer).includes(plain(quote)) ? quote : '',
          better: text(a.better),
        };
      }),
    };
  } catch {
    return null;
  }
}

/** The model's follow-up, or null when it's happy to move on. Undefined when the reply can't be used. */
export function readFollowUp(raw: string): string | null | undefined {
  try {
    const { followUp } = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? '') as { followUp?: unknown };
    if (followUp === null || followUp === '') return null;
    return typeof followUp === 'string' && followUp.length <= 300 ? followUp.trim() : undefined;
  } catch {
    return undefined;
  }
}
