import { useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  FileText,
  KeyRound,
  RotateCcw,
  Save,
  Sparkles,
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
  ApplicantDetails,
  Preparation,
  AISettings,
  ApplicationStatus,
  InterviewPrep,
  MasterBullet,
  ResumeData,
  SavedSession,
  TailorSuggestion,
  TemplateId,
} from './types';
import { SAMPLE_PRESETS } from './data/samples';
import { analyzeResumeAgainstJD, detectWeakBullets, splitJobTitle } from './engine/analyzer';
import { generateAISuggestions } from './engine/aiEnhancer';
import {
  findPlaceholders,
  normalizeResume,
  resumeToMarkdown,
  resumeToPlainText,
} from './engine/resumeParser';
import { downloadResumeDocx, saveBlob } from './engine/docxExporter';
import { CategoryBars, MatchScore } from './components/MatchScore';
import { SuggestionCard } from './components/SuggestionCard';
import { ResumePreview } from './components/ResumePreview';
import { CoverLetterPreview } from './components/CoverLetterPreview';
import { ResumeEditor } from './components/ResumeEditor';
import { ATSXRayView } from './components/ATSXRayView';
import { ApplicationKitView } from './components/ApplicationKitView';
import { SimilarJobsModal, type FindState } from './components/SimilarJobsModal';
import { TrackerModal } from './components/TrackerModal';
import { InterviewModal } from './components/InterviewModal';
import { arrivedSearch, clearArrival } from './lib/alerts';
import { canonical, type Draft, type SyncData } from './lib/syncMerge';
import { moveTo } from './engine/tracker';
import { useSync } from './lib/useSync';
import { SyncModal } from './components/SyncModal';
import { emptyPrep, prepKey } from './engine/interviewPrep';
import { CompareModal } from './components/CompareModal';
import { fromAdvert, type Candidate } from './engine/compareJobs';
import { LinkedInMakeoverModal } from './components/LinkedInMakeoverModal';
import { AccountMenu } from './components/AccountMenu';
import { Bookmarklet } from './components/Bookmarklet';
import { Guide, NextStepBar } from './components/Guide';
import { isOwnJob, isOwnResume, stepsDone, type GuideState, type Step } from './engine/guide';
import { LogoMark } from './components/Logo';
import { Modal } from './components/Modal';
import { UpgradeModal } from './components/UpgradeModal';
import type { User } from './lib/account';
import { api } from './lib/api';
import { userStorage } from './lib/storage';
import { countryOf, type DiscoveredJob, type JobListing } from './engine/jobFinder';
import { alreadySaved, saveJobBookmarklet, type IncomingJob } from './engine/saveJob';
import { arrivedJob, clearArrivedJob } from './lib/incoming';
import { SaveJobModal } from './components/SaveJobModal';
import { InviteModal } from './components/InviteModal';
import { CareerModal } from './components/CareerModal';

// Keys used before accounts existed, when the app was called TailorCraft.
const LEGACY = {
  sessions: 'tailorcraft_sessions_v1',
  ai: 'tailorcraft_ai_settings_v1',
  excluded: 'tailorcraft_excluded_v1',
  master: 'tailorcraft_master_bullets_v1',
};
const MAX_SESSIONS = 50;
const MAX_INTERVIEWS = 30;
const saveButton = saveJobBookmarklet(window.location.origin);

const BLANK_RESUME = normalizeResume({
  skills: [{ id: 'sk-1', category: 'Core Skills', items: [] }],
});


/** Applies one suggestion in place and returns the ids to highlight. */
function applySuggestion(resume: ResumeData, sug: TailorSuggestion, text: string): string[] {
  if (sug.type === 'enhance_summary') {
    resume.summary = text;
    return ['summary'];
  }
  if (sug.type === 'add_skill') {
    const skill = text.trim();
    const category = sug.targetSkillCategory || 'Core Skills';
    const group =
      resume.skills.find((g) => g.id === sug.targetSkillGroupId) ??
      resume.skills.find((g) => g.category === category);
    if (!group) {
      resume.skills.push({ id: `sk-${crypto.randomUUID()}`, category, items: [skill] });
    } else if (!group.items.some((i) => i.toLowerCase() === skill.toLowerCase())) {
      group.items.push(skill);
    }
    return [`skill:${skill.toLowerCase()}`];
  }
  const bullet = resume.experience
    .find((e) => e.id === sug.targetExperienceId)
    ?.bullets.find((b) => b.id === sug.targetBulletId);
  if (!bullet) return [];
  bullet.text = text;
  return [bullet.id];
}

const ACCENT_COLORS = [
  { name: 'Royal', value: '#1d3fbb' },
  { name: 'Indigo', value: '#4f46e5' },
  { name: 'Slate', value: '#1e293b' },
  { name: 'Bottle', value: '#17614f' },
  { name: 'Burgundy', value: '#9f1239' },
];

interface HistorySnapshot {
  resume: ResumeData;
  resolvedSuggestions: TailorSuggestion[];
  statusMap: [string, 'pending' | 'accepted' | 'rejected'][];
}

interface AppProps {
  user: User;
  onSignOut: () => Promise<void>;
}

export default function App({ user, onSignOut }: AppProps) {
  const [store] = useState(() => userStorage(user.id));
  const [draft] = useState<Draft>(() => {
    const saved = store.read<Draft | null>('draft', null);
    return saved
      ? { ...saved, resume: normalizeResume(saved.resume) }
      : {
          jobUrl: '',
          jobDescription: SAMPLE_PRESETS[0].jobDescription,
          resume: SAMPLE_PRESETS[0].resume,
          template: 'modern',
          accentColor: ACCENT_COLORS[0].value,
        };
  });

  const [jobUrl, setJobUrl] = useState<string>(draft.jobUrl);
  const [jobDescription, setJobDescription] = useState<string>(draft.jobDescription);
  const [resume, setResume] = useState<ResumeData>(draft.resume);
  const [template, setTemplate] = useState<TemplateId>(draft.template);
  const [accentColor, setAccentColor] = useState<string>(draft.accentColor);

  /** Phones and tablets show one of the three panes at a time. */
  const [pane, setPane] = useState<'job' | 'edits' | 'resume'>('edits');
  const queueRef = useRef<HTMLDivElement | null>(null);
  const [leftTab, setLeftTab] = useState<'jd' | 'resume'>('jd');
  const [rightTab, setRightTab] = useState<'preview' | 'xray' | 'kit'>('preview');
  const [fitOnePage, setFitOnePage] = useState<boolean>(false);
  const [fetchingJob, setFetchingJob] = useState<boolean>(false);
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);
  const [showSimilarModal, setShowSimilarModal] = useState<boolean>(() => user.pro && arrivedSearch() !== null);
  const [showLinkedInModal, setShowLinkedInModal] = useState<boolean>(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showCareer, setShowCareer] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all' | 'accepted' | 'rejected'>(
    'pending'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedId, setActiveSuggestionId] = useState<string | null>(null);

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

  const [aiSettings, setAiSettings] = useState<AISettings>(() =>
    store.read('ai', { provider: 'groq', apiKey: '', model: 'llama-3.3-70b-versatile' }, LEGACY.ai)
  );
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>(() =>
    store.read('sessions', [], LEGACY.sessions)
  );
  const [excludedSkills, setExcludedSkills] = useState<string[]>(() =>
    store.read('excluded', [], LEGACY.excluded)
  );
  const [masterBullets, setMasterBullets] = useState<MasterBullet[]>(() =>
    store.read('master', [], LEGACY.master)
  );

  const [incoming, setIncoming] = useState<IncomingJob | null>(arrivedJob);
  const [find, setFind] = useState<FindState | null>(() => {
    const from = arrivedSearch();
    return from && { query: from.q, country: from.country, jobs: null, alert: from.place };
  });
  useEffect(clearArrivedJob, []);
  useEffect(() => {
    if (!arrivedSearch()) return;
    clearArrival();
    window.history.replaceState(null, '', '/app');
  }, []);
  const [details, setDetails] = useState<ApplicantDetails>(() =>
    store.read('details', { authorized: '', sponsorship: '', notice: '', salary: '' })
  );
  const [preps, setPreps] = useState<Preparation[]>(() => store.read('preps', []));
  const [interviews, setInterviews] = useState<InterviewPrep[]>(() => store.read('interviews', []));
  const [interview, setInterview] = useState<{ job: JobListing; resume: ResumeData } | null>(null);
  const [keptJobs, setKeptJobs] = useState<JobListing[]>(() => store.read('keptJobs', []));

  const toastTimer = useRef<number>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const persist = useCallback(
    (name: string, value: unknown) => {
      if (!store.write(name, value)) {
        showToast('This browser’s storage is full or blocked, so your work is not being saved.');
      }
    },
    [store, showToast]
  );

  /** Suggestions belong to one resume and job, so a new one of either starts a clean queue. */
  const resetQueue = useCallback(() => {
    setStatusMap(new Map());
    setResolvedSuggestions([]);
    setAiSuggestions([]);
    setHistory([]);
  }, []);

  const [showSync, setShowSync] = useState(false);
  const draftNow = useRef<Draft>(draft);
  useLayoutEffect(() => {
    draftNow.current = { jobUrl, jobDescription, resume, template, accentColor };
  }, [jobUrl, jobDescription, resume, template, accentColor]);

  const collectWork = (joining: boolean): SyncData => {
    const now = draftNow.current;
    const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
    const untouched =
      (same(now.resume, BLANK_RESUME) || SAMPLE_PRESETS.some((p) => same(normalizeResume(p.resume), normalizeResume(now.resume)))) &&
      (!now.jobDescription.trim() || SAMPLE_PRESETS.some((p) => p.jobDescription === now.jobDescription));
    const own = store.read<ApplicantDetails | null>('details', null);
    return {
      draft: joining && untouched ? null : now,
      details: own && Object.values(own).some(Boolean) ? own : null,
      sessions: store.read('sessions', []),
      excluded: store.read('excluded', []),
      master: store.read('master', []),
      preps: store.read('preps', []),
      interviews: store.read('interviews', []),
      keptJobs: store.read('keptJobs', []),
    };
  };

  /** Shows one kind of saved work that another device or tab has changed. */
  const showWork = (name: string, value: unknown) => {
    if (name === 'sessions') setSavedSessions(value as SavedSession[]);
    else if (name === 'excluded') setExcludedSkills(value as string[]);
    else if (name === 'master') setMasterBullets(value as MasterBullet[]);
    else if (name === 'preps') setPreps(value as Preparation[]);
    else if (name === 'interviews') setInterviews(value as InterviewPrep[]);
    else if (name === 'keptJobs') setKeptJobs(value as JobListing[]);
    else if (name === 'details') setDetails(value as ApplicantDetails);
  };

  const applyWork = (data: SyncData, before: SyncData, rescued: Draft | null): boolean => {
    const { draft: nextDraft, ...lists } = data;
    if (rescued) {
      const name = splitJobTitle(analyzeResumeAgainstJD(rescued.resume, rescued.jobDescription, new Map(), []).jobTitle).role || 'Tailored Resume';
      const kept: SavedSession = { ...rescued, id: `sess-${crypto.randomUUID()}`, name, status: 'draft', updatedAt: Date.now() };
      lists.sessions = [kept, ...lists.sessions];
    }
    for (const [name, value] of Object.entries(lists)) {
      if (value === null || canonical(value) === canonical(before[name as keyof SyncData])) continue;
      if (!store.write(name, value)) return false;
      showWork(name, value);
    }
    if (nextDraft && canonical(nextDraft) !== canonical(draftNow.current)) {
      if (!store.write('draft', nextDraft)) return false;
      const opened = { ...nextDraft, resume: normalizeResume(nextDraft.resume) };
      draftNow.current = opened;
      setJobUrl(opened.jobUrl);
      setJobDescription(opened.jobDescription);
      setResume(opened.resume);
      setTemplate(opened.template);
      setAccentColor(opened.accentColor);
      resetQueue();
    }
    showToast(rescued ? 'Two different resumes were open, so the other one is in Applications' : 'Updated from your other device');
    return true;
  };

  const sync = useSync({
    userId: user.id,
    pro: user.pro,
    store,
    collect: collectWork,
    apply: applyWork,
    watch: [jobUrl, jobDescription, resume, template, accentColor, savedSessions, excludedSkills, masterBullets, details, preps, interviews, keptJobs],
    onNotify: showToast,
    onFound: () => {
      // Offered once per device. After that it waits in the account menu.
      if (!user.pro || showSimilarModal || store.read('syncOffered', false)) return;
      store.write('syncOffered', true);
      setShowSync(true);
    },
  });

  // Tabs share one browser's storage, so a list changed in one is shown in the others.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      const name = ['sessions', 'excluded', 'master', 'preps', 'interviews', 'keptJobs', 'details'].find((n) => e.key === store.keyFor(n));
      const value = name && store.read<unknown>(name, null);
      if (name && value) showWork(name, value);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [store]);

  // Keep the current work across reloads.
  useEffect(() => {
    const save = () =>
      persist('draft', { jobUrl, jobDescription, resume, template, accentColor } satisfies Draft);
    // Saves on closing only what the timer hasn't, so an old tab can't undo work done in a newer one.
    const timer = window.setTimeout(() => {
      window.removeEventListener('pagehide', save);
      save();
    }, 400);
    window.addEventListener('pagehide', save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', save);
    };
  }, [persist, jobUrl, jobDescription, resume, template, accentColor]);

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
    const excluded = new Set(excludedSkills.map((s) => s.toLowerCase()));
    const pendingAI = aiSuggestions.filter(
      (s) => !statusMap.has(s.id) && !excluded.has(s.keyword.toLowerCase())
    );
    return [...pendingAI, ...pendingEngine, ...resolvedSuggestions];
  }, [analysis.suggestions, aiSuggestions, resolvedSuggestions, statusMap, excludedSkills]);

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

  // Fall back to the first card once the selected one has left the list.
  const activeSuggestionId = filteredSuggestions.some((s) => s.id === selectedId)
    ? selectedId
    : (filteredSuggestions[0]?.id ?? null);

  // One edit is open at a time, with the ones after it lined up below.
  const activeIndex = filteredSuggestions.findIndex((s) => s.id === activeSuggestionId);
  const queue =
    statusFilter === 'pending' && activeIndex > 0
      ? [...filteredSuggestions.slice(activeIndex), ...filteredSuggestions.slice(0, activeIndex)]
      : filteredSuggestions;

  useEffect(() => {
    if (statusFilter === 'pending') queueRef.current?.scrollTo({ top: 0 });
  }, [activeSuggestionId, statusFilter]);

  /** Moves on to the edit after this one, so deciding never jumps back up the list. */
  const openNext = useCallback(
    (id: string) => {
      if (statusFilter !== 'pending') return;
      const at = filteredSuggestions.findIndex((s) => s.id === id);
      setActiveSuggestionId(filteredSuggestions[at + 1]?.id ?? null);
    },
    [filteredSuggestions, statusFilter]
  );

  const openKeyword = (term: string) => {
    const match = allSuggestions.find(
      (s) => s.status === 'pending' && s.keyword.toLowerCase() === term.toLowerCase()
    );
    if (!match) {
      showToast(`No edit suggested for "${term}". If you have it, add it under Your Resume.`);
      return;
    }
    setStatusFilter('pending');
    setCategoryFilter('all');
    setActiveSuggestionId(match.id);
    setPane('edits');
  };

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

  /** Opens by itself once, and only for someone who hasn't started anything here. */
  const [guide, setGuide] = useState<GuideState | null>(() => store.read('guide', null));
  const [guideAt, setGuideAt] = useState<1 | 2 | null>(() =>
    guide === null && !showSimilarModal && savedSessions.length === 0 && !isOwnResume(draft.resume) && !isOwnJob(draft.jobDescription) ? 1 : null
  );
  const done = stepsDone(guide?.done ?? [], {
    resume,
    jobDescription,
    reviewed: resolvedSuggestions.length,
    pending: pendingCount,
    saved: savedSessions.length,
  });
  if (guide && done.length > guide.done.length) setGuide({ ...guide, done });
  useEffect(() => {
    if (guide) store.write('guide', guide);
  }, [guide, store]);
  const closeGuide = () => {
    setGuideAt(null);
    setGuide((g) => g ?? { done: [], hidden: false });
  };
  const openDownload = () => {
    setRightTab('preview');
    setPane('resume');
    setShowExportMenu(true);
  };
  const doStep = (step: Step) => {
    if (step === 'resume') setGuideAt(1);
    else if (step === 'job') setGuideAt(2);
    else if (step === 'download') openDownload();
    else if (step === 'save') handleSaveSession();
  };

  const handleUndo = useCallback(() => {
    const last = history.at(-1);
    if (!last) return;
    setHistory(history.slice(0, -1));
    setResume(last.resume);
    setResolvedSuggestions(last.resolvedSuggestions);
    setStatusMap(new Map(last.statusMap));
    showToast('Undid last action');
  }, [history, showToast]);

  const handleAccept = useCallback(
    (id: string, customText?: string) => {
      const sug = allSuggestions.find((s) => s.id === id);
      if (!sug || sug.status !== 'pending') return;

      const finalAfterText = customText ?? sug.afterText;
      const nextResume = structuredClone(resume);
      const flash = applySuggestion(nextResume, sug, finalAfterText);
      if (flash.length === 0) {
        showToast('That line is no longer in your resume.');
        return;
      }
      pushHistory();
      openNext(id);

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
    [allSuggestions, resume, pushHistory, openNext, flashHighlight, showToast]
  );

  const handleReject = useCallback(
    (id: string) => {
      const sug = allSuggestions.find((s) => s.id === id);
      if (!sug || sug.status !== 'pending') return;

      pushHistory();
      openNext(id);
      setStatusMap((prev) => {
        const next = new Map(prev);
        next.set(id, 'rejected');
        return next;
      });
      setResolvedSuggestions((prev) => [{ ...sug, status: 'rejected' }, ...prev]);
    },
    [allSuggestions, pushHistory, openNext]
  );

  const handleAcceptAllRequired = () => {
    const targets = allSuggestions.filter(
      (s) => s.status === 'pending' && s.importance === 'required'
    );
    if (targets.length === 0) return;
    if (
      !window.confirm(
        `Apply ${targets.length} suggestions at once? Each one says you have that skill or experience, so only continue if they are all true. You can undo this.`
      )
    ) {
      return;
    }

    pushHistory();
    const workingResume = structuredClone(resume);
    const flashes: string[] = [];
    const newResolved: TailorSuggestion[] = [];
    const nextMap = new Map(statusMap);

    for (const sug of targets) {
      flashes.push(...applySuggestion(workingResume, sug, sug.afterText));
      nextMap.set(sug.id, 'accepted');
      newResolved.push({ ...sug, status: 'accepted' });
    }

    setResume(workingResume);
    setStatusMap(nextMap);
    setResolvedSuggestions((prev) => [...newResolved, ...prev]);
    flashHighlight(flashes);
    showToast(`Applied ${targets.length} suggestions`);
  };

  // Keyboard shortcuts when not typing in an input/textarea
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (document.querySelector('dialog[open]')) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      // Leave browser shortcuts such as Ctrl+R and Ctrl+A alone.
      if (e.ctrlKey || e.metaKey || e.altKey) return;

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

  const replaceResume = useCallback(
    (next: ResumeData) => {
      setResume(next);
      resetQueue();
    },
    [resetQueue]
  );

  const loadPreset = (presetId: string) => {
    const isSample = SAMPLE_PRESETS.some(
      (p) => p.resume.name === resume.name && p.resume.email === resume.email
    );
    const isBlank = !resume.name && resume.experience.length === 0;
    if (
      !isSample &&
      !isBlank &&
      !window.confirm('This replaces the resume you are working on. Save it first if you need it. Continue?')
    ) {
      return;
    }
    const found = SAMPLE_PRESETS.find((p) => p.id === presetId);
    replaceResume(structuredClone(found?.resume ?? BLANK_RESUME));
    setJobUrl('');
    setJobDescription(found?.jobDescription ?? '');
    if (!found) {
      setLeftTab('resume');
      setPane('job');
    }
    showToast(found ? `Loaded the ${found.label} sample` : 'Started a blank resume');
  };

  /** Keeps what was typed, so the key is still there next time. */
  const closeAI = () => {
    persist('ai', aiSettings);
    setShowAIModal(false);
  };

  const handleRunAITailor = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      persist('ai', aiSettings);
      const missing = analysis.keywords.filter((k) => !k.presentInResume);
      const generated = await generateAISuggestions(resume, jobDescription, missing, aiSettings);
      setAiSuggestions(generated);
      setShowAIModal(false);
      setStatusFilter('pending');
      showToast(
        generated.length
          ? `Added ${generated.length} AI suggestions`
          : 'No AI suggestions this time. Your resume already covers the main keywords.'
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI suggestions');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveSession = () => {
    const newSession: SavedSession = {
      id: `sess-${crypto.randomUUID()}`,
      name: analysis.jobTitle || 'Tailored Resume',
      jobUrl: jobUrl.trim() || undefined,
      status: 'draft',
      updatedAt: Date.now(),
      jobDescription,
      resume,
      template,
      accentColor,
    };
    // A job that was saved for later gets this resume, rather than a second card.
    const waiting = savedSessions.find((s) => s.untailored && s.jobDescription === jobDescription);
    if (!waiting && savedSessions.length >= MAX_SESSIONS) {
      showToast(`You have ${MAX_SESSIONS} saved applications. Delete one to save another.`);
      return;
    }
    if (waiting) Object.assign(newSession, { ...waiting, resume, template, accentColor, untailored: undefined, updatedAt: Date.now() });
    const next = [newSession, ...savedSessions.filter((s) => s !== waiting)];
    setSavedSessions(next);
    persist('sessions', next);
    showToast(`Saved "${newSession.name}"`);
  };

  const addIncoming = (job: IncomingJob): boolean => {
    if (savedSessions.length >= MAX_SESSIONS) {
      showToast(`You have ${MAX_SESSIONS} saved applications. Delete one to save another.`);
      return false;
    }
    const entry: SavedSession = {
      id: `sess-${crypto.randomUUID()}`,
      name: [job.title, job.company].filter(Boolean).join(' — '),
      company: job.company || undefined,
      jobUrl: job.url || undefined,
      status: 'draft',
      updatedAt: Date.now(),
      jobDescription: job.description,
      untailored: true,
      resume,
      template,
      accentColor,
    };
    const next = [entry, ...savedSessions];
    setSavedSessions(next);
    persist('sessions', next);
    return true;
  };

  const handleUpdateSessionStatus = (id: string, status: ApplicationStatus) => {
    const next = savedSessions.map((s) => (s.id === id ? moveTo(s, status, Date.now()) : s));
    setSavedSessions(next);
    persist('sessions', next);
  };

  const handleDeleteSession = (sess: SavedSession) => {
    if (!window.confirm(`Delete "${sess.name}"? This can't be undone.`)) return;
    const next = savedSessions.filter((s) => s.id !== sess.id);
    setSavedSessions(next);
    persist('sessions', next);
  };

  const loadJobLink = async (url: string) => {
    const data = await api<{ description: string; originalUrl?: string }>(`/api/fetch-job?url=${encodeURIComponent(url)}`);
    setJobUrl(data.originalUrl ?? url);
    setJobDescription(data.description);
    resetQueue();
    return Boolean(data.originalUrl);
  };

  /** The last link that failed, so the help shows only for that one. */
  const [blockedUrl, setBlockedUrl] = useState('');
  const handleFetchJobUrl = async () => {
    if (!/^https?:\/\/\S+/i.test(jobUrl.trim())) {
      showToast('Enter a valid http(s) job URL first');
      return;
    }
    setFetchingJob(true);
    setBlockedUrl('');
    try {
      const foundOriginal = await loadJobLink(jobUrl.trim());
      showToast(
        foundOriginal
          ? 'Loaded the job and found the original posting'
          : 'Loaded the job description'
      );
    } catch (err) {
      setBlockedUrl(jobUrl.trim());
      showToast(err instanceof Error ? err.message : 'Could not fetch URL');
    } finally {
      setFetchingJob(false);
    }
  };

  const handleExcludeKeyword = useCallback(
    (keyword: string) => {
      const next = Array.from(new Set([...excludedSkills, keyword]));
      setExcludedSkills(next);
      persist('excluded', next);
      showToast(`Won't suggest "${keyword}" again`);
    },
    [excludedSkills, persist, showToast]
  );

  const handleRemoveExcluded = (skill: string) => {
    const next = excludedSkills.filter((s) => s !== skill);
    setExcludedSkills(next);
    persist('excluded', next);
  };

  const handleAddMasterBullet = (roleTag: string, text: string) => {
    const next = [{ id: `mb-${Date.now()}`, roleTag, text }, ...masterBullets];
    setMasterBullets(next);
    persist('master', next);
    showToast('Saved bullet to Master Bank');
  };

  const handleRemoveMasterBullet = (id: string) => {
    const next = masterBullets.filter((b) => b.id !== id);
    setMasterBullets(next);
    persist('master', next);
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

  /** A saved application as a job, with its pay and location when Find & Apply found it. */
  const jobOf = useCallback(
    (s: SavedSession): JobListing => {
      const [title, employer = ''] = s.name.split(' — ');
      const { role, company } = employer ? { role: title, company: employer } : splitJobTitle(title);
      return keptJobs.find((j) => s.jobUrl && j.url === s.jobUrl) ?? fromAdvert(s.id, role || title, s.company || company, s.jobUrl || '', s.jobDescription);
    },
    [keptJobs]
  );
  const activeJob = useCallback((): JobListing => {
    const { role, company } = splitJobTitle(analysis.jobTitle);
    const known = [...(find?.jobs ?? []), ...keptJobs].find((j) => jobUrl && j.url === jobUrl);
    return known ? { ...known, description: jobDescription } : fromAdvert('active', role, company, jobUrl, jobDescription);
  }, [analysis.jobTitle, find, keptJobs, jobUrl, jobDescription]);

  const prepare = (job: JobListing, withResume: ResumeData) => {
    if (!user.pro) return setShowUpgrade(true);
    setShowSessionsModal(false);
    setShowSimilarModal(false);
    setInterview({ job, resume: withResume });
  };

  /** Every job the app knows about, for the comparison. */
  const comparable = useMemo<Candidate[]>(() => {
    if (!showCompareModal) return [];
    return [
      { key: 'active', from: 'active', job: activeJob() },
      ...savedSessions.map((s): Candidate => ({ key: s.id, from: 'saved', job: jobOf(s) })),
      ...keptJobs.map((job): Candidate => ({ key: `kept-${job.id}`, from: 'saved', job })),
      ...(find?.jobs ?? []).map((job): Candidate => ({ key: `found-${job.id}`, from: 'found', job })),
    ];
  }, [showCompareModal, activeJob, jobOf, find, keptJobs, savedSessions]);

  const handleLoadSession = (sess: SavedSession) => {
    setJobUrl(sess.jobUrl || '');
    setJobDescription(sess.jobDescription);
    if (!sess.untailored) {
      setResume(normalizeResume(sess.resume));
      setTemplate(sess.template);
      setAccentColor(sess.accentColor);
    }
    resetQueue();
    setShowSessionsModal(false);
    showToast(`Loaded "${sess.name}"`);
  };

  const copyText = async (content: string, label: string) => {
    try {
      await navigator.clipboard.writeText(content);
      showToast(`Copied ${label}`);
    } catch {
      showToast('Your browser blocked clipboard access.');
    }
  };

  /** Runs an export unless unfilled metric placeholders would go out with it. */
  const exportAs = async (run: () => void | Promise<void>) => {
    setShowExportMenu(false);
    const gaps = findPlaceholders(resume);
    if (
      gaps.length > 0 &&
      !window.confirm(`Your resume still contains ${gaps.join(' and ')}. Export it anyway?`)
    ) {
      return;
    }
    try {
      await run();
      setGuide((g) => (g && !g.done.includes('download') ? { ...g, done: [...g.done, 'download'] } : g));
    } catch {
      showToast('The export failed. Please try again.');
    }
  };

  return (
    <div className="app-shell">
      {/* Top Navigation Bar */}
      <header className="topbar no-print">
        <div className="topbar-left">
          <a className="brand" href="/" aria-label="TailorCraftedCV home">
            <LogoMark size={30} />
            <span className="logo-word">TailorCraftedCV</span>
          </a>

          <div className="preset-bar">
            <select
              className="select-topbar"
              value=""
              onChange={(e) => loadPreset(e.target.value)}
              aria-label="Start from a sample or a blank resume"
            >
              <option value="" disabled>
                Start from…
              </option>
              <option value="blank">Blank resume</option>
              {SAMPLE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  Sample: {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="topbar-right">
          <div className="topbar-tools">
            <button
              type="button"
              className="btn-topbar"
              onClick={() => {
                setLeftTab('resume');
                setPane('job');
              }}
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
              <span>Applications ({savedSessions.length})</span>
            </button>

            <button
              type="button"
              className="btn-topbar"
              onClick={() => setShowCompareModal(true)}
              title="Compare your active job with better matches"
            >
              <Columns2 size={14} />
              <span>Compare</span>
            </button>

            <button
              type="button"
              className="btn-topbar btn-pro"
              onClick={() => (user.pro ? setShowSimilarModal(true) : setShowUpgrade(true))}
              title="Find similar roles and prepare applications"
            >
              <Briefcase size={14} />
              <span>Find & Apply</span>
              {!user.pro && <span className="pro-badge-sm">PRO</span>}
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
          </div>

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
                  onClick={() => exportAs(() => {
                    // Only the preview tab is laid out for paper.
                    flushSync(() => setRightTab('preview'));
                    window.print();
                  })}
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
                  onClick={() => exportAs(async () => {
                    await downloadResumeDocx(resume, accentColor);
                    showToast('Downloaded Word resume');
                  })}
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
                  onClick={() => exportAs(() => copyText(resumeToMarkdown(resume), 'Markdown'))}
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
                  onClick={() => exportAs(() => copyText(resumeToPlainText(resume), 'Plain Text'))}
                >
                  <FileText size={14} />
                  <div>
                    <strong>Copy Plain Text (.txt)</strong>
                    <span>For web forms & ATS paste</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    setShowExportMenu(false);
                    saveBlob(
                      new Blob([JSON.stringify(resume, null, 2)], { type: 'application/json' }),
                      'tailorcraftedcv-resume.json'
                    );
                  }}
                >
                  <Save size={14} />
                  <div>
                    <strong>Download backup (.json)</strong>
                    <span>Upload it here again on any device</span>
                  </div>
                </button>
              </div>
            )}
          </div>

          <AccountMenu
            user={user}
            sync={sync}
            onSync={() => (user.pro || sync.state === 'on' || sync.exists ? setShowSync(true) : setShowUpgrade(true))}
            onUpgrade={() => setShowUpgrade(true)}
            onGuide={() => {
              setGuide((g) => ({ done: g?.done ?? [], hidden: false }));
              setGuideAt(1);
            }}
            onInvite={() => setShowInvite(true)}
            onSignOut={onSignOut}
            onNotify={showToast}
          />
        </div>
      </header>

      {/* Main 3-Column Workspace */}
      <nav className="pane-switch no-print" aria-label="Sections">
        {(
          [
            ['job', 'Job', null],
            ['edits', 'Edits', pendingCount],
            ['resume', 'Resume', null],
          ] as const
        ).map(([id, label, count]) => (
          <button key={id} type="button" aria-pressed={pane === id} onClick={() => setPane(id)}>
            {label}
            {count ? <span>{count}</span> : null}
          </button>
        ))}
      </nav>

      <main className={`workspace show-${pane}`}>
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
                  {blockedUrl !== '' && blockedUrl === jobUrl.trim() && (
                    <div className="grab-hint-row" role="status">
                      <p>That link wouldn’t load. Open the job, copy its text and paste it below.</p>
                      <p className="grab-desktop">
                        Or drag{' '}
                        <Bookmarklet
                          href={saveButton}
                          className="grab-bookmarklet-link"
                          onCopied={() => showToast('Bookmark code copied. Paste it as the address of a new bookmark.')}
                        >
                          Save to TailorCraftedCV
                        </Bookmarklet>{' '}
                        to your bookmarks bar and click it on the job’s page. It works on most sites.
                      </p>
                    </div>
                  )}
                </div>

                <div className="jd-header-row">
                  <label className="field-label">Paste Job Description</label>
                  <button
                    type="button"
                    className="btn-ghost-xs"
                    onClick={() => {
                      setJobDescription('');
                      setJobUrl('');
                      resetQueue();
                    }}
                  >
                    Clear
                  </button>
                </div>
                <textarea
                  className="jd-textarea"
                  aria-label="Job description"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste any job description here (title, responsibilities, required & preferred skills)..."
                />

                <CategoryBars analysis={analysis} />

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
                      <button
                        key={kw.id}
                        type="button"
                        disabled={kw.presentInResume}
                        onClick={() => openKeyword(kw.term)}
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
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
              <button type="button" className="career-open" onClick={() => (user.pro ? setShowCareer(true) : setShowUpgrade(true))}>
                <strong>Changing career? {!user.pro && <span className="pro-badge-sm">PRO</span>}</strong>
                <span>See which of your skills carry over, and reshape your resume around them.</span>
              </button>
              <ResumeEditor
                resume={resume}
                onChange={setResume}
                onReplace={replaceResume}
                onNotify={showToast}
                excludedSkills={excludedSkills}
                onRemoveExcluded={handleRemoveExcluded}
                masterBullets={masterBullets}
                onAddMasterBullet={handleAddMasterBullet}
                onRemoveMasterBullet={handleRemoveMasterBullet}
                jobDescription={jobDescription}
              />
              </>
            )}
          </div>
        </section>

        {/* Column 2: Accept / Reject Tailor Queue */}
        <section className="pane pane-center no-print">
          {guide && !guide.hidden && (
            <NextStepBar
              done={done}
              reviewed={resolvedSuggestions.length}
              pending={pendingCount}
              onDo={doStep}
              onLetter={() => {
                setGuide({ ...guide, hidden: true });
                setRightTab('kit');
                setPane('resume');
              }}
              onHide={() => {
                setGuide({ ...guide, hidden: true });
                showToast('Hidden. You can open the guide again from the account menu.');
              }}
            />
          )}
          <MatchScore
            analysis={analysis}
            reviewed={resolvedSuggestions.length}
            pending={pendingCount}
          />

          <div className="pane-header-bar">
            <div>
              <h2 className="pane-title">Your edits</h2>
              <p className="pane-subtitle">
                {pendingCount} left for <strong>{analysis.jobTitle}</strong>
              </p>
            </div>
            {allSuggestions.some((s) => s.status === 'pending' && s.importance === 'required') && (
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

          <div className="pane-body suggestions-list" ref={queueRef}>
            {filteredSuggestions.length === 0 ? (
              <div className="empty-state">
                <CheckCheck size={34} className="empty-icon" />
                <h3>
                  {statusFilter === 'pending'
                    ? jobDescription.trim()
                      ? 'All caught up'
                      : 'Paste a job description to start'
                    : 'No suggestions in this filter'}
                </h3>
                <p>
                  {statusFilter === 'pending'
                    ? jobDescription.trim()
                      ? 'There are no suggestions left to review. Export your resume, or paste another job description.'
                      : 'Suggestions appear here once there is a job to compare your resume with.'
                    : 'Switch filter tabs to view other suggestions.'}
                </p>
                {statusFilter === 'pending' && jobDescription.trim() && (
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={openDownload}
                  >
                    <Download size={16} /> Export resume
                  </button>
                )}
              </div>
            ) : (
              queue.map((sug) => (
                <SuggestionCard
                  key={sug.id}
                  suggestion={sug}
                  isActive={sug.id === activeSuggestionId}
                  collapsed={statusFilter === 'pending' && sug.id !== activeSuggestionId}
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
                    aria-label={`${c.name} accent`}
                    aria-pressed={accentColor === c.value}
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
                key={analysis.jobTitle}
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
              <ApplicationKitView key={analysis.jobTitle} resume={resume} analysis={analysis} onCopy={copyText} onPrepare={() => prepare(activeJob(), resume)} />
            </div>
          )}
        </section>
      </main>

      {/* AI Settings Modal */}
      {showAIModal && (
        <Modal label="AI rewrite settings" onClose={closeAI}>
            <div className="modal-header">
              <div className="modal-title-wrap">
                <Sparkles size={18} />
                <h3>AI rewrites (optional)</h3>
              </div>
              <button
                type="button"
                className="btn-icon-close"
                aria-label="Close"
                onClick={closeAI}
              >
                <X size={16} />
              </button>
            </div>
            <p className="modal-desc">
              The built-in suggestions don’t use AI. For fuller rewrites, connect your own provider:
              Groq and OpenRouter have free Llama models, and Ollama runs on your computer without a
              key. Your resume and the job description are sent to the provider you pick. Your key is
              stored only in this browser.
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
                  onClick={closeAI}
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
        </Modal>
      )}

      {/* Saved Sessions / Application Tracker Modal */}
      {showSessionsModal && (
        <TrackerModal
          sessions={savedSessions}
          excludedSkills={excludedSkills}
          current={
            jobDescription.trim() && !savedSessions.some((s) => s.jobDescription === jobDescription || (jobUrl && s.jobUrl === jobUrl.trim()))
              ? { title: splitJobTitle(analysis.jobTitle).role || 'This job', score: analysis.atsScore }
              : null
          }
          onClose={() => setShowSessionsModal(false)}
          onSaveCurrent={handleSaveSession}
          onFindJobs={() => {
            setShowSessionsModal(false);
            if (user.pro) setShowSimilarModal(true);
            else setShowUpgrade(true);
          }}
          onOpen={handleLoadSession}
          onPrepare={(s) => prepare(jobOf(s), s.untailored ? resume : normalizeResume(s.resume))}
          onMove={handleUpdateSessionStatus}
          resume={resume}
          pro={user.pro}
          onUpgrade={() => setShowUpgrade(true)}
          needsVisa={preps.some((p) => p.sponsorship === 'Yes') || keptJobs.some((j) => j.visa)}
          saveButton={saveButton}
          rates={details.rates ?? {}}
          onRates={(rates) => {
            const next = { ...details, rates };
            setDetails(next);
            persist('details', next);
          }}
          goal={details.weeklyGoal ?? 5}
          onGoal={(weeklyGoal) => {
            const next = { ...details, weeklyGoal };
            setDetails(next);
            persist('details', next);
          }}
          onEdit={(id, change) => {
            const next = savedSessions.map((s) => (s.id === id ? { ...s, ...change, editedAt: Date.now() } : s));
            setSavedSessions(next);
            persist('sessions', next);
          }}
          onDelete={handleDeleteSession}
          onNotify={showToast}
        />
      )}

      {showCompareModal && (
        <CompareModal
          resume={resume}
          excludedSkills={excludedSkills}
          candidates={comparable}
          onClose={() => setShowCompareModal(false)}
          onFindJobs={() => {
            setShowCompareModal(false);
            if (user.pro) setShowSimilarModal(true);
            else setShowUpgrade(true);
          }}
          onOpen={({ key, job }) => {
            const saved = savedSessions.find((s) => s.id === key);
            if (saved) handleLoadSession(saved);
            else {
              setJobUrl(job.url);
              setJobDescription(job.description);
              resetQueue();
              showToast(`Loaded "${job.title}" into TailorCraftedCV`);
            }
            setShowCompareModal(false);
          }}
        />
      )}

      {interview && user.pro && (
        <InterviewModal
          key={prepKey(interview.job)}
          job={interview.job}
          resume={interview.resume}
          excludedSkills={excludedSkills}
          details={details}
          aiSettings={aiSettings}
          prep={interviews.find((p) => p.key === prepKey(interview.job)) ?? emptyPrep(prepKey(interview.job))}
          onPrep={(update) =>
            setInterviews((prev) => {
              const key = prepKey(interview.job);
              const changed = { ...update(prev.find((p) => p.key === key) ?? emptyPrep(key)), updatedAt: Date.now() };
              const next = [changed, ...prev.filter((p) => p.key !== key)].slice(0, MAX_INTERVIEWS);
              persist('interviews', next);
              return next;
            })
          }
          onConnectAI={() => setShowAIModal(true)}
          onClose={() => setInterview(null)}
          onNotify={showToast}
        />
      )}

      {incoming && !showSync && (
        <SaveJobModal
          job={incoming}
          resume={resume}
          excludedSkills={excludedSkills}
          existing={alreadySaved(incoming, savedSessions)}
          onSave={addIncoming}
          onTailor={(job) => {
            if (!addIncoming(job)) return;
            setIncoming(null);
            setJobUrl(job.url);
            setJobDescription(job.description);
            resetQueue();
            setPane('edits');
            setGuideAt(isOwnResume(resume) ? null : 1);
          }}
          onOpen={(s) => {
            setIncoming(null);
            handleLoadSession(s);
          }}
          onBoard={() => {
            setIncoming(null);
            setShowSessionsModal(true);
          }}
          onClose={() => setIncoming(null)}
        />
      )}

      {guideAt && !showSync && !incoming && (
        <Guide
          start={guideAt}
          resume={resume}
          jobDescription={jobDescription}
          analysis={analysis}
          pending={pendingCount}
          pro={user.pro}
          onResume={replaceResume}
          onBlank={() => {
            closeGuide();
            loadPreset('blank');
          }}
          onJobLink={async (url) => void (await loadJobLink(url))}
          onJobText={(text) => {
            setJobUrl('');
            setJobDescription(text);
            resetQueue();
          }}
          onNoJob={() => {
            closeGuide();
            if (!isOwnJob(jobDescription)) setJobDescription('');
            setLeftTab('resume');
            setPane('job');
          }}
          onFindJobs={() => {
            closeGuide();
            setShowSimilarModal(true);
          }}
          onReview={() => {
            closeGuide();
            if (pendingCount > 0) {
              setStatusFilter('pending');
              setCategoryFilter('all');
              setPane('edits');
            } else {
              setRightTab('preview');
              setPane('resume');
            }
          }}
          onClose={closeGuide}
        />
      )}

      {showSync && <SyncModal sync={sync} pro={user.pro} onClose={() => {
        setShowSync(false);
        // Work that just came from another device means there's nothing to get started with.
        if (guide === null && isOwnResume(resume)) setGuideAt(null);
      }} onNotify={showToast} />}

      {showUpgrade && <UpgradeModal onClose={() => setShowUpgrade(false)} />}

      {showSimilarModal && user.pro && (
        <SimilarJobsModal
          resume={resume}
          excludedSkills={excludedSkills}
          accentColor={accentColor}
          aiSettings={aiSettings}
          sessions={savedSessions}
          find={
            find ?? {
              query: splitJobTitle(analysis.jobTitle).role.split(',')[0] || resume.headline,
              country: countryOf(resume.location),
              jobs: null,
            }
          }
          details={details}
          preps={preps}
          kept={keptJobs}
          onKeep={(update) =>
            setKeptJobs((prev) => {
              const next = update(prev);
              persist('keptJobs', next);
              return next;
            })
          }
          onFind={setFind}
          onDetails={(answers) => {
            const next = { ...details, ...answers };
            setDetails(next);
            persist('details', next);
          }}
          onPreps={(update) =>
            setPreps((prev) => {
              const next = update(prev);
              persist('preps', next);
              return next;
            })
          }
          onClose={() => setShowSimilarModal(false)}
          onPrepare={(job) => prepare(job, resume)}
          onNotify={showToast}
          onLoadRole={(job: DiscoveredJob) => {
            setJobUrl(job.url);
            setJobDescription(job.description);
            resetQueue();
            setShowSimilarModal(false);
            showToast(`Loaded "${job.title}" into TailorCraftedCV`);
          }}
          onTrack={(job: DiscoveredJob, markApplied: boolean, tailored: ResumeData) => {
            // Opening, re-opening and marking a role applied all update the same entry.
            const existing = savedSessions.find((x) => x.jobUrl === job.url);
            if (!existing && savedSessions.length >= MAX_SESSIONS) {
              showToast('Your tracker is full. Delete an application to add another.');
              return;
            }
            setSavedSessions((prev) => {
              const old = prev.find((x) => x.jobUrl === job.url);
              let entry: SavedSession = {
                ...(old ?? {
                  id: `sess-${crypto.randomUUID()}`,
                  name: `${job.title} — ${job.company}`,
                  company: job.company,
                  jobUrl: job.url,
                  status: 'draft',
                  jobDescription: job.description,
                  resume: tailored,
                  template,
                  accentColor,
                }),
                resume: tailored,
                untailored: undefined,
                updatedAt: Date.now(),
              };
              if (markApplied) entry = moveTo(entry, 'applied', Date.now());
              const next = [entry, ...prev.filter((x) => x.id !== entry.id)];
              persist('sessions', next);
              return next;
            });
          }}
        />
      )}

      {showInvite && <InviteModal onClose={() => setShowInvite(false)} onNotify={showToast} />}

      {showCareer && user.pro && (
        <CareerModal
          resume={resume}
          jobDescription={jobDescription}
          jobTitle={analysis.jobTitle}
          aiSettings={aiSettings}
          onApply={(next) => {
            pushHistory();
            setResume(next);
            setShowCareer(false);
            setRightTab('preview');
            setPane('resume');
            flashHighlight(['summary', ...(next.skills[0]?.items.map((i) => `skill:${i.toLowerCase()}`) ?? [])]);
            showToast('Your resume is updated. Undo brings the old one back.');
          }}
          onConnectAI={() => setShowAIModal(true)}
          onClose={() => setShowCareer(false)}
          onNotify={showToast}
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

      <div className="toast-region no-print" role="status">
        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}

