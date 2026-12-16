import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  askExactAlarms, hasNotifyDiag, notifyStatus, notifyTest, openAutostart, openBatterySettings,
  openNotifySettings, type NotifyStatus
} from './lib/notifyDiag';
import { cachedPageCount, downloadAllPages, MUSHAF_ALL_BYTES, MUSHAF_TOTAL_PAGES } from './lib/mushafPages';
import { toArabicDigits } from './lib/quran';
import {
  archiveHabit, bumpEntry, createHabit, deleteHabit, entryValue, exportData, importData,
  initStore, moveHabit, resetEverything, setEntryValue, toggleEntry, updateHabit, updateSettings,
  useStore, type AppState
} from './lib/store';
import {
  activeHabits, dayStat, habitStreak, habitSummary, overallStreak, rangeStats,
  weekdayAverages, weeklyTrend, weakestHabit, PROSE_MIN_RECORDED_DAYS
} from './lib/stats';
import { arabicDate, greeting, hijriDate, todayKey, WEEK_LABEL, WEEK_SHORT } from './lib/dates';
import { KIND_COLOR, KIND_ONE, KINDS, type Habit, type HabitKind } from './lib/types';
import { Bars, Check, Heatmap, IconBook, IconChart, IconGear, IconList, IconToday, Ring, Sheet, Spark, Toast } from './components';
import { Glyph, GLYPH_KEYS } from './Glyph';
import { QiblaIcon, TasbeehIcon } from './TopIcons';
import * as sync from './lib/sync';
import { BACKEND } from './lib/config';
import { PrayerCard } from './PrayerCard';
import { QuranScreen } from './QuranScreen';
import { WirdPage } from './WirdPage';
import { AdhkarPage } from './AdhkarPage';
import { TasbeehPage } from './TasbeehPage';
import { QiblaPage } from './QiblaPage';
import { DailyCard } from './DailyCard';
import { HOME_HASH, parseRoute } from './lib/routes';
import { kindForHabit, type AdhkarKind } from './lib/adhkar';
import { orderDay, fmtClock } from './lib/dayOrder';
import { syncNativeReminders } from './lib/notify';
import { pushWidget } from './lib/widget';
import { configureBackgroundSync, pushBackgroundSnapshot } from './lib/backgroundSync';
import { timingsFor, type DayTimes } from './lib/prayer';

type Tab = 'today' | 'quran' | 'insights' | 'habits' | 'settings';

const TAB_ORDER: Tab[] = ['today', 'quran', 'insights', 'habits', 'settings'];

/** كل تاب ليه مسار في العنوان، فزرار الرجوع في الفون بيمشي على ستاك التابات. */
const TAB_HASH: Record<Tab, string> = {
  today: HOME_HASH,
  quran: '#/quran',
  insights: '#/insights',
  habits: '#/habits',
  settings: '#/settings'
};

function tabFromHash(hash: string): Tab | null {
  const m = /^#\/(today|quran|insights|habits|settings)\/?$/.exec((hash || '').split('?')[0]);
  if (m) return m[1] as Tab;
  if (hash === '' || hash === '#' || hash === '#/') return 'today';
  return null;
}

function navigate(hash: string) {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
  // بنعلّم المدخل الجديد إنه شاشة فرعية، فالرجوع يرجع للتاب اللي كان مفتوح
  try {
    window.history.replaceState({ ...(window.history.state ?? {}), sub: true }, '', hash);
  } catch {
    /* مش مشكلة: الرجوع هيرجع بالمسار */
  }
}

/**
 * الرجوع للنهاردة. window.history.back() بيبقى ميت لو الشاشة دي أول حاجة اتفتحت
 * (زي ما بيحصل لما المتصفح يفتح آخر صفحة كانت مفتوحة)، فبنروح للنهاردة بالمسار.
 */
function goHome() {
  const st = window.history.state as { sub?: boolean; tab?: Tab } | null;
  // لو الشاشة دي اتفتحت من تاب، الرجوع بالتاريخ بيرجّع التاب زي ما كان
  if (st?.sub && window.history.length > 1) {
    window.history.back();
    return;
  }
  const back = st?.tab ? TAB_HASH[st.tab] : HOME_HASH;
  if (window.location.hash === back) return;
  try {
    window.location.replace(back);
  } catch {
    window.location.hash = back;
  }
}

function syncLabel(status: string): string {
  if (status === 'synced') return 'متزامن';
  if (status === 'syncing') return 'بزامن…';
  if (status === 'pending') return 'مستني مزامنة';
  if (status === 'offline') return 'مفيش نت';
  return 'جاهز';
}

function syncHint(status: string): string {
  if (status === 'synced') return 'كل حاجة اتحفظت على حسابك';
  if (status === 'syncing') return 'برفع التغييرات دلوقتي';
  if (status === 'pending') return 'التغييرات محفوظة على الجهاز وهتترفع لوحدها';
  if (status === 'offline') return 'من غير نت — كل حاجة محفوظة وهتترفع لما النت يرجع';
  return 'بياناتك محفوظة على جهازك';
}

function useHashRoute(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

const ICONS = GLYPH_KEYS;
const COLORS = ['#34d399', '#60a5fa', '#f5b544', '#a78bfa', '#f472b6', '#fb923c'];

function HabitRow({ habit, at, state, onToggle, onBump, onOpen, onQuickOpen }: {
  habit: Habit; at?: string; state: AppState;
  onToggle: (h: Habit) => void; onBump: (h: Habit, d: number) => void; onOpen: (h: Habit) => void;
  onQuickOpen: (h: Habit) => void;
}) {
  const date = todayKey();
  const value = entryValue(habit.id, date);
  const target = Math.max(1, habit.target);
  const done = value >= target;
  const streak = habitStreak(habit, state.index);
  const [pop, setPop] = useState(false);

  const tap = () => {
    if (habit.kind === 'dhikr' || habit.kind === 'quran') {
      onQuickOpen(habit);
      return;
    }
    onToggle(habit);
    if (!done) {
      setPop(true);
      window.setTimeout(() => setPop(false), 320);
      if (navigator.vibrate) navigator.vibrate(12);
    }
  };

  return (
    <div className="habit" data-done={done}>
      <button className="habit-main" onClick={tap} aria-pressed={done}>
        <span className="habit-icon" style={{ color: habit.color }}><Glyph name={habit.icon} size={19} /></span>
        <span style={{ display: 'block', flex: 1, minWidth: 0 }}>
          <span className="habit-name" style={{ display: 'block' }}>{habit.name}</span>
          <span className="habit-meta">
            {streak.current > 0 ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Glyph name="flame" size={12} /> {toArabicDigits(streak.current)} يوم
              </span>
            ) : (
              <span>لسه مبدأتش</span>
            )}
            {habit.kind === 'quran' ? (
              <>
                <i className="dot-sep" />
                <span className="num">قرأت {toArabicDigits(state.settings.quran?.readPages ?? 0)} من ٦٠٤</span>
              </>
            ) : habit.target > 1 ? (
              <>
                <i className="dot-sep" />
                <span className="num">{toArabicDigits(value)}/{toArabicDigits(target)}</span>
              </>
            ) : null}
          </span>
        </span>
      </button>
      {habit.target > 1 && habit.kind !== 'quran' ? (
        <span className="counter">
          <button onClick={() => onBump(habit, -1)} disabled={value <= 0} aria-label={`أنقص ${habit.name}`}>−</button>
          <span className="counter-value num">{value}</span>
          <button onClick={() => onBump(habit, 1)} disabled={value >= target} aria-label={`زود ${habit.name}`}>+</button>
        </span>
      ) : null}
      <button className={`check ${pop ? 'pop' : ''}`} onClick={tap} aria-label={`تحديد ${habit.name}`}><Check on={done} /></button>
      {at ? <span className="habit-at num">{at}</span> : null}
      <button className="icon-btn" onClick={() => onOpen(habit)} aria-label={`تفاصيل ${habit.name}`} style={{ width: 30, height: 30 }}>
        <Glyph name="chevron" size={14} />
      </button>
    </div>
  );
}

function TodayScreen({ state, onToggle, onBump, onOpen, onAdd, onAccount, onQuickOpen }: {
  state: AppState;
  onToggle: (h: Habit) => void; onBump: (h: Habit, d: number) => void; onOpen: (h: Habit) => void; onAdd: () => void; onAccount: () => void;
  onQuickOpen: (h: Habit) => void;
}) {
  const today = todayKey();
  const stat = dayStat(state.habits, state.index, today);
  const streak = overallStreak(state.habits, state.index, state.settings.threshold);
  const habits = activeHabits(state.habits);
  const [times, setTimes] = useState<DayTimes | null>(null);
  useEffect(() => {
    let alive = true;
    const { lat, lon, method } = state.settings.prayer;
    timingsFor(lat, lon, method, today)
      .then((d) => alive && setTimes(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [state.settings.prayer, today]);
  const day = useMemo(() => orderDay(habits, times), [habits, times]);
  const allDone = stat.total > 0 && stat.done === stat.total;

  return (
    <>
      <div className="hello">
        <h1>{greeting()}{state.settings.name ? ` يا ${state.settings.name}` : ''}</h1>
        <p>{arabicDate(new Date())} · {hijriDate(new Date())}</p>
      </div>

      <div className="today-grid">
        <div className="today-side">
      <PrayerCard state={state} onToast={() => undefined} />

      <button className="after-prayer-link" type="button" onClick={() => navigate('#/adhkar/afterPrayer')}>
        <Glyph name="moon" size={14} />
        أذكار بعد الصلاة
        <span className="after-prayer-count num">{toArabicDigits(8)}</span>
      </button>

      {!sync.signedInEmail() ? (
        <button className="account-banner" onClick={onAccount} type="button">
          <span>سجل دخولك عشان بياناتك تتحفظ دايماً</span>
          <span className="account-cta">الحساب</span>
        </button>
      ) : null}

      <div className="card hero" data-complete={allDone} style={{ ["--done" as string]: stat.pct }}>
        <Ring pct={stat.pct} done={stat.done} total={stat.total} />
        <div className="hero-copy">
          <div className="hero-title">
            {allDone ? 'اليوم كامل ✓' : `لسه فاضل ${toArabicDigits(stat.total - stat.done)}`}
          </div>
          <div className="hero-sub">
            {allDone ? 'خلّصت كل حاجة النهاردة.' : 'كمّل اللي فاضل، والباقي بيبان في الداشبورد.'}
          </div>
          <div className="hero-chips">
            <span className="chip chip-brand">
              <Glyph name="flame" size={13} /> {streak.current > 0 ? `سلسلة ${toArabicDigits(streak.current)} يوم` : 'ابدأ سلسلتك النهاردة'}
            </span>
            {streak.best > 0 ? (
              <span className="chip chip-gold"><Glyph name="trophy" size={13} /> أطول سلسلة {toArabicDigits(streak.best)}</span>
            ) : null}
          </div>
        </div>
      </div>

        </div>

        <div className="today-main">
      <section className="section">
        <div className="section-head">
          <h2 className="section-title">يومك بالترتيب</h2>
        </div>
        <div className="habit-list two">
          {day.map(({ habit, at }) => (
            <HabitRow key={habit.id} habit={habit} at={fmtClock(at)} state={state} onToggle={onToggle} onBump={onBump} onOpen={onOpen} onQuickOpen={onQuickOpen} />
          ))}
        </div>
      </section>

      <button className="add-row" onClick={onAdd}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        ضيف عادة أو تاسك
      </button>

      <DailyCard />
        </div>
      </div>
    </>
  );
}

function InsightsScreen({ state }: { state: AppState }) {
  const habits = activeHabits(state.habits);
  const streak = overallStreak(state.habits, state.index, state.settings.threshold);
  const days30 = rangeStats(state.habits, state.index, 30);
  const days84 = rangeStats(state.habits, state.index, 84);
  const active30 = days30.filter((d) => d.total > 0 && d.recorded);
  const rate30 = active30.length ? active30.reduce((sum, d) => sum + d.pct, 0) / active30.length : 0;
  const perfect30 = active30.filter((d) => d.pct === 1).length;
  const weekdays = weekdayAverages(state.habits, state.index, 56);
  const trend = weeklyTrend(state.habits, state.index, 8);
  const summaries = habits.map((h) => habitSummary(h, state.index)).sort((a, b) => b.rate30 - a.rate30);

  const week7 = rangeStats(state.habits, state.index, 7);
  const weekActive = week7.filter((d) => d.total > 0 && d.recorded);
  const weekRate = weekActive.length ? weekActive.reduce((sum, d) => sum + d.pct, 0) / weekActive.length : 0;
  const weekDoneDays = weekActive.filter((d) => d.pct === 1).length;
  const weekBestDay = weekActive.length
    ? weekActive.map((d, i) => ({ i, pct: d.pct })).sort((a, b) => b.pct - a.pct)[0]
    : null;
  const weakest = weakestHabit(state.habits, state.index);
  const weekReview = weekDoneDays >= 5
    ? 'أسبوع قوي. لو كملت كده، الأسبوع الجاي بيبقى عادة مش مجهود.'
    : weekRate >= 0.6
      ? 'أسبوع متوسط. أقرب حاجة تكسر بيها الدايرة: علّم أول عادة بدري بدل آخر اليوم.'
      : 'أسبوع خفيف. مش محتاج تعمل كل حاجة، اختار عادة واحدة والتزم بيها ٧ أيام وبعدين زوّد.';
  const weak = weakestHabit(state.habits, state.index);
  const ranked = weekdays.filter((d) => d.n > 0).sort((a, b) => b.pct - a.pct);
  const bestDay = ranked[0];
  const worstDay = ranked[ranked.length - 1];
  const hasData = state.entries.some((e) => !e.deleted && e.value > 0);
  // الكلام عن سلوكه بيستنى ٧ أيام فيها تسجيل. قبل كده الأرقام والرسومات بس.
  const showProse = active30.length >= PROSE_MIN_RECORDED_DAYS;

  if (!habits.length) return <div className="empty">ضيف عادة الأول عشان تشوف التحليل.</div>;

  // مفيش ولا تسجيل: مبنقولش عنه حاجة. لا أقوى يوم ولا أضعف عادة ولا نسبة —
  // الصفحة بتعرض نفسها فاضية بدل ما تخترع سلوك مش موجود.
  if (!hasData) {
    return (
      <>
        <div className="hello">
          <h1>الداشبورد</h1>
          <p>كل رقم محسوب من تسجيلاتك، مفيش تقديرات.</p>
        </div>
        <div className="card empty-first">
          <p className="empty-first-title">لسه مفيش تسجيلات.</p>
          <p className="hint">أول ما تعلّم أول عادة النهاردة، السلسلة والنسب والتحليل هيبدأوا يظهروا هنا.</p>
        </div>
        <div className="mt-4"><Heatmap days={days84} /></div>
      </>
    );
  }

  return (
    <>
      <div className="hello">
        <h1>الداشبورد</h1>
        <p>كل رقم محسوب من تسجيلاتك، مفيش تقديرات.</p>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="kpi-value num">{toArabicDigits(streak.current)}<small>يوم</small></div><div className="kpi-label">سلسلة الالتزام الحالية</div></div>
        <div className="kpi"><div className="kpi-value num">{toArabicDigits(streak.best)}<small>يوم</small></div><div className="kpi-label">أطول سلسلة</div></div>
        <div className="kpi"><div className="kpi-value num">{toArabicDigits(Math.round(rate30 * 100))}٪</div><div className="kpi-label">التزام آخر ٣٠ يوم</div></div>
        <div className="kpi"><div className="kpi-value num">{toArabicDigits(perfect30)}<small>يوم</small></div><div className="kpi-label">أيام كاملة في ٣٠ يوم</div></div>
      </div>

      <section className="section">
        <div className="panel weekly-review">
          <div className="panel-head">
            <h2 className="panel-title">مراجعة الأسبوع</h2>
            <span className="panel-note">آخر ٧ أيام</span>
          </div>
          {week7.every((d) => d.total === 0) ? (
            <p className="hint">لسه مفيش أسبوع تتقيّم. علّم النهاردة وهتلاقي مراجعة هنا الأسبوع الجاي.</p>
          ) : (
            <>
              <div className="review-grid">
                <div className="review-item">
                  <b className="num">{toArabicDigits(weekDoneDays)}</b>
                  <span>أيام كاملة</span>
                </div>
                <div className="review-item">
                  <b className="num">{toArabicDigits(Math.round(weekRate * 100))}٪</b>
                  <span>متوسط الالتزام</span>
                </div>
                <div className="review-item">
                  <b>{showProse && weekBestDay ? WEEK_LABEL[weekBestDay.i] : '—'}</b>
                  <span>أكتر يوم</span>
                </div>
                <div className="review-item">
                  <b>{showProse && weakest ? weakest.habit.name : '—'}</b>
                  <span>أقل عادة</span>
                </div>
              </div>
              {showProse ? (
                <p className="hint" style={{ marginTop: 'var(--s-3)' }}>
                  {weekReview}
                </p>
              ) : null}
            </>
          )}
        </div>
      </section>

      <div className="igrid">
      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">آخر ١٢ أسبوع</h2><span className="panel-note">كل مربع يوم</span></div>
          <Heatmap days={days84} />
          {state.entries.filter((e) => !e.deleted && e.value > 0).length === 0 ? (
            <p className="hint" style={{ marginTop: 'var(--s-3)' }}>
              لسه مفيش تسجيلات. علّم أول عادة النهاردة، والأرقام هنا هتبدأ تتحرك لوحدها.
            </p>
          ) : null}
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">الالتزام حسب اليوم</h2><span className="panel-note">آخر ٨ أسابيع</span></div>
          <Bars data={weekdays.map((d, i) => ({ label: WEEK_SHORT[i], pct: d.pct }))} />
          <div className="stack-2 mt-4">
            {showProse && bestDay ? (
              <div className="callout" data-tone="good"><Glyph name="trophy" size={18} color="var(--gold)" />
                <span>أكتر يوم بتخلّص فيه <b>{bestDay.label}</b> بمتوسط <b className="num">{toArabicDigits(Math.round(bestDay.pct * 100))}٪</b></span>
              </div>
            ) : null}
            {showProse && worstDay && worstDay !== bestDay ? (
              <div className="callout" data-tone="warn"><Glyph name="warning" size={18} />
                <span>أقل يوم بتخلّص فيه <b>{worstDay.label}</b> بمتوسط <b className="num">{toArabicDigits(Math.round(worstDay.pct * 100))}٪</b>. جرّب تخفف فيه أو تحضّر قبله.</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">الترند الأسبوعي</h2><span className="panel-note">كل عمود أسبوع — آخر ٨ أسابيع</span></div>
          <Bars data={trend.map((t, i) => ({ label: i === trend.length - 1 ? 'الآن' : `قبل ${toArabicDigits(trend.length - 1 - i)}`, pct: t.pct }))} />
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">كل عادة لوحدها</h2><span className="panel-note">آخر ٣٠ يوم</span></div>
          {summaries.map((s) => (
            <div className="hrow" key={s.habit.id}>
              <div>
                <div className="hrow-name"><Glyph name={s.habit.icon} size={15} color={s.habit.color} />{s.habit.name}</div>
                <div className="hrow-sub">{!showProse ? 'لسه بتبدأ' : s.rate30 >= 0.8 ? 'ثابت عليها' : s.rate30 >= 0.5 ? 'متوسطة' : 'محتاجة تركيز'}</div>
              </div>
              <div className="hrow-stats">
                <Spark values={s.spark} />
                <div className="stat"><b>{toArabicDigits(s.current)}</b><span>حالي</span></div>
                <div className="stat"><b>{toArabicDigits(s.best)}</b><span>أطول</span></div>
                <div className="stat"><b>{toArabicDigits(Math.round(s.rate30 * 100))}٪</b><span>٣٠ يوم</span></div>
              </div>
            </div>
          ))}
        </div>
      </section>
      </div>

      {weak && hasData && showProse ? (
        <section className="section">
          <div className="callout" data-tone="warn"><Glyph name="target" size={18} />
            <span>أقل عادة عندك <b>{weak.habit.name}</b> بنسبة <b className="num">{toArabicDigits(Math.round(weak.rate30 * 100))}٪</b> في آخر ٣٠ يوم. لو صعبة، صغّر الهدف بدل ما تسيبها.</span>
          </div>
        </section>
      ) : null}






      <p className="hint mt-4">
        اليوم المنتظم = {toArabicDigits(Math.round(state.settings.threshold * 100))}٪ أو أكتر من عادات اليوم، وتقدر تغيّرها من الإعدادات.
      </p>
    </>
  );
}

function HabitsScreen({ state, onEdit, onAdd, onMove, onArchive, onDelete }: {
  state: AppState; onEdit: (h: Habit) => void; onAdd: () => void;
  onMove: (h: Habit, d: -1 | 1) => void; onArchive: (h: Habit) => void; onDelete: (h: Habit) => void;
}) {
  const habits = [...state.habits].sort((a, b) => a.sort - b.sort);
  const [menu, setMenu] = useState<string | null>(null);
  return (
    <>
      <div className="hello">
        <h1>العادات</h1>
        <p>رتّبها، عدّل الأهداف، أو وقّف اللي مش محتاجه من غير ما تمسح تاريخه.</p>
      </div>
      <div className="habit-list">
        {habits.map((h, i) => (
          <div className="habit" key={h.id} data-done={false} style={{ opacity: h.archived ? 0.55 : 1 }}>
            <span className="habit-icon" style={{ color: h.color }}><Glyph name={h.icon} size={19} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="habit-name" style={{ display: 'block' }}>{h.name}</span>
              <span className="habit-meta">
                {KIND_ONE[h.kind]}{h.target > 1 ? <span className="num"> · {toArabicDigits(h.target)} في اليوم</span> : null}{h.archived ? <span> · موقوفة</span> : null}
              </span>
            </span>
            <div className="habit-actions">
              <button className="icon-btn" onClick={() => onEdit(h)} aria-label="تعديل">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
              </button>
              <button
                className="icon-btn"
                onClick={() => setMenu(menu === h.id ? null : h.id)}
                aria-label="أوامر تانية"
                aria-expanded={menu === h.id}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
              </button>
              {menu === h.id ? (
                <>
                  <div className="menu-backdrop" onClick={() => setMenu(null)} />
                  <div className="habit-menu" role="menu">
                    <button role="menuitem" disabled={i === 0} onClick={() => { setMenu(null); onMove(h, -1); }}>لأعلى</button>
                    <button role="menuitem" disabled={i === habits.length - 1} onClick={() => { setMenu(null); onMove(h, 1); }}>لأسفل</button>
                    <button role="menuitem" onClick={() => { setMenu(null); onArchive(h); }}>{h.archived ? 'رجّعها' : 'وقّفها'}</button>
                    <button role="menuitem" className="menu-danger" onClick={() => { setMenu(null); onDelete(h); }}>مسح</button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <button className="add-row" onClick={onAdd}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        عادة جديدة
      </button>
    </>
  );
}

function HabitEditor({ habit, onClose, onSaved }: { habit: Habit | null; onClose: () => void; onSaved: (m: string) => void }) {
  const [name, setName] = useState(habit?.name ?? '');
  const [icon, setIcon] = useState(habit?.icon ?? 'target');
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? 'custom');
  const [target, setTarget] = useState(habit?.target ?? 1);
  const [color, setColor] = useState(habit?.color ?? KIND_COLOR.custom);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (habit) {
      await updateHabit(habit.id, { name: trimmed, icon, kind, target: Math.max(1, target), color });
      onSaved('اتعدلت');
    } else {
      await createHabit({ name: trimmed, icon, kind, target: Math.max(1, target), color });
      onSaved('اتضافت');
    }
    onClose();
  };

  return (
    <Sheet title={habit ? 'تعديل العادة' : 'عادة جديدة'} onClose={onClose}>
      <label className="field">
        <span className="field-label">الاسم</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: رياضة، قراءة، ماء" autoFocus />
      </label>
      <div className="field">
        <span className="field-label">النوع</span>
        <div className="seg">
          {KINDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>{k.label}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="field-label">الأيقونة</span>
        <div className="icon-grid">
          {ICONS.map((e) => (
            <button key={e} type="button" aria-pressed={icon === e} onClick={() => setIcon(e)} aria-label={e}>
              <Glyph name={e} size={19} />
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="field-label">الهدف في اليوم</span>
        <div className="seg">
          {[1, 2, 3, 4, 5, 10].map((n) => (
            <button key={n} type="button" className="num" aria-pressed={target === n} onClick={() => setTarget(n)}>{toArabicDigits(n)}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="field-label">اللون</span>
        <div className="swatches">
          {COLORS.map((c) => (
            <button key={c} type="button" className="swatch" aria-pressed={color === c} onClick={() => setColor(c)} style={{ background: c }} aria-label={c} />
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={save} disabled={!name.trim()}>{habit ? 'احفظ' : 'ضيف'}</button>
        <button className="btn btn-ghost" onClick={onClose}>إلغاء</button>
      </div>
    </Sheet>
  );
}

function HabitDetail({ habit, state, onClose, onRead }: { habit: Habit; state: AppState; onClose: () => void; onRead: (h: Habit) => void }) {
  const s = habitSummary(habit, state.index);
  const days = rangeStats([habit], state.index, 84);
  const rate90 = rangeStats([habit], state.index, 90);
  const avg90 = rate90.reduce((sum, d) => sum + d.pct, 0) / Math.max(1, rate90.length);
  return (
    <Sheet title={habit.name} onClose={onClose}>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="kpi"><div className="kpi-value num">{toArabicDigits(s.current)}</div><div className="kpi-label">سلسلة حالية</div></div>
        <div className="kpi"><div className="kpi-value num">{toArabicDigits(s.best)}</div><div className="kpi-label">أطول سلسلة</div></div>
        <div className="kpi"><div className="kpi-value num">{toArabicDigits(Math.round(avg90 * 100))}٪</div><div className="kpi-label">٩٠ يوم</div></div>
      </div>
      <div className="mt-4"><Heatmap days={days} /></div>
      {habit.kind === 'dhikr' ? (
        <button className="btn btn-primary btn-block mt-4" onClick={() => onRead(habit)}>
          افتح {kindForHabit(habit.name) === 'evening' ? 'أذكار المساء' : 'أذكار الصباح'}
        </button>
      ) : null}
      <p className="hint mt-4">الهدف اليومي: {toArabicDigits(habit.target)} · النوع: {KIND_ONE[habit.kind]}</p>
    </Sheet>
  );
}

function AuthForm({ state, onToast, autoFocusEmail }: { state: AppState; onToast: (m: string) => void; autoFocusEmail?: boolean }) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState(state.settings.sync.email);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    const mail = email.trim();
    if (!mail || password.length < 6) {
      setError('اكتب إيميل صح وباسورد ٦ حروف على الأقل');
      return;
    }
    setBusy(mode);
    setError('');
    try {
      await updateSettings({ sync: { email: mail } });
      if (mode === 'in') {
        await sync.signIn(mail, password);
        const r = await sync.syncNow();
        onToast(r.pulled > 0 ? `أهلاً بيك تاني — نزّلت ${r.pulled} تحديث` : 'دخلت، وبياناتك بتتزامن');
      } else {
        onToast(await sync.signUp(mail, password));
      }
      setPassword('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'حصل خطأ، جرب تاني');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="stack-3">
      <div className="seg">
        <button type="button" aria-pressed={mode === 'in'} onClick={() => { setMode('in'); setError(''); }}>دخول</button>
        <button type="button" aria-pressed={mode === 'up'} onClick={() => { setMode('up'); setError(''); }}>حساب جديد</button>
      </div>
      <label className="field" style={{ marginBottom: 0 }}>
        <span className="field-label">الإيميل</span>
        <input
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          dir="ltr"
          autoComplete="email"
          autoFocus={autoFocusEmail}
        />
      </label>
      <label className="field" style={{ marginBottom: 0 }}>
        <span className="field-label">الباسورد</span>
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="كلمة السر"
          dir="ltr"
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
        />
      </label>
      {error ? <div className="callout" data-tone="warn"><span>{error}</span></div> : null}
      <button className="btn btn-primary btn-inline" onClick={() => void submit()} disabled={busy !== ''}>
        {busy === 'in' ? 'بدخل…' : busy === 'up' ? 'بعمل الحساب…' : mode === 'in' ? 'دخول' : 'اعمل حساب'}
      </button>
      <p className="hint">
        {mode === 'in'
          ? 'نفس الإيميل على الموبايل واللابتوب = نفس البيانات.'
          : 'لو ظهرلك إن الحساب محتاج تأكيد، أكّد الإيميل من الرسالة وبعدها ادخل.'}
      </p>
    </div>
  );
}

function AccountSection({ state, onToast }: { state: AppState; onToast: (m: string) => void }) {
  const signedIn = sync.signedInEmail();
  const configured = sync.isConfigured();
  const syncState = sync.useSyncState();

  if (!configured) {
    return (
      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">الحساب</h2></div>
          <p className="hint">المزامنة مش متاحة في النسخة دي. بياناتك محفوظة على الجهاز وشغالة عادي.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="panel">
        <div className="panel-head">
          <h2 className="panel-title">الحساب</h2>
          {signedIn ? (
            <span className={`panel-note chip ${syncState.status === 'synced' ? 'chip-brand' : syncState.status === 'pending' || syncState.status === 'syncing' ? 'chip-gold' : ''}`} style={{ border: 0 }}>
              {syncLabel(syncState.status)}
            </span>
          ) : null}
        </div>

        {signedIn ? (
          <>
            <div className="row-between">
              <span className="hint">مسجل دخول</span>
              <b dir="ltr" style={{ fontSize: 'var(--t-2)' }}>{signedIn}</b>
            </div>
            <div className="row-between">
              <span className="hint">آخر مزامنة</span>
              <span className="hint num">
                {state.settings.lastSyncAt
                  ? new Date(state.settings.lastSyncAt).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', numberingSystem: 'latn' })
                  : 'لسه'}
              </span>
            </div>
            <div className="row-between">
              <span className="hint">الحالة</span>
              <span className="hint">{syncHint(syncState.status)}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }} className="mt-3">
              <button className="btn btn-ghost btn-sm" onClick={() => { sync.signOut(); onToast('اتسجل خروج'); }}>خروج</button>
            </div>
          </>
        ) : (
          <AuthForm state={state} onToast={onToast} />
        )}
      </div>
    </section>
  );
}

function NotifyDiagCard({ onToast }: { onToast: (m: string) => void }) {
  const native = hasNotifyDiag();
  const [st, setSt] = useState<NotifyStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    if (!native) return;
    notifyStatus()
      .then(setSt)
      .catch(() => setSt(null));
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    if (!native) {
      onToast('الإشعارات المجدولة شغالة جوه تطبيق أندرويد بس');
      return;
    }
    setBusy(true);
    try {
      const r = await notifyTest(120);
      setSt(r);
      if (!r.scheduled) {
        await openNotifySettings();
        onToast('إذن الإشعارات مقفول — فتحتلك إعدادات التطبيق');
      } else {
        onToast('الإشعار جاي بعد دقيقتين — اقفل التطبيق من الريسنت وقفل الشاشة');
      }
    } catch {
      onToast('مش قادر أجدول الإشعار التجريبي');
    } finally {
      setBusy(false);
    }
  };

  if (!native) {
    return (
      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">الإشعارات</h2></div>
          <p className="hint">التشخيص ده جوه تطبيق أندرويد بس — الإشعارات المجدولة مش بتشتغل من المتصفح.</p>
        </div>
      </section>
    );
  }

  const row = (label: string, ok: boolean | undefined) => (
    <div className="row-between" style={{ padding: '6px 0' }}>
      <span className="hint">{label}</span>
      <span className="hint" style={{ color: ok ? 'var(--brand-ink)' : 'var(--ink-2)' }}>
        {st === null ? '—' : ok ? 'أيوه' : 'لأ'}
      </span>
    </div>
  );

  const nextAt = st?.nextAt ? new Date(st.nextAt) : null;
  const nextLabel = nextAt
    ? `${toArabicDigits(String(nextAt.getHours()).padStart(2, '0'))}:${toArabicDigits(String(nextAt.getMinutes()).padStart(2, '0'))} · ${nextAt.getDate()}/${nextAt.getMonth() + 1}`
    : '—';

  return (
    <section className="section">
      <div className="panel">
        <div className="panel-head"><h2 className="panel-title">الإشعارات</h2></div>
        {row('إذن الإشعارات', st?.notifications)}
        {row('المنبهات الدقيقة', st?.exact)}
        {row('قناة الأذان', st?.channel)}
        {row('صوت القناة', st?.channelSound)}
        {row('مستثنى من ترشيد البطارية', st?.batteryExempt)}
        <div className="row-between" style={{ padding: '6px 0' }}>
          <span className="hint">منبهات متظبطة</span>
          <span className="hint num" style={{ color: 'var(--ink-2)' }}>
            {st === null
              ? '—'
              : `${toArabicDigits(String(st.osArmed ?? 0))} في النظام · ${toArabicDigits(String(st.armed ?? 0))} محفوظ · الجاي ${nextLabel}`}
          </span>
        </div>
        <div className="row-between" style={{ padding: '6px 0' }}>
          <span className="hint">آخر جدولة</span>
          <span className="hint num" style={{ color: 'var(--ink-2)' }}>
            {st === null || !st.lastAt
              ? '—'
              : `${toArabicDigits(String(new Date(st.lastAt).getHours()).padStart(2, '0'))}:${toArabicDigits(String(new Date(st.lastAt).getMinutes()).padStart(2, '0'))} · ${toArabicDigits(String(st.lastArmed ?? 0))} منبه`}
          </span>
        </div>

        {st && st.exact === false ? (
          <button
            className="btn btn-primary btn-block mt-3"
            onClick={async () => {
              await askExactAlarms();
              refresh();
            }}
          >
            افتح إذن المنبهات الدقيقة
          </button>
        ) : null}
        {st && st.batteryExempt === false ? (
          <button
            className="btn btn-ghost btn-block mt-3"
            onClick={async () => {
              await openBatterySettings();
              onToast('اختار «بدون قيود» أو «غير مقيّد» للتطبيق');
            }}
          >
            استثني التطبيق من ترشيد البطارية
          </button>
        ) : null}
        <button
          className="btn btn-ghost btn-block mt-3"
          onClick={async () => {
            await openAutostart();
            onToast('شغّل «التشغيل التلقائي» للتطبيق لو الشاشة دي فيها الخيار');
          }}
        >
          التشغيل التلقائي (شاومي/أوبو/فيفو/سامسونج)
        </button>

        <button className="btn btn-primary btn-block mt-3" onClick={() => void run()} disabled={busy}>
          {busy ? 'بيتبعت…' : 'جرّب إشعار بعد دقيقتين'}
        </button>
        <p className="hint mt-3">
          عشان تتأكد إنه شغال والتطبيق مقفول: دوس الزرار، وبعدين اقفل التطبيق من قائمة التطبيقات الأخيرة، واقفل الشاشة.
          لو الإشعار وصلك والتطبيق مقفول يبقى المنبه شغال.
        </p>
      </div>
    </section>
  );
}

function MushafOfflineCard({ onToast }: { onToast: (m: string) => void }) {
  const [cached, setCached] = useState<number | null>(null);
  const [prog, setProg] = useState<{ done: number; total: number; bytes: number } | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  const refresh = () => {
    cachedPageCount()
      .then(setCached)
      .catch(() => setCached(0));
  };

  useEffect(() => {
    refresh();
  }, []);

  const start = async () => {
    if (running) {
      stop.current = true;
      return;
    }
    setRunning(true);
    stop.current = false;
    try {
      const out = await downloadAllPages((p) => setProg(p), () => stop.current);
      onToast(`اتحفظ ${toArabicDigits(out.done)} صفحة على الجهاز`);
    } catch {
      onToast('التنزيل وقف في النص — جرّب تاني');
    } finally {
      setRunning(false);
      refresh();
    }
  };

  const pct = prog ? Math.round((prog.done / prog.total) * 100) : 0;
  const mb = Math.round(MUSHAF_ALL_BYTES / (1024 * 1024));

  return (
    <section className="section">
      <div className="panel">
        <div className="panel-head">
          <h2 className="panel-title">المصحف أوفلاين</h2>
          <span className="panel-note num">{cached === null ? '—' : `${toArabicDigits(cached)} من ${toArabicDigits(MUSHAF_TOTAL_PAGES)}`}</span>
        </div>
        <p className="hint">كل صفحة بتفتحها بتتحفظ لوحدها. تنزيل الـ٦٠٤ صفحة كلها بياخد حوالي {toArabicDigits(mb)} ميجا على جهازك.</p>
        {prog ? (
          <div style={{ margin: '10px 0' }}>
            <div style={{ height: 6, borderRadius: 999, background: 'color-mix(in srgb, var(--ink) 12%, transparent)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${pct}%`, background: 'var(--brand)', transition: 'width 160ms linear' }} />
            </div>
            <div className="hint num mt-3">
              {toArabicDigits(prog.done)} من {toArabicDigits(prog.total)} · {toArabicDigits(pct)}٪
            </div>
          </div>
        ) : null}
        <button className="btn btn-ghost btn-block mt-3" onClick={() => void start()}>
          {running ? 'وقّف التنزيل' : 'نزّل كل الصفحات'}
        </button>
      </div>
    </section>
  );
}

function SettingsScreen({ state, onToast, onReset }: { state: AppState; onToast: (m: string) => void; onReset: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [nameDraft, setNameDraft] = useState(state.settings.name);
  const [taps, setTaps] = useState(0);
  const [diag, setDiag] = useState(false);

  const doExport = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mudawama-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('اتنزّل ملف النسخة الاحتياطية');
  };

  const doImport = async (file: File) => {
    try {
      const text = await file.text();
      const r = await importData(text);
      onToast(`اتضاف ${r.habits} عادة و${r.entries} تسجيل`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'الملف مش مفهوم');
    }
  };

  return (
    <>
      <div className="hello">
        <h1>الإعدادات</h1>
        <p>حسابك، شكل التطبيق، ونسخة من بياناتك.</p>
      </div>

      <AccountSection state={state} onToast={onToast} />

      <NotifyDiagCard onToast={onToast} />

      <MushafOfflineCard onToast={onToast} />

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">بياناتك</h2></div>
          <label className="field">
            <span className="field-label">اسمك</span>
            <input
              className="input"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => void updateSettings({ name: nameDraft.trim() })}
              placeholder="اسمك"
            />
          </label>
          <div className="field" style={{ marginBottom: 0 }}>
            <span className="field-label">الثيم</span>
            <div className="seg">
              <button type="button" aria-pressed={state.settings.theme === 'dark'} onClick={() => void updateSettings({ theme: 'dark' })}>ليلي</button>
              <button type="button" aria-pressed={state.settings.theme === 'light'} onClick={() => void updateSettings({ theme: 'light' })}>نهاري</button>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">نسخة احتياطية</h2><span className="panel-note">{state.entries.length} تسجيل</span></div>
          <div className="stack-2">
            <button className="btn btn-ghost btn-block" onClick={doExport}>نزّل نسخة (JSON)</button>
            <button className="btn btn-ghost btn-block" onClick={() => fileRef.current?.click()}>ارجع من نسخة</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void doImport(f);
              e.target.value = '';
            }} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">تثبيت التطبيق</h2></div>
          <p className="hint">
            أندرويد (Chrome): من قائمة المتصفح ⋮ اختار «تثبيت التطبيق».
            <br />
            آيفون (Safari): زرار المشاركة ثم «إضافة إلى الشاشة الرئيسية».
            <br />
            لابتوب: أيقونة التثبيت في عنوان المتصفح.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">عن التطبيق</h2></div>
          <button
            type="button"
            className="row-between"
            style={{ width: '100%', background: 'none', border: 0, color: 'inherit', font: 'inherit', textAlign: 'start' }}
            onClick={() => {
              const n = taps + 1;
              setTaps(n);
              if (n >= 7) {
                setDiag(true);
                setTaps(0);
              }
            }}
          >
            <span className="hint">مُداومة · نسخة ١.٠</span>
            <span className="hint">{diag ? 'إخفاء' : ''}</span>
          </button>
          <p className="hint mt-3">بياناتك محفوظة على جهازك، وبتتزامن مع حسابك لما تسجل دخول.</p>
          {diag ? (
            <div className="mono mt-3" dir="ltr" style={{ textAlign: 'left' }}>
              {`backend: ${BACKEND.host}\naccount: ${sync.signedInEmail() ?? 'signed out'}\nlast sync: ${state.settings.lastSyncAt ?? 'never'}\nhabits: ${state.habits.length}  entries: ${state.entries.length}\nquran: page ${state.settings.quran?.page ?? '-'} · read ${state.settings.quran?.readPages ?? 0}/604`}
            </div>
          ) : null}
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">منطقة الخطر</h2></div>
          <button className="btn btn-danger btn-block" onClick={onReset}>امسح كل حاجة وابدأ من الأول</button>
        </div>
      </section>
    </>
  );
}

function WelcomeScreen({ state, onToast }: { state: AppState; onToast: (m: string) => void }) {
  return (
    <div className="app welcome">
      <div className="welcome-top">
        <span className="brand-mark welcome-mark">م</span>
        <h1 className="welcome-title">مُداومة</h1>
        <p className="welcome-sub">صلواتك، أذكارك، وردك، وعاداتك — في مكان واحد.</p>
      </div>

      <div className="welcome-points">
        <div className="welcome-point"><Glyph name="target" size={18} color="var(--brand-ink)" /><span>عادات يومية ثابتة وسلسلة أيام بتشوف تقدمك</span></div>
        <div className="welcome-point"><Glyph name="book" size={18} color="var(--brand-ink)" /><span>مصحف بالصفحات، بيحفظ وقفتك ووردك</span></div>
        <div className="welcome-point"><Glyph name="mosque" size={18} color="var(--brand-ink)" /><span>مواقيت الصلاة على موقعك</span></div>
      </div>

      <div className="panel mt-4">
        <h2 className="panel-title" style={{ marginBottom: 12 }}>اعمل حسابك عشان بياناتك تفضل معاك</h2>
        <AuthForm state={state} onToast={onToast} />
      </div>

      <button
        className="btn btn-ghost btn-block mt-4"
        onClick={() => void updateSettings({ welcomed: true })}
      >
        كمّل من غير حساب
      </button>
      <p className="hint mt-3" style={{ textAlign: 'center' }}>
        من غير حساب، بياناتك بتفضل على الجهاز ده بس.
      </p>
    </div>
  );
}

export default function App() {
  const state = useStore();
  const route = useHashRoute();
  const [tab, setTabState] = useState<Tab>(() => tabFromHash(window.location.hash) ?? 'today');
  const tabRef = useRef(tab);
  tabRef.current = tab;

  // التنقّل بين التابات بيدخل في تاريخ المتصفح، فزرار الرجوع في الفون بيرجع
  // للتاب اللي قبله واحد ورا التاني بدل ما يقفل التطبيق.
  const setTab = (id: Tab) => {
    if (id === tabRef.current) return;
    tabRef.current = id;
    setTabState(id);
    try {
      window.history.pushState({ tab: id }, '', TAB_HASH[id]);
    } catch {
      window.location.hash = TAB_HASH[id];
    }
  };

  useEffect(() => {
    // أول مدخل في التاريخ لازم يبقى معاه التاب الحالي، عشان أول رجوع يلاقي حاجة
    if (typeof window.history.state?.tab !== 'string') {
      try {
        window.history.replaceState(
          { ...(window.history.state ?? {}), tab: tabRef.current },
          '',
          window.location.hash || TAB_HASH[tabRef.current]
        );
      } catch {
        /* تجاهل */
      }
    }
    const sync = () => {
      const st = window.history.state as { tab?: Tab } | null;
      if (st && typeof st.tab === 'string' && TAB_ORDER.includes(st.tab)) {
        tabRef.current = st.tab;
        setTabState(st.tab);
        return;
      }
      const fromHash = tabFromHash(window.location.hash);
      if (fromHash) {
        tabRef.current = fromHash;
        setTabState(fromHash);
      }
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);
  const [editor, setEditor] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null });
  const [detail, setDetail] = useState<Habit | null>(null);
  const [quranJump, setQuranJump] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const warnedInexact = useRef(false);

  useEffect(() => {
    void initStore().then(() => sync.initAutoSync());
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

  // نسخة الخلفية: أي تغيير بيتساب للأندرويد يرفعه لما يكون فيه نت.
  useEffect(() => {
    if (!state.ready) return;
    void configureBackgroundSync();
    void pushBackgroundSnapshot(state);
  }, [state.ready, state.habits, state.entries, state.settings.quran]);

  // ودجت الشاشة الرئيسية: بنحدّثها مع أي تغيير في العادات أو التسجيلات.
  useEffect(() => {
    if (!state.ready) return;
    void pushWidget(state);
  }, [state.ready, state.habits, state.index, state.settings.prayer]);

  // إشعارات حقيقية على أندرويد: بنعيد الجدولة كل مرة التطبيق يفتح، فالتوقيت يفضل مطابق للمواقيت.
  useEffect(() => {
    // الجدولة مالهاش علاقة بإنه سجّل أو لأ: بتشتغل أول ما التطبيق يبقى جاهز
    if (!state.ready) return;
    void syncNativeReminders(state.settings.prayer).then((r) => {
      // أندرويد بيرفض المنبه الدقيق لو الإذن مقفول، والأذان ساعتها ممكن يتأخر
      if (r === 'inexact' && !warnedInexact.current) {
        warnedInexact.current = true;
        showToast('إذن المنبهات الدقيقة مقفول — الأذان ممكن يتأخر. صلّحه من الإعدادات');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ready, state.settings.prayer]);

  // كل مرة يرجع للتطبيق من الخلفية بنعيد التسليح — أرخص وأضمن من إننا نستنى الفتحة الجاية
  useEffect(() => {
    if (!state.ready) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNativeReminders(state.settings.prayer);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ready, state.settings.prayer]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = (msg: string, undo?: () => void) => setToast({ msg, undo });

  const onToggle = (habit: Habit) => {
    const date = todayKey();
    const prev = entryValue(habit.id, date);
    void toggleEntry(habit, date).then(() => {
      const now = entryValue(habit.id, date);
      if (now === 0 && prev > 0) showToast('اتشالت', () => void setEntryValue(habit.id, date, prev));
      else if (now > 0 && prev === 0) showToast(`${habit.name} ✓`, () => void setEntryValue(habit.id, date, prev));
    });
  };

  const onBump = (habit: Habit, delta: number) => {
    void bumpEntry(habit, todayKey(), delta);
  };

  const onDelete = (habit: Habit) => {
    if (window.confirm(`تمسح «${habit.name}» وكل تسجيلاتها؟ مش هينفع ترجع.`)) {
      void deleteHabit(habit.id).then(() => showToast('اتمسحت'));
    }
  };

  const onReset = () => {
    if (window.confirm('هتمسح كل العادات والتسجيلات وترجع للعادات الأساسية. متأكد؟')) {
      void resetEverything().then(() => {
        sync.signOut();
        showToast('ابدأ من جديد');
      });
    }
  };

  if (!state.ready) {
    return <div className="app"><div className="empty">بتحميل…</div></div>;
  }

  if (/^#\/wird$/.test(route)) {
    const quranHabit = state.habits.find((h) => h.kind === 'quran' && !h.deleted && !h.archived) ?? null;
    return (
      <WirdPage
        state={state}
        onBack={goHome}
        onDone={(readPages) => {
          if (quranHabit && entryValue(quranHabit.id, todayKey()) < Math.max(1, quranHabit.target)) {
            void toggleEntry(quranHabit, todayKey());
          }
          showToast(`تمام — خلصت ${readPages} صفحة من ٦٠٤`);
          goHome();
        }}
      />
    );
  }

  if (!state.settings.welcomed && !sync.signedInEmail() && sync.isConfigured()) {
    return <WelcomeScreen state={state} onToast={showToast} />;
  }

  const parsed = parseRoute(route);

  if (parsed.kind === 'qibla') {
    return (
      <div className="app tasbeeh-app">
        <QiblaPage onBack={goHome} />
      </div>
    );
  }

  if (parsed.kind === 'tasbeeh') {
    return (
      <div className="app tasbeeh-app">
        <TasbeehPage onBack={goHome} />
      </div>
    );
  }

  if (parsed.kind === 'adhkar') {
    const kind = parsed.set as AdhkarKind;
    const habit = parsed.habitId ? state.habits.find((h) => h.id === parsed.habitId) ?? null : null;
    return (
      <div className="app adhkar-app">
        <AdhkarPage
          kind={kind}
          doneLabel={habit ? `خلصت ${habit.name} ✓` : 'خلصت الورد ✓'}
          onBack={goHome}
          onDone={() => {
            if (habit && entryValue(habit.id, todayKey()) < Math.max(1, habit.target)) {
              void toggleEntry(habit, todayKey()).then(() => showToast(`اتسجلت: ${habit.name}`));
            } else {
              showToast('تمام، ربنا يتقبل');
            }
            goHome();
          }}
        />
      </div>
    );
  }

  return (
    <div className="app">
      <div className="topbar">
        <span className="brand"><span className="brand-mark">م</span> مُداومة</span>
        <span className="topbar-right">
          <button className="topbar-tasbeeh" onClick={() => navigate('#/qibla')} aria-label="القبلة">
            <QiblaIcon size={17} />
            <span>القبلة</span>
          </button>
          <button className="topbar-tasbeeh" onClick={() => navigate('#/tasbeeh')} aria-label="السبحة">
            <TasbeehIcon size={17} />
            <span>السبحة</span>
          </button>
          <span className="topbar-meta">{arabicDate(new Date()).split('،')[0]}</span>
        </span>
      </div>

      {tab === 'today' ? (
        <TodayScreen
          state={state}
          onToggle={onToggle}
          onBump={onBump}
          onOpen={setDetail}
          onAdd={() => setEditor({ open: true, habit: null })}
          onAccount={() => setTab('settings')}
          onQuickOpen={(h) => {
            if (h.kind === 'dhikr') {
              navigate(`#/adhkar/${kindForHabit(h.name)}?habit=${encodeURIComponent(h.id)}`);
            } else {
              navigate('#/wird');
            }
          }}
        />
      ) : null}
      {tab === 'quran' ? <QuranScreen state={state} onToast={showToast} jumpTo={quranJump} onJumpDone={() => setQuranJump(null)} /> : null}
      {tab === 'insights' ? <InsightsScreen state={state} /> : null}
      {tab === 'habits' ? (
        <HabitsScreen
          state={state}
          onEdit={(h) => setEditor({ open: true, habit: h })}
          onAdd={() => setEditor({ open: true, habit: null })}
          onMove={(h, d) => void moveHabit(h.id, d)}
          onArchive={(h) => void archiveHabit(h.id, !h.archived).then(() => showToast(h.archived ? 'رجعت' : 'اتوقفت'))}
          onDelete={onDelete}
        />
      ) : null}
      {tab === 'settings' ? <SettingsScreen state={state} onToast={showToast} onReset={onReset} /> : null}

      <nav className="tabbar" aria-label="التنقل">
        <div className="tabbar-inner">
          {([
            ['today', 'النهاردة', <IconToday key="i" />],
            ['quran', 'القرآن', <IconBook key="i" />],
            ['insights', 'الداشبورد', <IconChart key="i" />],
            ['habits', 'العادات', <IconList key="i" />],
            ['settings', 'الإعدادات', <IconGear key="i" />]
          ] as [Tab, string, ReactElement][]).map(([id, label, icon]) => (
            <button key={id} className="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {editor.open ? (
        <HabitEditor habit={editor.habit} onClose={() => setEditor({ open: false, habit: null })} onSaved={showToast} />
      ) : null}
      {detail ? (
        <HabitDetail
          habit={detail}
          state={state}
          onClose={() => setDetail(null)}
          onRead={(h) => {
            setDetail(null);
            navigate(`#/adhkar/${kindForHabit(h.name)}?habit=${encodeURIComponent(h.id)}`);
          }}
        />
      ) : null}
      {toast ? <Toast message={toast.msg} actionLabel={toast.undo ? 'رجّع' : undefined} onAction={toast.undo ? () => { toast.undo?.(); setToast(null); } : undefined} /> : null}
    </div>
  );
}
