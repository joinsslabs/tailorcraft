import { useMemo, useState } from 'react';
import { analyzeResumeAgainstJD } from '../engine/analyzer';
import { clearLeader, commonGaps, ENOUGH, progressOf, TIME_TO_ANSWER, type Group } from '../engine/progress';
import { titleOf } from '../engine/tracker';
import type { ResumeData, SavedSession } from '../types';

interface ProgressPanelProps {
  sessions: SavedSession[];
  scores: Map<string, number | null>;
  /** The resume open now, which decides which skills are still missing. */
  resume: ResumeData;
  excludedSkills: string[];
  goal: number;
  now: number;
  onGoal: (goal: number) => void;
  onOpen: (s: SavedSession) => void;
  onPrepare: (s: SavedSession) => void;
  onFollowUp: (s: SavedSession) => void;
  onBoard: () => void;
  onFindJobs: () => void;
}

const GOALS = [3, 5, 10, 15, 20];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function WeekChart({ weeks, goal }: { weeks: { start: number; sent: number }[]; goal: number }) {
  const top = Math.max(goal, ...weeks.map((w) => w.sent)) * 1.15;
  return (
    <div className="week-chart" role="list" aria-label="Applications sent each week">
      <span className="week-goal" style={{ bottom: `${(goal / top) * 100}%` }}>
        Goal {goal}
      </span>
      {weeks.map((w, i) => {
        const label = `${i === weeks.length - 1 ? 'This week' : `Week of ${day(w.start)}`}: ${plural(w.sent, 'application')}`;
        return (
          <div key={w.start} role="listitem" tabIndex={0} aria-label={label}>
            <i style={{ height: `${(w.sent / top) * 100}%` }} />
            <em aria-hidden="true">{label}</em>
            <small aria-hidden="true">{i === weeks.length - 1 ? 'This week' : day(w.start)}</small>
          </div>
        );
      })}
    </div>
  );
}

function Compared({ title, groups, lead }: { title: string; groups: Group[]; lead: (name: string) => string }) {
  const leader = clearLeader(groups);
  const ready = groups.filter((g) => g.counted >= ENOUGH).length;
  return (
    <section className="progress-card">
      <h4>{title}</h4>
      <p>
        {leader
          ? lead(leader.name)
          : ready < 2
            ? `Not enough to compare yet. It takes ${ENOUGH} applications more than two weeks old in at least two groups.`
            : 'Too close to call. The gap could still be luck.'}
      </p>
      <dl className="progress-groups">
        {groups.map((g) => (
          <div key={g.name}>
            <dt>{g.name}</dt>
            <dd>
              {plural(g.interviews, 'interview')} from {g.counted}
            </dd>
            <i aria-hidden="true">
              <b style={{ width: `${(g.interviews / g.counted) * 100}%` }} />
            </i>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ProgressPanel({ sessions, scores, resume, excludedSkills, goal, now, onGoal, onOpen, onPrepare, onFollowUp, onBoard, onFindJobs }: ProgressPanelProps) {
  const p = useMemo(() => progressOf(sessions, (s) => scores.get(s.id) ?? null, goal, now), [sessions, scores, goal, now]);
  const gaps = useMemo(
    () =>
      commonGaps(
        sessions
          .filter((s) => s.jobDescription.trim() && s.status !== 'closed')
          .map((s) =>
            analyzeResumeAgainstJD(resume, s.jobDescription, new Map(), excludedSkills)
              .keywords.filter((k) => !k.presentInResume && k.category !== 'action')
              .map((k) => k.term)
          )
      ),
    [sessions, resume, excludedSkills]
  );
  const [gapShown, setGapShown] = useState(false);
  const left = goal - p.thisWeek;
  const { counted } = p;

  return (
    <div className="progress">
      <div className="compare-verdict">
        <div>
          <strong>{left <= 0 ? `Goal reached: ${plural(p.thisWeek, 'application')} this week` : `${plural(left, 'application')} to go this week`}</strong>
          <p>
            {p.streak > 1
              ? `You’ve hit your goal ${p.streak} weeks in a row.`
              : left <= 0
                ? 'Use the rest of the week to follow up and practise.'
                : `You’ve sent ${p.thisWeek} of ${goal}. Mark each one Applied on the board when it’s sent.`}
          </p>
          <div className="prep-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (p.thisWeek / goal) * 100)}%` }} />
          </div>
        </div>
        <label className="progress-goal">
          Weekly goal
          <select className="select-sm" value={goal} onChange={(e) => onGoal(Number(e.target.value))}>
            {[...new Set([...GOALS, goal])].sort((a, b) => a - b).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="progress-grid">
        <section className="progress-card">
          <h4>Do next</h4>
          {p.todo.length ? (
            <ul className="progress-todo">
              {p.todo.map(({ session, text, action }) => {
                const { title, company } = titleOf(session);
                return (
                  <li key={session.id}>
                    <div>
                      <strong>{[title, company].filter(Boolean).join(', ')}</strong>
                      <span>{text}</span>
                    </div>
                    <button type="button" className="btn btn-quiet" onClick={() => (action === 'follow-up' ? onFollowUp : action === 'prepare' ? onPrepare : onOpen)(session)}>
                      {action === 'follow-up' ? 'Copy message' : action === 'prepare' ? 'Practise' : 'Open'}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <p>Nothing is waiting on you. Find the next job to apply for.</p>
              <button type="button" className="btn btn-primary" onClick={onFindJobs}>
                Find jobs
              </button>
            </>
          )}
          {p.quiet > 0 && (
            <p className="progress-note">
              {plural(p.quiet, 'application has', 'applications have')} had no answer for a month.{' '}
              <button type="button" className="link-button" onClick={onBoard}>
                Close {p.quiet === 1 ? 'it' : 'them'} on the board
              </button>
            </p>
          )}
        </section>

        <section className="progress-card week-card">
          <h4>Applications sent</h4>
          <WeekChart weeks={p.weeks} goal={goal} />
        </section>
      </div>

      <section className="progress-card">
        <h4>Where they’ve led</h4>
        <dl className="progress-stats">
          {[
            [p.sent, 'sent'],
            [p.interviews, p.interviews === 1 ? 'interview' : 'interviews'],
            [p.offers, p.offers === 1 ? 'offer' : 'offers'],
          ].map(([n, name]) => (
            <div key={name}>
              <dd>{n}</dd>
              <dt>{name}</dt>
            </div>
          ))}
        </dl>
        <p>
          {counted.counted
            ? `Of ${plural(counted.counted, 'application')} sent at least two weeks ago, ${counted.interviews} led to an interview.`
            : `Results show once your first application is ${TIME_TO_ANSWER} days old, so employers have had time to answer.`}
          {p.daysToInterview !== null && ` Interviews usually came about ${plural(p.daysToInterview, 'day')} after applying.`}
        </p>
      </section>

      {counted.counted > 0 && (
        <div className="progress-grid">
          <Compared title="By match score" groups={p.byMatch} lead={(name) => `${name.split(',')[0]} jobs are clearly getting you more interviews. Put your time there.`} />
          <Compared title="By resume headline" groups={p.byHeadline} lead={(name) => `“${name}” is clearly getting you more interviews than the others.`} />
        </div>
      )}

      {gaps.length > 0 && (
        <section className="progress-card">
          <h4>What your adverts keep asking for</h4>
          <p>These aren’t on the resume you have open. Add any you really have. The rest are worth learning.</p>
          <ul className="progress-gaps">
            {(gapShown ? gaps : gaps.slice(0, 5)).map((g) => (
              <li key={g.skill}>
                <strong>{g.skill}</strong> {g.adverts} adverts
              </li>
            ))}
          </ul>
          {gaps.length > 5 && !gapShown && (
            <button type="button" className="link-button" onClick={() => setGapShown(true)}>
              Show {gaps.length - 5} more
            </button>
          )}
        </section>
      )}
    </div>
  );
}
