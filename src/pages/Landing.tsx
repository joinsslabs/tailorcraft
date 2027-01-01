import { useEffect, useState } from 'react';
import { DeskTakenArt, Skyline, TowerArt } from '../components/CityArt';
import { GapGame } from '../components/GapGame';
import { Go } from '../components/Go';
import { EditReel } from '../components/EditReel';
import { ApplyArt, ExportArt } from '../components/LandingArt';
import { MatchDemo } from '../components/MatchDemo';
import { Questions } from '../components/Questions';
import { Logo } from '../components/Logo';
import { fetchPlan, formatPlan, type Plan, type User } from '../lib/account';
import { invitedBy } from '../lib/invited';

const FREE = [
  'Match score and missing keywords for any job',
  'Accept, edit or reject every suggestion',
  'Matching cover letter, recruiter message and interview cheat sheet',
  'LinkedIn headline and About rewrite',
  'PDF, Word, Markdown and plain text export',
  'Application tracker, with a button that saves jobs from other websites',
  'Interviews, follow-ups and deadlines sent to your own calendar',
];
const PRO = [
  'Everything in Free',
  'Fully remote jobs, and jobs with a visa route, from about 200 employers and three job boards',
  'Every advert scored, with your skills and gaps marked in it',
  'Progress page: a weekly goal, what to do next, and which applications get interviews',
  'Sync across your phone and computer, locked with a code only you have',
  'Job alerts: new matches for your searches by email, daily or weekly',
  'Save jobs and pick up any application later',
  'Apply assistant that tailors your resume, letter and answers',
  'Auto-fill button for application forms',
  'Career change: see which skills carry over to a new field, and reshape your resume around them',
  'Offer helper: compare offers, see what to ask, and write a polite request for more',
  'Mock interviews that ask out loud, follow up on your answers and show what to fix',
  'Interview prep: likely questions from the advert, answers from your resume, timed practice',
];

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
          <a href="#find">Remote and visa jobs</a>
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
            {!user && invitedBy() && <p className="hero-invited">A friend sent you this. It’s free to start.</p>}
            <h1>There’s a desk waiting for you.</h1>
            <p>
              Paste a job description. TailorCraftedCV shows how well your resume matches and suggests
              edits, one at a time. You keep only what’s true.
            </p>
            <Go to={appPath} className="btn btn-accent">
              Check my resume
            </Go>
            <a href="#find" className="find-news">
              New: remote and visa jobs
            </a>
          </div>
          <TowerArt />
        </section>

        <section className="try">
          <h2>Try it. Would you accept this edit?</h2>
          <MatchDemo />
        </section>

        <section className="gap-band" id="how">
          <GapGame
            cta={
              <Go to={appPath} className="btn btn-accent">
                Check my resume
              </Go>
            }
          />
        </section>

        <EditReel />

        <section className="how">
          <article>
            <div>
              <h2>Send it looking right</h2>
              <p>Check the one-page fit and the plain text an applicant system sees. Export with a cover letter in the same style.</p>
            </div>
            <ExportArt />
          </article>
        </section>

        <section className="find" id="find">
          <div>
            <h2>Work from anywhere, or move for the job</h2>
            <p>
              Pro shows only fully remote jobs and jobs with a visa route, ranked against your resume.
              Then it tailors your resume, drafts your answers, fills in the form and gets you ready for the interview.
            </p>
          </div>
          <ApplyArt />
          <p className="find-where">
            Searches about 200 employers, including Accor, AECOM, Dynatrace, Luxoft and Monzo, plus NHS Jobs, Himalayas
            and Jobicy. “Visa help offered” means the employer says so. They decide who they sponsor, so confirm it before
            you accept.
          </p>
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

        <Questions />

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
