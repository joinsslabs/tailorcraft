import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, MapPin, RotateCcw, X } from 'lucide-react';
import type { AnalysisResult, ResumeData } from '../types';
import {
  ABOUT_FOLD,
  ABOUT_MAX,
  HEADLINE_MAX,
  TOP_SKILLS,
  checkLinkedIn,
  linkedInAbout,
  linkedInFacts,
  linkedInHeadlines,
  scoreOf,
  unsupportedClaims,
} from '../engine/linkedinAnalyzer';
import { Modal } from './Modal';
import { useCountUp } from '../lib/useCountUp';

interface LinkedInMakeoverModalProps {
  resume: ResumeData;
  jdAnalysis: AnalysisResult;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const STEPS = [
  ['headline', 'Headline'],
  ['about', 'About'],
  ['skills', 'Skills'],
  ['today', 'Compare'],
] as const;

export function LinkedInMakeoverModal({ resume, jdAnalysis, onClose, onNotify }: LinkedInMakeoverModalProps) {
  const facts = useMemo(() => linkedInFacts(resume, jdAnalysis), [resume, jdAnalysis]);
  const headlines = useMemo(() => linkedInHeadlines(resume, facts), [resume, facts]);
  const suggestedAbout = useMemo(() => linkedInAbout(resume, facts), [resume, facts]);

  const [step, setStep] = useState<(typeof STEPS)[number][0]>('headline');
  const [headline, setHeadline] = useState(() => (headlines.find((h) => h.id === 'result') ?? headlines[0])?.text ?? '');
  const [about, setAbout] = useState(suggestedAbout);
  const [today, setToday] = useState({ headline: '', about: '' });
  const [unfolded, setUnfolded] = useState(false);

  const checks = checkLinkedIn(headline, about, resume, facts);
  const score = scoreOf(checks);
  const shown = useCountUp(score);
  const todo = checks.filter((c) => c.fix).sort((a, b) => b.points - b.earned - (a.points - a.earned));
  const claims = unsupportedClaims(`${headline}\n${about}`, resume, facts);
  const hasToday = Boolean(today.headline.trim() || today.about.trim());
  const todayScore = hasToday ? scoreOf(checkLinkedIn(today.headline, today.about, resume, facts)) : null;

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied your ${label}`);
    } catch {
      onNotify('Your browser blocked clipboard access.');
    }
  };

  const initials = (resume.name || 'You')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const folds = about.length > ABOUT_FOLD;
  const topSkills = facts.skills.slice(0, TOP_SKILLS);

  return (
    <Modal label="LinkedIn makeover" className="modal-linkedin" onClose={onClose}>
      <button type="button" className="btn-icon-close li-close" aria-label="Close" onClick={onClose}>
        <X size={18} />
      </button>
      <div className="li-grid">
        <aside className="li-side">
          <h3>LinkedIn makeover</h3>
          <div className="li-profile">
            <div className="li-banner" />
            <div className="li-avatar">{initials}</div>
            <div className="li-profile-body">
              <h4>{resume.name || 'Your name'}</h4>
              <p className="li-profile-headline">{headline || 'Your headline'}</p>
              {resume.location && (
                <p className="li-profile-where">
                  <MapPin size={13} /> {resume.location}
                </p>
              )}
              <h5>About</h5>
              <p className="li-profile-about">
                {unfolded || !folds ? about || 'Your About section' : `${about.slice(0, ABOUT_FOLD).replace(/\s+\S*$/, '')}…`}
                {folds && (
                  <button type="button" onClick={() => setUnfolded(!unfolded)}>
                    {unfolded ? 'see less' : 'see more'}
                  </button>
                )}
              </p>
              {topSkills.length > 0 && (
                <>
                  <h5>Top skills</h5>
                  <p className="li-profile-skills">{topSkills.join(' • ')}</p>
                </>
              )}
            </div>
          </div>
        </aside>

        <div className="li-main">
          <div className="li-score">
            <div className="li-score-num" role="img" aria-label={`Score ${score} out of 100`}>
              {shown}
              <small>/100</small>
            </div>
            <div className="li-score-side">
              <div className="match-score-track">
                <i className="match-score-fill" style={{ width: `${score}%` }} />
              </div>
              <span>
                {todayScore !== null
                  ? `Your profile today scores ${todayScore}`
                  : `Judged against ${facts.target || 'your resume'}`}
              </span>
            </div>
          </div>

          <div className="li-steps">
            {STEPS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={step === id} onClick={() => setStep(id)}>
                {label}
              </button>
            ))}
          </div>

          <div className="li-step" key={step}>
            {step === 'headline' && (
              <>
                {headlines.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="li-option"
                    aria-pressed={headline === h.text}
                    onClick={() => setHeadline(h.text)}
                  >
                    <span>
                      <b>{h.style}</b> {h.why}
                    </span>
                    {h.text}
                  </button>
                ))}
                <label className="li-field">
                  <span>
                    Make it yours <em>{headline.length}/{HEADLINE_MAX}</em>
                  </span>
                  <textarea rows={2} maxLength={HEADLINE_MAX} value={headline} onChange={(e) => setHeadline(e.target.value.replace(/\n/g, ' '))} />
                </label>
                <button type="button" className="btn btn-accent" onClick={() => copy(headline, 'headline')}>
                  <Copy size={16} /> Copy headline
                </button>
              </>
            )}

            {step === 'about' && (
              <>
                <label className="li-field">
                  <span>
                    Built from your resume <em>{about.length}/{ABOUT_MAX}</em>
                  </span>
                  <textarea rows={13} maxLength={ABOUT_MAX} value={about} onChange={(e) => setAbout(e.target.value)} />
                </label>
                <div className="li-buttons">
                  <button type="button" className="btn btn-accent" onClick={() => copy(about, 'About section')}>
                    <Copy size={16} /> Copy About
                  </button>
                  {about !== suggestedAbout && (
                    <button type="button" className="btn btn-quiet" onClick={() => setAbout(suggestedAbout)}>
                      <RotateCcw size={15} /> Start over
                    </button>
                  )}
                </div>
              </>
            )}

            {step === 'skills' && (
              <>
                <h4>Put these five first</h4>
                <ol className="li-top-skills">
                  {topSkills.map((s) => (
                    <li key={s}>
                      <strong>{s}</strong>
                      {facts.wanted.includes(s) && <span>In this job</span>}
                    </li>
                  ))}
                </ol>
                {facts.skills.length > TOP_SKILLS && (
                  <>
                    <h4>Then add</h4>
                    <p className="li-more-skills">{facts.skills.slice(TOP_SKILLS, 25).join(', ')}</p>
                  </>
                )}
                {facts.missing.length > 0 && (
                  <>
                    <h4>This job also wants</h4>
                    <p className="li-more-skills">{facts.missing.slice(0, 8).join(', ')}. Add them only if they’re true.</p>
                  </>
                )}
                <button type="button" className="btn btn-accent" onClick={() => copy(facts.skills.slice(0, 25).join(', '), 'skills')}>
                  <Copy size={16} /> Copy skills
                </button>
              </>
            )}

            {step === 'today' && (
              <>
                <p className="li-note">Paste what’s on your profile now. It gets the same checks and stays on this device.</p>
                <label className="li-field">
                  <span>Your headline today</span>
                  <textarea rows={2} value={today.headline} onChange={(e) => setToday({ ...today, headline: e.target.value })} />
                </label>
                <label className="li-field">
                  <span>Your About today</span>
                  <textarea rows={6} value={today.about} onChange={(e) => setToday({ ...today, about: e.target.value })} />
                </label>
                {todayScore !== null && (
                  <div className="li-versus">
                    <span>
                      Today <b>{todayScore}</b>
                    </span>
                    <span>
                      Makeover <b>{score}</b>
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {claims.length > 0 && (
            <p className="li-claims">
              <AlertTriangle size={16} />
              <span>
                Not on your resume: <b>{claims.slice(0, 6).join(', ')}</b>. Keep only what’s true.
              </span>
            </p>
          )}

          <section className="li-fixes">
            <h4>{todo.length ? 'What to fix next' : 'Nothing left to fix'}</h4>
            {todo.slice(0, 4).map((c) => (
              <div key={c.id} className="li-fix">
                <b>+{c.points - c.earned}</b>
                <div>
                  <strong>
                    {c.section}: {c.label}
                  </strong>
                  <p>{c.fix}</p>
                </div>
              </div>
            ))}
            <ul className="li-done">
              {checks
                .filter((c) => !c.fix)
                .map((c) => (
                  <li key={c.id}>
                    <Check size={14} /> {c.label}
                  </li>
                ))}
            </ul>
          </section>
        </div>
      </div>
    </Modal>
  );
}
