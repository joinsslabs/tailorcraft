import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function jobFetcherPlugin(): Plugin {
  return {
    name: 'tailorcraft-job-fetcher',
    configureServer(server) {
      server.middlewares.use('/api/fetch-job', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          const reqUrl = new URL(req.url || '', 'http://localhost');
          const target = reqUrl.searchParams.get('url');
          if (!target || !/^https?:\/\//i.test(target)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Please provide a valid http(s) job URL.' }));
            return;
          }

          // 0a. Official Greenhouse public JSON API (avoids HTML 403s)
          const ghMatch = target.match(
            /(?:boards|job-boards)\.greenhouse\.io\/([^/]+)\/jobs\/(\d+)/i
          );
          if (ghMatch) {
            const [, board, jobId] = ghMatch;
            const ghRes = await fetch(
              `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${encodeURIComponent(jobId)}`
            );
            if (ghRes.ok) {
              const ghData = (await ghRes.json()) as {
                title?: string;
                content?: string;
                company_name?: string;
              };
              const title = [ghData.title, ghData.company_name || board].filter(Boolean).join(' — ');
              const desc = stripHtml(ghData.content || '');
              if (desc) {
                res.end(JSON.stringify({ title, description: `${title}\n\n${desc}`.trim() }));
                return;
              }
            }
          }

          // 0b. Official Lever public JSON API (avoids HTML 403s)
          const leverMatch = target.match(/jobs\.lever\.co\/([^/]+)\/([a-f0-9-]+)/i);
          if (leverMatch) {
            const [, company, postingId] = leverMatch;
            const lvRes = await fetch(
              `https://api.lever.co/v0/postings/${encodeURIComponent(company)}/${encodeURIComponent(postingId)}`
            );
            if (lvRes.ok) {
              const lvData = (await lvRes.json()) as {
                text?: string;
                descriptionPlain?: string;
                lists?: Array<{ text?: string; content?: string }>;
              };
              const title = `${lvData.text || 'Role'} — ${company}`;
              const sections = [
                lvData.descriptionPlain || '',
                ...(lvData.lists || []).map(
                  (l) => `${l.text || ''}\n${stripHtml(l.content || '')}`
                ),
              ]
                .filter(Boolean)
                .join('\n\n');
              if (sections) {
                res.end(JSON.stringify({ title, description: `${title}\n\n${sections}`.trim() }));
                return;
              }
            }
          }

          // 0c. Official Ashby public posting API
          const ashbyMatch = target.match(/jobs\.ashbyhq\.com\/([^/]+)\/([a-f0-9-]+)/i);
          if (ashbyMatch) {
            const [, company, jobId] = ashbyMatch;
            const ashRes = await fetch(
              `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(company)}`
            );
            if (ashRes.ok) {
              const ashData = (await ashRes.json()) as {
                jobs?: Array<{ id: string; title: string; descriptionPlain?: string; descriptionHtml?: string }>;
              };
              const job = (ashData.jobs || []).find((j) => j.id === jobId);
              if (job) {
                const title = `${job.title} — ${company}`;
                const desc = job.descriptionPlain || stripHtml(job.descriptionHtml || '');
                res.end(JSON.stringify({ title, description: `${title}\n\n${desc}`.trim() }));
                return;
              }
            }
          }

          // 0d. Official SmartRecruiters public posting API
          const srMatch = target.match(/jobs\.smartrecruiters\.com\/([^/]+)\/([^/?#]+)/i);
          if (srMatch) {
            const [, company, rawId] = srMatch;
            const postingId = rawId.split('-')[0];
            const srRes = await fetch(
              `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company)}/postings/${encodeURIComponent(postingId)}`
            );
            if (srRes.ok) {
              const srData = (await srRes.json()) as {
                name?: string;
                company?: { name?: string };
                jobAd?: { sections?: Record<string, { title?: string; text?: string }> };
              };
              const title = `${srData.name || 'Role'} — ${srData.company?.name || company}`;
              const secs = Object.values(srData.jobAd?.sections || {})
                .map((s) => `${s.title || ''}\n${stripHtml(s.text || '')}`)
                .join('\n\n');
              if (secs) {
                res.end(JSON.stringify({ title, description: `${title}\n\n${secs}`.trim() }));
                return;
              }
            }
          }

          const parsedUrl = new URL(target);
          const response = await fetch(target, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
              Accept:
                'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.9',
              Referer: `${parsedUrl.origin}/`,
              'Upgrade-Insecure-Requests': '1',
              'Sec-Fetch-Dest': 'document',
              'Sec-Fetch-Mode': 'navigate',
              'Sec-Fetch-Site': 'same-origin',
            },
            redirect: 'follow',
          });

          if (!response.ok) {
            res.statusCode = 502;
            res.end(
              JSON.stringify({
                error:
                  response.status === 403
                    ? 'That site returned HTTP 403 (bot/login protection). Please copy & paste the job description directly into the box below.'
                    : `Site returned HTTP ${response.status}. Please copy & paste the job description directly.`,
              })
            );
            return;
          }

          const html = await response.text();

          // Detect original ATS link inside aggregator/company HTML
          const atsEmbedMatch = html.match(
            /https?:\/\/(?:boards\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|jobs\.smartrecruiters\.com)\/[^\s"'<>]+/i
          );
          const originalUrl = atsEmbedMatch ? atsEmbedMatch[0] : undefined;

          // 1. Try JSON-LD JobPosting schema (Greenhouse, Lever, Ashby, Workday, etc.)
          const ldMatches = html.matchAll(
            /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
          );
          for (const m of ldMatches) {
            try {
              const data = JSON.parse(m[1]);
              const items = Array.isArray(data) ? data : [data];
              const job = items.find(
                (x) =>
                  x &&
                  (x['@type'] === 'JobPosting' ||
                    (Array.isArray(x['@type']) && x['@type'].includes('JobPosting')))
              );
              if (job && job.description) {
                const title = [job.title, job.hiringOrganization?.name].filter(Boolean).join(' — ');
                const desc = stripHtml(String(job.description));
                res.end(
                  JSON.stringify({
                    title,
                    description: `${title}\n\n${desc}`.trim(),
                    originalUrl: originalUrl || job.url,
                  })
                );
                return;
              }
            } catch {
              // continue to fallback
            }
          }

          // 2. Fallback: <title> + <main> or <article> or <body>
          const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          const pageTitle = titleMatch ? stripHtml(titleMatch[1]) : '';
          const mainMatch =
            html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
            html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
            html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);

          const bodyText = mainMatch ? stripHtml(mainMatch[1]) : '';
          if (!bodyText || bodyText.length < 80) {
            res.statusCode = 422;
            res.end(
              JSON.stringify({
                error:
                  'This page requires JavaScript or login to view (e.g. LinkedIn authwall). Use "Grab JD from Any Tab" or copy & paste the job description.',
              })
            );
            return;
          }

          const combined = pageTitle ? `${pageTitle}\n\n${bodyText.slice(0, 6000)}` : bodyText.slice(0, 6000);
          res.end(JSON.stringify({ title: pageTitle, description: combined, originalUrl }));
        } catch (err) {
          res.statusCode = 500;
          res.end(
            JSON.stringify({
              error:
                err instanceof Error
                  ? `Fetch failed: ${err.message}`
                  : 'Failed to fetch job posting.',
            })
          );
        }
      });

      server.middlewares.use('/api/search-jobs', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          const reqUrl = new URL(req.url || '', 'http://localhost');
          const q = (reqUrl.searchParams.get('q') || 'software engineer').trim();

          const results: Array<{
            id: string;
            title: string;
            company: string;
            location: string;
            url: string;
            description: string;
            source: string;
          }> = [];

          // Query Remotive public remote jobs API
          try {
            const remotiveRes = await fetch(
              `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(q)}&limit=12`
            );
            if (remotiveRes.ok) {
              const data = (await remotiveRes.json()) as {
                jobs?: Array<{
                  id: number;
                  title: string;
                  company_name: string;
                  candidate_required_location: string;
                  url: string;
                  description: string;
                }>;
              };
              for (const j of data.jobs || []) {
                results.push({
                  id: `remotive-${j.id}`,
                  title: j.title,
                  company: j.company_name,
                  location: j.candidate_required_location || 'Remote',
                  url: j.url,
                  description: `${j.title} — ${j.company_name}\n\n${stripHtml(j.description).slice(0, 4500)}`,
                  source: 'Remotive',
                });
              }
            }
          } catch {
            // ignore individual source failure
          }

          // Query Arbeitnow public job board API
          try {
            const arbRes = await fetch('https://www.arbeitnow.com/api/job-board-api');
            if (arbRes.ok) {
              const data = (await arbRes.json()) as {
                data?: Array<{
                  slug: string;
                  title: string;
                  company_name: string;
                  location: string;
                  url: string;
                  description: string;
                }>;
              };
              const terms = q
                .toLowerCase()
                .split(/\s+/)
                .filter((t) => t.length >= 2);
              const matched = (data.data || [])
                .filter((j) => {
                  const hay = `${j.title} ${j.description}`.toLowerCase();
                  return terms.some((t) => hay.includes(t));
                })
                .slice(0, 8);
              for (const j of matched) {
                results.push({
                  id: `arbeitnow-${j.slug}`,
                  title: j.title,
                  company: j.company_name,
                  location: j.location || 'Remote / EU',
                  url: j.url,
                  description: `${j.title} — ${j.company_name}\n\n${stripHtml(j.description).slice(0, 4500)}`,
                  source: 'Arbeitnow',
                });
              }
            }
          } catch {
            // ignore individual source failure
          }

          res.end(JSON.stringify({ jobs: results }));
        } catch (err) {
          res.statusCode = 500;
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Job search failed',
              jobs: [],
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), jobFetcherPlugin()],
});
