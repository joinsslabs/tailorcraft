import { describe, expect, it } from 'vitest';
import { fullyRemote, visaStance } from '../server/visa';
import { readLuxoft } from '../server/jobs';
import { locationCovers } from '../server/employers';

describe('visaStance', () => {
  it.each([
    '✅ We can sponsor visas.',
    'A relocation package with visa support for those who need it.',
    'We do sponsor visas! However, we aren’t able to successfully sponsor visas for every role and every candidate.',
    'If we make you an offer, we will make every reasonable effort to get you a visa.',
    '✈️ Relocation support and visa sponsorship where applicable',
    'The hotel will cover visa costs and flights for selected candidates from place of origin.',
    'Applications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome and will be considered.',
  ])('finds the offer in: %s', (line) => expect(visaStance(`About us.\n${line}\nApply today.`)).toBe('offers'));

  it.each([
    'Please note that visa sponsorship is not available for this position.',
    'We are unable to sponsor or take over sponsorship of an employment visa for this role, at this time.',
    'You must have the right to work in the UK.',
    'This role may not be eligible for sponsorship under the Skilled Worker route.\nApplications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome.',
    'This role is open to UAE Nationals only.',
  ])('takes no for an answer in: %s', (line) => expect(visaStance(line)).toBe('refuses'));

  it.each([
    'Work Perks: crypto.com visa card provided upon joining',
    'Support visa and work authorisation processes, renewals and immigration documentation.',
    'Expert at mobilizing VP-level sponsorship.',
    'Manage relocations and VISA support',
    'We offer a relocation package.',
  ])('does not mistake this for an offer: %s', (line) => expect(visaStance(line)).toBe('silent'));

  it('reads an offer that is for one country only', () => {
    const line = 'We can sponsor visas to Germany; for any other country, you need to have existing right to work.';
    expect(visaStance(line, 'Berlin, Germany')).toBe('offers');
    expect(visaStance(line, 'London, United Kingdom')).toBe('refuses');
  });
});

it('does not call a hybrid job fully remote', () => {
  expect(fullyRemote(true, 'Work from anywhere you like.', 'Remote')).toBe(true);
  expect(fullyRemote(true, 'This is a hybrid role with 3 days in the office.', 'Remote')).toBe(false);
  expect(fullyRemote(true, 'Great team.', 'Hybrid, London')).toBe(false);
  expect(fullyRemote(false, 'Great team.', 'London')).toBe(false);
});

it('reads Luxoft listings without calling relocation a visa', () => {
  const row = (id: number, tags: string[]) =>
    `<a href="/jobs/java-developer-${id}" class="jobs__list__job"><h2>Java Developer</h2>${tags.map((t) => `<p class="body-s-regular">${t}</p>`).join('')}</a>`;
  const [warsaw, india, remote] = readLuxoft(row(1, ['Warsaw', 'Poland']) + row(2, ['Pune', 'India', 'Relocation friendly']) + row(3, ['Remote Spain', 'Spain']));
  expect(warsaw).toMatchObject({ id: 'lx-1', title: 'Java Developer', location: 'Warsaw, Poland', remote: false });
  expect(warsaw.visaNote).toMatch(/Poland/);
  expect(india.visaNote).toMatch(/Ask if that includes a visa/);
  expect(remote).toMatchObject({ remote: true, visaNote: undefined, location: 'Remote Spain' });
  expect([warsaw, india, remote].some((j) => j.visaStated)).toBe(false);
});

it('knows the new countries and cities', () => {
  expect(locationCovers('Valletta, Malta', 'MT')).toBe(true);
  expect(locationCovers('Eindhoven', 'NL')).toBe(true);
  expect(locationCovers('Dubai', 'AE')).toBe(true);
  expect(locationCovers('Linz', 'AT')).toBe(true);
});
