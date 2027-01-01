import React, { useMemo, useState } from 'react';
import { Bell, CalendarPlus, ExternalLink, Trash2, X } from 'lucide-react';
import { analyzeResumeAgainstJD } from '../engine/analyzer';
import { calendarFile, eventsFor, googleLink, type CalendarEvent } from '../engine/calendar';
import { saveBlob } from '../engine/docxExporter';
import { byUrgency, followUpMessage, nextStep, STAGES, titleOf } from '../engine/tracker';
import type { ApplicationStatus, ResumeData, SavedSession } from '../types';
import { fitOf } from './JobBits';
import { Modal } from './Modal';
import { OffersPanel } from './OffersPanel';
import { SaveAnywhere } from './SaveJobModal';
import { ProgressPanel } from './ProgressPanel';

interface TrackerModalProps {
  sessions: SavedSession[];
  excludedSkills: string[];
  /** The job open in the editor, when it isn't saved yet. */
  current: { title: string; score: number } | null;
  onClose: () => void;
  onSaveCurrent: () => void;
  onFindJobs: () => void;
  onOpen: (s: SavedSession) => void;
  onPrepare: (s: SavedSession) => void;
  onMove: (id: string, status: ApplicationStatus) => void;
  onEdit: (id: string, change: Partial<Pick<SavedSession, 'note' | 'nextDate' | 'nextTime' | 'offer'>>) => void;
  onDelete: (s: SavedSession) => void;
  onNotify: (msg: string) => void;
  /** The resume open in the editor. */
  resume: ResumeData;
  pro: boolean;
  onUpgrade: () => void;
  goal: number;
  onGoal: (goal: number) => void;
  needsVisa: boolean;
  rates: Record<string, number>;
  onRates: (rates: Record<string, number>) => void;
  saveButton: string;
}

export const TrackerModal: React.FC<TrackerModalProps> = ({
  sessions, excludedSkills, current, onClose, onSaveCurrent, onFindJobs, onOpen, onPrepare, onMove, onEdit, onDelete, onNotify,
  resume, pro, onUpgrade, goal, onGoal, needsVisa, rates, onRates, saveButton,
}) => {
  const [now] = useState(() => Date.now());
  const [view, setView] = useState<'board' | 'progress' | 'offers'>('board');
  const [offerId, setOfferId] = useState<string | null>(null);
  const [over, setOver] = useState<ApplicationStatus | null>(null);
  const scores = useMemo(
    () => new Map(sessions.map((s) => [s.id, s.jobDescription.trim() ? analyzeResumeAgainstJD(s.untailored ? resume : s.resume, s.jobDescription, new Map(), excludedSkills).atsScore : null])),
    [sessions, excludedSkills, resume]
  );
  const due = sessions.filter((s) => nextStep(s, now).due).length;

  const coming = sessions.flatMap((s) => eventsFor(s, now));

  const toCalendar = (events: CalendarEvent[]) => {
    saveBlob(new Blob([calendarFile(events, Date.now())], { type: 'text/calendar;charset=utf-8' }), 'tailorcraftedcv-dates.ics');
    onNotify(`Open the file to add ${events.length === 1 ? 'the date' : 'the dates'} to your calendar.`);
  };

  const copyFollowUp = async (s: SavedSession) => {
    try {
      await navigator.clipboard.writeText(followUpMessage(s));
      onNotify('Follow-up message copied. Check it before you send it.');
    } catch {
      onNotify('Your browser blocked copying. Allow clipboard access and try again.');
    }
  };

  const card = (s: SavedSession) => {
    const { title, company } = titleOf(s);
    const step = nextStep(s, now);
    const score = scores.get(s.id) ?? null;
    const events = eventsFor(s, now);
    return (
      <li key={s.id} className="track-card" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', s.id)}>
        <div className="track-top">
          <div>
            <strong>{title}</strong>
            {company && <span>{company}</span>}
          </div>
          {score !== null && (
            <b className={`job-row-fit fit-${fitOf(score).level}`} title={s.untailored ? 'How well your resume matches this job' : 'How well the saved resume matches this job'}>
              {score}%
            </b>
          )}
        </div>
        <p className={step.due ? 'track-step is-due' : 'track-step'}>
          {step.due && <Bell size={14} />}
          {step.text}
        </p>
        {step.followUp && (
          <button type="button" className="track-link" onClick={() => copyFollowUp(s)}>
            Copy a follow-up message
          </button>
        )}
        {s.status === 'offer' && (
          <button
            type="button"
            className="track-link"
            onClick={() => {
              if (!pro) return onUpgrade();
              setOfferId(s.id);
              setView('offers');
            }}
          >
            Weigh it up and reply
          </button>
        )}
        {(s.status === 'interviewing' || s.status === 'applied') && s.jobDescription.trim() && (
          <button type="button" className="track-link" onClick={() => onPrepare(s)}>
            Prepare for the interview
          </button>
        )}
        {events.length > 0 && (
          <details className="track-cal">
            <summary>Add to calendar</summary>
            {events.map((e) => (
              <p key={e.uid}>
                <b>{e.title.split(':')[0]}</b>, {e.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
                <a href={googleLink(e)} target="_blank" rel="noopener noreferrer">
                  Google <ExternalLink size={13} />
                </a>
                <button type="button" className="track-link" onClick={() => toCalendar([e])}>
                  Apple, Outlook or other
                </button>
              </p>
            ))}
          </details>
        )}
        <div className="track-actions">
          <button type="button" className="btn btn-primary" onClick={() => onOpen(s)}>
            Open
          </button>
          <select className="select-sm" aria-label={`Stage of ${s.name}`} value={s.status || 'draft'} onChange={(e) => onMove(s.id, e.target.value as ApplicationStatus)}>
            {STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        </div>
        <details>
          <summary>{s.note || s.nextDate ? 'Notes and date' : 'Add notes or a date'}</summary>
          <label>
            {s.status === 'interviewing' ? 'Interview date' : 'Remind me on'}
            <input type="date" className="input-base" value={s.nextDate ?? ''} onChange={(e) => onEdit(s.id, { nextDate: e.target.value || undefined })} />
          </label>
          {s.status === 'interviewing' && s.nextDate && (
            <label>
              Start time, in your time zone
              <input type="time" className="input-base" value={s.nextTime ?? ''} onChange={(e) => onEdit(s.id, { nextTime: e.target.value || undefined })} />
            </label>
          )}
          <label>
            Notes
            <textarea
              className="input-base"
              rows={3}
              maxLength={2000}
              placeholder="Who you spoke to, pay, questions to ask"
              // A note changed on another device replaces what's shown, so leaving the box can't undo it.
              key={s.note}
              defaultValue={s.note ?? ''}
              onBlur={(e) => e.target.value !== (s.note ?? '') && onEdit(s.id, { note: e.target.value || undefined })}
            />
          </label>
          <div className="track-foot">
            {s.jobUrl && /^https?:/.test(s.jobUrl) && (
              <a href={s.jobUrl} target="_blank" rel="noopener noreferrer">
                Advert <ExternalLink size={13} />
              </a>
            )}
            <button type="button" className="track-link" onClick={() => onDelete(s)}>
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </details>
      </li>
    );
  };

  return (
    <Modal label="Your applications" className="track-modal" onClose={onClose}>
      <div className="modal-header">
        <h3>Your applications</h3>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      {sessions.length > 0 && (
        <div className="finder-tabs" role="group" aria-label="What to show">
          <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')}>
            Board
          </button>
          <button type="button" aria-pressed={view === 'progress'} onClick={() => (pro ? setView('progress') : onUpgrade())}>
            Progress {!pro && <span className="pro-badge-sm">PRO</span>}
          </button>
          <button type="button" aria-pressed={view === 'offers'} onClick={() => (pro ? setView('offers') : onUpgrade())}>
            Offers {!pro && <span className="pro-badge-sm">PRO</span>}
          </button>
        </div>
      )}

      {view === 'offers' && sessions.length > 0 ? (
        <OffersPanel
          sessions={sessions}
          openId={offerId}
          needsVisa={needsVisa}
          rates={rates}
          now={now}
          onRates={onRates}
          onOpenId={setOfferId}
          onOffer={(id, offer) => onEdit(id, { offer })}
          onBoard={() => setView('board')}
          onNotify={onNotify}
        />
      ) : view === 'progress' && sessions.length > 0 ? (
        <ProgressPanel
          sessions={sessions}
          scores={scores}
          resume={resume}
          excludedSkills={excludedSkills}
          goal={goal}
          now={now}
          onGoal={onGoal}
          onOpen={onOpen}
          onPrepare={onPrepare}
          onFollowUp={copyFollowUp}
          onBoard={() => setView('board')}
          onFindJobs={onFindJobs}
        />
      ) : (
        <>
      {(current || sessions.length > 0) && (
        <div className="compare-verdict">
          <div>
            <strong>
              {!sessions.length
                ? 'Start with the job you have open'
                : due
                  ? `${due} ${due === 1 ? 'application needs' : 'applications need'} you today`
                  : 'You’re up to date'}
            </strong>
            <p>
              {current
                ? `${current.title} isn’t saved yet. Save it with this version of your resume, a ${current.score}% match.`
                : 'Drag a card to move it, or choose its stage.'}
            </p>
          </div>
          <div className="track-adds">
            {current && (
              <button type="button" className="btn btn-accent" onClick={onSaveCurrent}>
                Save this job
              </button>
            )}
            <button type="button" className={current ? 'btn track-ghost' : 'btn btn-accent'} onClick={onFindJobs}>
              Find jobs
            </button>
          </div>
        </div>
      )}
      {!current && !sessions.length && (
        <div className="finder-empty">
          <h4>No applications yet</h4>
          <p>Paste a job into the editor and save it, or find one. Each job keeps the resume you made for it.</p>
          <button type="button" className="btn btn-primary" onClick={onFindJobs}>
            Find jobs
          </button>
        </div>
      )}

      {coming.length > 0 && (
        <div className="track-calendar">
          <div>
            <strong>{coming.length === 1 ? '1 date coming up' : `${coming.length} dates coming up`}</strong>
            <p>Interviews, follow-ups and deadlines, with reminders. Use a calendar your employer can’t see.</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => toCalendar(coming)}>
            <CalendarPlus size={16} /> {coming.length === 1 ? 'Add it to my calendar' : 'Add all to my calendar'}
          </button>
          <details>
            <summary>How to add the file, and what happens when a date changes</summary>
            <ul>
              <li>iPhone, Mac and Outlook: open the file and confirm.</li>
              <li>Google Calendar: on a computer, open Settings, then Import &amp; export. Or use the Google link on each job.</li>
              <li>Your calendar doesn’t follow later changes here. If a date moves, add it again and delete the old one if both show.</li>
              <li>Google uses your usual reminder settings instead of ours.</li>
            </ul>
          </details>
        </div>
      )}

      <SaveAnywhere href={saveButton} onCopied={() => onNotify('Copied. Or drag the button to your bookmarks bar.')} />

      <div className="track-board">
        {STAGES.map((st) => {
          const mine = sessions.filter((s) => (s.status || 'draft') === st.id).sort(byUrgency(now));
          return (
            <section
              key={st.id}
              aria-label={st.name}
              className={`track-stage stage-${st.id}${over === st.id ? ' is-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(st.id);
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData('text/plain');
                if (sessions.some((s) => s.id === id && s.status !== st.id)) onMove(id, st.id);
              }}
            >
              <h4>
                {st.name} <span>{mine.length}</span>
              </h4>
              {mine.length ? <ul>{mine.map(card)}</ul> : <p className="track-none">{st.empty}</p>}
            </section>
          );
        })}
      </div>
        </>
      )}
    </Modal>
  );
};
