import React, { useEffect, useState } from 'react';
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
import { Bookmarklet } from './Bookmarklet';
import { Modal } from './Modal';
import { api } from '../lib/api';
import { downloadResumeDocx } from '../engine/docxExporter';
import {
  buildMailtoHref,
  extractApplyEmail,
  buildAutoFillBookmarklet,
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
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [script, setScript] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [openedIds, setOpenedIds] = useState<Set<string>>(() => new Set());
  const [appliedIds, setAppliedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    api<{ script: string }>('/api/autofill-script')
      .then((r) => setScript(r.script))
      .catch((err: Error) => setError(err.message));
  }, []);

  // Applicant quick-fill profile for assisted apply
  const [workAuth, setWorkAuth] = useState('');
  const [noticePeriod, setNoticePeriod] = useState('');
  const [salaryExpectation, setSalaryExpectation] = useState('');

  // One bookmark serves many forms, so its letter must not name a particular company.
  const activeCoverLetter = `Dear Hiring Manager,\n\nI am applying for this role. ${resume.summary}\n\nBest regards,\n${resume.name}`;

  const bookmarkletHref = script && buildAutoFillBookmarklet(script, {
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
    setError(null);
    try {
      setJobs(await searchSimilarRoles(query || resume.headline, resume, excludedSkills));
      setSelectedIds(new Set());
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed. Please try again.');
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
${[
      workAuth && `Work authorization: ${workAuth}`,
      noticePeriod && `Notice period: ${noticePeriod}`,
      salaryExpectation && `Salary expectation: ${salaryExpectation}`,
    ]
      .filter(Boolean)
      .join('\n')}

--- COVER LETTER ---
${kit.coverLetter}

--- RECRUITER OUTREACH ---
${kit.recruiterMessage}`;

    try {
      await navigator.clipboard.writeText(packet);
      onNotify(`Copied the application packet for ${job.company}`);
    } catch {
      onNotify('Your browser blocked clipboard access.');
    }
  };

  return (
    <Modal label="Find similar roles" className="modal-xl" onClose={onClose}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <Search size={18} />
            <h3>Find similar roles & apply</h3>
            <span className="pro-badge">PRO</span>
          </div>
          <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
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
              Drag <strong>TailorCraft Auto-Fill</strong> to your bookmarks bar, then click it on an
              application form to fill in these details. You always review and submit it yourself.
            </span>
          </div>
          <div className="grid-3">
            <input
              className="input-base"
              value={workAuth}
              onChange={(e) => setWorkAuth(e.target.value)}
              placeholder="Work authorization" aria-label="Work authorization"
            />
            <input
              className="input-base"
              value={noticePeriod}
              onChange={(e) => setNoticePeriod(e.target.value)}
              placeholder="Notice period" aria-label="Notice period"
            />
            <input
              className="input-base"
              value={salaryExpectation}
              onChange={(e) => setSalaryExpectation(e.target.value)}
              placeholder="Salary expectation" aria-label="Salary expectation"
            />
          </div>
          <div className="bookmarklet-row">
            {bookmarkletHref && (
              <Bookmarklet
                href={bookmarkletHref}
                className="btn-bookmarklet"
                onCopied={() =>
                  onNotify('Bookmark code copied. Drag the button to your bookmarks bar, or paste it as a bookmark address.')
                }
              >
                <Wand2 size={13} />
                <span>TailorCraft Auto-Fill</span>
              </Bookmarklet>
            )}
          </div>
        </div>

        {error && (
          <div className="modal-error" role="alert">
            {error}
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
              <h3>{searched ? 'No roles found' : 'Discover matching roles'}</h3>
              <p>
                {searched
                  ? 'Try a shorter or broader job title.'
                  : 'Search Remotive and Arbeitnow, and see how your current resume scores against each role.'}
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
    </Modal>
  );
};
