import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { askAiTutor } from './lib/aiTutor'
import { getBundle, listBundles, refreshStaleBundles, type StoredBundle } from './lib/bundles'
import { enqueue, flushOutbox, listOutbox, subscribe as subscribeOutbox, uuid } from './lib/outbox'
import { Markdown } from './lib/markdown'
import { useOnline } from './lib/useOnline'
import { OfflineCenter } from './components/OfflineCenter'
import { ReviewSession } from './components/ReviewSession'
import { CurriculumMap } from './components/CurriculumMap'
import { PwaPrompts } from './components/PwaPrompts'
import { ScreenSkeleton, Skeleton } from './components/Skeleton'
import { friendlyError, isNetworkFailure, num } from './lib/i18n'
import { usePrefs } from './lib/prefs'
import { daysUntil } from './features/dibashala/sscPlan'
import type { LegalId } from './features/legal/content'
import type { CqFocus } from './features/cq/CQPractice'
// dibashala (free English) and earned Premium are lazy chunks: zero cost until opened.
const DibashalaHub = lazy(() => import('./features/dibashala/DibashalaHub'))
const PremiumHub = lazy(() => import('./features/dibashala/PremiumHub'))
// Admission prep and free research are lazy chunks too.
const AdmissionHub = lazy(() => import('./features/admission/AdmissionHub'))
const ResearchHub = lazy(() => import('./features/research/ResearchHub'))
// Profile, legal pages, creative questions and the teacher queue: lazy, precached for offline.
const ProfileScreen = lazy(() => import('./features/profile/ProfileScreen'))
const CQPractice = lazy(() => import('./features/cq/CQPractice'))
const LegalCenter = lazy(() => import('./features/legal/LegalCenter').then(m => ({ default: m.LegalCenter })))
const ReviewQueue = lazy(() => import('./features/admission/ReviewQueue').then(m => ({ default: m.ReviewQueue })))
import {
  ArrowDownToLine, ArrowRight, BookOpen, Bookmark, Bot, Brain, CalendarClock, ClipboardCheck, Coins, Mic,
  CheckCircle2, Compass, Flame, FlaskConical, GraduationCap, Home, Languages, Map as MapIcon, Menu,
  PenLine, Play, Search, Sparkles, Target, TrendingUp, Trophy, UserRound, WifiOff, X, Zap
} from 'lucide-react'

/** Screens reachable by hash route (#/id or #/legal/privacy). */
const SCREENS = ['home', 'learn', 'library', 'progress', 'offline', 'review', 'dibashala', 'premium', 'curriculum',
  'admission', 'research', 'cq', 'practice', 'profile', 'legal', 'teacher'] as const
type Screen = typeof SCREENS[number]
function parseHash(hash: string): { screen: Screen; sub: string | null } {
  const [id, sub] = hash.replace(/^#\/?/, '').split('/')
  return (SCREENS as readonly string[]).includes(id) ? { screen: id as Screen, sub: sub || null } : { screen: 'home', sub: null }
}
/** SSC 2027 theory exams start 14 March 2027 (Dhaka Education Board routine). */
const SSC_2027_START = '2027-03-14'

type Course = {
  id: number
  title: string
  subject: string
  grade: string
  lessons: number
  progress: number
  color: string
  icon: string
  duration: string
  slug: string
  dbId?: string
}

const COURSES: Course[] = [
  { id: 1, slug: 'algebra-foundations', title: 'গণিত: বীজগণিতের ভিত্তি', subject: 'গণিত', grade: '৯ম শ্রেণি', lessons: 1, progress: 0, color: 'violet', icon: '∑', duration: '১০ মিনিট' },
  { id: 2, slug: 'force-and-motion', title: 'SSC পদার্থবিজ্ঞান: ভৌত রাশি, গতি ও বল', subject: 'বিজ্ঞান', grade: '৯ম শ্রেণি', lessons: 3, progress: 0, color: 'blue', icon: '⚛', duration: '৩ অধ্যায়' },
  { id: 3, slug: 'english-grammar-essentials', title: 'ইংরেজি Grammar Essentials', subject: 'ইংরেজি', grade: '৯ম শ্রেণি', lessons: 1, progress: 0, color: 'orange', icon: 'Aa', duration: '১০ মিনিট' },
  { id: 4, slug: 'bangladesh-world-identity', title: 'বাংলাদেশ ও বিশ্বপরিচয়', subject: 'সমাজবিজ্ঞান', grade: '৯ম শ্রেণি', lessons: 1, progress: 0, color: 'green', icon: '🌏', duration: '১০ মিনিট' },
]

const bn = {
  home: 'হোম', learn: 'শেখো', library: 'লাইব্রেরি', progress: 'অগ্রগতি', offline: 'অফলাইন',
  greeting: 'আবার স্বাগতম', sub: 'আজ একটু একটু করে এগিয়ে যাওয়াই বড় সাফল্য।',
  search: 'কী শিখতে চাও? বিষয় বা কোর্স খুঁজুন', continue: 'পড়াশোনা চালিয়ে যাও', seeAll: 'সব দেখো',
  today: 'আজকের লক্ষ্য', minutes: 'মিনিট পড়া', streak: 'ধারাবাহিকতা', completed: 'সম্পন্ন পাঠ',
  recommended: 'তোমার জন্য সাজেস্ট', all: 'সব', math: 'গণিত', science: 'বিজ্ঞান', english: 'ইংরেজি', social: 'সমাজ',
  start: 'শুরু করো', resume: 'চালিয়ে যাও', free: 'সম্পূর্ণ ফ্রি', noResults: 'কোনো কোর্স পাওয়া যায়নি',
  offlineNote: 'কম নেটেও শেখা চলবে', offlineSub: 'পছন্দের পাঠ আগে থেকে সেভ করে রাখো।',
  quick: 'দ্রুত কাজ', quiz: 'আজকের কুইজ', notes: 'সংরক্ষিত নোট', plan: 'সাপ্তাহিক প্ল্যান',
  todayPlan: 'আজকের পরিকল্পনা', task1: '১টি পাঠ পড়ো', task2: '১টি কুইজ দাও', task3: '১টি সৃজনশীল প্রশ্ন লেখো',
  aiTutor: 'AI টিউটর', askAi: 'AI-কে জিজ্ঞাসা করো', aiPlaceholder: 'যেকোনো বিষয় জিজ্ঞাসা করো...',
  send: 'পাঠাও',
  dark: 'ডার্ক', light: 'লাইট', saved: 'সংরক্ষিত', done: 'সম্পন্ন'
}

type Lesson = { id: string; course_id: string; title_bn: string; title_en: string | null; body_markdown: string }
type Quiz = { id: string; course_id: string; lesson_id: string | null; title_bn: string; title_en: string | null; pass_percent: number; status: string }
type QuizQuestion = { id: string; quiz_id: string; prompt_bn: string; options: { id: string; text_bn: string }[]; sort_order: number }
type QuizReview = { question_id: string; correct_option_id: string; explanation_bn: string; selected_option_id: string | null; is_correct: boolean }
type QuizResult = { attempt_id: string; correct_count: number; total_count: number; score_percent: number; passed: boolean; review: QuizReview[]; replayed?: boolean; xp_awarded?: number }
type LearningSummary = { xp: number; current_streak: number; longest_streak: number; due_reviews: number; total_review_cards: number; mastered_cards: number; quiz_attempts: number }


/** Build the catalog from downloaded bundles when the backend is unreachable. */
function catalogFromBundles(bundles: StoredBundle[]): Course[] {
  return bundles.map((b, index) => ({
    id: index + 1, dbId: b.course.id, slug: b.course.slug, title: b.course.title_bn,
    subject: b.course.subject || 'অন্যান্য', grade: `${num(true, b.course.grade_level ?? 9)}ম শ্রেণি`,
    lessons: b.lessons.length, progress: 0, color: 'blue', icon: '📘',
    duration: `${num(true, b.lessons.length)}টি পাঠ`,
  }))
}

const en = {
  home: 'Home', learn: 'Explore', library: 'Library', progress: 'Progress', offline: 'Offline',
  greeting: 'Welcome back', sub: 'Small steps every day lead to big progress.',
  search: 'What do you want to learn?', continue: 'Continue learning', seeAll: 'See all',
  today: "Today's goal", minutes: 'Minutes', streak: 'Streak', completed: 'Completed',
  recommended: 'Recommended', all: 'All', math: 'Math', science: 'Science', english: 'English', social: 'Social',
  start: 'Start', resume: 'Continue', free: '100% free', noResults: 'No courses found',
  offlineNote: 'Works on slow internet', offlineSub: 'Save lessons before going offline.',
  quick: 'Quick actions', quiz: 'Daily quiz', notes: 'Saved notes', plan: 'Weekly plan',
  todayPlan: "Today's plan", task1: 'Read one lesson', task2: 'Take one quiz', task3: 'Write one creative answer',
  aiTutor: 'AI Tutor', askAi: 'Ask AI', aiPlaceholder: 'Ask anything about your subjects...',
  send: 'Send',
  dark: 'Dark', light: 'Light', saved: 'Saved', done: 'Done'
}

function readState<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeState(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

export default function App() {
  const { prefs, update: updatePrefs, dark } = usePrefs()
  const lang = prefs.lang
  const setLang = (fn: (l: 'bn' | 'en') => 'bn' | 'en') => updatePrefs({ lang: fn(lang) })
  const [route, setRoute] = useState(() => parseHash(typeof location === 'undefined' ? '' : location.hash))
  const active = route.screen
  const [role, setRole] = useState('learner')
  const [cqFocus, setCqFocus] = useState<CqFocus>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [menu, setMenu] = useState(false)
  const [catalog, setCatalog] = useState<Course[]>(supabase ? [] : COURSES)
  const [saved, setSaved] = useState<number[]>(() => readState('dibasala-saved', []))
  const [done, setDone] = useState<string[]>(() => readState('dibasala-tasks', []))
  const [completed, setCompleted] = useState<number[]>(() => readState('dibasala-completed', []))
  const [userId, setUserId] = useState<string | null>(null)
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [courseLessons, setCourseLessons] = useState<Lesson[]>([])
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null)
  const [lessonDoneIds, setLessonDoneIds] = useState<string[]>([])
  const [courseLoading, setCourseLoading] = useState(false)
  const [courseError, setCourseError] = useState('')
  const [notice, setNotice] = useState('')
  const [aiOpen, setAiOpen] = useState(false)
  const [aiQ, setAiQ] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiAnswer, setAiAnswer] = useState('')
  const [aiError, setAiError] = useState('')
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [accountName, setAccountName] = useState('')
  const [quizOpen, setQuizOpen] = useState(false)
  const [quizList, setQuizList] = useState<Quiz[]>([])
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null)
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([])
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({})
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null)
  const [quizLoading, setQuizLoading] = useState(false)
  const [quizSubmitting, setQuizSubmitting] = useState(false)
  const [quizError, setQuizError] = useState('')
  const [quizQueued, setQuizQueued] = useState(false)
  const quizClientId = useRef<string>('')
  const lessonOpenedAt = useRef<number>(0)
  // AI conversation thread, scoped to the lesson being studied (null = general).
  const aiConversation = useRef<{ lessonId: string | null; id: string | null }>({ lessonId: null, id: null })
  const online = useOnline()
  const [summary, setSummary] = useState<LearningSummary | null>(() => readState('dibasala-summary', null))
  const [downloaded, setDownloaded] = useState<string[]>([])
  const [pendingCount, setPendingCount] = useState(0)

  const t = lang === 'bn' ? bn : en
  const isBn = lang === 'bn'
  const n = (v: number | string) => num(lang, v)
  const displayName = prefs.name || accountName || (isBn ? 'শিক্ষার্থী' : 'Learner')

  // Hash routing: back button works, screens are deep-linkable, no router dependency.
  useEffect(() => {
    const onHash = () => { setRoute(parseHash(location.hash)); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = useCallback((screen: Screen, sub: string | null = null) => {
    setMenu(false)
    const next = `#/${screen}${sub ? `/${sub}` : ''}`
    if (location.hash !== next) location.hash = next
    else setRoute({ screen, sub })
  }, [])
  const setActive = (id: string) => go(id as Screen)
  useEffect(() => { document.documentElement.lang = lang }, [lang])

  const refreshDownloaded = useCallback(async () => {
    try { setDownloaded((await listBundles()).map(b => b.course.slug)) } catch { /* storage unavailable */ }
  }, [])
  useEffect(() => { void refreshDownloaded() }, [refreshDownloaded])
  useEffect(() => {
    const update = () => { listOutbox().then(items => setPendingCount(items.filter(i => i.status === 'pending').length)).catch(() => {}) }
    update()
    return subscribeOutbox(update)
  }, [])

  const loadSummary = useCallback(async () => {
    if (!supabase || !userId || !online) return
    const { data, error } = await supabase.rpc('my_learning_summary')
    if (!error && data) { setSummary(data as LearningSummary); writeState('dibasala-summary', data) }
  }, [userId, online])
  useEffect(() => { void loadSummary() }, [loadSummary])

  /** Replay offline work, then refresh server-derived state. */
  const syncNow = useCallback(async () => {
    if (!userId || !online) return
    const report = await flushOutbox(userId, { force: true })
    if (report.synced.length) {
      const xp = report.synced.reduce((sum, r) => sum + (Number(r.result.xp_awarded) || 0), 0)
      setNotice(lang === 'bn'
        ? `${num(lang, report.synced.length)}টি অফলাইন কাজ সিঙ্ক হয়েছে${xp ? ` · +${num(lang, xp)} XP` : ''}`
        : `Synced ${report.synced.length} offline item(s)${xp ? ` · +${xp} XP` : ''}`)
      setTimeout(() => setNotice(''), 4000)
      await loadSummary()
    }
  }, [userId, online, lang, loadSummary])
  // Auto-sync on sign-in, on reconnect, and every 5 minutes while open.
  useEffect(() => {
    if (!userId || !online) return
    void syncNow()
    const timer = setInterval(() => { void flushOutbox(userId) }, 5 * 60 * 1000)
    return () => clearInterval(timer)
  }, [userId, online, syncNow])
  // Keep downloaded courses fresh (one ~40-byte-per-course request).
  useEffect(() => {
    if (!online || prefs.dataSaver) return
    refreshStaleBundles().then(r => { if (r.updated.length) void refreshDownloaded() }).catch(() => {})
  }, [online, refreshDownloaded, prefs.dataSaver])

  useEffect(() => {
    if (!supabase) return
    const applyUser = (user: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null) => {
      setUserEmail(user?.email ?? null)
      setUserId(user?.id ?? null)
      const fullName = user?.user_metadata?.full_name
      setAccountName(typeof fullName === 'string' && fullName.trim() ? fullName.trim() : user?.email?.split('@')[0] || '')
      if (!user) setRole('learner')
    }
    // Restore the session from local storage first (works offline), then
    // re-validate with the server. A network failure must NOT sign the learner
    // out — only an explicit auth rejection does.
    const client = supabase
    void client.auth.getSession().then(async ({ data: { session } }) => {
      applyUser(session?.user ?? null)
      if (!session || (typeof navigator !== 'undefined' && navigator.onLine === false)) return
      const { data, error } = await client.auth.getUser()
      if (error) {
        if (isNetworkFailure(error) || (error as { status?: number }).status === 0) return
        setAuthError(friendlyError(error, 'bn'))
        applyUser(null)
        return
      }
      applyUser(data.user)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null)
      setAuthError('')
    })
    return () => subscription.unsubscribe()
  }, [])

  // Profile row (name/class/role). Server name/class fill in empty local prefs;
  // role only unlocks the teacher-queue UI — the server enforces it on every reviewer RPC.
  useEffect(() => {
    if (!supabase || !userId || !online) return
    let off = false
    void supabase.from('profiles').select('display_name, grade_level, role').eq('user_id', userId).maybeSingle().then(({ data }) => {
      if (off || !data) return
      setRole(typeof data.role === 'string' ? data.role : 'learner')
      const patch: { name?: string; grade?: number } = {}
      if (!prefs.name && typeof data.display_name === 'string' && data.display_name.trim()) patch.name = data.display_name
      if (typeof data.grade_level === 'number' && data.grade_level >= 6 && data.grade_level <= 12) patch.grade = data.grade_level
      if (Object.keys(patch).length) updatePrefs(patch)
    })
    return () => { off = true }
  }, [userId, online]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const client = supabase
    if (!client) return
    let cancelled = false
    const loadCatalog = async () => {
      const { data: courseRows, error: courseError } = await client
        .from('courses')
        .select('id, slug, title_bn, subject, grade_level')
        .eq('status', 'published')
        .order('created_at', { ascending: true })
      if (cancelled) return
      if (courseError || !courseRows) {
        // Offline or backend unreachable: fall back to downloaded courses.
        const bundles = await listBundles().catch(() => [] as StoredBundle[])
        if (cancelled) return
        setCatalog(bundles.length ? catalogFromBundles(bundles) : readState<Course[]>('dibasala-catalog-cache', []))
        setNotice(bundles.length ? 'অফলাইন মোড: ডাউনলোড করা কোর্স দেখানো হচ্ছে।' : friendlyError(courseError, 'bn'))
        return
      }
      const { data: lessonRows, error: lessonError } = await client
        .from('lessons')
        .select('id, course_id')
        .eq('status', 'published')
      if (cancelled) return
      if (lessonError || !lessonRows) {
        setCatalog([])
        setNotice(friendlyError(lessonError, 'bn'))
        return
      }
      const mapped: Course[] = courseRows.map((row, index) => {
        const subject = row.subject || 'অন্যান্য'
        const palette = subject.includes('গণিত') ? { color: 'violet', icon: '∑' }
          : subject.includes('বিজ্ঞান') || subject.includes('পদার্থ') ? { color: 'blue', icon: '⚛' }
          : subject.includes('ইংরেজি') ? { color: 'orange', icon: 'Aa' }
          : { color: 'green', icon: '📘' }
        const lessonCount = lessonRows.filter(lesson => lesson.course_id === row.id).length
        return {
          id: index + 1, dbId: row.id, slug: row.slug, title: row.title_bn,
          subject, grade: `${num(true, row.grade_level)}ম শ্রেণি`, lessons: lessonCount,
          progress: 0, ...palette,
          duration: lessonCount ? `${num(true, lessonCount)}টি পাঠ` : 'পাঠ শিগগিরই আসছে',
        }
      })
      setCatalog(mapped)
      writeState('dibasala-catalog-cache', mapped)
    }
    void loadCatalog()
    return () => { cancelled = true }
  }, [online])

  useEffect(() => {
    if (!userId) {
      setSaved(readState('dibasala-saved', []))
      setDone(readState('dibasala-tasks', []))
      setCompleted(readState('dibasala-completed', []))
      return
    }
    const client = supabase
    if (!client || !online || !catalog.length || !catalog.every(course => course.dbId)) return
    let cancelled = false
    const loadLearnerState = async () => {
      const [{ data: bookmarks, error: bookmarkError }, { data: progress, error: progressError }, { data: checklist, error: checklistError }] = await Promise.all([
        client.from('bookmarks').select('course_id').eq('user_id', userId),
        client.from('course_progress').select('course_id, progress_percent').eq('user_id', userId),
        client.from('learner_checklist').select('task_key, completed').eq('user_id', userId),
      ])
      if (cancelled) return
      const failed = bookmarkError || progressError || checklistError
      if (failed) {
        setNotice(friendlyError(failed, 'bn'))
        return
      }
      const idsFor = (dbId: string) => catalog.find(course => course.dbId === dbId)?.id
      setSaved((bookmarks ?? []).map(row => idsFor(row.course_id)).filter((id): id is number => id !== undefined))
      const finished = (progress ?? []).filter(row => row.progress_percent >= 100).map(row => idsFor(row.course_id)).filter((id): id is number => id !== undefined)
      setCompleted(finished)
      setCatalog(old => old.map(course => {
        const row = (progress ?? []).find(item => item.course_id === course.dbId)
        return row ? { ...course, progress: row.progress_percent } : { ...course, progress: 0 }
      }))
      setDone((checklist ?? []).filter(row => row.completed).map(row => row.task_key))
    }
    void loadLearnerState()
    return () => { cancelled = true }
  }, [userId, online, catalog.length, catalog.map(course => course.dbId).join(',')])

  useEffect(() => {
    if (userId) return
    writeState('dibasala-saved', saved)
  }, [saved, userId])
  useEffect(() => {
    if (userId) return
    writeState('dibasala-tasks', done)
  }, [done, userId])
  useEffect(() => {
    if (userId) return
    writeState('dibasala-completed', completed)
  }, [completed, userId])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1220' : '#6c54dd')
  }, [dark])

  const courses = useMemo(() => {
    return catalog.map(c =>
      completed.includes(c.id) ? { ...c, progress: 100 } : c
    ).filter(c => {
      const s = query.trim().toLowerCase()
      const matchQ = !s || `${c.title} ${c.subject} ${c.grade}`.toLowerCase().includes(s)
      const matchF = filter === 'all' || c.subject === filter
      return matchQ && matchF
    })
  }, [catalog, query, filter, completed])

  const nav = [
    { id: 'home', label: t.home, icon: Home },
    { id: 'learn', label: t.learn, icon: Compass },
    { id: 'library', label: t.library, icon: BookOpen },
    { id: 'progress', label: t.progress, icon: TrendingUp },
    { id: 'dibashala', label: 'dibashala', icon: Mic },
    { id: 'premium', label: lang === 'bn' ? 'প্রিমিয়াম' : 'Premium', icon: Coins },
    { id: 'review', label: lang === 'bn' ? 'রিভিশন' : 'Review', icon: Brain },
    { id: 'curriculum', label: lang === 'bn' ? 'সিলেবাস' : 'Syllabus', icon: MapIcon },
    { id: 'admission', label: lang === 'bn' ? 'ভর্তি প্রস্তুতি' : 'Admission', icon: GraduationCap },
    { id: 'research', label: lang === 'bn' ? 'গবেষণা' : 'Research', icon: FlaskConical },
    { id: 'cq', label: isBn ? 'সৃজনশীল' : 'Creative Qs', icon: PenLine },
    { id: 'offline', label: t.offline, icon: ArrowDownToLine },
    { id: 'profile', label: isBn ? 'প্রোফাইল' : 'Profile', icon: UserRound },
  ]
  // Mobile bottom tabs: the five places a learner goes every day.
  const tabs: { id: Screen; label: string; icon: typeof Home; match: Screen[] }[] = [
    { id: 'home', label: t.home, icon: Home, match: ['home', 'learn', 'library', 'progress', 'offline'] },
    { id: 'curriculum', label: isBn ? 'সিলেবাস' : 'Syllabus', icon: MapIcon, match: ['curriculum', 'research'] },
    { id: 'dibashala', label: isBn ? 'ইংরেজি' : 'English', icon: Mic, match: ['dibashala', 'premium'] },
    { id: 'practice', label: isBn ? 'অনুশীলন' : 'Practice', icon: Target, match: ['practice', 'cq', 'review', 'admission'] },
    { id: 'profile', label: isBn ? 'প্রোফাইল' : 'Profile', icon: UserRound, match: ['profile', 'legal', 'teacher'] },
  ]
  const screenTitle = (id: Screen): string => ({
    practice: isBn ? 'অনুশীলন' : 'Practice', legal: isBn ? 'নীতি ও তথ্য' : 'Policies', teacher: isBn ? 'রিভিউ কিউ' : 'Review queue',
  } as Partial<Record<Screen, string>>)[id] ?? nav.find(x => x.id === id)?.label ?? ''
  const sscDays = prefs.examYear === 2027 ? daysUntil(SSC_2027_START, new Date()) : null
  const openAuth = () => { setAuthMode('signin'); setAuthError(''); setAuthOpen(true) }
  const openAi = (prompt?: string) => { if (prompt) setAiQ(prompt.slice(0, 2000)); setAiOpen(true) }
  const practiceCq = (subject: string, chapter: number) => { setCqFocus({ subject, chapter }); go('cq') }

  const toast = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3200)
  }

  const bundleLessons = (bundle: StoredBundle): Lesson[] =>
    bundle.lessons.map(l => ({ id: l.id, course_id: bundle.course.id, title_bn: l.title_bn, title_en: l.title_en, body_markdown: l.body_markdown }))

  const startCourse = async (c: Course) => {
    setCourseLoading(true)
    setCourseError('')
    setSelectedLesson(null)
    setLessonDoneIds([])
    setCourseLessons([])
    setSelectedCourse(c)
    let shownFromBundle = false
    try {
      // Downloaded bundle first: instant, zero data cost, works offline.
      const bundle = await getBundle(c.slug).catch(() => undefined)
      const localDone = readState<string[]>('dibasala-lessons-done', [])
      if (bundle) {
        setCourseLessons(bundleLessons(bundle))
        shownFromBundle = true
        setLessonDoneIds(bundle.lessons.filter(l => localDone.includes(l.id)).map(l => l.id))
      }
      if (!online || !supabase || !c.dbId) {
        if (!bundle) setCourseError(lang === 'bn'
          ? 'এই কোর্সটি অফলাইনের জন্য ডাউনলোড করা নেই। অনলাইনে এসে "অফলাইন" ট্যাব থেকে ডাউনলোড করো।'
          : 'This course is not downloaded. Go online and download it from the Offline tab.')
        return
      }
      if (userId) {
        const { data: enrollment, error: enrollmentLookupError } = await supabase.from('enrollments')
          .select('course_id').eq('user_id', userId).eq('course_id', c.dbId).maybeSingle()
        if (enrollmentLookupError) throw enrollmentLookupError
        if (!enrollment) {
          const { error: enrollmentInsertError } = await supabase.from('enrollments')
            .insert({ user_id: userId, course_id: c.dbId })
          // 23505 = enrolled concurrently from another tab/device; that's fine.
          if (enrollmentInsertError && enrollmentInsertError.code !== '23505') throw enrollmentInsertError
        }
      }
      let lessonList: Lesson[]
      if (bundle) {
        lessonList = bundleLessons(bundle)
      } else {
        const { data, error } = await supabase.from('lessons')
          .select('id, course_id, title_bn, title_en, body_markdown')
          .eq('course_id', c.dbId).eq('status', 'published').order('sort_order', { ascending: true })
        if (error) throw error
        lessonList = data ?? []
        setCourseLessons(lessonList)
      }
      if (userId && lessonList.length) {
        const { data: progressRows, error: progressError } = await supabase.from('lesson_progress')
          .select('lesson_id').eq('user_id', userId).in('lesson_id', lessonList.map(lesson => lesson.id))
        if (progressError) throw progressError
        const serverDone = (progressRows ?? []).map(row => row.lesson_id)
        setLessonDoneIds([...new Set([...serverDone, ...lessonList.filter(l => localDone.includes(l.id)).map(l => l.id)])])
      }
    } catch (error) {
      if (isNetworkFailure(error) && shownFromBundle) return // bundle content is already shown
      setCourseError(friendlyError(error, lang))
    } finally {
      setCourseLoading(false)
    }
  }

  const openLesson = (lesson: Lesson) => { lessonOpenedAt.current = Date.now(); setSelectedLesson(lesson) }

  const markLessonComplete = async () => {
    if (!selectedCourse || !selectedLesson) return
    const secondsSpent = lessonOpenedAt.current ? Math.round((Date.now() - lessonOpenedAt.current) / 1000) : 0
    const lessonId = selectedLesson.id
    const rememberLocally = () => {
      const localDone = readState<string[]>('dibasala-lessons-done', [])
      if (!localDone.includes(lessonId)) writeState('dibasala-lessons-done', [...localDone, lessonId])
      setLessonDoneIds(old => old.includes(lessonId) ? old : [...old, lessonId])
    }
    const queue = async () => {
      await enqueue('lesson_complete', { lesson_id: lessonId, seconds_spent: secondsSpent }, userId)
      rememberLocally()
      toast(userId
        ? (lang === 'bn' ? 'অফলাইনে সংরক্ষিত — নেট ফিরলে সিঙ্ক হবে' : 'Saved offline — will sync when online')
        : (lang === 'bn' ? 'এই ডিভাইসে সংরক্ষিত — সাইন ইন করলে অ্যাকাউন্টে সিঙ্ক হবে' : 'Saved on this device — sign in to sync'))
    }
    if (!online) { await queue(); return }
    if (!userId || !supabase) {
      setAuthError(lang === 'bn' ? 'অগ্রগতি সংরক্ষণ করতে আগে সাইন ইন করো।' : 'Sign in to save your progress.')
      setAuthMode('signin')
      setAuthOpen(true)
      return
    }
    try {
      const { data, error } = await supabase.rpc('complete_lesson', { p_lesson_id: lessonId, p_seconds_spent: secondsSpent })
      if (error) throw error
      const progress = data as { progress_percent: number }
      rememberLocally()
      setCatalog(old => old.map(course => course.id === selectedCourse.id ? { ...course, progress: progress.progress_percent } : course))
      if (progress.progress_percent >= 100) setCompleted(old => old.includes(selectedCourse.id) ? old : [...old, selectedCourse.id])
      toast(lang === 'bn' ? 'পাঠের অগ্রগতি সংরক্ষণ হয়েছে' : 'Lesson progress saved')
      void loadSummary()
    } catch (error) {
      if (isNetworkFailure(error)) { await queue(); return }
      setCourseError(friendlyError(error, lang))
    }
  }

  const toggleBookmark = async (c: Course) => {
    const shouldSave = !saved.includes(c.id)
    if (userId && supabase && c.dbId) {
      const result = shouldSave
        ? await supabase.from('bookmarks').insert({ user_id: userId, course_id: c.dbId })
        : await supabase.from('bookmarks').delete().eq('user_id', userId).eq('course_id', c.dbId)
      if (result.error) {
        toast(lang === 'bn' ? 'বুকমার্ক সংরক্ষণ হয়নি' : 'Bookmark could not be saved')
        return
      }
    }
    setSaved(old => shouldSave ? [...old.filter(id => id !== c.id), c.id] : old.filter(id => id !== c.id))
  }

  const toggleChecklist = async (taskId: string) => {
    const checked = !done.includes(taskId)
    if (userId && supabase) {
      const { error } = await supabase.from('learner_checklist').upsert({
        user_id: userId, task_key: taskId, completed: checked, updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,task_key' })
      if (error) {
        toast(lang === 'bn' ? 'চেকলিস্ট সংরক্ষণ হয়নি' : 'Checklist could not be saved')
        return
      }
    }
    setDone(old => checked ? [...old.filter(id => id !== taskId), taskId] : old.filter(id => id !== taskId))
  }

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthError('')
    if (!supabase) {
      setAuthError(friendlyError({ message: 'not configured' }, lang))
      return
    }
    setAuthBusy(true)
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: { emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        if (!data.session) {
          setAuthError(lang === 'bn' ? 'অ্যাকাউন্ট তৈরি হয়েছে। ইমেইল যাচাই করে সাইন ইন করো।' : 'Account created. Verify your email, then sign in.')
          setAuthMode('signin')
        } else {
          setAuthOpen(false)
          toast(lang === 'bn' ? 'সফলভাবে অ্যাকাউন্ট তৈরি হয়েছে' : 'Account created successfully')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword })
        if (error) throw error
        setAuthOpen(false)
        setAuthPassword('')
        toast(lang === 'bn' ? 'সাইন ইন সফল হয়েছে' : 'Signed in successfully')
      }
    } catch (error) {
      setAuthError(friendlyError(error, lang))
    } finally {
      setAuthBusy(false)
    }
  }

  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    // Local sign-out always succeeds even on a dead connection.
    if (error) await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    setRole('learner')
    toast(lang === 'bn' ? 'সাইন আউট হয়েছে' : 'Signed out')
  }

  /** Quizzes from downloaded bundles (used offline or when the network fails). */
  const offlineQuizzes = async (): Promise<{ quizzes: Quiz[]; questions: Record<string, QuizQuestion[]> }> => {
    const bundles = await listBundles().catch(() => [] as StoredBundle[])
    const quizzes: Quiz[] = []
    const questions: Record<string, QuizQuestion[]> = {}
    for (const b of bundles) for (const q of b.quizzes) {
      quizzes.push({ id: q.id, course_id: b.course.id, lesson_id: q.lesson_id, title_bn: q.title_bn, title_en: q.title_en, pass_percent: q.pass_percent, status: 'published' })
      questions[q.id] = q.questions.map(x => ({ ...x, quiz_id: q.id }))
    }
    return { quizzes, questions }
  }

  const openQuizLibrary = async () => {
    setQuizOpen(true)
    setSelectedQuiz(null)
    setQuizResult(null)
    setQuizQueued(false)
    setQuizQuestions([])
    setQuizError('')
    setQuizLoading(true)
    const useOffline = async () => {
      const { quizzes } = await offlineQuizzes()
      setQuizList(quizzes)
      if (!quizzes.length) setQuizError(lang === 'bn' ? 'অফলাইনে কুইজ দিতে আগে "অফলাইন" ট্যাব থেকে কোর্স ডাউনলোড করো।' : 'Download a course from the Offline tab to take quizzes offline.')
    }
    try {
      if (!online || !supabase) { await useOffline(); return }
      const { data, error } = await supabase.from('quizzes')
        .select('id, course_id, lesson_id, title_bn, title_en, pass_percent, status')
        .eq('status', 'published').order('created_at', { ascending: true })
      if (error) throw error
      setQuizList(data ?? [])
      if (!data?.length) setQuizError(lang === 'bn' ? 'এখনও কোনো প্রকাশিত কুইজ নেই।' : 'No published quizzes yet.')
    } catch (error) {
      if (isNetworkFailure(error)) { await useOffline(); return }
      setQuizError(friendlyError(error, lang))
    } finally {
      setQuizLoading(false)
    }
  }

  const startQuiz = async (quiz: Quiz) => {
    setSelectedQuiz(quiz)
    setQuizQuestions([])
    setQuizAnswers({})
    setQuizResult(null)
    setQuizQueued(false)
    setQuizError('')
    setQuizLoading(true)
    // One idempotency key per attempt: retries and offline replays reuse it.
    quizClientId.current = uuid()
    try {
      const { questions } = await offlineQuizzes()
      if (questions[quiz.id]?.length) { setQuizQuestions(questions[quiz.id]); return }
      if (!online || !supabase) { setQuizError(lang === 'bn' ? 'এই কুইজটি ডাউনলোড করা নেই। অনলাইনে এসে কোর্সটি ডাউনলোড করো।' : 'This quiz is not downloaded. Download its course while online.'); return }
      const { data, error } = await supabase.from('quiz_questions')
        .select('id, quiz_id, prompt_bn, options, sort_order')
        .eq('quiz_id', quiz.id).order('sort_order', { ascending: true })
      if (error) throw error
      setQuizQuestions((data ?? []) as QuizQuestion[])
      if (!data?.length) setQuizError(lang === 'bn' ? 'এই কুইজে প্রশ্ন নেই।' : 'This quiz has no questions.')
    } catch (error) {
      setQuizError(friendlyError(error, lang))
    } finally {
      setQuizLoading(false)
    }
  }

  const submitQuiz = async () => {
    if (!selectedQuiz || quizSubmitting) return
    if (Object.keys(quizAnswers).length !== quizQuestions.length) {
      setQuizError(lang === 'bn' ? 'সব প্রশ্নের উত্তর দিন।' : 'Please answer every question.')
      return
    }
    // Same client id as the online attempt, so a half-delivered request is never graded twice.
    const queue = async () => {
      await enqueue('quiz_attempt', { quiz_id: selectedQuiz.id, answers: quizAnswers }, userId, quizClientId.current)
      setQuizQueued(true)
    }
    setQuizError('')
    if (!online) { setQuizSubmitting(true); try { await queue() } finally { setQuizSubmitting(false) } return }
    if (!userId || !supabase) {
      setQuizError(lang === 'bn' ? 'ফলাফল সংরক্ষণ করতে আগে সাইন ইন করো।' : 'Sign in first to save your result.')
      setAuthMode('signin')
      setAuthOpen(true)
      return
    }
    setQuizSubmitting(true)
    try {
      const { data, error } = await supabase.rpc('submit_quiz_attempt_v2', {
        p_quiz_id: selectedQuiz.id,
        p_answers: quizAnswers,
        p_client_attempt_id: quizClientId.current,
        p_source: 'online',
      })
      if (error) throw error
      const result = data as QuizResult
      setQuizResult(result)
      toast(lang === 'bn'
        ? `কুইজের ফলাফল সংরক্ষণ হয়েছে${result.xp_awarded ? ` · +${num(lang, result.xp_awarded)} XP` : ''}`
        : `Quiz result saved${result.xp_awarded ? ` · +${result.xp_awarded} XP` : ''}`)
      void loadSummary()
    } catch (error) {
      if (isNetworkFailure(error)) { await queue(); return }
      setQuizError(friendlyError(error, lang))
    } finally {
      setQuizSubmitting(false)
    }
  }

  const askAI = async () => {
    if (!aiQ.trim() || aiLoading) return
    if (!online) {
      setAiError(lang === 'bn' ? 'AI টিউটরের জন্য ইন্টারনেট লাগবে। ততক্ষণ ডাউনলোড করা পাঠ পড়ো।' : 'AI Tutor needs internet. Read your downloaded lessons meanwhile.')
      return
    }
    if (!userId) {
      setAiError(lang === 'bn' ? 'AI টিউটর ব্যবহারের আগে সাইন ইন করো — সম্পূর্ণ ফ্রি।' : 'Please sign in before using AI Tutor.')
      setAuthOpen(true)
      return
    }
    setAiLoading(true)
    setAiAnswer('')
    setAiError('')
    try {
      const lessonId = selectedLesson?.id ?? null
      if (aiConversation.current.lessonId !== lessonId) aiConversation.current = { lessonId, id: null }
      const data = await askAiTutor(aiQ.trim(), { lessonId, conversationId: aiConversation.current.id })
      aiConversation.current = { lessonId, id: data.conversation_id ?? null }
      setAiQ('')
      setAiAnswer(data.answer || (lang === 'bn' ? 'কোনো উত্তর পাওয়া যায়নি।' : 'No answer returned.'))
    } catch (error) {
      setAiError(friendlyError(error, lang))
    } finally {
      setAiLoading(false)
    }
  }

  const legalId = (route.sub as LegalId | null) ?? null
  const showSearch = active === 'home' || active === 'learn'
  const signedInHint = (bnText: string, enText: string) => (isBn ? bnText : enText)
  const tasks = [
    { id: 'a', label: t.task1, action: () => go('learn'), cta: isBn ? 'পড়ো' : 'Read' },
    { id: 'b', label: t.task2, action: () => { void openQuizLibrary() }, cta: isBn ? 'শুরু' : 'Start' },
    { id: 'c', label: t.task3, action: () => go('cq'), cta: isBn ? 'লেখো' : 'Write' },
  ]

  return (
    <div className={`app-shell ${dark ? 'is-dark' : ''}`} lang={lang}>
      <a className="skip-link" href="#main">{isBn ? 'মূল অংশে যাও' : 'Skip to content'}</a>
      <aside className={`sidebar ${menu ? 'sidebar-open' : ''}`} aria-label={isBn ? 'মেনু' : 'Menu'}>
        <div className="brand-row">
          <div className="brand-mark"><GraduationCap size={22} /></div>
          <div>
            <strong>DIBASALA<span className="brand-dot">.</span></strong>
            <small>{isBn ? 'সবার জন্য শেখা' : 'Learning for everyone'}</small>
          </div>
          <button className="icon-btn mobile-close" onClick={() => setMenu(false)} aria-label={isBn ? 'বন্ধ করো' : 'Close'}>
            <X size={18} />
          </button>
        </div>

        <button className="profile-mini" onClick={() => go('profile')}>
          <div className="avatar" aria-hidden>{displayName.trim().charAt(0).toUpperCase()}</div>
          <div className="profile-text">
            <b>{displayName}</b>
            <span>{isBn ? `${n(prefs.grade)}ম শ্রেণি · SSC ${n(prefs.examYear)}` : `Class ${prefs.grade} · SSC ${prefs.examYear}`}</span>
          </div>
        </button>

        <nav>
          {nav.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              data-testid={`nav-${id}`}
              className={`nav-item ${active === id ? 'active' : ''}`}
              aria-current={active === id ? 'page' : undefined}
              onClick={() => setActive(id)}
            >
              <Icon size={18} /><span>{label}</span>
              {id === 'review' && (summary?.due_reviews ?? 0) > 0 && <span className="nav-new">{n(summary!.due_reviews)}</span>}
              {id === 'offline' && pendingCount > 0 && <span className="nav-new">{n(pendingCount)}</span>}
            </button>
          ))}
          {(role === 'teacher' || role === 'admin') && (
            <button data-testid="nav-teacher" className={`nav-item ${active === 'teacher' ? 'active' : ''}`} onClick={() => go('teacher')}>
              <ClipboardCheck size={18} /><span>{isBn ? 'রিভিউ কিউ' : 'Review queue'}</span>
            </button>
          )}
        </nav>

        <button className="ai-launch" onClick={() => { setMenu(false); openAi() }}>
          <Bot size={18} /><span>{t.aiTutor}</span><Sparkles size={14} />
        </button>
        <div className="sidebar-spacer" />
        <div className="offline-card">
          <WifiOff size={18} />
          <strong>{t.offlineNote}</strong>
          <p>{t.offlineSub}</p>
        </div>
        <div className="sidebar-foot">
          <button onClick={() => go('legal', 'privacy')}>{isBn ? 'গোপনীয়তা' : 'Privacy'}</button> · <button onClick={() => go('legal', 'terms')}>{isBn ? 'শর্তাবলী' : 'Terms'}</button>
        </div>
      </aside>

      {menu && <button className="scrim" onClick={() => setMenu(false)} aria-label={isBn ? 'মেনু বন্ধ করো' : 'Close menu'} />}

      <main className="main-area" id="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" data-testid="menu" onClick={() => setMenu(true)} aria-label={isBn ? 'মেনু' : 'Menu'}>
            <Menu size={20} />
          </button>
          <div className="topbar-title">
            {active === 'home'
              ? <strong className="brand-inline">DIBASALA<span className="brand-dot">.</span></strong>
              : <b>{screenTitle(active)}</b>}
          </div>
          <div className="top-actions">
            <span className="free-pill"><CheckCircle2 size={13} />{t.free}</span>
            <button className="language-btn" onClick={() => setLang(l => l === 'bn' ? 'en' : 'bn')} aria-label={isBn ? 'ভাষা বদলাও' : 'Change language'}>
              <Languages size={16} /><span>{isBn ? 'EN' : 'বাং'}</span>
            </button>
            {userEmail ? (
              <div className="account-actions" title={userEmail}>
                <span className="account-email">{userEmail}</span>
                <button className="auth-trigger desktop-only" onClick={signOut}>{isBn ? 'সাইন আউট' : 'Sign out'}</button>
              </div>
            ) : (
              <button className="auth-trigger" data-testid="auth-open" onClick={openAuth}>
                {isBn ? 'সাইন ইন' : 'Sign in'}
              </button>
            )}
          </div>
        </header>

        {!online && (
          <div className="offline-banner" role="status" data-testid="offline-banner">
            <WifiOff size={15} />
            <span>{isBn
              ? `অফলাইন — ডাউনলোড করা ${n(downloaded.length)}টি কোর্স পড়া ও কুইজ চালু${pendingCount ? `; ${n(pendingCount)}টি কাজ সিঙ্কের অপেক্ষায়` : ''}`
              : `Offline — ${downloaded.length} downloaded course(s) available${pendingCount ? `; ${pendingCount} item(s) waiting to sync` : ''}`}</span>
          </div>
        )}
        <div className="page-content">
          {active === 'home' && (
            <section className="hero">
              <div className="hero-text">
                <span className="hero-kicker"><Zap size={14} />{t.greeting}</span>
                <h1>{displayName}</h1>
                <p>{t.sub}</p>
              </div>
              {sscDays !== null && sscDays >= 0 && (
                <div className="countdown" data-testid="ssc-countdown">
                  <CalendarClock size={18} />
                  <div><strong>{n(sscDays)}</strong><span>{isBn ? 'দিন বাকি · SSC ২০২৭' : 'days to SSC 2027'}</span></div>
                </div>
              )}
            </section>
          )}

          {showSearch && (
            <section className="search-panel" role="search">
              <Search size={18} aria-hidden />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t.search} aria-label={isBn ? 'কোর্স খোঁজো' : 'Search courses'} />
              {query && (
                <button className="clear-search" onClick={() => setQuery('')} aria-label={isBn ? 'মুছে দাও' : 'Clear'}>
                  <X size={15} />
                </button>
              )}
            </section>
          )}

          <div style={{ display: active === 'home' ? 'contents' : 'none' }}>
            <section className="stats-grid" aria-label={isBn ? 'আমার অবস্থা' : 'My stats'}>
              <div className="stat-card s-violet">
                <Target size={18} />
                <span>{t.today}</span>
                <strong>{n(done.length)}<small>/{n(3)}</small></strong>
                <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, (done.length / 3) * 100)}%` }} /></div>
              </div>
              <div className="stat-card s-amber">
                <Zap size={18} />
                <span>XP</span>
                <strong data-testid="stat-xp">{summary ? n(summary.xp) : '—'}</strong>
                <em>{summary ? (isBn ? `${n(summary.due_reviews)}টি রিভিশন বাকি` : `${summary.due_reviews} reviews due`) : (isBn ? 'সাইন ইন করলে XP জমবে' : 'Sign in to earn XP')}</em>
              </div>
              <div className="stat-card s-pink">
                <Flame size={18} />
                <span>{t.streak}</span>
                <strong>{summary ? n(summary.current_streak) : '—'}{summary && <small>{isBn ? ' দিন' : ' days'}</small>}</strong>
                <em>{summary ? (isBn ? `সেরা ${n(summary.longest_streak)} দিন` : `Best ${summary.longest_streak} days`) : (isBn ? 'রোজ একটু পড়লে বাড়বে' : 'Study daily to grow it')}</em>
              </div>
              <div className="stat-card s-green">
                <Trophy size={18} />
                <span>{t.completed}</span>
                <strong>{n(completed.length)}<small>/{n(catalog.length)}</small></strong>
              </div>
            </section>

            <section className="section-block">
              <div className="section-heading">
                <div>
                  <h2>{t.todayPlan}</h2>
                  <p>{isBn ? 'তিনটি ছোট কাজ — প্রতিটি এক ট্যাপে শুরু' : 'Three small tasks — each starts in one tap'}</p>
                </div>
                <span className="pill">{n(done.length)}/{n(3)}</span>
              </div>
              <div className="task-list">
                {tasks.map(task => (
                  <div key={task.id} className={`task-row ${done.includes(task.id) ? 'task-done' : ''}`}>
                    <label className="task-check">
                      <input type="checkbox" checked={done.includes(task.id)} onChange={() => { void toggleChecklist(task.id) }} aria-label={task.label} />
                      <span className="custom-check"><CheckCircle2 size={18} /></span>
                      <span className="task-label">{task.label}</span>
                    </label>
                    {!done.includes(task.id) && <button className="btn sm" onClick={task.action}>{task.cta}<ArrowRight size={14} /></button>}
                  </div>
                ))}
              </div>
            </section>

            <section className="quick-grid" aria-label={t.quick}>
              <button data-testid="quiz-launch" className="quick q-amber" onClick={() => { void openQuizLibrary() }}>
                <Target size={20} /><b>{t.quiz}</b><small>{isBn ? 'MCQ · অফলাইনেও' : 'MCQ · works offline'}</small>
              </button>
              <button className="quick q-violet" onClick={() => go('cq')}>
                <PenLine size={20} /><b>{isBn ? 'সৃজনশীল' : 'Creative Qs'}</b><small>{isBn ? 'ক-খ-গ-ঘ অনুশীলন' : 'ক–ঘ practice'}</small>
              </button>
              <button className="quick q-blue" onClick={() => go('review')}>
                <Brain size={20} /><b>{isBn ? 'রিভিশন' : 'Review'}</b><small>{summary?.due_reviews ? (isBn ? `${n(summary.due_reviews)}টি বাকি` : `${summary.due_reviews} due`) : (isBn ? 'স্মার্ট পুনরাবৃত্তি' : 'Spaced repetition')}</small>
              </button>
              <button className="quick q-green" onClick={() => openAi()}>
                <Bot size={20} /><b>{t.aiTutor}</b><small>{isBn ? 'দিনে ১০টি ফ্রি' : '10 free a day'}</small>
              </button>
            </section>

            <section className="section-block">
              <div className="section-heading">
                <div>
                  <h2>{query ? (isBn ? 'সার্চ ফলাফল' : 'Search results') : t.continue}</h2>
                  <p>{isBn ? 'যেখানে শেষ করেছিলে সেখান থেকে' : 'Pick up where you left off'}</p>
                </div>
                <button className="text-link" onClick={() => { setFilter('all'); go('learn') }}>
                  {t.seeAll}<ArrowRight size={15} />
                </button>
              </div>
              <div className="course-grid">
                {courses.slice(0, 4).map(c => (
                  <CourseCard key={c.id} course={c} lang={lang} saved={saved.includes(c.id)}
                    onSave={() => { void toggleBookmark(c) }} onStart={() => startCourse(c)} t={t} />
                ))}
                {courses.length === 0 && catalog.length === 0 && online && <Skeleton card lines={2} label={isBn ? 'কোর্স লোড হচ্ছে' : 'Loading courses'} />}
                {courses.length === 0 && (catalog.length > 0 || !online) && (
                  <div className="empty-state"><Search size={26} /><strong>{t.noResults}</strong></div>
                )}
              </div>
            </section>

            <section className="explore-row" aria-label={isBn ? 'আরও' : 'More'}>
              <button onClick={() => go('curriculum')}><MapIcon size={18} /><span>{isBn ? 'SSC ২০২৭ সিলেবাস' : 'SSC 2027 syllabus'}</span><ArrowRight size={15} /></button>
              <button onClick={() => go('admission')}><GraduationCap size={18} /><span>{isBn ? 'ভর্তি মক টেস্ট' : 'Admission mocks'}</span><ArrowRight size={15} /></button>
              <button onClick={() => go('research')}><FlaskConical size={18} /><span>{isBn ? 'গবেষণা খোঁজো' : 'Research search'}</span><ArrowRight size={15} /></button>
              <button onClick={() => go('offline')}><ArrowDownToLine size={18} /><span>{isBn ? 'অফলাইনে রাখো' : 'Save for offline'}</span><ArrowRight size={15} /></button>
            </section>

            <footer className="page-footer">
              <span>© ২০২৬ DIBASALA</span>
              <button onClick={() => go('legal', 'privacy')}>{isBn ? 'গোপনীয়তা' : 'Privacy'}</button>
              <button onClick={() => go('legal', 'terms')}>{isBn ? 'শর্তাবলী' : 'Terms'}</button>
              <button onClick={() => go('legal', 'about')}>{isBn ? 'আমাদের কথা' : 'About'}</button>
            </footer>
          </div>

          {active === 'learn' && (
            <section className="section-block">
              <div className="chip-scroll">
                {[
                  { id: 'all', label: t.all }, { id: 'গণিত', label: t.math }, { id: 'বিজ্ঞান', label: t.science },
                  { id: 'ইংরেজি', label: t.english }, { id: 'সমাজবিজ্ঞান', label: t.social },
                ].map(f => (
                  <button key={f.id} className={`filter-chip ${filter === f.id ? 'selected' : ''}`} onClick={() => setFilter(f.id)}>{f.label}</button>
                ))}
              </div>
              <div className="course-grid">
                {courses.map(c => <CourseCard key={c.id} course={c} lang={lang} saved={saved.includes(c.id)} onSave={() => { void toggleBookmark(c) }} onStart={() => startCourse(c)} t={t} />)}
                {courses.length === 0 && <div className="empty-state"><BookOpen size={26} /><strong>{t.noResults}</strong></div>}
              </div>
            </section>
          )}
          {active === 'library' && (
            <section className="section-block">
              <div className="section-heading"><div><h2>{isBn ? 'আমার লাইব্রেরি' : 'My library'}</h2><p>{isBn ? 'তোমার সংরক্ষিত কোর্স' : 'Your bookmarked courses'}</p></div></div>
              <div className="course-grid">
                {catalog.filter(c => saved.includes(c.id)).map(c => <CourseCard key={c.id} course={c} lang={lang} saved={true} onSave={() => { void toggleBookmark(c) }} onStart={() => startCourse(c)} t={t} />)}
                {!catalog.some(c => saved.includes(c.id)) && <div className="empty-state"><Bookmark size={26} /><strong>{isBn ? 'এখনও কোনো কোর্স সংরক্ষণ করা হয়নি' : 'No bookmarked courses yet'}</strong><button className="text-link" onClick={() => go('learn')}>{isBn ? 'কোর্স দেখো' : 'Browse courses'} <ArrowRight size={15} /></button></div>}
              </div>
            </section>
          )}
          {active === 'progress' && (
            <section className="section-block">
              <div className="section-heading"><div><h2>{isBn ? 'আমার অগ্রগতি' : 'My progress'}</h2><p>{isBn ? 'সাইন ইন করলে অগ্রগতি অ্যাকাউন্টে সংরক্ষিত থাকে' : 'Sign in to keep progress saved to your account'}</p></div></div>
              <div className="list-card">
                {catalog.map(c => (
                  <button key={c.id} className="list-row" onClick={() => startCourse(c)}>
                    <span className={`list-icon ${c.progress >= 100 ? 'done' : ''}`}>{c.progress >= 100 ? <CheckCircle2 size={18} /> : `${n(c.progress)}%`}</span>
                    <span className="list-text"><b>{c.title}</b><small>{isBn ? `অগ্রগতি: ${n(c.progress)}%` : `Progress: ${c.progress}%`}</small></span>
                    <ArrowRight size={16} aria-hidden />
                  </button>))}
              </div>
              {!userId && <p className="ai-hint">{signedInHint('এই ডিভাইসের বাইরে অগ্রগতি সিঙ্ক করতে সাইন ইন করো।', 'Sign in to sync progress across devices.')}</p>}
            </section>
          )}
          {active === 'practice' && (
            <section className="section-block">
              <div className="section-heading"><div><h2>{isBn ? 'অনুশীলন' : 'Practice'}</h2><p>{isBn ? 'SSC ও ভর্তি পরীক্ষার মতো করে নিজেকে যাচাই করো' : 'Test yourself the way the real exams do'}</p></div></div>
              <div className="practice-grid">
                <button className="practice-card q-amber" data-testid="practice-quiz" onClick={() => { void openQuizLibrary() }}>
                  <Target size={24} /><b>{isBn ? 'MCQ কুইজ' : 'MCQ quiz'}</b><small>{isBn ? 'তাৎক্ষণিক ফল ও ব্যাখ্যা · অফলাইনেও' : 'Instant result & explanation · offline too'}</small></button>
                <button className="practice-card q-violet" data-testid="practice-cq" onClick={() => { setCqFocus(null); go('cq') }}>
                  <PenLine size={24} /><b>{isBn ? 'সৃজনশীল প্রশ্ন' : 'Creative questions'}</b><small>{isBn ? 'খাতায় লেখো, পয়েন্ট মিলিয়ে নম্বর দাও' : 'Write on paper, self-mark with points'}</small></button>
                <button className="practice-card q-blue" onClick={() => go('review')}>
                  <Brain size={24} /><b>{isBn ? 'স্মার্ট রিভিশন' : 'Smart review'}</b><small>{summary?.due_reviews ? (isBn ? `আজ ${n(summary.due_reviews)}টি প্রশ্ন` : `${summary.due_reviews} due today`) : (isBn ? 'ভুলগুলো ঠিক সময়ে আবার আসে' : 'Mistakes return at the right time')}</small></button>
                <button className="practice-card q-green" onClick={() => go('admission')}>
                  <GraduationCap size={24} /><b>{isBn ? 'ভর্তি মক টেস্ট' : 'Admission mock'}</b><small>{isBn ? 'সময় ধরে, নেগেটিভ মার্কিংসহ' : 'Timed, with negative marking'}</small></button>
              </div>
            </section>
          )}
          {active === 'offline' && (
            <OfflineCenter lang={lang} online={online} userId={userId}
              courses={catalog.map(c => ({ slug: c.slug, title: c.title, lessons: c.lessons }))}
              onSyncNow={syncNow} onBundlesChanged={() => { void refreshDownloaded() }} />
          )}
          {active === 'review' && (
            <ReviewSession lang={lang} userId={userId} online={online} onChanged={() => { void loadSummary() }} onSignIn={openAuth} />
          )}
          {active === 'curriculum' && (
            <CurriculumMap lang={lang} online={online} userId={userId} onAskAi={openAi} onPracticeCq={practiceCq}
              onOpenCourse={slug => {
                const course = catalog.find(c => c.slug === slug)
                if (course) void startCourse(course)
                else toast(isBn ? 'কোর্সটি পেতে ইন্টারনেট সংযোগ দাও।' : 'Connect to the internet to load this course.')
              }} />
          )}
          <Suspense fallback={<ScreenSkeleton lang={lang} />}>
            {active === 'dibashala' && (
              <DibashalaHub lang={lang} userId={userId} online={online} onSignIn={openAuth}
                onOpenCourse={slug => { const course = catalog.find(c => c.slug === slug); if (course) void startCourse(course); else toast(isBn ? 'কোর্সটি পেতে ইন্টারনেট সংযোগ দাও।' : 'Connect to the internet to load this course.') }} />
            )}
            {active === 'premium' && <PremiumHub lang={lang} userId={userId} online={online} onSignIn={openAuth} />}
            {active === 'admission' && <AdmissionHub lang={lang} userId={userId} online={online} onSignIn={openAuth} />}
            {active === 'research' && <ResearchHub lang={lang} userId={userId} online={online} onSignIn={openAuth} />}
            {active === 'cq' && <CQPractice lang={lang} online={online} userId={userId} onSignIn={openAuth} focus={cqFocus} />}
            {active === 'legal' && <LegalCenter lang={lang} doc={legalId} onOpen={id => go('legal', id)} />}
            {active === 'teacher' && (
              <section className="section-block">
                <div className="section-heading"><div><h2>{isBn ? 'রিভিউ কিউ' : 'Review queue'}</h2><p>{isBn ? 'AI খসড়া প্রশ্ন — অনুমোদনের পরেই শিক্ষার্থীরা দেখে' : 'AI-drafted questions — students see them only after approval'}</p></div></div>
                {userId ? <ReviewQueue bn={isBn} /> : <div className="empty-state"><strong>{isBn ? 'শিক্ষক অ্যাকাউন্টে সাইন ইন করো।' : 'Sign in with a teacher account.'}</strong><button className="btn primary" onClick={openAuth}>{isBn ? 'সাইন ইন' : 'Sign in'}</button></div>}
              </section>
            )}
            {active === 'profile' && (
              <ProfileScreen lang={lang} prefs={prefs} update={updatePrefs} userId={userId} userEmail={userEmail} role={role} online={online}
                onSignIn={openAuth} onSignOut={signOut} onOpenLegal={id => go('legal', id)} onOpenReview={() => go('teacher')} toast={toast} />
            )}
          </Suspense>
        </div>
      </main>

      <nav className="tabbar" aria-label={isBn ? 'প্রধান ট্যাব' : 'Main tabs'}>
        {tabs.map(({ id, label, icon: Icon, match }) => (
          <button key={id} data-testid={`tab-${id}`} className={match.includes(active) ? 'on' : ''} aria-current={match.includes(active) ? 'page' : undefined} onClick={() => go(id)}>
            <Icon size={21} /><span>{label}</span>
            {id === 'practice' && (summary?.due_reviews ?? 0) > 0 && <i className="tab-dot" aria-hidden />}
          </button>
        ))}
      </nav>

      {authOpen && (
        <div className="ai-overlay" onClick={() => setAuthOpen(false)}>
          <section className="auth-sheet" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={event => event.stopPropagation()}>
            <div className="ai-head">
              <GraduationCap size={22} />
              <b id="auth-title">{authMode === 'signin' ? (isBn ? 'সাইন ইন' : 'Sign in') : (isBn ? 'নতুন অ্যাকাউন্ট' : 'Create account')}</b>
              <button type="button" onClick={() => setAuthOpen(false)} aria-label={isBn ? 'বন্ধ করো' : 'Close'}><X size={18} /></button>
            </div>
            <p className="ai-hint">{isBn ? 'অগ্রগতি, XP আর AI টিউটর — সব ফ্রি। অ্যাকাউন্ট ছাড়াও পাঠ পড়া যায়।' : 'Progress, XP and the AI tutor — all free. Lessons work without an account too.'}</p>
            <form className="auth-form" onSubmit={submitAuth}>
              <label>{isBn ? 'ইমেইল' : 'Email'}
                <input type="email" autoComplete="email" inputMode="email" required value={authEmail} onChange={event => setAuthEmail(event.target.value)} lang="en" />
              </label>
              <label>{isBn ? 'পাসওয়ার্ড (অন্তত ৮ অক্ষর)' : 'Password (8+ characters)'}
                <input type="password" autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} minLength={8} required value={authPassword} onChange={event => setAuthPassword(event.target.value)} />
              </label>
              {authError && <p className="friendly-error" role="alert">{authError}</p>}
              {authMode === 'signup' && (
                <p className="consent">{isBn ? 'অ্যাকাউন্ট খুললে তুমি ' : 'By creating an account you agree to the '}
                  <button type="button" onClick={() => { setAuthOpen(false); go('legal', 'terms') }}>{isBn ? 'শর্তাবলী' : 'Terms'}</button>
                  {isBn ? ' ও ' : ' and '}
                  <button type="button" onClick={() => { setAuthOpen(false); go('legal', 'privacy') }}>{isBn ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}</button>
                  {isBn ? '-তে সম্মত হচ্ছ। ১৮ বছরের কম হলে অভিভাবককে জানিয়ে ব্যবহার করো।' : '. Under 18? Use it with a parent’s knowledge.'}</p>
              )}
              <button className="auth-submit" type="submit" disabled={authBusy}>{authBusy ? (isBn ? 'অপেক্ষা করো…' : 'Please wait…') : authMode === 'signin' ? (isBn ? 'সাইন ইন' : 'Sign in') : (isBn ? 'অ্যাকাউন্ট খোলো' : 'Create account')}</button>
            </form>
            <button className="auth-switch" type="button" onClick={() => { setAuthMode(mode => mode === 'signin' ? 'signup' : 'signin'); setAuthError('') }}>
              {authMode === 'signin' ? (isBn ? 'নতুন? ফ্রি অ্যাকাউন্ট খোলো' : 'New here? Create a free account') : (isBn ? 'আগে থেকেই অ্যাকাউন্ট আছে? সাইন ইন' : 'Already have an account? Sign in')}
            </button>
          </section>
        </div>
      )}

      {selectedCourse && (
        <div className="ai-overlay" onClick={() => { setSelectedCourse(null); setSelectedLesson(null) }}>
          <section className="ai-sheet" role="dialog" aria-modal="true" aria-label={selectedCourse.title} onClick={event => event.stopPropagation()}>
            <div className="ai-head">
              <BookOpen size={20} />
              <b>{selectedCourse.title}</b>
              <button onClick={() => { setSelectedCourse(null); setSelectedLesson(null) }} aria-label={isBn ? 'বন্ধ করো' : 'Close'}><X size={18} /></button>
            </div>
            {courseLoading && courseLessons.length === 0 && <Skeleton lines={4} label={isBn ? 'পাঠ লোড হচ্ছে' : 'Loading lessons'} />}
            {courseError && <p className="friendly-error" role="alert">{courseError}</p>}
            {selectedLesson && (
              <div>
                <button className="back-link" onClick={() => setSelectedLesson(null)}>{isBn ? '← সব পাঠ' : '← All lessons'}</button>
                <h3 className="lesson-title">{selectedLesson.title_bn}</h3>
                <div className="lesson-body" data-testid="lesson-body"><Markdown source={selectedLesson.body_markdown} /></div>
                {lessonDoneIds.includes(selectedLesson.id) ? (
                  <p className="ok-text" data-testid="lesson-done">{isBn ? 'এই পাঠটি সম্পন্ন হয়েছে ✓' : 'Lesson completed ✓'}</p>
                ) : (
                  <button className="auth-submit" data-testid="mark-complete" onClick={() => { void markLessonComplete() }}>{isBn ? 'পাঠ শেষ করেছি' : 'Mark lesson complete'}</button>
                )}
                {!userId && <p className="ai-hint">{isBn ? 'অ্যাকাউন্টে অগ্রগতি রাখতে সাইন ইন করো।' : 'Sign in to save progress to your account.'}</p>}
                <button className="auth-switch" onClick={() => openAi(isBn ? 'এই পাঠের মূল ধারণাগুলো সহজ করে বুঝিয়ে দাও' : 'Explain the key ideas of this lesson simply')}>
                  <Bot size={14} /> {isBn ? 'এই পাঠ নিয়ে AI-কে প্রশ্ন করো' : 'Ask AI about this lesson'}
                </button>
              </div>
            )}
            {!selectedLesson && (
              <div className="list-card flat">
                {!courseLoading && courseLessons.length === 0 && !courseError && <p className="ai-hint">{isBn ? 'এখনও কোনো প্রকাশিত পাঠ নেই।' : 'No published lessons yet.'}</p>}
                {courseLessons.map((lesson, index) => (
                  <button key={lesson.id} data-testid="lesson-item" className="list-row" onClick={() => openLesson(lesson)}>
                    <span className={`list-icon ${lessonDoneIds.includes(lesson.id) ? 'done' : ''}`}>{lessonDoneIds.includes(lesson.id) ? <CheckCircle2 size={18} /> : n(index + 1)}</span>
                    <span className="list-text"><b>{lesson.title_bn}</b><small>{lessonDoneIds.includes(lesson.id) ? (isBn ? 'সম্পন্ন' : 'Completed') : (isBn ? 'পাঠ শুরু করো' : 'Open lesson')}</small></span>
                    <ArrowRight size={16} aria-hidden />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {quizOpen && (
        <div className="ai-overlay" onClick={() => { setQuizOpen(false); setSelectedQuiz(null) }}>
          <section className="ai-sheet" role="dialog" aria-modal="true" aria-label={isBn ? 'কুইজ' : 'Quizzes'} onClick={event => event.stopPropagation()}>
            <div className="ai-head">
              <Target size={20} />
              <b>{selectedQuiz?.title_bn ?? (isBn ? 'কুইজ' : 'Quizzes')}</b>
              <button onClick={() => { setQuizOpen(false); setSelectedQuiz(null) }} aria-label={isBn ? 'বন্ধ করো' : 'Close'}><X size={18} /></button>
            </div>
            {quizLoading && <Skeleton lines={4} label={isBn ? 'লোড হচ্ছে' : 'Loading'} />}
            {quizError && <p className="friendly-error" role="alert">{quizError}</p>}
            {!selectedQuiz && !quizLoading && (
              <div className="list-card flat">
                {quizList.map(quiz => (
                  <button key={quiz.id} data-testid="quiz-item" className="list-row" onClick={() => { void startQuiz(quiz) }}>
                    <span className="list-icon amber"><Target size={18} /></span>
                    <span className="list-text"><b>{quiz.title_bn}</b><small>{isBn ? `পাস নম্বর: ${n(quiz.pass_percent)}%` : `Pass mark: ${quiz.pass_percent}%`}</small></span>
                    <ArrowRight size={16} aria-hidden />
                  </button>
                ))}
              </div>
            )}
            {quizQueued && (
              <div className="rv-feedback ok" data-testid="quiz-queued">
                <CheckCircle2 size={18} />
                <div>
                  <b>{isBn ? 'উত্তর এই ডিভাইসে সংরক্ষিত হয়েছে' : 'Answers saved on this device'}</b>
                  <p>{userId
                    ? (isBn ? 'ইন্টারনেট ফিরলে সার্ভার উত্তর যাচাই করবে, XP দেবে আর ভুল প্রশ্নগুলো রিভিশনে যোগ করবে।' : 'When you are back online the server grades it, awards XP and adds missed questions to Review.')
                    : (isBn ? 'সাইন ইন করে অনলাইনে এলে ফলাফল তোমার অ্যাকাউন্টে যোগ হবে।' : 'Sign in while online to add the result to your account.')}</p>
                  <button className="auth-submit" onClick={() => { setSelectedQuiz(null); setQuizQueued(false); setQuizQuestions([]) }}>{isBn ? 'অন্য কুইজ' : 'Another quiz'}</button>
                </div>
              </div>
            )}
            {selectedQuiz && !quizResult && !quizQueued && !quizLoading && quizQuestions.map((question, index) => (
              <fieldset key={question.id} className="quiz-q">
                <legend>{n(index + 1)}. {question.prompt_bn}</legend>
                <div className="quiz-options">
                  {question.options.map(option => (
                    <label key={option.id} className={`quiz-opt ${quizAnswers[question.id] === option.id ? 'on' : ''}`}>
                      <input type="radio" name={question.id} value={option.id} checked={quizAnswers[question.id] === option.id}
                        onChange={() => setQuizAnswers(old => ({ ...old, [question.id]: option.id }))} />
                      <span>{option.text_bn}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            {selectedQuiz && !quizResult && !quizQueued && !quizLoading && quizQuestions.length > 0 && (
              <button className="auth-submit" data-testid="quiz-submit" disabled={quizSubmitting} onClick={() => { void submitQuiz() }}>
                {quizSubmitting ? (isBn ? 'জমা হচ্ছে…' : 'Submitting…') : (isBn ? `উত্তর জমা দাও (${n(Object.keys(quizAnswers).length)}/${n(quizQuestions.length)})` : `Submit (${Object.keys(quizAnswers).length}/${quizQuestions.length})`)}
              </button>
            )}
            {quizResult && (
              <div>
                <div className={`score-hero ${quizResult.passed ? 'pass' : ''}`}>
                  <strong>{n(quizResult.score_percent)}%</strong>
                  <span>{isBn ? `${n(quizResult.total_count)}টির মধ্যে ${n(quizResult.correct_count)}টি সঠিক · ${quizResult.passed ? 'পাস করেছ!' : 'আরেকবার চেষ্টা করো'}` : `${quizResult.correct_count} of ${quizResult.total_count} correct · ${quizResult.passed ? 'Passed!' : 'Try again'}`}</span>
                </div>
                {quizResult.review.map((item, index) => {
                  const question = quizQuestions.find(row => row.id === item.question_id)
                  const correct = question?.options.find(option => option.id === item.correct_option_id)
                  return <div key={item.question_id} className={`quiz-review ${item.is_correct ? 'ok' : 'bad'}`}>
                    <b>{n(index + 1)}. {question?.prompt_bn}</b>
                    <p>{item.is_correct ? '✓ ' : '✗ '}{isBn ? 'সঠিক উত্তর: ' : 'Correct answer: '}{correct?.text_bn}</p>
                    <p className="muted">{item.explanation_bn}</p>
                  </div>
                })}
                <button className="auth-submit" onClick={() => { setSelectedQuiz(null); setQuizResult(null); setQuizQuestions([]); setQuizError('') }}>{isBn ? 'অন্য কুইজ বেছে নাও' : 'Choose another quiz'}</button>
              </div>
            )}
            {!userId && online && selectedQuiz && !quizResult && !quizQueued && <p className="ai-hint">{isBn ? 'ফলাফল অ্যাকাউন্টে রাখতে সাইন ইন করো।' : 'Sign in to save your result.'}</p>}
          </section>
        </div>
      )}

      {aiOpen && (
        <div className="ai-overlay" onClick={() => setAiOpen(false)}>
          <section className="ai-sheet" role="dialog" aria-modal="true" aria-labelledby="ai-title" onClick={e => e.stopPropagation()}>
            <div className="ai-head">
              <Bot size={20} />
              <b id="ai-title">{t.aiTutor}</b>
              <button onClick={() => setAiOpen(false)} aria-label={isBn ? 'বন্ধ করো' : 'Close'}><X size={18} /></button>
            </div>
            <p className="ai-hint">{selectedLesson
              ? (isBn ? `প্রসঙ্গ: ${selectedLesson.title_bn}` : `Context: ${selectedLesson.title_bn}`)
              : (isBn ? 'NCTB পাঠ্যক্রম অনুযায়ী বাংলায় ধাপে ধাপে উত্তর · দিনে ১০টি প্রশ্ন ফ্রি' : 'Step-by-step answers aligned with the NCTB curriculum · 10 free questions a day')}</p>
            {aiLoading && <Skeleton lines={4} label={isBn ? 'AI ভাবছে' : 'AI is thinking'} />}
            {aiError && <p className="friendly-error" role="alert">{aiError}</p>}
            {aiAnswer && <div className="ai-answer"><Markdown source={aiAnswer} /></div>}
            <p className="disclaimer">{isBn ? 'AI ভুল করতে পারে — পাঠ্যবই ও শিক্ষকের সাথে মিলিয়ে নাও।' : 'AI can make mistakes — check with your textbook and teacher.'} <button className="text-link" onClick={() => { setAiOpen(false); go('legal', 'ai') }}>{isBn ? 'বিস্তারিত' : 'Details'}</button></p>
            <form className="ai-input-row" onSubmit={e => { e.preventDefault(); void askAI() }}>
              <textarea value={aiQ} onChange={e => setAiQ(e.target.value)} placeholder={t.aiPlaceholder} maxLength={2000} rows={2}
                aria-label={t.aiPlaceholder} disabled={aiLoading}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void askAI() } }} />
              <button type="submit" disabled={aiLoading || !aiQ.trim()} aria-label={t.send}>
                {aiLoading ? <span className="spinner" aria-hidden /> : <ArrowRight size={18} />}
              </button>
            </form>
          </section>
        </div>
      )}

      <PwaPrompts lang={lang} />
      {notice && (
        <div className="toast" role="status">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
          <button onClick={() => setNotice('')} aria-label={isBn ? 'বন্ধ করো' : 'Dismiss'}><X size={14} /></button>
        </div>
      )}
    </div>
  )
}

function CourseCard({
  course, lang, saved, onSave, onStart, t
}: {
  course: Course
  lang: 'bn' | 'en'
  saved: boolean
  onSave: () => void
  onStart: () => void
  t: typeof bn
}) {
  const isBn = lang === 'bn'
  return (
    <article className="course-card" data-testid={`course-${course.slug}`}>
      <div className={`course-art ${course.color}`}>
        <span className="course-subject">{course.subject}</span>
        <span className="course-symbol" aria-hidden>{course.icon}</span>
        <button className={`save-btn ${saved ? 'saved' : ''}`} onClick={onSave} aria-label={saved ? (isBn ? 'সংরক্ষণ বাদ দাও' : 'Remove bookmark') : (isBn ? 'সংরক্ষণ করো' : 'Bookmark')} aria-pressed={saved}>
          <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="course-body">
        <div className="course-meta">
          <span>{course.grade}</span><span aria-hidden>·</span>
          <span>{num(lang, course.lessons)} {isBn ? 'পাঠ' : 'lessons'}</span>
        </div>
        <h3>{course.title}</h3>
        <div className="course-progress-row">
          <div className="progress-track"><div className="progress-fill" style={{ width: `${course.progress}%` }} /></div>
          <span>{num(lang, course.progress)}%</span>
        </div>
        <button className="course-cta" data-testid="course-cta" onClick={onStart}>
          {course.progress > 0 ? t.resume : t.start}
          <Play size={13} fill="currentColor" />
        </button>
      </div>
    </article>
  )
}
