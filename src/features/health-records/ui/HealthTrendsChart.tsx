"use client";
import React, { useMemo, useState } from "react";
import { TrendingUp } from "lucide-react";
import type { HealthDocument } from "../domain/types";
import { tHr } from "../i18n";

interface Props {
  documents: HealthDocument[];
  lang: string;
}

type TrendMetricKey = "hba1c" | "fastingSugar" | "ldl" | "bp";

const METRICS: Array<{ key: TrendMetricKey; label: string; unit: string; color: string }> = [
  { key: "hba1c", label: "HbA1c", unit: "%", color: "#ea580c" },
  { key: "fastingSugar", label: "Fasting Sugar", unit: "mg/dL", color: "#d97706" },
  { key: "ldl", label: "LDL", unit: "mg/dL", color: "#0284c7" },
  { key: "bp", label: "BP (Systolic)", unit: "mmHg", color: "#dc2626" },
];

interface DataPoint {
  dateLabel: string;
  ts: number;
  value: number;
  rawText: string;
}

export default function HealthTrendsChart({ documents, lang }: Props) {
  const [selectedMetric, setSelectedMetric] = useState<TrendMetricKey>("hba1c");

  const seriesByMetric = useMemo(() => {
    const confirmed = documents.filter((d) => d.status === "confirmed");
    const out: Record<TrendMetricKey, DataPoint[]> = {
      hba1c: [],
      fastingSugar: [],
      ldl: [],
      bp: [],
    };

    for (const doc of confirmed) {
      const dateStr = doc.documentDate || new Date(doc.createdAt).toISOString().slice(0, 10);
      const ts = new Date(dateStr).getTime() || doc.createdAt;
      const dateLabel = new Date(ts).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      });

      for (const lab of doc.extracted.labs) {
        if (lab.key === "hba1c" || lab.key === "fastingSugar" || lab.key === "ldl") {
          const num = typeof lab.value === "number" ? lab.value : parseFloat(String(lab.value));
          if (!Number.isNaN(num)) {
            out[lab.key].push({ dateLabel, ts, value: num, rawText: `${num} ${lab.unit}` });
          }
        } else if (lab.key === "bp") {
          const sys = parseInt(String(lab.value).split("/")[0], 10);
          if (!Number.isNaN(sys)) {
            out.bp.push({ dateLabel, ts, value: sys, rawText: `${lab.value} mmHg` });
          }
        }
      }
    }

    (Object.keys(out) as TrendMetricKey[]).forEach((k) => {
      out[k].sort((a, b) => a.ts - b.ts);
    });
    return out;
  }, [documents]);

  const points = seriesByMetric[selectedMetric];
  const metricMeta = METRICS.find((m) => m.key === selectedMetric)!;

  const width = 320;
  const height = 140;
  const padX = 28;
  const padY = 20;

  return (
    <section className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3 shadow-sm">
      <div className="flex items-center gap-2">
        <TrendingUp className="w-5 h-5 text-[var(--brand)]" />
        <h3 className="font-bold text-base text-[var(--text)]">{tHr(lang, "hrTrendsTitle")}</h3>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {METRICS.map((m) => {
          const count = seriesByMetric[m.key].length;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setSelectedMetric(m.key)}
              className={`min-h-[40px] px-3 py-1 rounded-full text-xs font-bold border transition ${
                selectedMetric === m.key
                  ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                  : "bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]"
              }`}
            >
              {m.label} ({count})
            </button>
          );
        })}
      </div>

      {points.length < 2 ? (
        <div className="p-3 rounded-xl bg-[var(--surface-2)] text-xs text-[var(--muted)]">
          {points.length === 1
            ? `${metricMeta.label}: ${points[0].rawText} (${points[0].dateLabel}). ${tHr(lang, "hrTrendsNeedMore")}`
            : tHr(lang, "hrTrendsNeedMore")}
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          {(() => {
            const vals = points.map((p) => p.value);
            const minV = Math.min(...vals);
            const maxV = Math.max(...vals);
            const span = Math.max(1, maxV - minV);
            const coords = points.map((p, idx) => {
              const x =
                padX +
                (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
              const y =
                height - padY - ((p.value - minV) / span) * (height - padY * 2);
              return { x, y, ...p };
            });
            const polyline = coords.map((c) => `${c.x},${c.y}`).join(" ");

            return (
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-36"
                role="img"
                aria-label={`${metricMeta.label} trend`}
              >
                <line
                  x1={padX}
                  y1={height - padY}
                  x2={width - padX}
                  y2={height - padY}
                  stroke="currentColor"
                  strokeOpacity={0.2}
                />
                <polyline
                  fill="none"
                  stroke={metricMeta.color}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polyline}
                />
                {coords.map((c, idx) => (
                  <g key={idx}>
                    <circle cx={c.x} cy={c.y} r={5} fill={metricMeta.color} />
                    <text
                      x={c.x}
                      y={Math.max(12, c.y - 9)}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="bold"
                      fill="currentColor"
                    >
                      {c.value}
                    </text>
                    <text
                      x={c.x}
                      y={height - 4}
                      textAnchor="middle"
                      fontSize="9"
                      fill="currentColor"
                      opacity={0.7}
                    >
                      {c.dateLabel}
                    </text>
                  </g>
                ))}
              </svg>
            );
          })()}
        </div>
      )}
    </section>
  );
}
