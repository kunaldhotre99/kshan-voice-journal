"use client";

import { useMemo, useState } from "react";
import { dailySeries, topMoods, topThemes, weeklyInsight } from "@/lib/trends";
import type { DayPoint } from "@/lib/trends";
import type { Entry, Mood } from "@/lib/types";
import { MOOD_COLOR, MOOD_LIFT } from "@/lib/types";

export function TrendsScreen({
  entries,
  now,
  onClear,
  onOpen,
  signedIn,
}: {
  entries: Entry[];
  now: Date;
  onClear: () => void;
  onOpen: (id: string) => void;
  signedIn?: boolean;
}) {
  const [days, setDays] = useState<7 | 30>(7);
  const [armedClear, setArmedClear] = useState(false);
  const series = useMemo(() => dailySeries(entries, now, days), [entries, now, days]);
  const rangedIds = useMemo(() => new Set(series.filter((point) => point.count > 0).map((point) => point.key)), [series]);
  const inWindow = entries.filter((entry) => rangedIds.has(dayKeyOf(entry.createdAt)));
  const moods = topMoods(inWindow);
  const themes = topThemes(inWindow).slice(0, 5);
  const insight = weeklyInsight(entries, now, days);
  const maxMood = moods[0]?.count ?? 1;
  const livedDays = series.filter((point) => point.count > 0).length;

  return (
    <section className="screen" data-screen="trends">
      <p className="eyebrow">Trends</p>
      <h1 className="display">How the days have felt.</h1>
      {entries.length > 0 && (
        <div className="seg" role="tablist">
          <button type="button" className={days === 7 ? "on" : ""} onClick={() => setDays(7)}>7 days</button>
          <button type="button" className={days === 30 ? "on" : ""} onClick={() => setDays(30)}>30 days</button>
        </div>
      )}

      {inWindow.length === 0 ? (
        <div className="card empty-card">
          <p className="kicker">{entries.length === 0 ? "A quiet start" : "This stretch"}</p>
          <p className="empty-title">{entries.length === 0 ? "The week is still open." : "Nothing from these days yet."}</p>
          <p>
            {entries.length === 0
              ? "Speak or write one moment, and the first mark will land here. A few days together is enough to see how the time has felt."
              : signedIn
                ? "A moment today would start the line again. The days you already kept are still with your account."
                : "A moment today would start the line again. The days you already kept are still in your journal."}
          </p>
        </div>
      ) : (
        <>
      <div className="card">
        <Chart points={series} />
        {livedDays === 1 ? <p className="chart-caption">One day is marked. The rest of this stretch is still open.</p> : null}
      </div>

      <div className="insight">
        <p className="kicker">This stretch</p>
        <p>{insight}</p>
      </div>
        </>
      )}

      {inWindow.length > 0 && (
        <>
          <p className="section-label">Top moods</p>
          <div className="bars">
            {moods.map((row) => (
              <div key={row.mood} className="bar-row">
                <span>{row.mood}</span>
                <i>
                  <b style={{ width: `${(row.count / maxMood) * 100}%`, background: MOOD_COLOR[row.mood] }} />
                </i>
                <em>{row.count}</em>
              </div>
            ))}
          </div>

          {themes.length > 0 && (
            <>
              <p className="section-label">Recurring themes</p>
              <div className="pills">
                {themes.map((theme) => (
                  <span key={theme.theme} className="pill static">
                    {theme.label}
                    <em>{theme.count}</em>
                  </span>
                ))}
              </div>
            </>
          )}

          <p className="section-label">In this window</p>
          <div className="stack">
            {inWindow.slice(0, 6).map((entry) => (
              <button key={entry.id} type="button" className="row" onClick={() => onOpen(entry.id)}>
                <span className="dot" style={{ background: MOOD_COLOR[entry.mood] }} />
                <span className="row-body">
                  <span className="row-title">{entry.text}</span>
                  <span className="row-kicker">{entry.mood} · {entry.verseId}</span>
                </span>
              </button>
            ))}
          </div>

        </>
      )}

      {entries.length > 0 && (
        <div className="row-actions history-actions">
          <button
            type="button"
            className="btn ghost danger"
            onClick={() => {
              if (!armedClear) {
                setArmedClear(true);
                return;
              }
              setArmedClear(false);
              onClear();
            }}
          >
            {armedClear ? "Tap again to clear" : "Clear history"}
          </button>
        </div>
      )}
    </section>
  );
}

function dayKeyOf(iso: string): string {
  const date = new Date(iso);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function Chart({ points }: { points: DayPoint[] }) {
  const width = 320;
  const height = 176;
  const padX = 14;
  const padTop = 16;
  const padBottom = 28;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const step = points.length > 1 ? innerW / (points.length - 1) : 0;
  const yFor = (mood: Mood) => padTop + innerH - (MOOD_LIFT[mood] / 9) * innerH;
  const coords = points.map((point, index) => ({
    ...point,
    x: padX + index * step,
    y: point.mood ? yFor(point.mood) : null,
  }));

  const segments: string[] = [];
  let current = "";
  for (const point of coords) {
    if (point.y == null) {
      if (current) segments.push(current);
      current = "";
      continue;
    }
    current += `${current ? " " : ""}${point.x},${point.y}`;
  }
  if (current) segments.push(current);

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Mood over the selected days">
      {[0, 1, 2, 3].map((row) => (
        <line key={row} x1={padX} x2={width - padX} y1={padTop + (innerH * row) / 3} y2={padTop + (innerH * row) / 3} className="grid" />
      ))}
      {segments.map((segment) => (
        <polyline key={segment} points={segment} className="chart-line" />
      ))}
      {coords.map((point) =>
        point.y == null ? (
          <circle key={point.key} cx={point.x} cy={padTop + innerH} r={points.length > 10 ? 1.4 : 2} className="chart-empty" />
        ) : (
          <circle key={point.key} cx={point.x} cy={point.y} r={points.length > 10 ? 3.2 : 5.5} fill={MOOD_COLOR[point.mood as Mood]} />
        ),
      )}
      {coords.map((point, index) => {
        const show = points.length <= 7 || index % 5 === 0 || index === coords.length - 1;
        if (!show) return null;
        return (
          <text key={`${point.key}-l`} x={point.x} y={height - 6} textAnchor="middle" className="chart-label">
            {point.label.replace(".", "")}
          </text>
        );
      })}
    </svg>
  );
}
