import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import { CountUp, Duration, EASE, Menu, PaneMeter, Segmented } from "../components/ui";
import { api } from "../lib/api";
import { count, formatNumber, locale, pick, t } from "../lib/i18n";
import { MILESTONES } from "../lib/langs";
import { GOALS, studyTime } from "../lib/progress";
import { useApp, useLang } from "../lib/store";
import type { DayStat, Span, Stats, Streak } from "../lib/types";

type Period = "day" | "week" | "month" | "total";
type Metric = "learn" | "words" | "listen" | "known";

const dayDate = (s: string) => new Date(s + "T12:00:00");
const active = (d: DayStat) => d.learn_secs > 0 || d.words_read > 0 || d.listen_secs > 0 || d.lingqs > 0 || d.known_added > 0;

/** Valeur d'une mesure sur un jour ou une période. */
function valueOf(x: DayStat | Span, m: Metric): number {
  return m === "learn" ? x.learn_secs : m === "words" ? x.words_read : m === "listen" ? x.listen_secs : x.known_added;
}

/** Valeur d'une mesure en texte (durée ou nombre de mots). */
function formatValue(v: number, m: Metric): string {
  if (m === "learn" || m === "listen") return studyTime(v);
  if (m === "known") return count(v, "mot connu", "mots connus", "known word", "known words");
  return count(v, "mot", "mots", "word", "words");
}

export function Progress() {
  const lang = useLang();
  const why = useApp((s) => (s.settings.user_why ?? "").trim());
  const [st, setSt] = useState<Stats | null>(null);
  const [period, setPeriod] = useState<Period>("day");
  const [metric, setMetric] = useState<Metric>("learn");

  const load = useCallback(async () => {
    try {
      const s = await api().stats(lang);
      setSt(s);
      // l'anneau de la barre suit (mots connus, série)
      useApp.setState({ knownCount: s.known, streak: s.streak });
    } catch {
      /* base occupée : la vue garde ce qu'elle montrait */
    }
  }, [lang]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="titlebar drag" data-tauri-drag-region />
    <div className="view progress-view">
      <div className="view-inner">
        <header className="page-head">
          <div>
            <h1>{t("Progrès", "Progress")}</h1>
            {/* ce qui fait apprendre, choisi dans le profil : un rappel, pour soi */}
            {why && <p>{why}</p>}
          </div>
        </header>

        <Today st={st} onGoal={load} />

        <div className="period-head">
          <h2>{periodTitle(period)}</h2>
          <Segmented<Period>
            id="progress-period"
            label={t("Période", "Period")}
            value={period}
            onChange={setPeriod}
            options={[
              { value: "day", label: t("Jour", "Day") },
              { value: "week", label: t("Semaine", "Week") },
              { value: "month", label: t("Mois", "Month") },
              { value: "total", label: t("Total", "All time") },
            ]}
          />
        </div>

        <PeriodFigures st={st} period={period} metric={metric} setMetric={setMetric} />
        <ActivityChart st={st} period={period} metric={metric} />

        <div className="progress-duo">
          <KnownWords st={st} />
          <Facade st={st} />
        </div>
      </div>
    </div>
    </>
  );
}

function periodTitle(p: Period): string {
  return p === "day" ? t("Aujourd'hui", "Today") : p === "week" ? t("Cette semaine", "This week") : p === "month" ? t("Ce mois-ci", "This month") : t("Depuis le début", "All time");
}

// ---------- la semaine et l'objectif du jour ----------

/** Sept fenêtres pour la semaine : chacune se remplit de lumière jusqu'à l'objectif. */
function Today({ st, onGoal }: { st: Stats | null; onGoal(): Promise<void> }) {
  const setSetting = useApp((s) => s.setSetting);
  const [menu, setMenu] = useState(false);
  const streak: Streak = st?.streak ?? { current: 0, best: 0, today_done: false, goal_min: 10, today_secs: 0 };
  const left = Math.max(60, streak.goal_min * 60 - streak.today_secs);

  const chooseGoal = async (m: number) => {
    setMenu(false);
    await setSetting("daily_goal", String(m));
    await onGoal();
  };

  return (
    <section className="dayhead" data-tour="streak">
      <div className="dayhead-fig">
        <strong className="num">
          <CountUp value={streak.current} duration={700} />
        </strong>
        <span>{pick(streak.current, "jour de suite", "jours de suite", "day in a row", "days in a row")}</span>
        {streak.best > streak.current && <span className="muted num">{t(`Record : ${streak.best}`, `Best: ${streak.best}`)}</span>}
      </div>
      <Week days={st?.days ?? []} goal={streak.goal_min * 60} />
      <div className="dayhead-goal">
        <strong className="num">
          <Duration secs={streak.today_secs} />
        </strong>
        <span>{streak.today_done ? t("Objectif atteint", "Goal reached") : t(`Encore ${studyTime(left)}`, `${studyTime(left)} to go`)}</span>
        <Menu
          open={menu}
          onClose={() => setMenu(false)}
          align="right"
          anchor={
            <button className="text-btn goal-pick" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu}>
              {t(`${streak.goal_min} min par jour`, `${streak.goal_min} min a day`)}
              <Icon name="chevron" size={14} />
            </button>
          }
        >
          {GOALS.map((m) => (
            <button key={m} className="menu-item" role="menuitem" onClick={() => void chooseGoal(m)}>
              <span style={{ flex: 1 }}>{t(`${m} min par jour`, `${m} min a day`)}</span>
              {m === streak.goal_min && <Icon name="check" size={16} />}
            </button>
          ))}
        </Menu>
      </div>
    </section>
  );
}

function Week({ days, goal }: { days: DayStat[]; goal: number }) {
  const week = days.length ? days.slice(Math.floor((days.length - 1) / 7) * 7) : [];
  const names = useMemo(() => {
    const f = new Intl.DateTimeFormat(locale(), { weekday: "short" });
    // 1er janvier 2024 : un lundi
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(2024, 0, 1 + i, 12)).replace(".", ""));
  }, []);
  const long = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="week" role="list" aria-label={t("Cette semaine", "This week")}>
      {names.map((n, i) => {
        const d = week[i];
        const isToday = !!d && i === week.length - 1;
        const share = !d ? 0 : d.goal_met ? 1 : active(d) ? Math.min(0.92, Math.max(0.08, d.learn_secs / Math.max(1, goal))) : 0;
        const tip = d ? `${long.format(dayDate(d.day))} · ${studyTime(d.learn_secs)}` : undefined;
        return (
          <div key={i} className={`wday ${!d ? "future" : ""} ${d?.goal_met ? "met" : ""} ${isToday ? "today" : ""}`} role="listitem" title={tip}>
            <span className="wday-pane">
              <motion.i style={{ height: `${share * 100}%` }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.1 + i * 0.04, duration: 0.5, ease: EASE }} />
            </span>
            <span className="wday-name">{n}</span>
          </div>
        );
      })}
    </div>
  );
}

// ---------- chiffres de la période ----------

/** Les quatre mesures ; en toucher une la dessine dans le graphique. */
function PeriodFigures({ st, period, metric, setMetric }: { st: Stats | null; period: Period; metric: Metric; setMetric(m: Metric): void }) {
  const p = st?.periods;
  const span = p ? (period === "day" ? p.today : period === "week" ? p.week : period === "month" ? p.month : p.total) : null;
  const prev = p ? (period === "day" ? p.yesterday : period === "week" ? p.last_week : period === "month" ? p.last_month : null) : null;
  const prevLabel = period === "day" ? t("hier", "yesterday") : period === "week" ? t("la semaine dernière", "last week") : t("le mois dernier", "last month");

  const sub = (m: Metric): string => {
    if (!span) return "";
    const short = (v: number) => (m === "learn" || m === "listen" ? studyTime(v) : formatNumber(Math.round(v)));
    if (prev) return `${short(valueOf(prev, m))} ${prevLabel}`;
    if (!span.active_days) return "";
    return t(`${short(valueOf(span, m) / span.active_days)} par jour actif`, `${short(valueOf(span, m) / span.active_days)} per active day`);
  };

  const cards: { m: Metric; label: string; value: ReactNode }[] = [
    { m: "learn", label: t("En leçon", "In lessons"), value: <Duration secs={span?.learn_secs ?? 0} /> },
    { m: "words", label: t("Mots lus", "Words read"), value: <CountUp value={span?.words_read ?? 0} /> },
    { m: "listen", label: t("Écoute", "Listening"), value: <Duration secs={span?.listen_secs ?? 0} /> },
    { m: "known", label: t("Mots appris", "Words learned"), value: <CountUp value={span?.known_added ?? 0} /> },
  ];

  return (
    <div className="figures" role="tablist" aria-label={t("Mesure", "Measure")}>
      {cards.map((c) => (
        <button key={c.m} role="tab" aria-selected={metric === c.m} className={`figure ${metric === c.m ? "on" : ""}`} onClick={() => setMetric(c.m)}>
          <span>{c.label}</span>
          <strong className="num">{c.value}</strong>
          <span className="figure-sub num">{sub(c.m)}</span>
          {metric === c.m && <motion.i layoutId="figure-line" className="figure-line" transition={{ duration: 0.28, ease: EASE }} />}
        </button>
      ))}
    </div>
  );
}

// ---------- graphique ----------

function ActivityChart({ st, period, metric }: { st: Stats | null; period: Period; metric: Metric }) {
  const DAY = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short" });
  const MONTH = new Intl.DateTimeFormat(locale(), { month: "short" });
  const MONTH_YEAR = new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" });

  const bars = useMemo(() => {
    if (!st) return [];
    if (period === "day")
      return st.days.slice(-30).map((d) => ({ key: d.day, value: valueOf(d, metric), tip: DAY.format(dayDate(d.day)), axis: DAY.format(dayDate(d.day)) }));
    if (period === "week")
      return st.weeks.map((w) => ({
        key: w.start,
        value: valueOf(w, metric),
        tip: t(`Semaine du ${DAY.format(dayDate(w.start))}`, `Week of ${DAY.format(dayDate(w.start))}`),
        axis: DAY.format(dayDate(w.start)),
      }));
    // depuis le début : à partir du premier mois actif (six barres au moins)
    const first = st.months.findIndex((m) => m.active_days > 0);
    const months = period === "month" ? st.months.slice(-12) : st.months.slice(Math.max(0, Math.min(first < 0 ? Infinity : first, st.months.length - 6)));
    return months.map((m) => ({ key: m.start, value: valueOf(m, metric), tip: MONTH_YEAR.format(dayDate(m.start)), axis: MONTH.format(dayDate(m.start)) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st, period, metric]);

  const goalLine = period === "day" && metric === "learn" && st ? st.streak.goal_min * 60 : 0;
  const floor = metric === "words" ? 50 : metric === "known" ? 10 : 600;
  const max = Math.max(floor, goalLine * 1.15, ...bars.map((b) => b.value));
  const total = bars.reduce((s, b) => s + b.value, 0);
  const title =
    period === "day"
      ? t("Les 30 derniers jours", "The last 30 days")
      : period === "week"
        ? t("Les 12 dernières semaines", "The last 12 weeks")
        : period === "month"
          ? t("Les 12 derniers mois", "The last 12 months")
          : t("Mois par mois", "Month by month");
  const lastAxis = period === "day" ? t("Aujourd'hui", "Today") : period === "week" ? t("Cette semaine", "This week") : t("Ce mois-ci", "This month");

  return (
    <section className="chart">
      <div
        key={`${period}-${metric}`}
        className={`bars n${bars.length > 20 ? "many" : "few"} ${goalLine ? "goal" : ""}`}
        style={{ gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`${title} · ${formatValue(total, metric)}`}
      >
        {goalLine > 0 && (
          <div className="goal-line" style={{ bottom: `${(goalLine / max) * 100}%` }}>
            <span>{t(`${Math.round(goalLine / 60)} min`, `${Math.round(goalLine / 60)} min`)}</span>
          </div>
        )}
        {bars.map((b, i, arr) => (
          <div key={b.key} className={`col ${i === arr.length - 1 ? "now" : ""}`} data-tip={`${b.tip} · ${formatValue(b.value, metric)}`}>
            <motion.i
              className={`b ${b.value > 0 ? "has" : ""} ${goalLine && b.value >= goalLine ? "met" : ""}`}
              style={{ height: `${Math.max(2, (Math.max(0, b.value) / max) * 100)}%` }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ delay: Math.min(0.3, i * (0.3 / Math.max(1, arr.length))), duration: 0.5, ease: EASE }}
            />
          </div>
        ))}
      </div>
      {bars.length > 0 && (
        <div className="bars-axis">
          <span>{bars[0].axis}</span>
          <span className="num">{t(`${formatValue(total, metric)} en tout`, `${formatValue(total, metric)} in total`)}</span>
          <span>{lastAxis}</span>
        </div>
      )}
    </section>
  );
}

// ---------- mots connus ----------

function KnownWords({ st }: { st: Stats | null }) {
  const go = useApp((s) => s.go);
  const known = st?.known ?? 0;
  const next = MILESTONES.find((m) => m.words > known) ?? MILESTONES[MILESTONES.length - 1];
  const prevIdx = MILESTONES.indexOf(next) - 1;
  const from = prevIdx >= 0 ? MILESTONES[prevIdx].words : 0;
  const pct = Math.min(100, ((known - from) / Math.max(1, next.words - from)) * 100);
  const rows: [string, number][] = [
    [t("À l'étude", "Learning"), st?.learning ?? 0],
    [t("Expressions", "Phrases"), st?.phrases ?? 0],
    [t("Leçons", "Lessons"), st?.lessons ?? 0],
  ];
  return (
    <section className="known">
      <h2>{t("Mots connus", "Known words")}</h2>
      <button className="known-fig num" onClick={() => go("vocab")} aria-label={t("Voir les mots", "See the words")}>
        <CountUp value={known} duration={900} />
      </button>
      <div className="known-next">
        <PaneMeter value={pct} of={20} />
        <span className="num">
          {t(`${formatNumber(Math.max(0, next.words - known))} avant « ${next.label} »`, `${formatNumber(Math.max(0, next.words - known))} until “${next.label}”`)}
        </span>
      </div>
      <dl className="facts">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="num">{formatNumber(v)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ---------- la façade ----------

/** Intensité d'un jour : 0 rien, 1-2 un peu, 3 objectif atteint, 4 le double de l'objectif. */
function level(d: DayStat, goal: number): number {
  if (!active(d)) return 0;
  if (d.goal_met) return d.learn_secs >= goal * 2 ? 4 : 3;
  return d.learn_secs >= goal / 2 ? 2 : 1;
}

/** Vingt-six semaines, une façade : chaque jour est une fenêtre, éclairée selon le temps passé. */
function Facade({ st }: { st: Stats | null }) {
  const goal = (st?.streak.goal_min ?? 10) * 60;
  const days = st?.days ?? [];
  const weeks: DayStat[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const MONTH = new Intl.DateTimeFormat(locale(), { month: "short" });
  const LONG = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" });
  const names = useMemo(() => {
    const f = new Intl.DateTimeFormat(locale(), { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, i) => (i % 2 === 0 ? f.format(new Date(2024, 0, 1 + i, 12)) : ""));
  }, []);
  const activeDays = st?.periods.total.active_days ?? 0;
  const rec = st?.records;
  const DAY = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short" });

  return (
    <section className="facade">
      <h2>{t("26 semaines", "26 weeks")}</h2>
      <div className="cal" style={{ ["--weeks" as string]: Math.max(1, weeks.length) }}>
        <span />
        <div className="cal-months">
          {weeks.map((w, i) => {
            const m = w[0] ? dayDate(w[0].day).getMonth() : -1;
            const before = i > 0 && weeks[i - 1][0] ? dayDate(weeks[i - 1][0].day).getMonth() : -2;
            return <span key={i}>{m !== before && i < weeks.length - 1 ? MONTH.format(dayDate(w[0].day)) : ""}</span>;
          })}
        </div>
        <div className="cal-names">
          {names.map((n, i) => (
            <span key={i}>{n}</span>
          ))}
        </div>
        <div className="cal-grid" role="img" aria-label={t("Activité jour par jour sur 26 semaines", "Day-by-day activity over 26 weeks")}>
          {weeks.map((w, wi) => (
            <div key={wi} className="cal-week">
              {Array.from({ length: 7 }, (_, di) => {
                const d = w[di];
                if (!d) return <span key={di} className="cal-day empty" />;
                const lv = level(d, goal);
                const isToday = wi === weeks.length - 1 && di === w.length - 1;
                const tip = `${LONG.format(dayDate(d.day))} · ${
                  active(d)
                    ? [d.learn_secs ? studyTime(d.learn_secs) : "", d.words_read ? count(d.words_read, "mot lu", "mots lus", "word read", "words read") : ""].filter(Boolean).join(", ") ||
                      t("un peu d'activité", "a little activity")
                    : t("rien", "nothing")
                }`;
                return <span key={di} className={`cal-day l${lv} ${isToday ? "today" : ""}`} data-tip={tip} />;
              })}
            </div>
          ))}
        </div>
      </div>
      <dl className="facts">
        <div>
          <dt>{t("Jours actifs", "Active days")}</dt>
          <dd className="num">{formatNumber(activeDays)}</dd>
        </div>
        <div>
          <dt>{t("Plus longue série", "Longest streak")}</dt>
          <dd className="num">{count(st?.streak.best ?? 0, "jour", "jours", "day", "days")}</dd>
        </div>
        <div>
          <dt>{rec?.learn_day ? t(`Meilleure journée, le ${DAY.format(dayDate(rec.learn_day))}`, `Best day, ${DAY.format(dayDate(rec.learn_day))}`) : t("Meilleure journée", "Best day")}</dt>
          <dd className="num">{studyTime(rec?.learn_secs ?? 0)}</dd>
        </div>
      </dl>
    </section>
  );
}
