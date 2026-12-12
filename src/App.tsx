import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  archiveHabit, bumpEntry, createHabit, deleteHabit, entryValue, exportData, importData,
  initStore, moveHabit, resetEverything, setEntryValue, toggleEntry, updateHabit, updateSettings,
  useStore, type AppState
} from './lib/store';
import {
  activeHabits, dayStat, habitStreak, habitSummary, overallStreak, rangeStats,
  weekdayAverages, weeklyTrend, weakestHabit
} from './lib/stats';
import { arabicDate, greeting, hijriDate, todayKey, WEEK_SHORT } from './lib/dates';
import { KIND_COLOR, KIND_LABEL, KINDS, type Habit, type HabitKind } from './lib/types';
import { Bars, Check, Heatmap, IconBook, IconChart, IconGear, IconList, IconToday, Ring, Sheet, Spark, Toast } from './components';
import { Glyph, GLYPH_KEYS } from './Glyph';
import * as sync from './lib/sync';
import { PrayerCard } from './PrayerCard';
import { QuranScreen } from './QuranScreen';
import { WirdPage } from './WirdPage';
import { AdhkarPage } from './AdhkarPage';
import { kindForHabit, type AdhkarKind } from './lib/adhkar';

type Tab = 'today' | 'quran' | 'insights' | 'habits' | 'settings';

function navigate(hash: string) {
  if (window.location.hash !== hash) window.location.hash = hash;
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

function HabitRow({ habit, state, onToggle, onBump, onOpen, onQuickOpen }: {
  habit: Habit; state: AppState;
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
                <Glyph name="flame" size={12} /> {streak.current} يوم
              </span>
            ) : (
              <span>لسه مبدأتش</span>
            )}
            {habit.kind === 'quran' ? (
              <>
                <i className="dot-sep" />
                <span className="num">قرأت {state.settings.quran?.readPages ?? 0} من 604</span>
              </>
            ) : habit.target > 1 ? (
              <>
                <i className="dot-sep" />
                <span className="num">{value}/{target}</span>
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
  const groups = useMemo(
    () => (['prayer', 'dhikr', 'quran', 'custom'] as HabitKind[])
      .map((kind) => ({ kind, list: habits.filter((h) => h.kind === kind) }))
      .filter((g) => g.list.length > 0),
    [habits]
  );
  const allDone = stat.total > 0 && stat.done === stat.total;

  return (
    <>
      <div className="hello">
        <h1>{greeting()}{state.settings.name ? ` يا ${state.settings.name}` : ''}</h1>
        <p>{arabicDate(new Date())} · {hijriDate(new Date())}</p>
      </div>

      <PrayerCard state={state} onToast={() => undefined} />

      {!sync.signedInEmail() ? (
        <button className="account-banner" onClick={onAccount} type="button">
          <span>سجل دخولك عشان بياناتك تتزامن بين الموبايل واللابتوب</span>
          <span className="account-cta">الحساب</span>
        </button>
      ) : null}

      <div className="card hero">
        <Ring pct={stat.pct} done={stat.done} total={stat.total} />
        <div className="hero-copy">
          <div className="hero-title">{allDone ? 'اليوم كامل ✓' : `فاضل ${stat.total - stat.done} من ${stat.total}`}</div>
          <div className="hero-sub">{allDone ? 'خلّصت كل حاجة النهاردة.' : 'كمّل اللي فاضل، والباقي بيبان في الداشبورد.'}</div>
          <div className="hero-chips">
            <span className="chip chip-brand"><Glyph name="flame" size={13} /> سلسلة {streak.current} يوم</span>
            <span className="chip chip-gold"><Glyph name="trophy" size={13} /> أطول سلسلة {streak.best}</span>
          </div>
        </div>
      </div>

      {groups.map((group) => {
        const doneCount = group.list.filter((h) => entryValue(h.id, today) >= Math.max(1, h.target)).length;
        return (
          <section className="section" key={group.kind}>
            <div className="section-head">
              <h2 className="section-title">{KIND_LABEL[group.kind]}</h2>
              <span className="section-count num">{doneCount} من {group.list.length}</span>
            </div>
            <div className="habit-list two">
              {group.list.map((habit) => (
                <HabitRow key={habit.id} habit={habit} state={state} onToggle={onToggle} onBump={onBump} onOpen={onOpen} onQuickOpen={onQuickOpen} />
              ))}
            </div>
          </section>
        );
      })}

      <button className="add-row" onClick={onAdd}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        ضيف عادة أو تاسك
      </button>
    </>
  );
}

function InsightsScreen({ state }: { state: AppState }) {
  const habits = activeHabits(state.habits);
  const streak = overallStreak(state.habits, state.index, state.settings.threshold);
  const days30 = rangeStats(state.habits, state.index, 30);
  const days84 = rangeStats(state.habits, state.index, 84);
  const active30 = days30.filter((d) => d.total > 0);
  const rate30 = days30.reduce((sum, d) => sum + d.pct, 0) / Math.max(1, active30.length);
  const perfect30 = days30.filter((d) => d.total > 0 && d.pct === 1).length;
  const weekdays = weekdayAverages(state.habits, state.index, 56);
  const trend = weeklyTrend(state.habits, state.index, 8);
  const summaries = habits.map((h) => habitSummary(h, state.index)).sort((a, b) => b.rate30 - a.rate30);
  const weak = weakestHabit(state.habits, state.index);
  const ranked = weekdays.filter((d) => d.n > 0).sort((a, b) => b.pct - a.pct);
  const bestDay = ranked[0];
  const worstDay = ranked[ranked.length - 1];
  const hasData = state.entries.some((e) => !e.deleted && e.value > 0);

  if (!habits.length) return <div className="empty">ضيف عادة الأول عشان تشوف التحليل.</div>;

  return (
    <>
      <div className="hello">
        <h1>الداشبورد</h1>
        <p>كل رقم محسوب من تسجيلاتك، مفيش تقديرات.</p>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="kpi-value num">{streak.current}<small>يوم</small></div><div className="kpi-label">سلسلة الالتزام الحالية</div></div>
        <div className="kpi"><div className="kpi-value num">{streak.best}<small>يوم</small></div><div className="kpi-label">أطول سلسلة</div></div>
        <div className="kpi"><div className="kpi-value num">{Math.round(rate30 * 100)}%</div><div className="kpi-label">التزام آخر ٣٠ يوم</div></div>
        <div className="kpi"><div className="kpi-value num">{perfect30}<small>يوم</small></div><div className="kpi-label">أيام كاملة في ٣٠ يوم</div></div>
      </div>

      <div className="igrid">
      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">آخر ١٢ أسبوع</h2><span className="panel-note">كل مربع يوم</span></div>
          <Heatmap days={days84} />
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">الالتزام حسب اليوم</h2><span className="panel-note">آخر ٨ أسابيع</span></div>
          <Bars data={weekdays.map((d, i) => ({ label: WEEK_SHORT[i], pct: d.pct }))} />
          <div className="stack-2 mt-4">
            {bestDay ? (
              <div className="callout" data-tone="good"><Glyph name="trophy" size={18} color="var(--gold)" />
                <span>أقوى يوم عندك <b>{bestDay.label}</b> بمتوسط <b className="num">{Math.round(bestDay.pct * 100)}%</b></span>
              </div>
            ) : null}
            {worstDay && worstDay !== bestDay ? (
              <div className="callout" data-tone="warn"><Glyph name="warning" size={18} />
                <span>أضعف يوم <b>{worstDay.label}</b> بمتوسط <b className="num">{Math.round(worstDay.pct * 100)}%</b>. جرّب تخفف فيه أو تحضّر قبله.</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">الترند الأسبوعي</h2><span className="panel-note">متوسط الالتزام كل أسبوع</span></div>
          <Bars data={trend.map((t, i) => ({ label: i === trend.length - 1 ? 'الآن' : `-${trend.length - 1 - i}`, pct: t.pct }))} />
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">كل عادة لوحدها</h2><span className="panel-note">آخر ٣٠ يوم</span></div>
          {summaries.map((s) => (
            <div className="hrow" key={s.habit.id}>
              <div>
                <div className="hrow-name"><Glyph name={s.habit.icon} size={15} color={s.habit.color} />{s.habit.name}</div>
                <div className="hrow-sub">{s.rate30 >= 0.8 ? 'ثابت عليها' : s.rate30 >= 0.5 ? 'متوسطة' : 'محتاجة تركيز'}</div>
              </div>
              <div className="hrow-stats">
                <Spark values={s.spark} />
                <div className="stat"><b>{s.current}</b><span>حالي</span></div>
                <div className="stat"><b>{s.best}</b><span>أطول</span></div>
                <div className="stat"><b>{Math.round(s.rate30 * 100)}%</b><span>٣٠ يوم</span></div>
              </div>
            </div>
          ))}
        </div>
      </section>
      </div>

      {weak && hasData ? (
        <section className="section">
          <div className="callout" data-tone="warn"><Glyph name="target" size={18} />
            <span>أضعف عادة عندك <b>{weak.habit.name}</b> بنسبة <b className="num">{Math.round(weak.rate30 * 100)}%</b> في آخر ٣٠ يوم. لو صعبة، صغّر الهدف بدل ما تسيبها.</span>
          </div>
        </section>
      ) : null}






      <p className="hint mt-4">
        اليوم المنتظم = {Math.round(state.settings.threshold * 100)}% أو أكتر من عادات اليوم، وتقدر تغيّرها من الإعدادات.
      </p>
    </>
  );
}

function HabitsScreen({ state, onEdit, onAdd, onMove, onArchive, onDelete }: {
  state: AppState; onEdit: (h: Habit) => void; onAdd: () => void;
  onMove: (h: Habit, d: -1 | 1) => void; onArchive: (h: Habit) => void; onDelete: (h: Habit) => void;
}) {
  const habits = [...state.habits].sort((a, b) => a.sort - b.sort);
  return (
    <>
      <div className="hello">
        <h1>العادات</h1>
        <p>رتّبها، عدّل الأهداف، أو وقّف اللي مش محتاجه من غير ما تمسح تاريخه.</p>
      </div>
      <div className="habit-list">
        {habits.map((h) => (
          <div className="habit" key={h.id} data-done={false} style={{ opacity: h.archived ? 0.55 : 1 }}>
            <span className="habit-icon" style={{ color: h.color }}><Glyph name={h.icon} size={19} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="habit-name" style={{ display: 'block' }}>{h.name}</span>
              <span className="habit-meta">
                {KIND_LABEL[h.kind]}{h.target > 1 ? <span className="num"> · {h.target} في اليوم</span> : null}{h.archived ? <span> · موقوفة</span> : null}
              </span>
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="icon-btn" onClick={() => onMove(h, -1)} aria-label="لأعلى">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 15l-6-6-6 6" /></svg>
              </button>
              <button className="icon-btn" onClick={() => onMove(h, 1)} aria-label="لأسفل">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
              </button>
              <button className="icon-btn" onClick={() => onEdit(h)} aria-label="تعديل">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
              </button>
              <button className="icon-btn" onClick={() => onArchive(h)} aria-label={h.archived ? 'رجّعها' : 'وقّفها'}>
                {h.archived
                  ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 12h14" /></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h10" /></svg>}
              </button>
              <button className="icon-btn" onClick={() => onDelete(h)} aria-label="مسح" style={{ color: 'var(--danger)' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg>
              </button>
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
            <button key={n} type="button" className="num" aria-pressed={target === n} onClick={() => setTarget(n)}>{n}</button>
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
        <div className="kpi"><div className="kpi-value num">{s.current}</div><div className="kpi-label">سلسلة حالية</div></div>
        <div className="kpi"><div className="kpi-value num">{s.best}</div><div className="kpi-label">أطول سلسلة</div></div>
        <div className="kpi"><div className="kpi-value num">{Math.round(avg90 * 100)}%</div><div className="kpi-label">٩٠ يوم</div></div>
      </div>
      <div className="mt-4"><Heatmap days={days} /></div>
      {habit.kind === 'dhikr' ? (
        <button className="btn btn-primary btn-block mt-4" onClick={() => onRead(habit)}>
          افتح {kindForHabit(habit.name) === 'evening' ? 'أذكار المساء' : 'أذكار الصباح'}
        </button>
      ) : null}
      <p className="hint mt-4">الهدف اليومي: {habit.target} · النوع: {KIND_LABEL[habit.kind]}</p>
    </Sheet>
  );
}

function SyncPanel({ state, onToast }: { state: AppState; onToast: (m: string) => void }) {
  const [url, setUrl] = useState(state.settings.sync.url);
  const [key, setKey] = useState(state.settings.sync.anonKey);
  const [email, setEmail] = useState(state.settings.sync.email);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [showSql, setShowSql] = useState(false);
  const signedIn = sync.signedInEmail();
  const configured = sync.isConfigured();

  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label);
    setError('');
    try {
      onToast(await fn());
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'حصل خطأ';
      setError(/permission denied/i.test(msg) ? `${msg} — شغّل سكريبت الصلاحيات (SQL) تاني من الأول.` : msg);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="section">
      <div className="panel">
        <div className="panel-head">
          <h2 className="panel-title">المزامنة بين الموبايل واللابتوب</h2>
          <span className="panel-note">اختياري · مجاني</span>
        </div>

        {!configured ? (
          <>
            <p className="hint">
              التطبيق شغال على الجهاز لوحده من غير أي حساب. عشان نفس العادات تبان على الموبايل واللابتوب مع بعض، اربطه بمشروع
              Supabase مجاني (٥٠٠ ميجا ومستخدمين مجانًا للأبد، من غير كارت).
            </p>
            <ol className="hint mt-3" style={{ paddingInlineStart: 18 }}>
              <li>اعمل مشروع على supabase.com.</li>
              <li>افتح SQL Editor، الصق السكريبت ده وشغّله.</li>
              <li>من Project Settings → API انسخ الـProject URL والـanon key.</li>
              <li>حطهم تحت، وبعدها سجّل دخول بنفس الإيميل على الجهازين.</li>
            </ol>
            <button className="btn btn-ghost btn-sm mt-3" onClick={() => setShowSql((v) => !v)}>
              {showSql ? 'اقفل السكريبت' : 'اعرض سكريبت SQL'}
            </button>
            {showSql ? (
              <div className="mt-3">
                <pre className="mono">{sync.SETUP_SQL}</pre>
                <button
                  className="btn btn-ghost btn-sm mt-3"
                  onClick={() => {
                    navigator.clipboard?.writeText(sync.SETUP_SQL).then(
                      () => onToast('اتنسخ'),
                      () => onToast('النسخ مش متاح، اختاره بإيدك')
                    );
                  }}
                >
                  انسخ السكريبت
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        <div className="mt-4">
          <label className="field">
            <span className="field-label">Project URL</span>
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" dir="ltr" />
          </label>
          <label className="field">
            <span className="field-label">anon public key</span>
            <input className="input" value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJhbGciOi..." dir="ltr" />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => run('config', async () => {
              await updateSettings({ sync: { url: url.trim().replace(/\/+$/, ''), anonKey: key.trim(), email: email.trim() } });
              return 'اتحفظت الإعدادات';
            })} disabled={busy !== ''}>احفظ</button>
            <button className="btn btn-ghost btn-sm" onClick={() => run('test', () => sync.testConnection())} disabled={!url || !key || busy !== ''}>
              {busy === 'test' ? 'بجرّب…' : 'اختبر الاتصال'}
            </button>
          </div>
        </div>

        {configured ? (
          signedIn ? (
            <div className="mt-4">
              <div className="row-between">
                <span className="hint">مسجل دخول: <b dir="ltr">{signedIn}</b></span>
                <span className="hint">{state.settings.lastSyncAt ? `آخر مزامنة ${new Date(state.settings.lastSyncAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', numberingSystem: 'latn' })}` : 'لسه مزامنة أولى'}</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }} className="mt-3">
                <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => run('sync', async () => {
                  const r = await sync.syncNow();
                  return `اتزامن: ${r.pulled} جديد من السحابة`;
                })} disabled={busy !== ''}>
                  {busy === 'sync' ? 'بزامن…' : 'زامن دلوقتي'}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => { sync.signOut(); onToast('اتسجل خروج'); }}>خروج</button>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <label className="field">
                <span className="field-label">الإيميل</span>
                <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" dir="ltr" autoComplete="email" />
              </label>
              <label className="field">
                <span className="field-label">الباسورد</span>
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" dir="ltr" autoComplete="current-password" />
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => run('signin', async () => {
                  await updateSettings({ sync: { email: email.trim() } });
                  await sync.signIn(email.trim(), password);
                  const r = await sync.syncNow();
                  return `دخلت واتزامن: ${r.pulled} جديد`;
                })} disabled={!email || !password || busy !== ''}>
                  {busy === 'signin' ? 'بدخل…' : 'دخول ومزامنة'}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => run('signup', async () => {
                  await updateSettings({ sync: { email: email.trim() } });
                  return sync.signUp(email.trim(), password);
                })} disabled={!email || password.length < 6 || busy !== ''}>
                  حساب جديد
                </button>
              </div>
              <p className="hint mt-3">لو Supabase بيطلب تأكيد الإيميل، أكّده من الرسالة وبعدها ادخل.</p>
            </div>
          )
        ) : null}

        {error ? <div className="callout mt-3" data-tone="warn"><span>⚠️</span><span>{error}</span></div> : null}
      </div>
    </section>
  );
}

function SettingsScreen({ state, onToast, onReset }: { state: AppState; onToast: (m: string) => void; onReset: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [nameDraft, setNameDraft] = useState(state.settings.name);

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
        <p>كل حاجة محفوظة على جهازك، ومفيش أي بيانات بتطلع منه غير لو فعّلت المزامنة.</p>
      </div>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">الشكل</h2></div>
          <label className="field">
            <span className="field-label">اسمك (يظهر في الترحيب)</span>
            <input
              className="input"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => void updateSettings({ name: nameDraft.trim() })}
              placeholder="زيد"
            />
          </label>
          <div className="field">
            <span className="field-label">الثيم</span>
            <div className="seg">
              <button type="button" aria-pressed={state.settings.theme === 'dark'} onClick={() => void updateSettings({ theme: 'dark' })}>ليلي</button>
              <button type="button" aria-pressed={state.settings.theme === 'light'} onClick={() => void updateSettings({ theme: 'light' })}>نهاري</button>
            </div>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <span className="field-label">اليوم المنتظم = كام في المية من عادات اليوم</span>
            <div className="seg">
              {[0.5, 0.7, 1].map((t) => (
                <button key={t} type="button" className="num" aria-pressed={state.settings.threshold === t} onClick={() => void updateSettings({ threshold: t })}>
                  {Math.round(t * 100)}%
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <SyncPanel state={state} onToast={onToast} />

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">البيانات</h2><span className="panel-note">{state.entries.length} تسجيل</span></div>
          <div className="stack-2">
            <button className="btn btn-ghost btn-block" onClick={doExport}>نزّل نسخة احتياطية (JSON)</button>
            <button className="btn btn-ghost btn-block" onClick={() => fileRef.current?.click()}>ارجع من نسخة احتياطية</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void doImport(f);
              e.target.value = '';
            }} />
            <button className="btn btn-danger btn-block" onClick={onReset}>امسح كل حاجة وابدأ من الأول</button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="panel-head"><h2 className="panel-title">تثبيت التطبيق</h2></div>
          <p className="hint">
            أندرويد (Chrome): من قائمة المتصفح ⋮ اختار «تثبيت التطبيق» أو «إضافة للشاشة الرئيسية».
            <br />
            آيفون (Safari): زرار المشاركة □↑ ثم «إضافة إلى الشاشة الرئيسية».
            <br />
            لابتوب: فيه أيقونة تثبيت في عنوان المتصفح.
          </p>
        </div>
      </section>

      <p className="hint mt-4">مُداومة · نسخة ١.٠ · البيانات على جهازك في IndexedDB، ومش بتطلع لأي حد.</p>
    </>
  );
}

export default function App() {
  const state = useStore();
  const route = useHashRoute();
  const [tab, setTab] = useState<Tab>('today');
  const [editor, setEditor] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null });
  const [detail, setDetail] = useState<Habit | null>(null);
  const [quranJump, setQuranJump] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);

  useEffect(() => {
    void initStore().then(() => sync.initAutoSync());
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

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
        onBack={() => window.history.back()}
        onDone={(readPages) => {
          if (quranHabit && entryValue(quranHabit.id, todayKey()) < Math.max(1, quranHabit.target)) {
            void toggleEntry(quranHabit, todayKey());
          }
          showToast(`تمام — خلصت ${readPages} صفحة من ٦٠٤`);
          window.history.back();
        }}
      />
    );
  }

  const routeMatch = /^#\/adhkar\/(morning|evening)(?:\?habit=([^&]+))?$/.exec(route);
  if (routeMatch) {
    const kind = routeMatch[1] as AdhkarKind;
    const habitId = routeMatch[2] ? decodeURIComponent(routeMatch[2]) : null;
    const habit = habitId ? state.habits.find((h) => h.id === habitId) ?? null : null;
    return (
      <div className="app adhkar-app">
        <AdhkarPage
          kind={kind}
          doneLabel={habit ? `خلصت ${habit.name} ✓` : 'خلصت الورد ✓'}
          onBack={() => window.history.back()}
          onDone={() => {
            if (habit && entryValue(habit.id, todayKey()) < Math.max(1, habit.target)) {
              void toggleEntry(habit, todayKey()).then(() => showToast(`اتسجلت: ${habit.name}`));
            } else {
              showToast('تمام، ربنا يتقبل');
            }
            window.history.back();
          }}
        />
      </div>
    );
  }

  return (
    <div className="app">
      <div className="topbar">
        <span className="brand"><span className="brand-mark">م</span> مُداومة</span>
        <span className="topbar-meta">{arabicDate(new Date()).split('،')[0]}</span>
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
