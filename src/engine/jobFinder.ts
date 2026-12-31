import { api } from '../lib/api';
import type { ResumeData } from '../types';
import { analyzeResumeAgainstJD } from './analyzer';

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  source: string;
}

export interface DiscoveredJob extends JobListing {
  matchScore: number;
  topMissing: string[];
}

export async function searchSimilarRoles(
  query: string,
  resume: ResumeData,
  excludedSkills: string[]
): Promise<DiscoveredJob[]> {
  const { jobs } = await api<{ jobs: JobListing[] }>(
    `/api/search-jobs?q=${encodeURIComponent(query)}`
  );
  return jobs
    .map((job) => {
      const analysis = analyzeResumeAgainstJD(resume, job.description, new Map(), excludedSkills);
      return {
        ...job,
        matchScore: analysis.atsScore,
        topMissing: analysis.keywords
          .filter((k) => !k.presentInResume)
          .slice(0, 4)
          .map((k) => k.term),
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}
