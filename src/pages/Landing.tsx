import { useEffect, useState, type ReactNode } from 'react';
import { DeskTakenArt, Skyline, TowerArt } from '../components/CityArt';
import { GapFinder } from '../components/GapFinder';
import { ApplyArt, ExportArt, ImproveArt } from '../components/LandingArt';
import { MatchDemo } from '../components/MatchDemo';
import { Logo } from '../components/Logo';
import { fetchPlan, formatPlan, type Plan, type User } from '../lib/account';
import { navigate } from '../lib/router';

const FREE = [
  'Match score and missing keywords for any job',
  'Accept, edit or reject every suggestion',
  'Matching cover letter, recruiter message and interview prep',
  'LinkedIn headline and About rewrite',
  'PDF, Word, Markdown and plain text export',
  'Application tracker',
];
const PRO = [
  'Everything in Free',
  'Search live job boards from your resume',
  'Every result scored and ranked against you',
  'Apply assistant that tailors your resume, letter and answers',
  'Auto-fill button for application forms',
];

const FAQ: [string, string][] = [
  [
    'Where does my resume go?',
    'It stays in your browser. Our server keeps your email address, your sign-in and your subscription status. If you switch on the optional AI rewrite, your resume text goes to the AI provider you choose, using your own key.',
  ],
  [
    'Will this get me past every ATS?',
    'No tool can promise that. The score shows how much of the job’s language appears in your resume. It isn’t a score from any employer’s system.',
  ],
  [
    'Does it make things up?',
    'The built-in suggestions add a keyword in plain words and never invent a number or a result. AI rewrites are told not to, but check them closely. You decide whether each one is true. Mark a skill “Never used” and it won’t come back.',
  ],
  [
    'Can I cancel Pro?',
    'Yes, from the account menu at any time. You keep Pro until the end of the period you’ve paid for.',
  ],
];

function Go({ to, className, children }: { to: string; className: string; children: ReactNode }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

export function Landing({ user }: { user: User | null }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    fetchPlan().then(setPlan);
  }, []);
  const appPath = user ? '/app' : '/signin';

  return (
    <div className="landing">
      <header className="site-nav">
        <Go to="/" className="site-brand">
          <Logo size={34} />
        </Go>
        <nav>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
          <Go to={appPath} className="btn btn-outline">
            {user ? 'Open app' : 'Sign in'}
          </Go>
        </nav>
      </header>

      <main>
        <section className="hero">
          <Skyline />
          <div className="hero-copy">
            <h1>There’s a desk waiting for you.</h1>
            <p>
              Paste a job description. TailorCraftedCV shows how well your resume matches and suggests
              edits, one at a time. You keep only what’s true.
            </p>
            <Go to={appPath} className="btn btn-accent">
              Check my resume
            </Go>
          </div>
          <TowerArt />
        </section>

        <section className="try">
          <h2>Try it. Would you accept this edit?</h2>
          <MatchDemo />
        </section>

        <section className="how" id="how">
          <article>
            <div>
              <h2>See the gaps in seconds</h2>
              <p>Upload your resume and paste the job. Every skill the employer asks for is checked against what you’ve written, so you know what to fix before you apply.</p>
            </div>
            <GapFinder />
          </article>
          <article>
            <div>
              <h2>Keep only what’s true</h2>
              <p>Go through the suggestions with two keys. Each edit shows the exact words that change, and you can undo it.</p>
            </div>
            <ImproveArt />
          </article>
          <article>
            <div>
              <h2>Send it looking right</h2>
              <p>Check the one-page fit and the plain text an applicant system sees. Export with a cover letter in the same style.</p>
            </div>
            <ExportArt />
          </article>
        </section>

        <section className="find">
          <div>
            <h2>Pro finds the jobs, then helps you apply</h2>
            <p>
              Live remote jobs, ranked against your resume. Pick one and the apply assistant tailors
              your resume, drafts your answers and fills in the form.
            </p>
          </div>
          <ApplyArt />
        </section>

        <section className="pricing" id="pricing">
          <h2>A better resume is free</h2>
          <div className="plans">
            <article className="plan">
              <h3>Free</h3>
              <p className="plan-price">No card needed</p>
              <ul>
                {FREE.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <Go to={appPath} className="btn btn-outline">
                {user ? 'Open app' : 'Create a free account'}
              </Go>
            </article>
            <article className="plan plan-pro">
              <h3>Pro</h3>
              <p className="plan-price">{plan ? formatPlan(plan) : 'By subscription'}</p>
              <ul>
                {PRO.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <Go to={user ? '/app' : '/signin'} className="btn btn-accent">
                {user?.pro ? 'Open app' : 'Get Pro'}
              </Go>
            </article>
          </div>
        </section>

        <section className="faq">
          <h2>Before you hand over your resume</h2>
          <div>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="last-call">
          <Skyline />
          <div>
            <h2>Got a job post open?</h2>
            <Go to={appPath} className="btn btn-accent">
              Check my resume
            </Go>
          </div>
          <DeskTakenArt />
        </section>
      </main>

      <footer className="site-footer">
        <Logo size={28} />
        <p>
          Made by SSLABS. The people, jobs and scores pictured are examples.
        </p>
      </footer>
    </div>
  );
}
