import { expect, test } from 'vitest';
import { SAMPLE_PRESETS } from '../src/data/samples';
import { analyzeResumeAgainstJD } from '../src/engine/analyzer';
import {
  HEADLINE_MAX, checkLinkedIn, linkedInAbout, linkedInFacts, linkedInHeadlines, scoreOf, shortResult, unsupportedClaims,
} from '../src/engine/linkedinAnalyzer';

const job = 'Sr Staff Site Reliability Engineer — Cribl\n\nRequirements:\n- Kubernetes, AWS, Prometheus, Terraform\n- Azure and Linux\n- Strong communication';

test('suggestions never claim a title, skill or figure the resume lacks', () => {
  for (const { resume } of SAMPLE_PRESETS) {
    const facts = linkedInFacts(resume, analyzeResumeAgainstJD(resume, job, new Map(), []));
    const headlines = linkedInHeadlines(resume, facts);
    expect(headlines.length).toBeGreaterThan(1);
    for (const h of headlines) {
      expect(h.text.length).toBeLessThanOrEqual(HEADLINE_MAX);
      expect(h.text.startsWith(resume.experience[0].role)).toBe(true);
      if (h.id !== 'target') expect(h.text).not.toContain('Sr Staff');
      expect(unsupportedClaims(h.text, resume, facts)).toEqual([]);
    }
    const about = linkedInAbout(resume, facts);
    expect(about).not.toContain('Sr Staff');
    expect(unsupportedClaims(about, resume, facts)).toEqual([]);
  }
});

test('the score rewards substance and flags invented claims', () => {
  const { resume } = SAMPLE_PRESETS.find((p) => p.resume.name === 'Elena Rostova')!;
  const facts = linkedInFacts(resume, analyzeResumeAgainstJD(resume, job, new Map(), []));
  const rate = (h: string, a: string) => scoreOf(checkLinkedIn(h, a, resume, facts));
  const empty = rate('', '');
  const vague = rate('Passionate engineer', 'Results-driven team player looking for a new challenge.');
  const best = rate(linkedInHeadlines(resume, facts).find((h) => h.id === 'result')!.text, linkedInAbout(resume, facts));
  expect(empty).toBeLessThan(30);
  expect(vague).toBeLessThan(40);
  expect(best).toBeGreaterThan(vague + 30);
  expect(best).toBeLessThan(100);
  expect(checkLinkedIn('x', 'y', resume, facts).reduce((n, c) => n + c.points, 0)).toBe(100);
  expect(unsupportedClaims('Ran Azure and cut costs by 90%', resume, facts)).toEqual(['Azure', '90%']);
});

test('results are shortened without changing them', () => {
  expect(shortResult('Led alerting with Prometheus, reducing MTTR by 46%.')).toBe('Reduced MTTR by 46%');
  expect(shortResult('Managed the office.')).toBe('');
});
