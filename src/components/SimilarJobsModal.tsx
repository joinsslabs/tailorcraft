import React, { useState } from 'react';
import {
  Search,
  Send,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  Loader2,
  X,
  FileText,
  Copy,
  ShieldCheck,
  Mail,
  Wand2,
} from 'lucide-react';
import type { ResumeData } from '../types';
import { searchSimilarRoles, type DiscoveredJob } from '../engine/jobFinder';
import { analyzeResumeAgainstJD } from '../engine/analyzer';
import { generateApplicationKit } from '../engine/kitGenerator';
import { downloadResumeDocx } from '../engine/docxExporter';
import {
  buildMailtoHref,
  extractApplyEmail,
  generateAutoFillBookmarklet,
} from '../engine/autoApplyHelper';

interface SimilarJobsModalProps {
  resume: ResumeData;
  defaultQuery: string;
  excludedSkills: string[];
  accentColor: string;
  onClose: () => void;
  onLoadRole: (job: DiscoveredJob) => void;
  onQueueApplication: (job: DiscoveredJob, markApplied: boolean) => void;
  onNotify: (msg: string) => void;
}

export const SimilarJobsModal: React.FC<SimilarJobsModalProps> = ({
  resume,
  defaultQuery,
  excludedSkills,
  accentColor,
  onClose,
  onLoadRole,
  onQueueApplication,
  onNotify,
}) => {
  const [query, setQuery] = useState(defaultQuery);
  const [loading, setLoading] = useState(false);
  const [jobs, setJobs] = useState<DiscoveredJob[]>([]);
  const [usedFallback, setUsedFallback] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [openedIds, setOpenedIds] = useState<Set<string>>(() => new Set());
  const [appliedIds, setAppliedIds] = useState<Set<string>>(() => new Set());

  // Applicant quick-fill profile for assisted apply
  const [workAuth, setWorkAuth] = useState('Authorized to work without sponsorship');
  const [noticePeriod, setNoticePeriod] = useState('2 weeks');
  const [salaryExpectation, setSalaryExpectation] = useState('Competitive / Open');

  const activeCoverLetter = jobs[0]
    ? generateApplicationKit(
        resume,
        analyzeResumeAgainstJD(resume, jobs[0].description, new Map(), excludedSkills)
      ).coverLetter
    : `Dear Hiring Manager,\n\nI am excited to apply for this role. ${resume.summary}\n\nBest regards,\n${resume.name}`;

  const bookmarkletHref = generateAutoFillBookmarklet({
    name: resume.name,
    email: resume.email,
    phone: resume.phone,
    location: resume.location,
    linkedin: resume.links.find((l) => l.includes('linkedin')) || resume.links[0] || '',
    github: resume.links.find((l) => l.includes('github')) || '',
    workAuth,
    noticePeriod,
    salary: salaryExpectation,
    coverLetter: activeCoverLetter,
  });

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const res = await searchSimilarRoles(query || resume.headline, resume, excludedSkills);
      setJobs(res.jobs);
      setUsedFallback(res.usedFallback);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchPrepare = () => {
    const targets = jobs.filter((j) => selectedIds.has(j.id));
    if (targets.length === 0) return;

    const nextOpened = new Set(openedIds);
    for (const job of targets) {
      onQueueApplication(job, false);
      nextOpened.add(job.id);
    }
    setOpenedIds(nextOpened);
    onNotify(`Prepared & queued ${targets.length} draft(s) in Saved Tracker!`);
  };

  const handleApplyViaEmail = (job: DiscoveredJob, email: string) => {
    const analysis = analyzeResumeAgainstJD(resume, job.description, new Map(), excludedSkills);
    const kit = generateApplicationKit(resume, analysis);
    const mailto = buildMailtoHref(email, job.title, job.company, resume, kit.coverLetter);
    downloadResumeDocx(resume, accentColor);
    window.location.href = mailto;
    setOpenedIds((prev) => new Set(prev).add(job.id));
    onQueueApplication(job, false);
    onNotify(`Opened email to ${email} + downloaded .docx resume to attach!`);
  };

  const copyApplicationPacket = async (job: DiscoveredJob) => {
    const analysis = analyzeResumeAgainstJD(resume, job.description, new Map(), excludedSkills);
    const kit = generateApplicationKit(resume, analysis);
    const packet = `=== APPLICATION PACKET: ${job.title} @ ${job.company} ===
Name: ${resume.name}
Email: ${resume.email}
Phone: ${resume.phone}
Links: ${resume.links.join(', ')}
Work Authorization: ${workAuth}
Notice Period: ${noticePeriod}
Salary Expectation: ${salaryExpectation}

--- COVER LETTER ---
${kit.coverLetter}

--- RECRUITER OUTREACH ---
${kit.recruiterMessage}`;

    await navigator.clipboard.writeText(packet);
    onNotify(`Copied full application packet for ${job.company}`);
  };

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal-card modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <Search size={18} />
            <h3>Find Similar Roles & Auto-Apply Assistant</h3>
            <span className="pro-badge">PRO</span>
          </div>
          <button type="button" className="btn-icon-close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form className="job-search-bar" onSubmit={handleSearch}>
          <input
            className="input-base"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. DevOps Engineer, Platform SRE, Data Engineer..."
          />
          <button type="submit" className="btn-primary-sm" disabled={loading}>
            {loading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
            <span>{loading ? 'Searching...' : 'Find Similar Roles'}</span>
          </button>
        </form>

        <div className="apply-profile-bar">
          <div className="apply-profile-note">
            <ShieldCheck size={14} />
            <span>
              <strong>Real Email & Form Auto-Fill:</strong> For email postings, TailorCraft opens
              your email client pre-filled + downloads your <code>.docx</code>. For external
              application forms (Greenhouse, Lever, Workday), drag the{' '}
              <strong>Auto-Fill Form</strong> button below to your browser bookmarks bar and click
              it on any form page to fill your details automatically!
            </span>
          </div>
          <div className="grid-3">
            <input
              className="input-base"
              value={workAuth}
              onChange={(e) => setWorkAuth(e.target.value)}
              placeholder="Work Authorization"
            />
            <input
              className="input-base"
              value={noticePeriod}
              onChange={(e) => setNoticePeriod(e.target.value)}
              placeholder="Notice Period"
            />
            <input
              className="input-base"
              value={salaryExpectation}
              onChange={(e) => setSalaryExpectation(e.target.value)}
              placeholder="Salary Expectation"
            />
          </div>
          <div className="bookmarklet-row">
            <a
              href={bookmarkletHref}
              className="btn-bookmarklet"
              onClick={(e) => {
                e.preventDefault();
                navigator.clipboard.writeText(bookmarkletHref);
                onNotify('Copied Auto-Fill bookmarklet! Drag it to your bookmarks bar to use on any job form.');
              }}
              title="Drag this button to your Chrome/Edge bookmarks bar, then click it on any job application form!"
            >
              <Wand2 size={13} />
              <span>TailorCraft Auto-Fill Form (Drag to Bookmarks Bar)</span>
            </a>
          </div>
        </div>

        {usedFallback && jobs.length > 0 && (
          <div className="modal-hint-warn">
            Live job board APIs were unreachable or returned no matches — showing local catalog
            matches scored against your resume.
          </div>
        )}

        {jobs.length > 0 && (
          <div className="batch-bar">
            <span>
              Found <strong>{jobs.length}</strong> roles ranked by ATS match
            </span>
            <button
              type="button"
              className="btn-accept-all"
              disabled={selectedIds.size === 0}
              onClick={handleBatchPrepare}
            >
              <Send size={13} />
              <span>Prepare & Queue Selected ({selectedIds.size})</span>
            </button>
          </div>
        )}

        <div className="discovered-list">
          {jobs.length === 0 && !loading ? (
            <div className="empty-state" style={{ padding: '28px 16px' }}>
              <Sparkles size={28} className="empty-icon" />
              <h3>Discover matching roles</h3>
              <p>
                Click <strong>Find Similar Roles</strong> above to search live remote & tech job
                boards and score every role against your current resume.
              </p>
            </div>
          ) : (
            jobs.map((job) => {
              const isOpened = openedIds.has(job.id);
              const isApplied = appliedIds.has(job.id);
              const applyEmail = extractApplyEmail(job.description, job.url);
              return (
                <div key={job.id} className="discovered-card">
                  <div className="discovered-left">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(job.id)}
                      onChange={() => toggleSelect(job.id)}
                      aria-label={`Select ${job.title}`}
                    />
                    <div>
                      <div className="discovered-title">
                        <strong>{job.title}</strong>
                        <span className="discovered-source">{job.source}</span>
                      </div>
                      <div className="discovered-sub">
                        {job.company} • {job.location}
                      </div>
                      {job.topMissing.length > 0 && (
                        <div className="discovered-gaps">
                          Missing: {job.topMissing.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="discovered-right">
                    <div
                      className={`match-pill ${
                        job.matchScore >= 70 ? 'high' : job.matchScore >= 45 ? 'mid' : 'low'
                      }`}
                    >
                      {job.matchScore}% match
                    </div>

                    <div className="discovered-actions">
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => onLoadRole(job)}
                        title="Load this JD into TailorCraft"
                      >
                        Tailor
                      </button>
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => copyApplicationPacket(job)}
                        title="Copy tailored Cover Letter + Screening Answers"
                      >
                        <Copy size={12} /> Packet
                      </button>
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => {
                          downloadResumeDocx(resume, accentColor);
                          onNotify(`Downloaded .docx for ${job.company}`);
                        }}
                        title="Download .docx resume"
                      >
                        <FileText size={12} /> DOCX
                      </button>
                      {applyEmail && (
                        <button
                          type="button"
                          className="btn-primary-sm"
                          onClick={() => handleApplyViaEmail(job, applyEmail)}
                          title={`Open email to ${applyEmail} with cover letter + download .docx`}
                        >
                          <Mail size={12} />
                          <span>Email Apply</span>
                        </button>
                      )}
                      {job.url && !job.url.startsWith('mailto:') && (
                        <a
                          href={job.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary-sm"
                          style={{ textDecoration: 'none' }}
                          onClick={() => {
                            setOpenedIds((prev) => new Set(prev).add(job.id));
                            onQueueApplication(job, false);
                            onNotify(`Opened form for ${job.company} — click your Auto-Fill bookmarklet on the page!`);
                          }}
                        >
                          <ExternalLink size={12} />
                          <span>{isOpened ? 'Re-open Form' : 'Open Form'}</span>
                        </a>
                      )}
                      {isOpened && !isApplied && (
                        <button
                          type="button"
                          className="btn-accept"
                          style={{ padding: '5px 9px', fontSize: 11.5 }}
                          onClick={() => {
                            setAppliedIds((prev) => new Set(prev).add(job.id));
                            onQueueApplication(job, true);
                            onNotify(`Confirmed Applied to ${job.company}!`);
                          }}
                          title="Confirm after you submit the email or form"
                        >
                          <CheckCircle2 size={12} />
                          <span>Mark Applied</span>
                        </button>
                      )}
                      {isApplied && (
                        <span className="resolved-accepted" style={{ fontSize: 11.5 }}>
                          <CheckCircle2 size={13} /> Applied
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
