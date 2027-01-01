import { useMemo, useState } from 'react';
import { Check, Copy, Loader2, X } from 'lucide-react';
import { aiReady, rewordForField } from '../engine/aiEnhancer';
import { applyCareer, careerPlan, fieldOf, linesToReword, rankFields, type CareerPlan, type SkillId } from '../engine/career';
import { isOwnJob } from '../engine/guide';
import type { AISettings, ResumeData } from '../types';
import { Modal } from './Modal';

interface CareerModalProps {
  resume: ResumeData;
  jobDescription: string;
  jobTitle: string;
  aiSettings: AISettings;
  onApply: (next: ResumeData) => void;
  onConnectAI: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

interface Reworded {
  bulletId: string;
  before: string;
  text: string;
  on: boolean;
}

/** The changes for one field. Keyed by field, so choosing another starts afresh. */
function Changes({ plan, resume, advert, aiSettings, onApply, onConnectAI, onNotify }: { plan: CareerPlan; advert: string } & Pick<CareerModalProps, 'resume' | 'aiSettings' | 'onApply' | 'onConnectAI' | 'onNotify'>) {
  const [use, setUse] = useState({ headline: true, summary: true, skills: plan.carries.length > 0, reorder: true });
  const [headline, setHeadline] = useState(plan.headline);
  const [summary, setSummary] = useState(plan.summary);
  const [skills, setSkills] = useState<SkillId[]>(plan.carries.map((c) => c.id));
  const [lines, setLines] = useState<Reworded[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [story, setStory] = useState(plan.story);
  const ai = aiReady(aiSettings);
  const candidates = linesToReword(plan);

  const reword = async () => {
    setBusy(true);
    setError(null);
    try {
      const out = await rewordForField(candidates, plan, advert, aiSettings);
      setLines(out.map((o) => ({ ...o, before: candidates.find((c) => c.bulletId === o.bulletId)?.text ?? '', on: false })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The AI didn’t answer. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const chosen = lines?.filter((l) => l.on) ?? [];
  const nothing = !chosen.length && !(use.headline && headline.trim()) && !(use.summary && summary.trim()) && !(use.skills && skills.length) && !use.reorder;
  const tick = (key: keyof typeof use, label: string) => (
    <label className="career-tick">
      <input type="checkbox" checked={use[key]} onChange={(e) => setUse({ ...use, [key]: e.target.checked })} /> {label}
    </label>
  );

  return (
    <>
      <section className="progress-card">
        <h4>Changes to your resume</h4>
        <div className="career-changes">
          <div>
            {tick('headline', 'New headline')}
            <input className="input-base" aria-label="Headline" value={headline} disabled={!use.headline} onChange={(e) => setHeadline(e.target.value)} />
          </div>
          <div>
            {tick('summary', 'New summary')}
            <textarea className="textarea-base" aria-label="Summary" rows={4} value={summary} disabled={!use.summary} onChange={(e) => setSummary(e.target.value)} />
            {use.summary && summary.includes('[') && <p className="offer-warn">Replace the part in [brackets] with your own words.</p>}
          </div>
          {plan.carries.length > 0 && (
            <div>
              {tick('skills', 'List these skills first')}
              <div className="career-chips">
                {plan.carries.map((c) => (
                  <label key={c.id}>
                    <input
                      type="checkbox"
                      disabled={!use.skills}
                      checked={skills.includes(c.id)}
                      onChange={(e) => setSkills(e.target.checked ? [...skills, c.id] : skills.filter((s) => s !== c.id))}
                    />{' '}
                    {c.label}
                  </label>
                ))}
              </div>
            </div>
          )}
          {tick('reorder', `In each job, put the lines that matter to ${plan.field.name.toLowerCase()} first`)}
          {candidates.length > 0 && (
            <div>
              <h5>Reword your lines</h5>
              {error && (
                <div className="modal-error" role="alert">
                  {error}
                </div>
              )}
              {!lines ? (
                <p>
                  {ai ? (
                    <>
                      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void reword()}>
                        {busy && <Loader2 size={15} className="spin" />} {busy ? 'Rewording…' : 'Reword with AI'}
                      </button>
                      <small>Sends {candidates.length === 1 ? 'one line' : `${candidates.length} lines`}{advert ? ' and the advert' : ''} to the AI provider you chose. New numbers, names and tools are rejected.</small>
                    </>
                  ) : (
                    <>
                      <button type="button" className="link-button" onClick={onConnectAI}>
                        Connect an AI key
                      </button>{' '}
                      to put your lines into the new field’s words.
                    </>
                  )}
                </p>
              ) : lines.length ? (
                <ul className="career-lines">
                  {lines.map((l) => (
                    <li key={l.bulletId}>
                      <label>
                        <input type="checkbox" checked={l.on} onChange={(e) => setLines(lines.map((x) => (x === l ? { ...l, on: e.target.checked } : x)))} />
                        <span>
                          {l.text}
                          <small>Was: {l.before}</small>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Your lines are already clear, or the AI’s versions added things you didn’t say, so none are shown.</p>
              )}
              {lines && lines.length > 0 && <p>Tick only the ones that are still true.</p>}
            </div>
          )}
        </div>
        <button
          type="button"
          className="btn btn-accent"
          disabled={nothing}
          onClick={() =>
            onApply(
              applyCareer(resume, plan, {
                headline: use.headline ? headline : undefined,
                summary: use.summary ? summary : undefined,
                skills: use.skills ? skills : undefined,
                reorder: use.reorder,
                rewrites: chosen,
              })
            )
          }
        >
          Update my resume
        </button>
      </section>

      <section className="progress-card">
        <h4>“Why are you changing career?”</h4>
        <p>They will ask. Finish this, then say it out loud a few times.</p>
        <textarea className="textarea-base" aria-label="Your answer to why you are changing career" rows={9} value={story} onChange={(e) => setStory(e.target.value)} />
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            navigator.clipboard.writeText(story).then(
              () => onNotify(story.includes('[') ? 'Copied. Fill in the parts in [brackets].' : 'Copied'),
              () => onNotify('Your browser blocked copying. Allow clipboard access and try again.')
            )
          }
        >
          <Copy size={15} /> Copy answer
        </button>
      </section>
    </>
  );
}

export function CareerModal({ resume, jobDescription, jobTitle, aiSettings, onApply, onConnectAI, onClose, onNotify }: CareerModalProps) {
  const ranked = useMemo(() => rankFields(resume), [resume]);
  const advertField = isOwnJob(jobDescription) ? fieldOf(jobTitle) : undefined;
  const now = fieldOf(resume.experience[0]?.role || resume.headline);
  // An advert in the field they're already in says nothing about where they want to go.
  const [fieldId, setFieldId] = useState((advertField && advertField !== now ? advertField : ranked[0].field).id);
  const advert = advertField?.id === fieldId ? jobDescription : '';
  const plan = useMemo(() => careerPlan(resume, fieldId, advert), [resume, fieldId, advert]);
  const total = plan.field.uses.length;

  return (
    <Modal label="Career change" className="modal-xl career" onClose={onClose}>
      <div className="modal-header">
        <h3>
          Career change <span className="pro-badge-sm">PRO</span>
        </h3>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <div className="progress">
        <div className="compare-verdict">
          <div>
            <strong>
              You already show {plan.carries.length} of the {total} skills this field leans on
            </strong>
            <p>
              {now === plan.field
                ? `Your latest job, ${plan.from}, looks like it’s in this field already. Choose where you want to go.`
                : `From ${plan.from} to ${plan.field.name.toLowerCase()}, going only by what’s written in your resume.`}
            </p>
          </div>
          <label className="progress-goal">
            Move into
            <select className="select-sm" value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
              {ranked.map(({ field, shown }) => (
                <option key={field.id} value={field.id}>
                  {field.name} ({shown} of {field.uses.length})
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="career-top">
          <section className="progress-card">
            <h4>What you bring</h4>
            {plan.carries.length ? (
              <ul className="career-proof">
                {plan.carries.map((c) => (
                  <li key={c.id}>
                    <b>
                      <Check size={15} strokeWidth={3} aria-hidden="true" /> {c.name}
                    </b>
                    <p>{c.proof[0].text}</p>
                    <small>
                      {[c.proof[0].role, c.proof[0].company].filter(Boolean).join(', ')}
                      {c.proof.length > 1 && `, and ${c.proof.length - 1} more`}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nothing in your resume shows these yet. Add a few lines about what you did in each job, then come back.</p>
            )}
          </section>
          <section className="progress-card">
            {plan.missing.length > 0 && (
              <>
                <h4>Have you done these too?</h4>
                <ul className="career-proof">
                  {plan.missing.map((m) => (
                    <li key={m.id}>
                      <b>{m.name}</b>
                      <p>{m.ask}</p>
                    </li>
                  ))}
                </ul>
                <p>If yes, add a line about it under Your Resume. Unpaid work counts.</p>
              </>
            )}
            <h5>Adverts often ask for</h5>
            <p className="career-asks">
              {plan.asks.map((a) => (
                <span key={a.name} className={a.has ? 'is-has' : undefined}>
                  {a.has && <Check size={13} strokeWidth={3} aria-label="In your resume:" />} {a.name}
                </span>
              ))}
            </p>
            <p>A general guide that varies by country and employer, so check real adverts before paying for a course.</p>
            <h5>Ways in</h5>
            <p>{plan.field.ways.join(', ')}</p>
            {plan.jargon.length > 0 && (
              <>
                <h5>Spell these out</h5>
                <p>
                  A reader in the new field may not know <b>{plan.jargon.join(', ')}</b>.
                </p>
              </>
            )}
          </section>
        </div>

        <Changes key={fieldId} plan={plan} resume={resume} advert={advert} aiSettings={aiSettings} onApply={onApply} onConnectAI={onConnectAI} onNotify={onNotify} />
      </div>
    </Modal>
  );
}
