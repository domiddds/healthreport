import React from 'react';
import { Check } from 'lucide-react';
import { BarDatum, TimelineMarker, TimelinePoint } from '../../types/fitness';

export const StepsProgressRing: React.FC<{
  steps: number;
  goal: number;
}> = ({ steps, goal }) => {
  const size = 186;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = goal > 0 ? steps / goal : 0;
  const clampedPct = Math.min(1, Math.max(0, pct));
  const dashOffset = circumference * (1 - clampedPct);
  const reached = steps >= goal && goal > 0;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#252528"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={reached ? '#6AD86D' : '#1E88E5'}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap={clampedPct >= 0.999 ? 'butt' : 'round'}
          style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
        <div className="text-[36px] leading-none font-normal text-white tracking-tight tabular-nums whitespace-nowrap">
          {steps.toLocaleString()}
        </div>
        <div className="text-[17px] leading-tight text-[#A1A1A6] mt-1.5 tabular-nums whitespace-nowrap">
          {goal.toLocaleString()}
        </div>
        {reached && (
          <div className="mt-1.5 text-[#6AD86D]" aria-label="Goal reached">
            <Check className="w-4 h-4 stroke-[3]" />
          </div>
        )}
      </div>
    </div>
  );
};

export const CaloriesDonutRing: React.FC<{
  active: number;
  resting: number;
  total: number;
}> = ({ active, resting, total }) => {
  const size = 190;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, active + resting);
  const activeFrac = Math.min(1, Math.max(0, active / safeTotal));
  const restingFrac = 1 - activeFrac;

  const restingLen = restingFrac * circumference;
  const activeLen = activeFrac * circumference;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#252528"
          strokeWidth={strokeWidth}
        />
        {/* Resting (Blue) clockwise from 12 o'clock */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1D6FE0"
          strokeWidth={strokeWidth}
          strokeDasharray={`${restingLen} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
        {/* Active (Red) counter-clockwise from 12 o'clock, matching Garmin Connect screenshot */}
        {activeFrac > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#DF2E2E"
            strokeWidth={strokeWidth}
            strokeDasharray={`${activeLen} ${circumference}`}
            strokeDashoffset={-restingLen}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dasharray 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
        <div className="text-[36px] leading-none font-normal text-white tracking-tight tabular-nums whitespace-nowrap">
          {total.toLocaleString()}
        </div>
        <div className="text-[14px] text-[#A1A1A6] mt-2 whitespace-nowrap">Total</div>
      </div>
    </div>
  );
};

const SvgMarkerGlyph: React.FC<{ type: 'wake' | 'activity'; name?: string }> = ({
  type,
  name = '',
}) => {
  if (type === 'wake') {
    return (
      <g fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="0" cy="0.6" r="4.3" />
        <path d="M -4.2 -3.6 L -2.6 -4.9" />
        <path d="M 4.2 -3.6 L 2.6 -4.9" />
        <path d="M 0 -1.6 L 0 0.7 L 1.7 1.6" />
      </g>
    );
  }
  const lower = name.toLowerCase();
  if (lower.includes('cycl') || lower.includes('bike')) {
    return (
      <g fill="none" stroke="#FFFFFF" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="-3.6" cy="2.2" r="2.2" />
        <circle cx="3.6" cy="2.2" r="2.2" />
        <path d="M -3.6 2.2 L -0.8 -1.6 L 2.2 -1.6 L 3.6 2.2" />
        <path d="M -0.8 -1.6 L 0.2 2.2 L 2.2 -1.6" />
        <path d="M 1.4 -3.1 L 2.9 -3.1" />
      </g>
    );
  }
  if (lower.includes('swim') || lower.includes('pool')) {
    return (
      <g fill="none" stroke="#FFFFFF" strokeWidth="1.25" strokeLinecap="round">
        <circle cx="2.2" cy="-2.6" r="1.2" fill="#FFFFFF" stroke="none" />
        <path d="M -4.5 1.8 Q -2.2 0 0 1.8 T 4.5 1.8" />
        <path d="M -3.8 3.9 Q -1.8 2.5 0.2 3.9 T 4.2 3.9" />
      </g>
    );
  }
  if (lower.includes('strength') || lower.includes('gym') || lower.includes('weight')) {
    return (
      <g fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round">
        <path d="M -4.6 0 L 4.6 0" />
        <path d="M -3.2 -2.6 L -3.2 2.6" />
        <path d="M 3.2 -2.6 L 3.2 2.6" />
        <path d="M -4.6 -1.6 L -4.6 1.6" />
        <path d="M 4.6 -1.6 L 4.6 1.6" />
      </g>
    );
  }
  // Running / walking person glyph
  return (
    <g fill="none" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="1.2" cy="-3.4" r="1.1" fill="#FFFFFF" stroke="none" />
      <path d="M -1.8 -0.8 L 0.6 -1.2 L 2.8 0.4" />
      <path d="M 0.5 -1.1 L -0.4 1.6 L -2.8 4.2" />
      <path d="M -0.4 1.6 L 2 2.2 L 3 4.2" />
    </g>
  );
};

export const StepsDailyTimeline: React.FC<{
  points: TimelinePoint[];
  markers: TimelineMarker[];
  goal: number;
  goalCross: { hour: number; value: number } | null;
  yMax: number;
}> = ({ points, markers, goal, goalCross, yMax }) => {
  const width = 328;
  const height = 190;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 14;
  const padBottom = 38;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const toX = (hour: number) => padLeft + (hour / 24) * chartW;
  const toY = (val: number) => padTop + chartH - (Math.min(yMax, Math.max(0, val)) / yMax) * chartH;

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.hour).toFixed(1)} ${toY(p.value).toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${toX(points[points.length - 1].hour).toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${toX(points[0].hour).toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const tickCount = 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => Math.round((yMax / tickCount) * i));

  const formatTick = (val: number) => {
    if (val === 0) return '0';
    if (val >= 1000) {
      const k = val / 1000;
      return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
    }
    return String(val);
  };

  const goalY = toY(goal);
  const hourTicks = [0, 4, 8, 12, 16, 20, 24];

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        <defs>
          <linearGradient id="stepsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines + Y labels */}
        {yTicks.map((t) => {
          const y = toY(t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#262629"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="#8E8E93"
                fontSize="10"
                className="tabular-nums"
              >
                {formatTick(t)}
              </text>
            </g>
          );
        })}

        {/* Area fill under steps curve */}
        {areaPath && <path d={areaPath} fill="url(#stepsAreaGrad)" />}

        {/* Dashed goal line */}
        {goal > 0 && goal <= yMax && (
          <line
            x1={padLeft}
            y1={goalY}
            x2={width - padRight}
            y2={goalY}
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            opacity="0.92"
          />
        )}

        {/* Solid white cumulative steps line */}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Green check badge right at goal crossing */}
        {goalCross && (
          <g transform={`translate(${toX(goalCross.hour)}, ${toY(goalCross.value)})`}>
            <circle r="9" fill="#0B1F0D" stroke="#6AD86D" strokeWidth="1.75" />
            <path
              d="M -3.5 0.2 L -1 2.8 L 3.8 -2.5"
              fill="none"
              stroke="#6AD86D"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Subtle hourly dots along bottom axis */}
        {Array.from({ length: 25 }, (_, hr) => (
          <circle
            key={hr}
            cx={toX(hr)}
            cy={padTop + chartH + 10}
            r="1.3"
            fill={hr % 4 === 0 ? '#A1A1A6' : '#52525B'}
          />
        ))}

        {/* Timeline event icons (Sleep Zz, Wake Alarm, Activity circle) */}
        {markers.map((m, i) => {
          const x = toX(m.hour);
          const cy = padTop + chartH + 10;
          if (m.type === 'sleep') {
            return (
              <g key={`m-${i}`} transform={`translate(${x}, ${cy})`}>
                <circle r="10.5" fill="#1D7AF3" />
                <text
                  textAnchor="middle"
                  y="3.5"
                  fill="#FFFFFF"
                  fontSize="8.5"
                  fontWeight="700"
                  letterSpacing="-0.3"
                >
                  Zz
                </text>
              </g>
            );
          }
          if (m.type === 'wake') {
            return (
              <g key={`m-${i}`} transform={`translate(${x}, ${cy})`}>
                <circle r="10.5" fill="#1D7AF3" />
                <SvgMarkerGlyph type="wake" />
              </g>
            );
          }
          return (
            <g key={`m-${i}`} transform={`translate(${x}, ${cy})`}>
              <circle r="10.5" fill="#8E8E93" stroke="#000000" strokeWidth="1" />
              <SvgMarkerGlyph type="activity" name={m.activityName} />
            </g>
          );
        })}

        {/* X-axis hour labels */}
        {hourTicks.map((hr) => (
          <text
            key={`h-${hr}`}
            x={toX(hr)}
            y={height - 4}
            textAnchor="middle"
            fill="#A1A1A6"
            fontSize="10"
            className="tabular-nums"
          >
            {hr === 24 ? '00' : String(hr).padStart(2, '0')}
          </text>
        ))}
      </svg>

      <div className="flex items-center justify-center gap-2 text-[11px] text-[#A1A1A6] mt-0.5 whitespace-nowrap">
        <span className="inline-block w-4 border-t-2 border-dashed border-white shrink-0" />
        <span className="whitespace-nowrap">Goal</span>
      </div>
    </div>
  );
};

export const IntensityDailyTimeline: React.FC<{
  points: TimelinePoint[];
  markers: TimelineMarker[];
  weeklyGoal: number;
  yMin: number;
  yMax: number;
  ticks: number[];
}> = ({ points, markers, weeklyGoal, yMin, yMax, ticks }) => {
  const width = 328;
  const height = 192;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 14;
  const padBottom = 38;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const span = Math.max(1, yMax - yMin);
  const toX = (hour: number) => padLeft + (hour / 24) * chartW;
  const toY = (val: number) => padTop + chartH - ((Math.min(yMax, Math.max(yMin, val)) - yMin) / span) * chartH;

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.hour).toFixed(1)} ${toY(p.value).toFixed(1)}`)
    .join(' ');

  const goalY = toY(weeklyGoal);
  const hourTicks = [0, 4, 8, 12, 16, 20, 24];

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {/* Horizontal gridlines + Y labels */}
        {ticks.map((t) => {
          const y = toY(t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#3A3A3D"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="#A1A1A6"
                fontSize="10.5"
                className="tabular-nums"
              >
                {t}
              </text>
            </g>
          );
        })}

        {/* Dashed weekly goal line */}
        {weeklyGoal >= yMin && weeklyGoal <= yMax && (
          <line
            x1={padLeft}
            y1={goalY}
            x2={width - padRight}
            y2={goalY}
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeDasharray="3.5 4.5"
          />
        )}

        {/* Solid white cumulative line */}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Subtle hourly dots */}
        {Array.from({ length: 25 }, (_, hr) => (
          <circle
            key={hr}
            cx={toX(hr)}
            cy={padTop + chartH + 10}
            r="1.3"
            fill={hr % 4 === 0 ? '#A1A1A6' : '#52525B'}
          />
        ))}

        {/* Event markers */}
        {markers.map((m, i) => {
          const x = toX(m.hour);
          const cy = padTop + chartH + 10;
          if (m.type === 'sleep') {
            return (
              <g key={`im-${i}`} transform={`translate(${x}, ${cy})`}>
                <circle r="10.5" fill="#1D7AF3" />
                <text textAnchor="middle" y="3.5" fill="#FFFFFF" fontSize="8.5" fontWeight="700">
                  Zz
                </text>
              </g>
            );
          }
          if (m.type === 'wake') {
            return (
              <g key={`im-${i}`} transform={`translate(${x}, ${cy})`}>
                <circle r="10.5" fill="#1D7AF3" />
                <SvgMarkerGlyph type="wake" />
              </g>
            );
          }
          return (
            <g key={`im-${i}`} transform={`translate(${x}, ${cy})`}>
              <circle r="10.5" fill="#8E8E93" stroke="#000000" strokeWidth="1" />
              <SvgMarkerGlyph type="activity" name={m.activityName} />
            </g>
          );
        })}

        {/* X-axis hour labels */}
        {hourTicks.map((hr) => (
          <text
            key={`ih-${hr}`}
            x={toX(hr)}
            y={height - 4}
            textAnchor="middle"
            fill="#A1A1A6"
            fontSize="10"
            className="tabular-nums"
          >
            {hr === 24 ? '00' : String(hr).padStart(2, '0')}
          </text>
        ))}
      </svg>

      <div className="flex items-center justify-center gap-2 text-[11px] text-[#A1A1A6] mt-0.5 whitespace-nowrap">
        <span className="inline-block w-4 border-t-2 border-dashed border-white shrink-0" />
        <span className="whitespace-nowrap">Weekly Goal</span>
      </div>
    </div>
  );
};

export const GarminBarChart: React.FC<{
  data: BarDatum[];
  accentColor: string;
  goalLine?: number;
}> = ({ data, accentColor, goalLine }) => {
  const width = 328;
  const height = 200;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 16;
  const padBottom = 26;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(
    goalLine || 0,
    ...data.map((d) => d.value),
    100
  );
  const yMax = Math.ceil((maxVal * 1.15) / 100) * 100;

  const toY = (v: number) => padTop + chartH - (v / yMax) * chartH;
  const slotW = data.length > 0 ? chartW / data.length : chartW;
  const barW = Math.min(22, Math.max(6, slotW * 0.56));

  const yTicks = [0, Math.round(yMax / 2), yMax];

  const formatY = (v: number) => {
    if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
    return String(v);
  };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {yTicks.map((t) => (
        <g key={t}>
          <line
            x1={padLeft}
            y1={toY(t)}
            x2={width - padRight}
            y2={toY(t)}
            stroke="#262629"
            strokeWidth="1"
          />
          <text
            x={padLeft - 8}
            y={toY(t) + 3.5}
            textAnchor="end"
            fill="#8E8E93"
            fontSize="10"
            className="tabular-nums"
          >
            {formatY(t)}
          </text>
        </g>
      ))}

      {goalLine && goalLine <= yMax && (
        <line
          x1={padLeft}
          y1={toY(goalLine)}
          x2={width - padRight}
          y2={toY(goalLine)}
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeDasharray="3.5 3.5"
          opacity="0.7"
        />
      )}

      {data.map((d, idx) => {
        const cx = padLeft + idx * slotW + slotW / 2;
        const barH = Math.max(2, (d.value / yMax) * chartH);
        const y = padTop + chartH - barH;
        const showLabel = data.length <= 12 || idx % Math.ceil(data.length / 7) === 0;
        return (
          <g key={`${d.label}-${idx}`}>
            <rect
              x={cx - barW / 2}
              y={y}
              width={barW}
              height={barH}
              rx={2.5}
              fill={d.isSelected ? accentColor : `${accentColor}99`}
            />
            {showLabel && (
              <text
                x={cx}
                y={height - 8}
                textAnchor="middle"
                fill={d.isSelected ? '#FFFFFF' : '#8E8E93'}
                fontSize="10"
              >
                {d.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};
