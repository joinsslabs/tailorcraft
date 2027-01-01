import { expect, it } from 'vitest';
import { alreadySaved, fromPageTitle, looksPartial, readIncoming, saveJobBookmarklet, tidyJobUrl } from '../src/engine/saveJob';
import { nextStep } from '../src/engine/tracker';
import type { SavedSession } from '../src/types';

const link = (data: unknown) => `#save=${encodeURIComponent(JSON.stringify(data))}`;

it('gives one address per job', () => {
  expect(tidyJobUrl('https://uk.linkedin.com/jobs/view/nurse-at-clinic-4012345678?trk=abc&refId=x')).toBe('https://www.linkedin.com/jobs/view/4012345678');
  expect(tidyJobUrl('https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=nurse')).toBe('https://www.linkedin.com/jobs/view/4012345678');
  expect(tidyJobUrl('https://uk.indeed.com/jobs?q=nurse&vjk=ab12cd')).toBe('https://uk.indeed.com/viewjob?jk=ab12cd');
  expect(tidyJobUrl('https://acme.com/jobs?id=7&utm_source=x#apply')).toBe('https://acme.com/jobs?id=7');
  expect(tidyJobUrl('https://acme.com/careers#/job/7')).toBe('https://acme.com/careers#/job/7');
  expect(tidyJobUrl('https://evil.com/?x=linkedin.com&currentJobId=1')).not.toContain('linkedin.com/jobs/view');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'nonsense', '']) expect(tidyJobUrl(bad)).toBe('');
});

it('reads role and employer from a tab title', () => {
  expect(fromPageTitle('(3) Staff Nurse | City Clinic | LinkedIn')).toEqual({ title: 'Staff Nurse', company: 'City Clinic' });
  expect(fromPageTitle('City Clinic hiring Staff Nurse in Leeds, England | LinkedIn')).toEqual({ title: 'Staff Nurse', company: 'City Clinic' });
  expect(fromPageTitle('Job Application for Data Analyst at Acme')).toEqual({ title: 'Data Analyst', company: 'Acme' });
  expect(fromPageTitle('Chef - Hilton - Indeed.com')).toEqual({ title: 'Chef', company: 'Hilton' });
  expect(fromPageTitle('Full-Stack Engineer')).toEqual({ title: 'Full-Stack Engineer', company: '' });
});

it('turns what arrives into plain text and a web address', () => {
  expect(readIncoming(link({ v: 1, u: 'https://acme.com/j/1', n: 'R&amp;D Lead', c: 'Acme', d: '', m: '<p>Lead R&amp;D</p><script>alert(1)</script><ul><li>SQL</li></ul>' }))).toEqual({
    title: 'R&D Lead', company: 'Acme', url: 'https://acme.com/j/1', description: 'Lead R&D\n\n- SQL',
  });
  expect(readIncoming(link({ u: 'javascript:alert(1)', h: 'Careers', p: 'Chef - Hilton', d: 'Cook   food' }))).toEqual({ title: 'Chef', company: 'Hilton', url: '', description: 'Cook food' });
  expect(readIncoming(link({ u: 'https://a.co/1', d: 'x'.repeat(50_000) }))?.description).toHaveLength(12_000);
  expect(readIncoming(link({ u: 'https://a.co/1', p: 'Jobs', d: 'x' }))?.title).toBe('');
  for (const bad of ['', '#save=', '#save=%E0%A4%A', '#save=null', '#save=[]', link({ u: 7, d: {} }), '#other']) expect(readIncoming(bad)).toBeNull();
});

it('notices a job that is already on the board', () => {
  const s = { jobUrl: 'https://www.linkedin.com/jobs/view/401?trk=z', jobDescription: 'd' } as SavedSession;
  const job = { title: 't', company: '', url: 'https://www.linkedin.com/jobs/view/401', description: 'other' };
  expect(alreadySaved(job, [s])).toBe(s);
  expect(alreadySaved({ ...job, url: '' }, [{ ...s, jobUrl: undefined }])).toBeUndefined();
});

it('says when an advert is incomplete, and what a saved job needs next', () => {
  expect(looksPartial('short')).toBe(true);
  expect(nextStep({ status: 'draft', untailored: true } as SavedSession, 0).text).toMatch(/Tailor/);
  expect(saveJobBookmarklet('https://x.test')).toMatch(/^javascript:\(function/);
});
