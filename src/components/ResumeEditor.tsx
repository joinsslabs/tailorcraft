import React, { useRef, useState } from 'react';
import { Plus, Trash2, FileText, Upload, Ban, BookmarkPlus } from 'lucide-react';
import type { MasterBullet, ResumeData } from '../types';
import { parseRawResumeText } from '../engine/resumeParser';
import { parseUploadedResumeFile } from '../engine/fileUploadParser';
import { rankMasterBullets } from '../engine/analyzer';

interface ResumeEditorProps {
  resume: ResumeData;
  onChange: (next: ResumeData) => void;
  onNotify?: (msg: string) => void;
  excludedSkills: string[];
  onRemoveExcluded: (skill: string) => void;
  masterBullets: MasterBullet[];
  onAddMasterBullet: (roleTag: string, text: string) => void;
  onRemoveMasterBullet: (id: string) => void;
  jobDescription: string;
}

export const ResumeEditor: React.FC<ResumeEditorProps> = ({
  resume,
  onChange,
  onNotify,
  excludedSkills,
  onRemoveExcluded,
  masterBullets,
  onAddMasterBullet,
  onRemoveMasterBullet,
  jobDescription,
}) => {
  const [showImport, setShowImport] = useState(false);
  const [rawText, setRawText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [newMasterText, setNewMasterText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const rankedMaster = rankMasterBullets(masterBullets, jobDescription);

  const handleFile = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    setUploadInfo(null);
    try {
      const { resume: parsed, rawText: extracted } = await parseUploadedResumeFile(file);
      onChange(parsed);
      setRawText(extracted);
      setUploadInfo(
        `Extracted ${extracted.length} chars from "${file.name}" (${parsed.experience.length} roles, ${parsed.skills.reduce((s, g) => s + g.items.length, 0)} skills).`
      );
      onNotify?.(`Loaded resume from "${file.name}"`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse resume file.');
    } finally {
      setUploading(false);
    }
  };

  const handleImport = () => {
    if (!rawText.trim()) return;
    onChange(parseRawResumeText(rawText));
    setShowImport(false);
    setRawText('');
    onNotify?.('Parsed pasted resume text');
  };

  const updateBullet = (expId: string, bulletId: string, text: string) => {
    onChange({
      ...resume,
      experience: resume.experience.map((exp) =>
        exp.id === expId
          ? {
              ...exp,
              bullets: exp.bullets.map((b) => (b.id === bulletId ? { ...b, text } : b)),
            }
          : exp
      ),
    });
  };

  const addBullet = (expId: string) => {
    onChange({
      ...resume,
      experience: resume.experience.map((exp) =>
        exp.id === expId
          ? {
              ...exp,
              bullets: [
                ...exp.bullets,
                { id: `b-${Date.now()}`, text: 'Delivered measurable impact by...' },
              ],
            }
          : exp
      ),
    });
  };

  const removeBullet = (expId: string, bulletId: string) => {
    onChange({
      ...resume,
      experience: resume.experience.map((exp) =>
        exp.id === expId
          ? { ...exp, bullets: exp.bullets.filter((b) => b.id !== bulletId) }
          : exp
      ),
    });
  };

  const addExperience = () => {
    onChange({
      ...resume,
      experience: [
        {
          id: `exp-${Date.now()}`,
          role: 'Role Title',
          company: 'Company Name',
          location: 'City, State',
          startDate: '2024',
          endDate: 'Present',
          bullets: [{ id: `b-${Date.now()}`, text: 'Key achievement with quantifiable outcome.' }],
        },
        ...resume.experience,
      ],
    });
  };

  return (
    <div className="editor-stack">
      <div
        className={`upload-dropzone ${isDragging ? 'dragging' : ''}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFile(file);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = '';
          }}
        />
        <Upload size={18} className="upload-icon" />
        <div className="upload-text">
          <strong>{uploading ? 'Parsing resume...' : 'Upload your existing resume'}</strong>
          <span>Drop a .pdf, .docx, .txt, .md, or .json file here, or click to browse</span>
        </div>
      </div>

      {uploadError && <div className="modal-error">{uploadError}</div>}
      {uploadInfo && (
        <div className="upload-success-banner">
          <span>{uploadInfo}</span>
          <button
            type="button"
            className="btn-ghost-xs"
            onClick={() => setShowImport((prev) => !prev)}
          >
            {showImport ? 'Hide Raw Text' : 'Inspect / Edit Raw Text'}
          </button>
        </div>
      )}

      <div className="editor-toolbar">
        <button
          type="button"
          className="btn-secondary-sm"
          onClick={() => setShowImport(!showImport)}
        >
          <FileText size={14} />
          <span>{showImport ? 'Close Paste Box' : 'Or Paste Raw Resume Text'}</span>
        </button>
      </div>

      {showImport && (
        <div className="import-box">
          <p className="import-hint">
            Paste your existing resume text (from PDF, Word, or LinkedIn) and we’ll structure it
            automatically.
          </p>
          <textarea
            className="textarea-base"
            rows={7}
            placeholder="Jordan Rivera&#10;Software Engineer&#10;jordan@email.com&#10;&#10;SUMMARY&#10;...&#10;&#10;EXPERIENCE&#10;..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />
          <button type="button" className="btn-primary-sm" onClick={handleImport}>
            Parse & Load Resume
          </button>
        </div>
      )}

      <div className="editor-group">
        <label className="field-label">Full Name & Headline</label>
        <div className="grid-2">
          <input
            className="input-base"
            value={resume.name}
            onChange={(e) => onChange({ ...resume, name: e.target.value })}
            placeholder="Full Name"
          />
          <input
            className="input-base"
            value={resume.headline}
            onChange={(e) => onChange({ ...resume, headline: e.target.value })}
            placeholder="Target Headline"
          />
        </div>
        <div className="grid-3">
          <input
            className="input-base"
            value={resume.email}
            onChange={(e) => onChange({ ...resume, email: e.target.value })}
            placeholder="Email"
          />
          <input
            className="input-base"
            value={resume.phone}
            onChange={(e) => onChange({ ...resume, phone: e.target.value })}
            placeholder="Phone"
          />
          <input
            className="input-base"
            value={resume.location}
            onChange={(e) => onChange({ ...resume, location: e.target.value })}
            placeholder="Location"
          />
        </div>
      </div>

      <div className="editor-group">
        <label className="field-label">Professional Summary</label>
        <textarea
          className="textarea-base"
          rows={3}
          value={resume.summary}
          onChange={(e) => onChange({ ...resume, summary: e.target.value })}
        />
      </div>

      <div className="editor-group">
        <div className="field-header-row">
          <label className="field-label">Skills (comma-separated)</label>
          <button
            type="button"
            className="btn-ghost-xs"
            onClick={() =>
              onChange({
                ...resume,
                skills: [
                  ...resume.skills,
                  { id: `sk-${Date.now()}`, category: 'New Category', items: [] },
                ],
              })
            }
          >
            <Plus size={12} /> Group
          </button>
        </div>
        {resume.skills.map((grp) => (
          <div key={grp.id} className="skill-edit-row">
            <input
              className="input-base skill-cat-input"
              value={grp.category}
              onChange={(e) =>
                onChange({
                  ...resume,
                  skills: resume.skills.map((g) =>
                    g.id === grp.id ? { ...g, category: e.target.value } : g
                  ),
                })
              }
            />
            <input
              className="input-base"
              value={grp.items.join(', ')}
              onChange={(e) =>
                onChange({
                  ...resume,
                  skills: resume.skills.map((g) =>
                    g.id === grp.id
                      ? {
                          ...g,
                          items: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        }
                      : g
                  ),
                })
              }
              placeholder="React, TypeScript, Node.js..."
            />
          </div>
        ))}
      </div>

      <div className="editor-group">
        <div className="field-header-row">
          <label className="field-label">Experience</label>
          <button type="button" className="btn-ghost-xs" onClick={addExperience}>
            <Plus size={12} /> Role
          </button>
        </div>
        {resume.experience.map((exp) => (
          <div key={exp.id} className="exp-edit-card">
            <div className="grid-2">
              <input
                className="input-base"
                value={exp.role}
                onChange={(e) =>
                  onChange({
                    ...resume,
                    experience: resume.experience.map((x) =>
                      x.id === exp.id ? { ...x, role: e.target.value } : x
                    ),
                  })
                }
                placeholder="Role"
              />
              <input
                className="input-base"
                value={exp.company}
                onChange={(e) =>
                  onChange({
                    ...resume,
                    experience: resume.experience.map((x) =>
                      x.id === exp.id ? { ...x, company: e.target.value } : x
                    ),
                  })
                }
                placeholder="Company"
              />
            </div>
            <div className="bullets-edit-list">
              {exp.bullets.map((b) => (
                <div key={b.id} className="bullet-edit-row">
                  <textarea
                    className="textarea-base"
                    rows={2}
                    value={b.text}
                    onChange={(e) => updateBullet(exp.id, b.id, e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-icon-danger"
                    onClick={() => removeBullet(exp.id, b.id)}
                    title="Delete bullet"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn-ghost-xs"
                onClick={() => addBullet(exp.id)}
              >
                <Plus size={12} /> Add Bullet
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Master Resume Bullet Bank */}
      <div className="editor-group">
        <label className="field-label">
          <BookmarkPlus size={12} className="inline-icon" /> Master Bullet Bank (Ranked for this JD)
        </label>
        <div className="master-add-row">
          <input
            className="input-base"
            placeholder="Save a reusable achievement bullet..."
            value={newMasterText}
            onChange={(e) => setNewMasterText(e.target.value)}
          />
          <button
            type="button"
            className="btn-primary-sm"
            onClick={() => {
              if (!newMasterText.trim()) return;
              onAddMasterBullet('Reusable', newMasterText.trim());
              setNewMasterText('');
            }}
          >
            Save
          </button>
        </div>
        {rankedMaster.length > 0 && (
          <div className="master-list">
            {rankedMaster.map((mb) => (
              <div key={mb.id} className="master-item">
                <div className="master-item-text">{mb.text}</div>
                <div className="master-item-actions">
                  {mb.matchCount > 0 && (
                    <span className="master-match-badge">{mb.matchCount} JD matches</span>
                  )}
                  {resume.experience[0] && (
                    <button
                      type="button"
                      className="btn-ghost-xs"
                      onClick={() => {
                        const firstExp = resume.experience[0];
                        onChange({
                          ...resume,
                          experience: resume.experience.map((x) =>
                            x.id === firstExp.id
                              ? {
                                  ...x,
                                  bullets: [
                                    ...x.bullets,
                                    { id: `b-${Date.now()}`, text: mb.text },
                                  ],
                                }
                              : x
                          ),
                        });
                        onNotify?.(`Inserted bullet into ${firstExp.role}`);
                      }}
                    >
                      + Insert
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-icon-danger"
                    onClick={() => onRemoveMasterBullet(mb.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Truthfulness Guardrails: Excluded Skills */}
      {excludedSkills.length > 0 && (
        <div className="editor-group">
          <label className="field-label">
            <Ban size={12} className="inline-icon" /> Excluded Skills (Never Suggested)
          </label>
          <div className="kw-chips">
            {excludedSkills.map((sk) => (
              <button
                key={sk}
                type="button"
                className="excluded-chip"
                onClick={() => onRemoveExcluded(sk)}
                title="Click to allow suggesting this skill again"
              >
                <span>{sk}</span>
                <span>×</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
