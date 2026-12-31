import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  FileText,
  KeyRound,
  Keyboard,
  RotateCcw,
  Save,
  Sparkles,
  Wand2,
  Check,
  X,
  FolderOpen,
  Link2,
  ExternalLink,
  Upload,
  Columns2,
  Gauge,
  Minimize2,
  Loader2,
  Briefcase,
  UserCheck,
} from 'lucide-react';
import type {
  AISettings,
  ApplicationStatus,
  MasterBullet,
  ResumeData,
  SavedSession,
  TailorSuggestion,
  TemplateId,
} from './types';
import { SAMPLE_PRESETS } from './data/samples';
import { analyzeResumeAgainstJD, detectWeakBullets } from './engine/analyzer';
import { generateAISuggestions } from './engine/aiEnhancer';
import { resumeToMarkdown, resumeToPlainText } from './engine/resumeParser';
import { downloadResumeDocx } from './engine/docxExporter';
import { ScoreRing } from './components/ScoreRing';
import { SuggestionCard } from './components/SuggestionCard';
import { ResumePreview } from './components/ResumePreview';
import { CoverLetterPreview } from './components/CoverLetterPreview';
import { ResumeEditor } from './components/ResumeEditor';
import { ATSXRayView } from './components/ATSXRayView';
import { ApplicationKitView } from './components/ApplicationKitView';
import { SimilarJobsModal } from './components/SimilarJobsModal';
import { LinkedInMakeoverModal } from './components/LinkedInMakeoverModal';
import type { DiscoveredJob } from './engine/jobFinder';
import { generateGrabJobBookmarklet } from './engine/autoApplyHelper';

const STORAGE_SESSIONS_KEY = 'tailorcraft_sessions_v1';
const STORAGE_AI_KEY = 'tailorcraft_ai_settings_v1';
const STORAGE_EXCLUDED_KEY = 'tailorcraft_excluded_v1';
const STORAGE_MASTER_KEY = 'tailorcraft_master_bullets_v1';

const ACCENT_COLORS = [
  { name: 'Indigo', value: '#4f46e5' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Slate', value: '#1e293b' },
  { name: 'Royal', value: '#2563eb' },
  { name: 'Burgundy', value: '#9f1239' },
];

interface HistorySnapshot {
  resume: ResumeData;
  resolvedSuggestions: TailorSuggestion[];
  statusMap: [string, 'pending' | 'accepted' | 'rejected'][];
}

export function App() {
  const defaultPreset = SAMPLE_PRESETS[0];

  const [jobUrl, setJobUrl] = useState<string>('');
  const [jobDescription, setJobDescription] = useState<string>(defaultPreset.jobDescription);
  const [resume, setResume] = useState<ResumeData>(defaultPreset.resume);
  const [template, setTemplate] = useState<TemplateId>('modern');
  const [accentColor, setAccentColor] = useState<string>('#4f46e5');

  const [leftTab, setLeftTab] = useState<'jd' | 'resume'>('jd');
  const [rightTab, setRightTab] = useState<'preview' | 'xray' | 'kit'>('preview');
  const [fitOnePage, setFitOnePage] = useState<boolean>(false);
  const [fetchingJob, setFetchingJob] = useState<boolean>(false);
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);
  const [showSimilarModal, setShowSimilarModal] = useState<boolean>(false);
  const [showLinkedInModal, setShowLinkedInModal] = useState<boolean>(false);
  const [trackerFilter, setTrackerFilter] = useState<'all' | ApplicationStatus>('all');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all' | 'accepted' | 'rejected'>(
    'pending'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);

  // Track resolved (accepted/rejected) suggestions and status map
  const [statusMap, setStatusMap] = useState<Map<string, 'pending' | 'accepted' | 'rejected'>>(
    () => new Map()
  );
  const [resolvedSuggestions, setResolvedSuggestions] = useState<TailorSuggestion[]>([]);
  const [aiSuggestions, setAiSuggestions] = useState<TailorSuggestion[]>([]);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(() => new Set());

  // Modals & notifications
  const [toast, setToast] = useState<string | null>(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const [aiSettings, setAiSettings] = useState<AISettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_AI_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { provider: 'groq', apiKey: '', model: 'llama-3.3-70b-versatile' };
  });

  const [savedSessions, setSavedSessions] = useState<SavedSession[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SESSIONS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [excludedSkills, setExcludedSkills] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_EXCLUDED_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [masterBullets, setMasterBullets] = useState<MasterBullet[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MASTER_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [
      {
        id: 'mb-1',
        roleTag: 'Performance',
        text: 'Reduced p95 API latency by 42% using Redis caching and SQL query indexing across 50M+ monthly requests.',
      },
      {
        id: 'mb-2',
        roleTag: 'Leadership',
        text: 'Mentored 4 engineers through architecture reviews, improving sprint predictability and CI/CD deployment frequency by 2x.',
      },
    ];
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const flashHighlight = useCallback((ids: string[]) => {
    setHighlightedIds(new Set(ids));
    setTimeout(() => setHighlightedIds(new Set()), 2000);
  }, []);

  // Run live analysis
  const analysis = useMemo(() => {
    return analyzeResumeAgainstJD(resume, jobDescription, statusMap, excludedSkills);
  }, [resume, jobDescription, statusMap, excludedSkills]);

  const weakBullets = useMemo(() => detectWeakBullets(resume), [resume]);

  // Combine pending deterministic + AI suggestions + resolved history
  const allSuggestions = useMemo(() => {
    const pendingEngine = analysis.suggestions.filter(
      (s) => !statusMap.has(s.id) || statusMap.get(s.id) === 'pending'
    );
    const pendingAI = aiSuggestions.filter(
      (s) => !statusMap.has(s.id) || statusMap.get(s.id) === 'pending'
    );
    return [...pendingAI, ...pendingEngine, ...resolvedSuggestions];
  }, [analysis.suggestions, aiSuggestions, resolvedSuggestions, statusMap]);

  const filteredSuggestions = useMemo(() => {
    return allSuggestions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      return true;
    });
  }, [allSuggestions, statusFilter, categoryFilter]);

  const pendingCount = useMemo(
    () => allSuggestions.filter((s) => s.status === 'pending').length,
    [allSuggestions]
  );

  // Keep activeSuggestionId synced
  useEffect(() => {
    if (
      filteredSuggestions.length > 0 &&
      (!activeSuggestionId || !filteredSuggestions.some((s) => s.id === activeSuggestionId))
    ) {
      setActiveSuggestionId(filteredSuggestions[0].id);
    }
  }, [filteredSuggestions, activeSuggestionId]);

  const pushHistory = useCallback(() => {
    setHistory((prev) => [
      ...prev.slice(-19),
      {
        resume: structuredClone(resume),
        resolvedSuggestions: [...resolvedSuggestions],
        statusMap: Array.from(statusMap.entries()),
      },
    ]);
  }, [resume, resolvedSuggestions, statusMap]);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setResume(last.resume);
      setResolvedSuggestions(last.resolvedSuggestions);
      setStatusMap(new Map(last.statusMap));
      showToast('Undid last action');
      return prev.slice(0, -1);
    });
  }, [showToast]);

  const applySuggestionToResume = useCallback(
    (sug: TailorSuggestion, finalAfterText: string): { nextResume: ResumeData; flash: string[] } => {
      const next = structuredClone(resume);
      const flash: string[] = [];

      if (sug.type === 'enhance_summary') {
        next.summary = finalAfterText;
        flash.push('summary');
      } else if (sug.type === 'add_skill') {
        const skillName = finalAfterText.trim();
        const existingGroup = next.skills.find((g) => g.id === sug.targetSkillGroupId);
        if (existingGroup) {
          if (!existingGroup.items.some((i) => i.toLowerCase() === skillName.toLowerCase())) {
            existingGroup.items.push(skillName);
          }
        } else {
          next.skills.push({
            id: `sk-${Date.now()}`,
            category: sug.targetSkillCategory || 'Core Skills',
            items: [skillName],
          });
        }
        flash.push(`skill:${skillName.toLowerCase()}`);
      } else if (sug.type === 'rewrite_bullet' && sug.targetExperienceId && sug.targetBulletId) {
        const exp = next.experience.find((e) => e.id === sug.targetExperienceId);
        const bullet = exp?.bullets.find((b) => b.id === sug.targetBulletId);
        if (bullet) {
          bullet.text = finalAfterText;
          flash.push(bullet.id);
        }
      }

      return { nextResume: next, flash };
    },
    [resume]
  );

  const handleAccept = useCallback(
    (id: string, customText?: string) => {
      const sug = allSuggestions.find((s) => s.id === id);
      if (!sug || sug.status !== 'pending') return;

      pushHistory();
      const finalAfterText = customText ?? sug.afterText;
      const { nextResume, flash } = applySuggestionToResume(sug, finalAfterText);

      setResume(nextResume);
      setStatusMap((prev) => {
        const next = new Map(prev);
        next.set(id, 'accepted');
        return next;
      });
      setResolvedSuggestions((prev) => [
        { ...sug, afterText: finalAfterText, status: 'accepted' },
        ...prev,
      ]);
      flashHighlight(flash);
      showToast(`Applied "${sug.keyword}" to your resume`);
    },
    [allSuggestions, pushHistory, applySuggestionToResume, flashHighlight, showToast]
  );

  const handleReject = useCallback(
    (id: string) => {
      const sug = allSuggestions.find((s) => s.id === id);
      if (!sug || sug.status !== 'pending') return;

      pushHistory();
      setStatusMap((prev) => {
        const next = new Map(prev);
        next.set(id, 'rejected');
        return next;
      });
      setResolvedSuggestions((prev) => [{ ...sug, status: 'rejected' }, ...prev]);
    },
    [allSuggestions, pushHistory]
  );

  const handleAcceptAllRequired = () => {
    const targets = allSuggestions.filter(
      (s) => s.status === 'pending' && s.importance === 'required'
    );
    if (targets.length === 0) return;

    pushHistory();
    let workingResume = structuredClone(resume);
    const flashes: string[] = [];
    const newResolved: TailorSuggestion[] = [];
    const nextMap = new Map(statusMap);

    for (const sug of targets) {
      if (sug.type === 'enhance_summary') {
        workingResume.summary = sug.afterText;
        flashes.push('summary');
      } else if (sug.type === 'add_skill') {
        const grp = workingResume.skills.find((g) => g.id === sug.targetSkillGroupId);
        if (grp) {
          if (!grp.items.some((i) => i.toLowerCase() === sug.afterText.toLowerCase())) {
            grp.items.push(sug.afterText);
          }
        } else {
          workingResume.skills.push({
            id: `sk-${Date.now()}-${Math.random()}`,
            category: sug.targetSkillCategory || 'Core Skills',
            items: [sug.afterText],
          });
        }
        flashes.push(`skill:${sug.afterText.toLowerCase()}`);
      } else if (sug.type === 'rewrite_bullet' && sug.targetExperienceId && sug.targetBulletId) {
        const exp = workingResume.experience.find((e) => e.id === sug.targetExperienceId);
        const bullet = exp?.bullets.find((b) => b.id === sug.targetBulletId);
        if (bullet) {
          bullet.text = sug.afterText;
          flashes.push(bullet.id);
        }
      }
      nextMap.set(sug.id, 'accepted');
      newResolved.push({ ...sug, status: 'accepted' });
    }

    setResume(workingResume);
    setStatusMap(nextMap);
    setResolvedSuggestions((prev) => [...newResolved, ...prev]);
    flashHighlight(flashes);
    showToast(`Applied ${targets.length} high-impact suggestions!`);
  };

  // Keyboard shortcuts when not typing in an input/textarea
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.key.toLowerCase() === 'a' && activeSuggestionId) {
        e.preventDefault();
        handleAccept(activeSuggestionId);
      } else if (e.key.toLowerCase() === 'r' && activeSuggestionId) {
        e.preventDefault();
        handleReject(activeSuggestionId);
      } else if (e.key === 'ArrowDown' && filteredSuggestions.length > 0) {
        e.preventDefault();
        const idx = filteredSuggestions.findIndex((s) => s.id === activeSuggestionId);
        const next = filteredSuggestions[(idx + 1) % filteredSuggestions.length];
        setActiveSuggestionId(next.id);
      } else if (e.key === 'ArrowUp' && filteredSuggestions.length > 0) {
        e.preventDefault();
        const idx = filteredSuggestions.findIndex((s) => s.id === activeSuggestionId);
        const prev =
          filteredSuggestions[(idx - 1 + filteredSuggestions.length) % filteredSuggestions.length];
        setActiveSuggestionId(prev.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSuggestionId, filteredSuggestions, handleAccept, handleReject, handleUndo]);

  const loadPreset = (presetId: string) => {
    const found = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setJobDescription(found.jobDescription);
    setResume(structuredClone(found.resume));
    setStatusMap(new Map());
    setResolvedSuggestions([]);
    setAiSuggestions([]);
    setHistory([]);
    showToast(`Loaded "${found.label}" sample`);
  };

  const handleRunAITailor = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      localStorage.setItem(STORAGE_AI_KEY, JSON.stringify(aiSettings));
      const missing = analysis.keywords.filter((k) => !k.presentInResume);
      const generated = await generateAISuggestions(resume, jobDescription, missing, aiSettings);
      setAiSuggestions(generated);
      setShowAIModal(false);
      setStatusFilter('pending');
      showToast(`Generated ${generated.length} AI-tailored suggestions`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI suggestions');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveSession = () => {
    const newSession: SavedSession = {
      id: `sess-${Date.now()}`,
      name: analysis.jobTitle || 'Tailored Resume',
      jobUrl: jobUrl.trim() || undefined,
      status: 'draft',
      updatedAt: Date.now(),
      jobDescription,
      resume,
      template,
      accentColor,
    };
    const next = [newSession, ...savedSessions].slice(0, 20);
    setSavedSessions(next);
    localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
    showToast(`Saved "${newSession.name}"`);
  };

  const handleUpdateSessionStatus = (id: string, status: ApplicationStatus) => {
    const next = savedSessions.map((s) =>
      s.id === id
        ? { ...s, status, appliedAt: status === 'applied' && !s.appliedAt ? Date.now() : s.appliedAt }
        : s
    );
    setSavedSessions(next);
    localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
  };

  const handleFetchJobUrl = async () => {
    if (!/^https?:\/\/\S+/i.test(jobUrl.trim())) {
      showToast('Enter a valid http(s) job URL first');
      return;
    }
    setFetchingJob(true);
    try {
      const res = await fetch(`/api/fetch-job?url=${encodeURIComponent(jobUrl.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to fetch job posting');
      }
      if (data.originalUrl && typeof data.originalUrl === 'string') {
        setJobUrl(data.originalUrl);
      }
      if (data.description) {
        setJobDescription(data.description);
        showToast(
          data.originalUrl
            ? 'Found original job link & fetched description!'
            : 'Fetched job description from link!'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not fetch URL');
    } finally {
      setFetchingJob(false);
    }
  };

  const handleExcludeKeyword = useCallback(
    (keyword: string, suggestionId: string) => {
      const next = Array.from(new Set([...excludedSkills, keyword]));
      setExcludedSkills(next);
      localStorage.setItem(STORAGE_EXCLUDED_KEY, JSON.stringify(next));
      setStatusMap((prev) => {
        const m = new Map(prev);
        m.set(suggestionId, 'rejected');
        return m;
      });
      showToast(`Excluded "${keyword}" — won't suggest it again`);
    },
    [excludedSkills, showToast]
  );

  const handleRemoveExcluded = (skill: string) => {
    const next = excludedSkills.filter((s) => s !== skill);
    setExcludedSkills(next);
    localStorage.setItem(STORAGE_EXCLUDED_KEY, JSON.stringify(next));
  };

  const handleAddMasterBullet = (roleTag: string, text: string) => {
    const next = [{ id: `mb-${Date.now()}`, roleTag, text }, ...masterBullets];
    setMasterBullets(next);
    localStorage.setItem(STORAGE_MASTER_KEY, JSON.stringify(next));
    showToast('Saved bullet to Master Bank');
  };

  const handleRemoveMasterBullet = (id: string) => {
    const next = masterBullets.filter((b) => b.id !== id);
    setMasterBullets(next);
    localStorage.setItem(STORAGE_MASTER_KEY, JSON.stringify(next));
  };

  const handleApplyQuantBullet = (expId: string, bulletId: string, newText: string) => {
    pushHistory();
    setResume((prev) => ({
      ...prev,
      experience: prev.experience.map((exp) =>
        exp.id === expId
          ? {
              ...exp,
              bullets: exp.bullets.map((b) => (b.id === bulletId ? { ...b, text: newText } : b)),
            }
          : exp
      ),
    }));
    flashHighlight([bulletId]);
    showToast('Updated bullet with metrics');
  };

  const handleLoadSession = (sess: SavedSession) => {
    setJobUrl(sess.jobUrl || '');
    setJobDescription(sess.jobDescription);
    setResume(sess.resume);
    setTemplate(sess.template);
    setAccentColor(sess.accentColor);
    setStatusMap(new Map());
    setResolvedSuggestions([]);
    setAiSuggestions([]);
    setHistory([]);
    setShowSessionsModal(false);
    showToast(`Loaded "${sess.name}"`);
  };

  const copyText = async (content: string, label: string) => {
    await navigator.clipboard.writeText(content);
    showToast(`Copied ${label} to clipboard`);
  };

  return (
    <div className="app-shell">
      {/* Top Navigation Bar */}
      <header className="topbar no-print">
        <div className="topbar-left">
          <div className="brand">
            <div className="brand-icon">
              <Wand2 size={16} />
            </div>
            <div className="brand-text">
              <span className="brand-name">TailorCraft</span>
              <span className="brand-tag">ATS Studio</span>
            </div>
          </div>

          <div className="preset-bar">
            <span className="preset-label">Sample:</span>
            <select
              className="select-topbar"
              defaultValue={defaultPreset.id}
              onChange={(e) => loadPreset(e.target.value)}
              aria-label="Load sample preset"
            >
              {SAMPLE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.roleTag} ({p.label})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="btn-topbar"
            onClick={() => setLeftTab('resume')}
            title="Upload or edit your resume"
          >
            <Upload size={14} />
            <span>Upload</span>
          </button>

          <div className="topbar-divider" />

          <button
            type="button"
            className="btn-topbar"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo last Accept/Reject (Ctrl+Z)"
          >
            <RotateCcw size={14} />
            <span>Undo</span>
          </button>

          <button type="button" className="btn-topbar" onClick={handleSaveSession}>
            <Save size={14} />
            <span>Save</span>
          </button>

          <button
            type="button"
            className="btn-topbar"
            onClick={() => setShowSessionsModal(true)}
          >
            <FolderOpen size={14} />
            <span>Saved ({savedSessions.length})</span>
          </button>

          <button
            type="button"
            className="btn-topbar"
            onClick={() => setShowCompareModal(true)}
            title="Compare your resume against all saved jobs"
          >
            <Columns2 size={14} />
            <span>Compare</span>
          </button>

          <button
            type="button"
            className="btn-topbar btn-pro"
            onClick={() => setShowSimilarModal(true)}
            title="Pro: Find similar roles & prepare auto-apply packets"
          >
            <Briefcase size={14} />
            <span>Find & Apply</span>
            <span className="pro-badge-sm">PRO</span>
          </button>

          <button
            type="button"
            className="btn-topbar btn-linkedin"
            onClick={() => setShowLinkedInModal(true)}
            title="Optimize your LinkedIn Headline, About, and Top Skills"
          >
            <UserCheck size={14} />
            <span>LinkedIn</span>
          </button>

          <div className="topbar-divider" />

          <button
            type="button"
            className="btn-topbar btn-ai"
            onClick={() => setShowAIModal(true)}
          >
            <Sparkles size={14} />
            <span>AI Tailor</span>
          </button>

          <div className="export-dropdown" ref={exportMenuRef}>
            <button
              type="button"
              className="btn-export-pdf"
              onClick={() => setShowExportMenu((prev) => !prev)}
              aria-expanded={showExportMenu}
            >
              <Download size={14} />
              <span>Export</span>
              <ChevronDown size={14} />
            </button>

            {showExportMenu && (
              <div className="export-menu">
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    setShowExportMenu(false);
                    window.print();
                  }}
                >
                  <Download size={14} />
                  <div>
                    <strong>Download PDF</strong>
                    <span>Print-ready vector layout</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    setShowExportMenu(false);
                    downloadResumeDocx(resume, accentColor);
                    showToast('Downloaded .docx resume');
                  }}
                >
                  <FileText size={14} />
                  <div>
                    <strong>Download Word (.docx)</strong>
                    <span>ATS-friendly editable document</span>
                  </div>
                </button>
                <div className="export-menu-sep" />
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    setShowExportMenu(false);
                    copyText(resumeToMarkdown(resume), 'Markdown');
                  }}
                >
                  <Copy size={14} />
                  <div>
                    <strong>Copy Markdown (.md)</strong>
                    <span>Clean structured text</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    setShowExportMenu(false);
                    copyText(resumeToPlainText(resume), 'Plain Text');
                  }}
                >
                  <FileText size={14} />
                  <div>
                    <strong>Copy Plain Text (.txt)</strong>
                    <span>For web forms & ATS paste</span>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main 3-Column Workspace */}
      <main className="workspace">
        {/* Column 1: Job Description & Resume Input */}
        <section className="pane pane-left no-print">
          <div className="pane-tabs">
            <button
              type="button"
              className={`pane-tab ${leftTab === 'jd' ? 'active' : ''}`}
              onClick={() => setLeftTab('jd')}
            >
              1. Job Description
            </button>
            <button
              type="button"
              className={`pane-tab ${leftTab === 'resume' ? 'active' : ''}`}
              onClick={() => setLeftTab('resume')}
            >
              2. Your Resume
            </button>
          </div>

          <div className="pane-body">
            {leftTab === 'jd' ? (
              <div className="jd-panel">
                <div className="job-link-group">
                  <label className="field-label">
                    <Link2 size={12} className="inline-icon" /> Job Posting Link
                  </label>
                  <div className="job-link-row">
                    <input
                      type="url"
                      className="input-base"
                      value={jobUrl}
                      onChange={(e) => setJobUrl(e.target.value)}
                      placeholder="https://... (any job link)"
                    />
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={handleFetchJobUrl}
                      disabled={fetchingJob || !jobUrl.trim()}
                      title="Auto-fetch job description from URL"
                    >
                      {fetchingJob ? <Loader2 size={13} className="spin" /> : 'Fetch'}
                    </button>
                    {/^https?:\/\/\S+/i.test(jobUrl.trim()) && (
                      <a
                        href={jobUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-open-link"
                        title="Open job posting in new tab"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                  <div className="grab-hint-row">
                    <span>Site blocks bots (403)?</span>
                    <a
                      href={generateGrabJobBookmarklet()}
                      className="grab-bookmarklet-link"
                      onClick={(e) => {
                        e.preventDefault();
                        navigator.clipboard.writeText(generateGrabJobBookmarklet());
                        showToast('Copied "Grab JD" bookmarklet — drag to your bookmarks bar!');
                      }}
                      title="Drag to your bookmarks bar, then click it on ANY open job tab (LinkedIn, Indeed, etc.) to copy the JD!"
                    >
                      Grab JD from Any Tab
                    </a>
                  </div>
                </div>

                <div className="jd-header-row">
                  <label className="field-label">Paste Job Description</label>
                  <button
                    type="button"
                    className="btn-ghost-xs"
                    onClick={() => setJobDescription('')}
                  >
                    Clear
                  </button>
                </div>
                <textarea
                  className="jd-textarea"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste any job description here (title, responsibilities, required & preferred skills)..."
                />

                <ScoreRing analysis={analysis} />

                <div className="kw-matrix">
                  <div className="kw-matrix-header">
                    <span>Extracted Keywords ({analysis.totalKeywords})</span>
                    <span className="kw-legend">
                      <span className="legend-dot dot-ok" /> Matched
                      <span className="legend-dot dot-miss" /> Missing
                    </span>
                  </div>
                  <div className="kw-chips">
                    {analysis.keywords.map((kw) => (
                      <span
                        key={kw.id}
                        className={`kw-chip ${kw.presentInResume ? 'kw-ok' : 'kw-miss'}`}
                        title={
                          kw.presentInResume
                            ? `Found in: ${kw.matchedLocations.join(', ')}`
                            : `Missing (${kw.importance}) — ${kw.contextSnippet || 'In JD'}`
                        }
                      >
                        {kw.presentInResume ? <Check size={11} /> : <X size={11} />}
                        <span>{kw.term}</span>
                        {kw.frequency > 1 && <span className="kw-freq">{kw.frequency}x</span>}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <ResumeEditor
                resume={resume}
                onChange={setResume}
                onNotify={showToast}
                excludedSkills={excludedSkills}
                onRemoveExcluded={handleRemoveExcluded}
                masterBullets={masterBullets}
                onAddMasterBullet={handleAddMasterBullet}
                onRemoveMasterBullet={handleRemoveMasterBullet}
                jobDescription={jobDescription}
              />
            )}
          </div>
        </section>

        {/* Column 2: Accept / Reject Tailor Queue */}
        <section className="pane pane-center no-print">
          <div className="pane-header-bar">
            <div>
              <h2 className="pane-title">Tailor Queue</h2>
              <p className="pane-subtitle">
                {pendingCount} pending {pendingCount === 1 ? 'suggestion' : 'suggestions'} for{' '}
                <strong>{analysis.jobTitle}</strong>
              </p>
            </div>
            {pendingCount > 0 && (
              <button
                type="button"
                className="btn-accept-all"
                onClick={handleAcceptAllRequired}
              >
                <CheckCheck size={15} />
                <span>Accept Required</span>
              </button>
            )}
          </div>

          <div className="filter-bar">
            <div className="filter-pills">
              {(['pending', 'accepted', 'rejected', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`filter-pill ${statusFilter === st ? 'active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </button>
              ))}
            </div>

            <select
              className="select-sm"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              <option value="technical">Technical</option>
              <option value="tools">Tools & Cloud</option>
              <option value="domain">Domain</option>
              <option value="soft">Leadership</option>
            </select>
          </div>

          <div className="shortcut-hint">
            <Keyboard size={13} />
            <span>
              Shortcuts: <kbd>A</kbd> Accept · <kbd>R</kbd> Reject · <kbd>↑</kbd>/<kbd>↓</kbd>{' '}
              Navigate · <kbd>Ctrl+Z</kbd> Undo
            </span>
          </div>

          <div className="pane-body suggestions-list">
            {filteredSuggestions.length === 0 ? (
              <div className="empty-state">
                <CheckCheck size={34} className="empty-icon" />
                <h3>
                  {statusFilter === 'pending'
                    ? 'All caught up!'
                    : 'No suggestions in this filter'}
                </h3>
                <p>
                  {statusFilter === 'pending'
                    ? 'You have reviewed every keyword suggestion. Export your tailored resume or paste another job description.'
                    : 'Switch filter tabs to view other suggestions.'}
                </p>
              </div>
            ) : (
              filteredSuggestions.map((sug) => (
                <SuggestionCard
                  key={sug.id}
                  suggestion={sug}
                  isActive={sug.id === activeSuggestionId}
                  onSelect={() => setActiveSuggestionId(sug.id)}
                  onAccept={handleAccept}
                  onReject={handleReject}
                  onExcludeKeyword={handleExcludeKeyword}
                />
              ))
            )}

            {statusFilter === 'pending' && weakBullets.length > 0 && (
              <div className="quant-section">
                <div className="quant-header">
                  <Gauge size={14} />
                  <span>Impact Boosters ({weakBullets.length} bullets missing metrics)</span>
                </div>
                {weakBullets.slice(0, 3).map((wb) => (
                  <div key={wb.bulletId} className="quant-card">
                    <div className="quant-role">{wb.roleLabel}</div>
                    <div className="quant-orig">{wb.originalText}</div>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() =>
                        handleApplyQuantBullet(wb.experienceId, wb.bulletId, wb.suggestedTemplate)
                      }
                    >
                      Insert Metric Template ([X%])
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Column 3: Live Resume Preview / ATS X-Ray / Cover Letter & Kit */}
        <section className="pane pane-right">
          <div className="pane-tabs no-print">
            <button
              type="button"
              className={`pane-tab ${rightTab === 'preview' ? 'active' : ''}`}
              onClick={() => setRightTab('preview')}
            >
              Resume Preview
            </button>
            <button
              type="button"
              className={`pane-tab ${rightTab === 'xray' ? 'active' : ''}`}
              onClick={() => setRightTab('xray')}
            >
              ATS X-Ray
            </button>
            <button
              type="button"
              className={`pane-tab ${rightTab === 'kit' ? 'active' : ''}`}
              onClick={() => setRightTab('kit')}
            >
              Cover Letter & Kit
            </button>
          </div>

          {rightTab === 'preview' && (
            <div className="preview-toolbar no-print">
              <div className="tpl-switcher">
                {(['modern', 'classic', 'executive'] as TemplateId[]).map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    className={`tpl-btn ${template === tpl ? 'active' : ''}`}
                    onClick={() => setTemplate(tpl)}
                  >
                    {tpl.charAt(0).toUpperCase() + tpl.slice(1)}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={`tpl-btn ${fitOnePage ? 'active' : ''}`}
                onClick={() => setFitOnePage(!fitOnePage)}
                title="Tighten spacing & font size to fit 1 page"
              >
                <Minimize2 size={12} className="inline-icon" /> Fit 1 Page
              </button>

              <div className="color-dots">
                {ACCENT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`color-dot ${accentColor === c.value ? 'active' : ''}`}
                    style={{ backgroundColor: c.value }}
                    onClick={() => setAccentColor(c.value)}
                    title={c.name}
                  />
                ))}
              </div>
            </div>
          )}

          {rightTab === 'preview' ? (
            <div className="preview-scroll print-area">
              <ResumePreview
                resume={resume}
                template={template}
                accentColor={accentColor}
                highlightedIds={highlightedIds}
                fitOnePage={fitOnePage}
                showPageGuide={true}
              />
              <CoverLetterPreview
                resume={resume}
                analysis={analysis}
                template={template}
                accentColor={accentColor}
                onCopy={copyText}
              />
            </div>
          ) : rightTab === 'xray' ? (
            <div className="pane-body">
              <ATSXRayView resume={resume} analysis={analysis} />
            </div>
          ) : (
            <div className="pane-body">
              <ApplicationKitView resume={resume} analysis={analysis} onCopy={copyText} />
            </div>
          )}
        </section>
      </main>

      {/* AI Settings Modal */}
      {showAIModal && (
        <div className="modal-backdrop no-print" onClick={() => setShowAIModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-wrap">
                <Sparkles size={18} />
                <h3>AI Deep Tailor (Optional)</h3>
              </div>
              <button
                type="button"
                className="btn-icon-close"
                onClick={() => setShowAIModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <p className="modal-desc">
              TailorCraft works 100% offline with its built-in NLP engine. For LLM-crafted bullet
              rewrites, choose a <strong>free Llama</strong> provider (Groq, OpenRouter{' '}
              <code>:free</code>, or Local Ollama with no API key) or Gemini/OpenAI. Keys stay in
              your browser’s <code>localStorage</code>.
            </p>

            <div className="modal-form">
              <label className="field-label">Provider</label>
              <select
                className="input-base"
                value={aiSettings.provider}
                onChange={(e) => {
                  const provider = e.target.value as AISettings['provider'];
                  const defaultModels: Record<AISettings['provider'], string> = {
                    groq: 'llama-3.3-70b-versatile',
                    openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
                    ollama: 'llama3.2',
                    gemini: 'gemini-2.5-flash',
                    openai: 'gpt-4o-mini',
                  };
                  setAiSettings({
                    ...aiSettings,
                    provider,
                    model: defaultModels[provider],
                  });
                }}
              >
                <option value="groq">Groq — Free Llama 3.3 (llama-3.3-70b-versatile)</option>
                <option value="openrouter">OpenRouter — Free Llama 3.3 (:free)</option>
                <option value="ollama">Local Ollama — Free Llama (No API Key)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>

              <label className="field-label">Model</label>
              <input
                className="input-base"
                value={aiSettings.model}
                onChange={(e) => setAiSettings({ ...aiSettings, model: e.target.value })}
              />

              {aiSettings.provider !== 'ollama' && (
                <>
                  <label className="field-label">
                    <KeyRound size={12} className="inline-icon" /> API Key
                  </label>
                  <input
                    type="password"
                    className="input-base"
                    placeholder={
                      aiSettings.provider === 'groq'
                        ? 'gsk_... (free at console.groq.com)'
                        : aiSettings.provider === 'openrouter'
                          ? 'sk-or-... (free at openrouter.ai)'
                          : 'Paste your API key...'
                    }
                    value={aiSettings.apiKey}
                    onChange={(e) => setAiSettings({ ...aiSettings, apiKey: e.target.value })}
                  />
                </>
              )}

              {aiError && <div className="modal-error">{aiError}</div>}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => setShowAIModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary-sm"
                  disabled={aiLoading}
                  onClick={handleRunAITailor}
                >
                  {aiLoading ? 'Generating...' : 'Generate AI Suggestions'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved Sessions / Application Tracker Modal */}
      {showSessionsModal && (
        <div className="modal-backdrop no-print" onClick={() => setShowSessionsModal(false)}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Application Tracker & Saved Resumes</h3>
              <button
                type="button"
                className="btn-icon-close"
                onClick={() => setShowSessionsModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="filter-pills" style={{ marginBottom: 12 }}>
              {(['all', 'draft', 'applied', 'interviewing', 'offer'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`filter-pill ${trackerFilter === st ? 'active' : ''}`}
                  onClick={() => setTrackerFilter(st)}
                >
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </button>
              ))}
            </div>
            {savedSessions.length === 0 ? (
              <p className="modal-desc">
                No saved applications yet. Click <strong>Save</strong> in the top bar to snapshot
                your current job + tailored resume.
              </p>
            ) : (
              <div className="sessions-list">
                {savedSessions
                  .filter((s) => trackerFilter === 'all' || (s.status || 'draft') === trackerFilter)
                  .map((s) => (
                    <div key={s.id} className="session-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="session-name">{s.name}</div>
                        {s.jobUrl && (
                          <a
                            href={s.jobUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="session-url"
                          >
                            {s.jobUrl}
                          </a>
                        )}
                        <div className="session-date">
                          Updated {new Date(s.updatedAt).toLocaleString()}
                        </div>
                      </div>
                      <select
                        className="select-sm"
                        value={s.status || 'draft'}
                        onChange={(e) =>
                          handleUpdateSessionStatus(s.id, e.target.value as ApplicationStatus)
                        }
                      >
                        <option value="draft">Draft</option>
                        <option value="applied">Applied</option>
                        <option value="interviewing">Interviewing</option>
                        <option value="offer">Offer</option>
                      </select>
                      <button
                        type="button"
                        className="btn-primary-sm"
                        onClick={() => handleLoadSession(s)}
                      >
                        Load
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Side-by-Side Job Comparison Modal */}
      {showCompareModal && (
        <div className="modal-backdrop no-print" onClick={() => setShowCompareModal(false)}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Side-by-Side Job Match Comparison</h3>
              <button
                type="button"
                className="btn-icon-close"
                onClick={() => setShowCompareModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <p className="modal-desc">
              Scores your current resume against your active job and any saved jobs so you can see
              where you’re the strongest fit.
            </p>
            <div className="compare-grid">
              {[
                { id: 'current', name: `${analysis.jobTitle} (Active)`, jd: jobDescription },
                ...savedSessions.slice(0, 3).map((s) => ({
                  id: s.id,
                  name: s.name,
                  jd: s.jobDescription,
                })),
              ].map((item) => {
                const res = analyzeResumeAgainstJD(resume, item.jd, new Map(), excludedSkills);
                const topMissing = res.keywords
                  .filter((k) => !k.presentInResume)
                  .slice(0, 4)
                  .map((k) => k.term);
                return (
                  <div key={item.id} className="compare-card">
                    <div className="compare-score">{res.atsScore}%</div>
                    <div className="compare-title">{item.name}</div>
                    <div className="compare-meta">
                      {res.matchedCount}/{res.totalKeywords} keywords matched
                    </div>
                    {topMissing.length > 0 && (
                      <div className="compare-missing">
                        Top gaps: {topMissing.join(', ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showSimilarModal && (
        <SimilarJobsModal
          resume={resume}
          defaultQuery={analysis.jobTitle.split('—')[0].split('-')[0].trim() || resume.headline}
          excludedSkills={excludedSkills}
          accentColor={accentColor}
          onClose={() => setShowSimilarModal(false)}
          onNotify={showToast}
          onLoadRole={(job: DiscoveredJob) => {
            setJobUrl(job.url);
            setJobDescription(job.description);
            setStatusMap(new Map());
            setResolvedSuggestions([]);
            setAiSuggestions([]);
            setShowSimilarModal(false);
            showToast(`Loaded "${job.title}" into TailorCraft`);
          }}
          onQueueApplication={(job: DiscoveredJob, markApplied: boolean) => {
            const newSess: SavedSession = {
              id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: `${job.title} — ${job.company}`,
              company: job.company,
              jobUrl: job.url || undefined,
              status: markApplied ? 'applied' : 'draft',
              appliedAt: markApplied ? Date.now() : undefined,
              updatedAt: Date.now(),
              jobDescription: job.description,
              resume: structuredClone(resume),
              template,
              accentColor,
            };
            setSavedSessions((prev) => {
              const next = [newSess, ...prev].slice(0, 25);
              localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
              return next;
            });
          }}
        />
      )}

      {showLinkedInModal && (
        <LinkedInMakeoverModal
          resume={resume}
          jdAnalysis={analysis}
          onClose={() => setShowLinkedInModal(false)}
          onNotify={showToast}
        />
      )}

      {toast && <div className="toast no-print">{toast}</div>}
    </div>
  );
}

export default App;
