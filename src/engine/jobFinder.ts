import type { ResumeData } from '../types';
import { analyzeResumeAgainstJD } from './analyzer';
import { SAMPLE_PRESETS } from '../data/samples';

export interface DiscoveredJob {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  source: string;
  matchScore: number;
  matchedCount: number;
  totalKeywords: number;
  topMissing: string[];
}

export async function searchSimilarRoles(
  query: string,
  resume: ResumeData,
  excludedSkills: string[]
): Promise<{ jobs: DiscoveredJob[]; usedFallback: boolean }> {
  let rawJobs: Array<{
    id: string;
    title: string;
    company: string;
    location: string;
    url: string;
    description: string;
    source: string;
  }> = [];

  let usedFallback = false;

  try {
    const res = await fetch(`/api/search-jobs?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.jobs) && data.jobs.length > 0) {
        rawJobs = data.jobs;
      }
    }
  } catch {
    // fallback below
  }

  if (rawJobs.length === 0) {
    usedFallback = true;
    rawJobs = SAMPLE_PRESETS.map((p) => ({
      id: `local-${p.id}`,
      title: p.label,
      company: 'Sample Role Match',
      location: 'Remote / Hybrid',
      url: '',
      description: p.jobDescription,
      source: 'Built-in Catalog',
    }));
  }

  const scored: DiscoveredJob[] = rawJobs.map((j) => {
    const analysis = analyzeResumeAgainstJD(resume, j.description, new Map(), excludedSkills);
    return {
      ...j,
      matchScore: analysis.atsScore,
      matchedCount: analysis.matchedCount,
      totalKeywords: analysis.totalKeywords,
      topMissing: analysis.keywords
        .filter((k) => !k.presentInResume)
        .slice(0, 4)
        .map((k) => k.term),
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);
  return { jobs: scored, usedFallback };
}
