import {
  ActivityBreakdown,
  ActivityEntry,
  BarDatum,
  CaloriesBreakdown,
  DailyEntry,
  DailyGoalInfo,
  IntensityBreakdown,
  TimeRange,
  TimelineMarker,
  TimelinePoint,
  UserProfile,
} from '../types/fitness';

/**
 * Standard Mifflin-St Jeor Resting Metabolic Rate (Resting Calories / day).
 * Default profile (Age 30, Weight 77 kg, Height 179 cm) yields 1,743 kcal/day.
 */
export function calculateRestingCalories(profile: UserProfile): number {
  const age = clampNumber(profile.age, 10, 120);
  const weight = clampNumber(profile.weightKg, 25, 300);
  const height = clampNumber(profile.heightCm, 100, 250);
  const bmr = 10 * weight + 6.25 * height - 5 * age + 5;
  return Math.max(800, Math.floor(bmr));
}

/**
 * Stride-based distance estimate in kilometers derived from height and steps.
 */
export function estimateKmFromSteps(steps: number, heightCm: number): number {
  const safeSteps = Math.max(0, Number.isFinite(steps) ? steps : 0);
  const safeHeight = clampNumber(heightCm, 120, 230);
  const strideMeters = (safeHeight * 0.455) / 100;
  return Number(((safeSteps * strideMeters) / 1000).toFixed(1));
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function parseTimeToHours(timeStr: string): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h + m / 60;
}

export function getWorkDurationMinutes(workStart: string, workEnd: string): number {
  const start = parseTimeToHours(workStart);
  const end = parseTimeToHours(workEnd);
  if (start === null || end === null) return 0;
  let diff = end - start;
  if (diff < 0) diff += 24;
  return Math.round(diff * 60);
}

/**
 * Safely migrates legacy single-activity rows from localStorage to the multi-activity schema.
 */
export function normalizeEntry(raw: Record<string, unknown>, fallbackIdx = 0): DailyEntry {
  const existingActivities = raw.activities;
  let activities: ActivityEntry[] = [];

  if (Array.isArray(existingActivities)) {
    activities = existingActivities.map((a, i) => ({
      id: typeof a?.id === 'string' ? a.id : `act-${fallbackIdx}-${i}`,
      name: typeof a?.name === 'string' ? a.name : '',
      length: Math.max(0, Number(a?.length) || 0),
      time: typeof a?.time === 'string' ? a.time : '',
    }));
  } else {
    const legacyName = typeof raw.activityName === 'string' ? raw.activityName : '';
    const legacyLen = Math.max(0, Number(raw.activityLength) || 0);
    const legacyTime = typeof raw.activityTime === 'string' ? raw.activityTime : '';
    if (legacyName || legacyLen > 0) {
      activities = [
        {
          id: `act-${fallbackIdx}-0`,
          name: legacyName,
          length: legacyLen || 35,
          time: legacyTime || '07:00',
        },
      ];
    }
  }

  return {
    id: typeof raw.id === 'string' ? raw.id : `row-${fallbackIdx}`,
    date: typeof raw.date === 'string' ? raw.date : '2026-12-25',
    steps: Math.max(0, Number(raw.steps) || 0),
    km: Math.max(0, Number(raw.km) || 0),
    kmManual: Boolean(raw.kmManual),
    caloriesBurned: Math.max(0, Number(raw.caloriesBurned) || 0),
    activeCalories:
      typeof raw.activeCalories === 'number' && Number.isFinite(raw.activeCalories)
        ? Math.max(0, Math.round(raw.activeCalories))
        : undefined,
    activeCaloriesManual: Boolean(raw.activeCaloriesManual),
    restingCalories:
      typeof raw.restingCalories === 'number' && Number.isFinite(raw.restingCalories)
        ? Math.max(0, Math.round(raw.restingCalories))
        : undefined,
    restingCaloriesManual: Boolean(raw.restingCaloriesManual),
    workStart: typeof raw.workStart === 'string' ? raw.workStart : '07:00',
    workPeak: typeof raw.workPeak === 'string' ? raw.workPeak : '12:00',
    workEnd: typeof raw.workEnd === 'string' ? raw.workEnd : '17:30',
    workIntensity: clampNumber(
      raw.workIntensity !== undefined ? Number(raw.workIntensity) : 35,
      0,
      100
    ),
    activities,
  };
}

/**
 * Adaptive Daily Steps Goal formula (oldest date is user-editable; every subsequent date is computed):
 *
 * When you beat your goal (prevSteps >= prevGoal):
 *   - Below 7,500:       +25% of excess, capped at +6% of goal
 *   - 7,500 to 10,000:   +15% of excess, capped at +4% of goal
 *   - Above 10,000:      +5%  of excess, capped at +2% of goal
 *   - Minimum bump:      at least +0.5% at any range
 *
 * When you miss your goal (prevSteps < prevGoal):
 *   - First missed day:          -5%  of shortfall
 *   - Consecutive missed days:   -35% of shortfall
 *   - Daily drop cap:            5% if goal <= 10,000, or 7.5% if goal > 10,000
 */
export function computeDailyGoals(
  rows: DailyEntry[],
  initialStepGoal: number
): Map<string, DailyGoalInfo> {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const map = new Map<string, DailyGoalInfo>();
  const baseGoal = Math.max(500, Math.round(Number.isFinite(initialStepGoal) ? initialStepGoal : 3390));

  let prevGoal = baseGoal;
  let consecutiveMisses = 0;

  sorted.forEach((row, index) => {
    if (index === 0) {
      map.set(row.id, {
        goal: baseGoal,
        isBase: true,
        deltaFromPrev: 0,
        pctChange: 0,
        consecutiveMisses: 0,
        reasonText: 'Referenced from Daily Steps Goal input above (read-only cell)',
        formulaText: `=DAILY_GOAL_INPUT (${baseGoal.toLocaleString()} steps) — edit in top profile bar`,
      });
      prevGoal = baseGoal;
      consecutiveMisses = row.steps < baseGoal ? 1 : 0;
      return;
    }

    const prevRow = sorted[index - 1];
    const prevSteps = Math.max(0, prevRow.steps);
    let nextGoal = prevGoal;
    let reasonText = '';
    let formulaText = '';

    if (prevSteps >= prevGoal) {
      const excess = prevSteps - prevGoal;
      let rate = 0.25;
      let capPct = 0.06;
      let tierLabel = '<7,500';
      if (prevGoal > 10000) {
        rate = 0.05;
        capPct = 0.02;
        tierLabel = '>10,000';
      } else if (prevGoal >= 7500) {
        rate = 0.15;
        capPct = 0.04;
        tierLabel = '7,500–10,000';
      }

      const rawInc = excess * rate;
      const minInc = prevGoal * 0.005;
      const maxInc = prevGoal * capPct;
      const appliedInc = Math.min(maxInc, Math.max(minInc, rawInc));
      nextGoal = Math.round(prevGoal + appliedInc);

      const pct = ((nextGoal - prevGoal) / prevGoal) * 100;
      reasonText = `Beat goal (${prevSteps.toLocaleString()} / ${prevGoal.toLocaleString()}) · Tier ${tierLabel} · +${pct.toFixed(1)}%`;
      formulaText = `=${prevGoal}+MIN(${prevGoal}*${capPct}, MAX(${prevGoal}*0.005, (${prevSteps}-${prevGoal})*${rate})) → ${nextGoal}`;
      consecutiveMisses = 0;
    } else {
      const shortfall = prevGoal - prevSteps;
      const isConsecutive = consecutiveMisses >= 2;
      const rate = isConsecutive ? 0.35 : 0.05;
      const capPct = prevGoal <= 10000 ? 0.05 : 0.075;
      const rawDec = shortfall * rate;
      const maxDec = prevGoal * capPct;
      const appliedDec = Math.min(maxDec, rawDec);
      nextGoal = Math.max(500, Math.round(prevGoal - appliedDec));

      const pct = ((nextGoal - prevGoal) / prevGoal) * 100;
      reasonText = `${isConsecutive ? `Miss streak #${consecutiveMisses}` : 'First missed day'} (${prevSteps.toLocaleString()} / ${prevGoal.toLocaleString()}) · ${pct.toFixed(1)}%`;
      formulaText = `=${prevGoal}-MIN(${prevGoal}*${capPct}, (${prevGoal}-${prevSteps})*${rate}) → ${nextGoal}`;
    }

    const deltaFromPrev = nextGoal - prevGoal;
    const pctChange = prevGoal > 0 ? Number(((deltaFromPrev / prevGoal) * 100).toFixed(2)) : 0;

    map.set(row.id, {
      goal: nextGoal,
      isBase: false,
      deltaFromPrev,
      pctChange,
      consecutiveMisses,
      reasonText,
      formulaText,
    });

    // Update streak for the NEXT day based on whether THIS row met THIS row's goal
    if (row.steps < nextGoal) {
      consecutiveMisses += 1;
    } else {
      consecutiveMisses = 0;
    }
    prevGoal = nextGoal;
  });

  return map;
}

/**
 * Stable, deterministic Intensity Minutes formula strictly derived from Work and Steps.
 * Total Intensity Minutes = Moderate + (Vigorous * 2)
 */
export function calculateIntensityMinutes(row: DailyEntry): IntensityBreakdown {
  const steps = Math.max(0, Number.isFinite(row.steps) ? row.steps : 0);
  const workDurationMin = Math.min(getWorkDurationMinutes(row.workStart, row.workEnd), 960);
  const workHours = workDurationMin / 60;
  const intensity = clampNumber(row.workIntensity, 0, 100);

  const stepModerate = Math.floor(steps / 540);
  const workModerate = Math.round(workHours * (Math.min(intensity, 70) / 100) * 4.5);
  const workVigorous =
    intensity > 70 ? Math.round(workHours * ((intensity - 70) / 100) * 4.0) : 0;

  const moderate = Math.max(0, stepModerate + workModerate);
  const vigorous = Math.max(0, workVigorous);
  const total = moderate + vigorous * 2;

  const formulaText = `=FLOOR(${Math.round(steps)}/540,1)+ROUND(${workHours.toFixed(1)}h*MIN(${intensity},70)%*4.5,0)+2*ROUND(${workHours.toFixed(1)}h*MAX(${intensity}-70,0)%*4,0)`;

  return {
    moderate,
    vigorous,
    total,
    stepModerate,
    workDurationMin,
    workModerate,
    workVigorous,
    formulaText,
  };
}

const ACTIVE_CALORIES_TABLE: {
  minSteps: number;
  maxSteps: number;
  minKcal: number;
  maxKcal: number;
}[] = [
  { minSteps: 0, maxSteps: 1000, minKcal: 0, maxKcal: 65 },
  { minSteps: 1000, maxSteps: 2000, minKcal: 55, maxKcal: 130 },
  { minSteps: 2000, maxSteps: 3000, minKcal: 115, maxKcal: 200 },
  { minSteps: 3000, maxSteps: 4000, minKcal: 170, maxKcal: 265 },
  { minSteps: 4000, maxSteps: 5000, minKcal: 225, maxKcal: 330 },
  { minSteps: 5000, maxSteps: 6000, minKcal: 280, maxKcal: 395 },
  { minSteps: 6000, maxSteps: 7000, minKcal: 340, maxKcal: 460 },
  { minSteps: 7000, maxSteps: 8000, minKcal: 395, maxKcal: 530 },
  { minSteps: 8000, maxSteps: 9000, minKcal: 450, maxKcal: 595 },
  { minSteps: 9000, maxSteps: 10000, minKcal: 505, maxKcal: 660 },
  { minSteps: 10000, maxSteps: 11000, minKcal: 565, maxKcal: 725 },
  { minSteps: 11000, maxSteps: 12000, minKcal: 620, maxKcal: 790 },
  { minSteps: 12000, maxSteps: 13000, minKcal: 675, maxKcal: 860 },
  { minSteps: 13000, maxSteps: 14000, minKcal: 730, maxKcal: 925 },
  { minSteps: 14000, maxSteps: 15000, minKcal: 790, maxKcal: 990 },
  { minSteps: 15000, maxSteps: 16000, minKcal: 845, maxKcal: 1055 },
];

function hashDateSeed(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Estimates net active calories strictly from the daily steps reference table.
 * Position within each 1,000-step bracket and moving intensity interpolate inside the exact kcal range.
 */
export function calculateActiveCaloriesFromSteps(
  steps: number,
  workIntensity = 35
): number {
  const safeSteps = Math.max(0, Number.isFinite(steps) ? steps : 0);
  if (safeSteps === 0) return 0;

  const intensityFactor = clampNumber(workIntensity, 0, 100) / 100;

  if (safeSteps >= 16000) {
    const extraThousands = (safeSteps - 15000) / 1000;
    const minKcal = 845 + extraThousands * 56.3;
    const maxKcal = 1055 + extraThousands * 66;
    const weight = 0.5 + 0.45 * intensityFactor;
    return Math.round(minKcal + (maxKcal - minKcal) * clampNumber(weight, 0.15, 1));
  }

  const bracket =
    ACTIVE_CALORIES_TABLE.find((b) => safeSteps >= b.minSteps && safeSteps < b.maxSteps) ??
    ACTIVE_CALORIES_TABLE[ACTIVE_CALORIES_TABLE.length - 1];
  const stepFraction = clampNumber((safeSteps - bracket.minSteps) / 1000, 0, 1);
  const weight = clampNumber(0.15 + 0.45 * intensityFactor + 0.4 * stepFraction, 0.15, 1);
  return Math.round(bracket.minKcal + (bracket.maxKcal - bracket.minKcal) * weight);
}

/**
 * Estimates daily resting calories strictly in [2600, 2900] kcal based on non-moving time
 * derived from logged/default daily activity duration and moving work shift time.
 * Includes a small deterministic per-date variation so each day reads naturally.
 */
export function calculateEstimatedRestingCalories(row: DailyEntry): {
  resting: number;
  movingMinutes: number;
  nonMovingMinutes: number;
} {
  const actList = calculateActivitiesBreakdown(row);
  const activityMinutes = actList.reduce((sum, a) => sum + a.lengthMin, 0);
  const workDurationMin = Math.min(getWorkDurationMinutes(row.workStart, row.workEnd), 960);
  const workActiveMinutes = Math.round(
    workDurationMin * (clampNumber(row.workIntensity, 0, 100) / 100) * 0.2
  );
  const movingMinutes = Math.min(480, Math.max(0, activityMinutes + workActiveMinutes));
  const nonMovingMinutes = Math.max(0, 1440 - movingMinutes);

  // Map practical non-moving range (1,200 to 1,410 min/day) into 2,600 to 2,900 kcal.
  const ratio = clampNumber((nonMovingMinutes - 1200) / (1410 - 1200), 0, 1);
  const jitter = (hashDateSeed(row.date || '') % 19) - 9; // -9..+9 kcal
  const resting = Math.round(clampNumber(2600 + ratio * 300 + jitter, 2600, 2900));

  return { resting, movingMinutes, nonMovingMinutes };
}

export function calculateCaloriesBreakdown(
  row: DailyEntry,
  _profile: UserProfile
): CaloriesBreakdown {
  const autoActive = calculateActiveCaloriesFromSteps(row.steps, row.workIntensity);
  const { resting: autoResting, movingMinutes, nonMovingMinutes } =
    calculateEstimatedRestingCalories(row);

  const activeIsManual = Boolean(
    row.activeCaloriesManual &&
      typeof row.activeCalories === 'number' &&
      Number.isFinite(row.activeCalories)
  );
  const restingIsManual = Boolean(
    row.restingCaloriesManual &&
      typeof row.restingCalories === 'number' &&
      Number.isFinite(row.restingCalories)
  );

  const active = activeIsManual ? Math.max(0, Math.round(row.activeCalories!)) : autoActive;
  const resting = restingIsManual ? Math.max(0, Math.round(row.restingCalories!)) : autoResting;

  return {
    total: active + resting,
    resting,
    active,
    movingMinutes,
    nonMovingMinutes,
    activeIsManual,
    restingIsManual,
  };
}

/**
 * Computes all activity intensity cards for a date.
 * If no activities are entered (or all rows are blank), falls back to a default ordinary Walking activity.
 */
export function calculateActivitiesBreakdown(row: DailyEntry): ActivityBreakdown[] {
  const valid = row.activities.filter(
    (a) => a.name.trim().length > 0 || (Number(a.length) || 0) > 0
  );

  if (valid.length === 0) {
    const defaultLen = Math.max(35, Math.min(60, Math.round(row.steps / 450)));
    const defaultTime = '07:00';
    return [
      {
        id: `${row.id}-default-walk`,
        name: 'Walking - Move IQ',
        time: defaultTime,
        lengthMin: defaultLen,
        moderate: defaultLen,
        vigorous: 0,
        totalCredit: defaultLen,
        isDefaultWalking: true,
      },
    ];
  }

  return valid.map((a) => {
    const name = a.name.trim() || 'Walking';
    const lengthMin = Math.max(0, Math.round(Number(a.length) || 0));
    const time = a.time || '07:00';
    const lower = name.toLowerCase();
    const vigorousRatio =
      lower.includes('run') || lower.includes('hiit') || lower.includes('sprint')
        ? 0.35
        : row.workIntensity > 78
          ? 0.3
          : row.workIntensity > 62
            ? 0.15
            : 0;
    const vigorous = Math.round(lengthMin * vigorousRatio);
    const moderate = Math.max(0, lengthMin - vigorous);

    return {
      id: a.id,
      name,
      time,
      lengthMin,
      moderate,
      vigorous,
      totalCredit: moderate + vigorous * 2,
      isDefaultWalking: false,
    };
  });
}

/**
 * Generates a realistic 24-hour cumulative step timeline shaped dynamically by
 * Work Start, Work Peak Time, Work Ends, Work Intensity, and ALL activities (or default Walking).
 */
export function generateStepsTimeline(
  row: DailyEntry,
  stepGoal: number
): {
  points: TimelinePoint[];
  markers: TimelineMarker[];
  goalCross: { hour: number; value: number } | null;
  yMax: number;
} {
  const totalSteps = Math.max(0, row.steps);
  const wStart = parseTimeToHours(row.workStart) ?? 8.0;
  const wEndRaw = parseTimeToHours(row.workEnd) ?? 18.0;
  const wEnd = wEndRaw <= wStart ? Math.min(23.75, wStart + 8) : wEndRaw;
  const wPeakRaw = parseTimeToHours(row.workPeak) ?? (wStart + wEnd) / 2;
  const wPeak = clampNumber(wPeakRaw, wStart + 0.25, wEnd - 0.25);

  const actList = calculateActivitiesBreakdown(row);
  const wakeHour = clampNumber(wStart - 1.5, 5.0, 9.5);
  const sleepHour = 1.5;

  const weights: number[] = [];
  const stepHours = 0.25;

  for (let i = 0; i <= 96; i++) {
    const h = i * stepHours;
    if (h < wakeHour) {
      weights.push(0.015);
      continue;
    }

    let w = 0.25;

    if (h >= wakeHour && h <= wStart) {
      w += 1.4;
    }

    if (h >= wStart && h <= wEnd) {
      const span = Math.max(1.2, (wEnd - wStart) / 3.4);
      const peakDist = (h - wPeak) / span;
      const peakBoost = Math.exp(-0.5 * peakDist * peakDist) * (4 + row.workIntensity * 0.08);
      const shiftProgress = (h - wStart) / Math.max(0.5, wEnd - wStart);
      const steadyShift = 0.8 + (row.workIntensity / 100) * 1.4 + shiftProgress * 0.5;
      w += peakBoost + steadyShift;
    }

    // Apply bursts for EVERY logged activity (or default walking)
    for (const act of actList) {
      const actHour = parseTimeToHours(act.time);
      if (actHour !== null && act.lengthMin > 0) {
        const actLenHrs = Math.max(0.25, act.lengthMin / 60);
        const dist = Math.abs(h - (actHour + actLenHrs * 0.4));
        if (dist <= Math.max(0.6, actLenHrs * 1.15)) {
          w += (act.isDefaultWalking ? 2.8 : 5.2) + Math.min(7, act.lengthMin * 0.12);
        }
      }
    }

    if (h > 22.5) {
      w *= 0.2;
    } else if (h > wEnd) {
      w += 0.9;
    }

    weights.push(w);
  }

  const sumWeights = weights.reduce((acc, v) => acc + v, 0) || 1;
  const points: TimelinePoint[] = [];
  let cumulative = 0;
  let goalCross: { hour: number; value: number } | null = null;

  for (let i = 0; i <= 96; i++) {
    const hour = i * stepHours;
    cumulative += (weights[i] / sumWeights) * totalSteps;
    const val = Math.round(cumulative);
    if (goalCross === null && totalSteps >= stepGoal && stepGoal > 0 && val >= stepGoal) {
      goalCross = { hour, value: stepGoal };
    }
    points.push({ hour, value: i === 96 ? totalSteps : val });
  }

  const markers: TimelineMarker[] = [
    { hour: sleepHour, type: 'sleep', label: 'Sleep' },
    { hour: wakeHour, type: 'wake', label: 'Wake' },
  ];

  // Plot every activity marker cleanly along the timeline
  for (const act of actList) {
    const actHour = parseTimeToHours(act.time);
    if (actHour !== null) {
      markers.push({
        hour: clampNumber(actHour, 0.8, 23.1),
        type: 'activity',
        label: act.name,
        activityName: act.name,
      });
    }
  }

  const rawMax = Math.max(totalSteps, stepGoal, 1000) * 1.12;
  const niceStep = rawMax <= 4000 ? 1000 : rawMax <= 8000 ? 1500 : rawMax <= 16000 ? 3000 : 5000;
  const yMax = Math.ceil(rawMax / niceStep) * niceStep;

  return { points, markers, goalCross, yMax };
}

/**
 * Generates cumulative intensity timeline incorporating all activities (or default walking).
 */
export function generateIntensityTimeline(
  row: DailyEntry,
  priorBaseline: number,
  weeklyGoal: number
): {
  points: TimelinePoint[];
  markers: TimelineMarker[];
  yMin: number;
  yMax: number;
  ticks: number[];
} {
  const dayIntensity = calculateIntensityMinutes(row).total;
  const wStart = parseTimeToHours(row.workStart) ?? 8.0;
  const wEndRaw = parseTimeToHours(row.workEnd) ?? 18.0;
  const wEnd = wEndRaw <= wStart ? Math.min(23.75, wStart + 8) : wEndRaw;
  const wPeakRaw = parseTimeToHours(row.workPeak) ?? (wStart + wEnd) / 2;
  const wPeak = clampNumber(wPeakRaw, wStart + 0.25, wEnd - 0.25);
  const actList = calculateActivitiesBreakdown(row);
  const wakeHour = clampNumber(wStart - 1.5, 5.5, 10.5);

  const latestActHour = actList.reduce((maxH, act) => {
    const ah = parseTimeToHours(act.time);
    return ah !== null ? Math.max(maxH, ah + 1.2) : maxH;
  }, 16);

  const endHour = Math.min(23.75, Math.max(wEnd, latestActHour));
  const weights: number[] = [];
  const stepHours = 0.25;

  for (let i = 0; i <= 96; i++) {
    const h = i * stepHours;
    if (h > endHour) break;
    let w = 0.02;
    if (h >= wStart && h <= wEnd) {
      const dist = (h - wPeak) / Math.max(1.0, (wEnd - wStart) / 3.5);
      w += 0.35 + Math.exp(-0.5 * dist * dist) * (1.2 + row.workIntensity * 0.03);
    }
    for (const act of actList) {
      const actHour = parseTimeToHours(act.time);
      if (actHour !== null && act.lengthMin > 0) {
        const actDist = Math.abs(h - actHour);
        if (actDist <= Math.max(0.5, act.lengthMin / 60)) {
          w += act.isDefaultWalking ? 1.8 : 3.2;
        }
      }
    }
    weights.push(w);
  }

  const sumWeights = weights.reduce((acc, v) => acc + v, 0) || 1;
  const points: TimelinePoint[] = [];
  let cumulative = priorBaseline;

  for (let i = 0; i < weights.length; i++) {
    cumulative += (weights[i] / sumWeights) * dayIntensity;
    points.push({ hour: i * stepHours, value: Math.round(cumulative * 10) / 10 });
  }

  const endValue = priorBaseline + dayIntensity;
  const lowBase = Math.max(0, Math.floor((priorBaseline - 2) / 5) * 5);
  const targetMax = Math.max(weeklyGoal + 50, endValue + 30);
  const span = targetMax - lowBase;
  const step = span <= 120 ? 50 : span <= 240 ? 100 : 150;
  const yMin = lowBase;
  const yMax = yMin + step * 2;
  const ticks = [yMin, yMin + step, yMax];

  const markers: TimelineMarker[] = [
    { hour: 1.5, type: 'sleep', label: 'Sleep' },
    { hour: wakeHour, type: 'wake', label: 'Wake' },
  ];

  for (const act of actList) {
    const actHour = parseTimeToHours(act.time);
    if (actHour !== null) {
      markers.push({
        hour: clampNumber(actHour, 0.8, 23.1),
        type: 'activity',
        label: act.name,
        activityName: act.name,
      });
    }
  }

  return { points, markers, yMin, yMax, ticks };
}

export function formatGarminLongDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function getDayOfWeek(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return -1;
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay();
}

export function formatWeekdayShort(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatWeekdayInitial(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { weekday: 'narrow' });
}

export function buildRangeBars(
  rows: DailyEntry[],
  selectedId: string,
  range: TimeRange,
  metric: 'steps' | 'calories' | 'intensity',
  profile: UserProfile,
  goalsMap: Map<string, DailyGoalInfo>
): {
  bars: BarDatum[];
  total: number;
  average: number;
  secondaryTotal: number;
  label: string;
} {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const sliceCount = range === '7d' ? 7 : range === '4w' ? 28 : 365;
  const subset = sorted.slice(-sliceCount);

  if (range === '7d') {
    const bars: BarDatum[] = subset.map((r) => {
      const cal = calculateCaloriesBreakdown(r, profile);
      const inten = calculateIntensityMinutes(r);
      const goalVal = goalsMap.get(r.id)?.goal ?? profile.initialStepGoal;
      const val =
        metric === 'steps' ? r.steps : metric === 'calories' ? cal.total : inten.total;
      const secondary =
        metric === 'steps' ? r.km : metric === 'calories' ? cal.active : inten.vigorous;
      return {
        label: formatWeekdayInitial(r.date),
        subLabel: formatShortDate(r.date),
        value: val,
        secondaryValue: secondary,
        goal:
          metric === 'steps'
            ? goalVal
            : metric === 'intensity'
              ? Math.round(profile.weeklyIntensityGoal / 7)
              : undefined,
        isSelected: r.id === selectedId,
      };
    });

    const total = bars.reduce((s, b) => s + b.value, 0);
    const secondaryTotal = bars.reduce((s, b) => s + (b.secondaryValue || 0), 0);
    return {
      bars,
      total,
      average: bars.length ? Math.round(total / bars.length) : 0,
      secondaryTotal: Number(secondaryTotal.toFixed(1)),
      label:
        subset.length > 1
          ? `${formatShortDate(subset[0].date)} – ${formatShortDate(subset[subset.length - 1].date)}`
          : subset[0]
            ? formatShortDate(subset[0].date)
            : 'Last 7 Days',
    };
  }

  if (range === '4w') {
    const bars: BarDatum[] = subset.map((r) => {
      const cal = calculateCaloriesBreakdown(r, profile);
      const inten = calculateIntensityMinutes(r);
      const goalVal = goalsMap.get(r.id)?.goal ?? profile.initialStepGoal;
      const val =
        metric === 'steps' ? r.steps : metric === 'calories' ? cal.total : inten.total;
      const secondary =
        metric === 'steps' ? r.km : metric === 'calories' ? cal.active : inten.vigorous;
      return {
        label: r.date.slice(8),
        subLabel: formatShortDate(r.date),
        value: val,
        secondaryValue: secondary,
        goal: metric === 'steps' ? goalVal : undefined,
        isSelected: r.id === selectedId,
      };
    });
    const total = bars.reduce((s, b) => s + b.value, 0);
    const secondaryTotal = bars.reduce((s, b) => s + (b.secondaryValue || 0), 0);
    return {
      bars,
      total,
      average: bars.length ? Math.round(total / bars.length) : 0,
      secondaryTotal: Number(secondaryTotal.toFixed(1)),
      label: 'Last 4 Weeks',
    };
  }

  const monthMap = new Map<
    string,
    { val: number; sec: number; count: number; hasSelected: boolean }
  >();
  for (const r of subset) {
    const key = r.date.slice(0, 7);
    const cal = calculateCaloriesBreakdown(r, profile);
    const inten = calculateIntensityMinutes(r);
    const val = metric === 'steps' ? r.steps : metric === 'calories' ? cal.total : inten.total;
    const sec = metric === 'steps' ? r.km : metric === 'calories' ? cal.active : inten.vigorous;
    const prev = monthMap.get(key) ?? { val: 0, sec: 0, count: 0, hasSelected: false };
    monthMap.set(key, {
      val: prev.val + val,
      sec: prev.sec + sec,
      count: prev.count + 1,
      hasSelected: prev.hasSelected || r.id === selectedId,
    });
  }

  const bars: BarDatum[] = Array.from(monthMap.entries()).map(([ym, info]) => {
    const [y, m] = ym.split('-').map(Number);
    const monthShort = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
    return {
      label: monthShort,
      subLabel: `${monthShort} ${y}`,
      value: Math.round(info.val / info.count),
      secondaryValue: Number((info.sec / info.count).toFixed(1)),
      isSelected: info.hasSelected,
    };
  });

  const total = subset.reduce((s, r) => {
    const cal = calculateCaloriesBreakdown(r, profile);
    const inten = calculateIntensityMinutes(r);
    return s + (metric === 'steps' ? r.steps : metric === 'calories' ? cal.total : inten.total);
  }, 0);

  const secondaryTotal = subset.reduce((s, r) => {
    const cal = calculateCaloriesBreakdown(r, profile);
    const inten = calculateIntensityMinutes(r);
    return s + (metric === 'steps' ? r.km : metric === 'calories' ? cal.active : inten.vigorous);
  }, 0);

  return {
    bars,
    total,
    average: subset.length ? Math.round(total / subset.length) : 0,
    secondaryTotal: Number(secondaryTotal.toFixed(1)),
    label: 'Last 12 Months (Daily Avg)',
  };
}

export function exportRowsToCsv(
  rows: DailyEntry[],
  profile: UserProfile,
  goalsMap: Map<string, DailyGoalInfo>
): string {
  const header = [
    'Date',
    'Daily Steps Goal',
    'Steps',
    'KM',
    'Calories Burned',
    'Resting Calories',
    'Active Calories',
    'Intensity Minutes (Total)',
    'Moderate Minutes',
    'Vigorous Minutes',
    'Work Start',
    'Work Peak Time',
    'Work Ends',
    'Work Moving Intensity (%)',
    'Activities (Name|Min|HH:MM; ...)',
  ];

  const lines = rows.map((r) => {
    const cal = calculateCaloriesBreakdown(r, profile);
    const inten = calculateIntensityMinutes(r);
    const goal = goalsMap.get(r.id)?.goal ?? profile.initialStepGoal;
    const actText = r.activities
      .filter((a) => a.name.trim() || a.length > 0)
      .map((a) => `${a.name.trim() || 'Walking'}|${a.length}|${a.time || ''}`)
      .join('; ');
    return [
      r.date,
      goal,
      r.steps,
      r.km,
      r.caloriesBurned,
      cal.resting,
      cal.active,
      inten.total,
      inten.moderate,
      inten.vigorous,
      r.workStart,
      r.workPeak,
      r.workEnd,
      r.workIntensity,
      csvEscape(actText),
    ].join(',');
  });

  return [header.join(','), ...lines].join('\n');
}

function csvEscape(val: string): string {
  const safe = String(val ?? '');
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function parseCsvToRows(
  csvText: string,
  profile: UserProfile
): { rows: DailyEntry[]; firstGoal?: number } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { rows: [] };

  const parsed: DailyEntry[] = [];
  let firstGoal: number | undefined;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 4) continue;
    // Detect new 15-col format (with Daily Steps Goal) vs old 16-col format
    const hasGoalCol = lines[0].toLowerCase().includes('goal');
    if (hasGoalCol) {
      const goalNum = Number(cols[1]);
      if (i === 1 && Number.isFinite(goalNum) && goalNum >= 500) {
        firstGoal = Math.round(goalNum);
      }
      const steps = Number(cols[2]) || 0;
      const kmVal = Number(cols[3]);
      const hasKm = cols[3] !== '' && Number.isFinite(kmVal) && kmVal > 0;
      const actRaw = cols[14] || '';
      const activities: ActivityEntry[] = actRaw
        ? actRaw
            .split(';')
            .map((part, idx) => {
              const [name, len, time] = part.trim().split('|');
              return {
                id: `csv-act-${i}-${idx}`,
                name: (name || '').trim(),
                length: Math.max(0, Number(len) || 0),
                time: (time || '07:00').trim(),
              };
            })
            .filter((a) => a.name || a.length > 0)
        : [];
      parsed.push({
        id: `csv-${Date.now()}-${i}`,
        date: cols[0] || new Date().toISOString().slice(0, 10),
        steps,
        km: hasKm ? kmVal : estimateKmFromSteps(steps, profile.heightCm),
        kmManual: hasKm,
        caloriesBurned: Number(cols[4]) || 0,
        workStart: cols[10] || '07:00',
        workPeak: cols[11] || '12:00',
        workEnd: cols[12] || '17:30',
        workIntensity: clampNumber(cols[13] !== undefined && cols[13] !== '' ? Number(cols[13]) : 35, 0, 100),
        activities,
      });
    } else {
      const steps = Number(cols[1]) || 0;
      const kmVal = Number(cols[2]);
      const hasKm = cols[2] !== '' && Number.isFinite(kmVal) && kmVal > 0;
      const actName = cols[13] || '';
      const actLen = Number(cols[14]) || 35;
      parsed.push({
        id: `csv-${Date.now()}-${i}`,
        date: cols[0] || new Date().toISOString().slice(0, 10),
        steps,
        km: hasKm ? kmVal : estimateKmFromSteps(steps, profile.heightCm),
        kmManual: hasKm,
        caloriesBurned: Number(cols[3]) || 0,
        workStart: cols[9] || '07:00',
        workPeak: cols[10] || '12:00',
        workEnd: cols[11] || '17:30',
        workIntensity: clampNumber(cols[12] !== undefined && cols[12] !== '' ? Number(cols[12]) : 35, 0, 100),
        activities:
          actName || cols[14]
            ? [{ id: `csv-act-${i}-0`, name: actName, length: actLen, time: cols[15] || '07:00' }]
            : [],
      });
    }
  }
  return { rows: parsed, firstGoal };
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Fanny Yolan Tamba',
  age: 30,
  weightKg: 77,
  heightCm: 179,
  initialStepGoal: 3390,
  weeklyIntensityGoal: 150,
};

function parseLocalDateParts(dateStr: string): {
  year: number;
  monthIndex: number;
  day: number;
  monthShort: string;
} | null {
  const match = dateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const date = new Date(year, monthIndex, day);
  return {
    year,
    monthIndex,
    day,
    monthShort: date.toLocaleString('en-US', { month: 'short' }),
  };
}

export function sanitizeReportName(name?: string): string {
  const cleaned = (name ?? '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || DEFAULT_PROFILE.name;
}

export function formatDailyReportBaseName(name: string | undefined, dateStr: string): string {
  const safeName = sanitizeReportName(name);
  const parts = parseLocalDateParts(dateStr);
  if (!parts) {
    return `${dateStr} - Fitness Report of ${safeName}`;
  }
  const dayPadded = String(parts.day).padStart(2, '0');
  // Use hyphens instead of slashes so filenames stay valid across OSes and don't create ZIP subfolders
  return `${parts.year}-${parts.monthShort}-${dayPadded} - Fitness Report of ${safeName}`;
}

export function formatZipReportFilename(
  name: string | undefined,
  targetDates: string[],
  activeMonth?: string | null
): string {
  const safeName = sanitizeReportName(name);

  if (activeMonth && /^\d{4}-\d{2}$/.test(activeMonth)) {
    const [yStr, mStr] = activeMonth.split('-');
    const year = Number(yStr);
    const monthIndex = Number(mStr) - 1;
    if (monthIndex >= 0 && monthIndex <= 11) {
      const monthShort = new Date(year, monthIndex, 1).toLocaleString('en-US', {
        month: 'short',
      });
      return `${year} ${monthShort} - Fitness Report of ${safeName}.zip`;
    }
  }

  const sorted = [...targetDates].sort((a, b) => a.localeCompare(b));
  if (sorted.length === 0) {
    return `Fitness Report of ${safeName}.zip`;
  }

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === last) {
    return `${formatDailyReportBaseName(safeName, first)}.zip`;
  }

  const startParts = parseLocalDateParts(first);
  const endParts = parseLocalDateParts(last);
  if (!startParts || !endParts) {
    return `${first}-${last} - Fitness Report of ${safeName}.zip`;
  }

  if (startParts.year === endParts.year && startParts.monthIndex === endParts.monthIndex) {
    return `${startParts.year} ${startParts.monthShort} - Fitness Report of ${safeName}.zip`;
  }

  if (startParts.year === endParts.year) {
    return `${startParts.year} ${startParts.monthShort}-${endParts.monthShort} - Fitness Report of ${safeName}.zip`;
  }

  return `${startParts.year} ${startParts.monthShort}-${endParts.year} ${endParts.monthShort} - Fitness Report of ${safeName}.zip`;
}

export const INITIAL_ROWS: DailyEntry[] = [
  {
    id: 'row-dec-19',
    date: '2026-12-19',
    steps: 4120,
    km: 3.3,
    kmManual: false,
    caloriesBurned: 2340,
    workStart: '09:00',
    workPeak: '13:30',
    workEnd: '17:00',
    workIntensity: 28,
    activities: [
      { id: 'act-19-1', name: 'Morning Walk', length: 22, time: '07:40' },
    ],
  },
  {
    id: 'row-dec-20',
    date: '2026-12-20',
    steps: 6840,
    km: 5.6,
    kmManual: false,
    caloriesBurned: 2680,
    workStart: '08:30',
    workPeak: '11:30',
    workEnd: '17:30',
    workIntensity: 45,
    activities: [
      { id: 'act-20-1', name: 'Running', length: 32, time: '18:10' },
    ],
  },
  {
    id: 'row-dec-21',
    date: '2026-12-21',
    steps: 3150,
    km: 2.6,
    kmManual: false,
    caloriesBurned: 2110,
    workStart: '09:00',
    workPeak: '14:00',
    workEnd: '18:00',
    workIntensity: 18,
    activities: [], // Demonstrates default ordinary Walking fallback
  },
  {
    id: 'row-dec-22',
    date: '2026-12-22',
    steps: 7490,
    km: 6.1,
    kmManual: false,
    caloriesBurned: 2890,
    workStart: '08:00',
    workPeak: '12:00',
    workEnd: '18:00',
    workIntensity: 62,
    activities: [
      { id: 'act-22-1', name: 'Cycling - Move IQ', length: 28, time: '17:45' },
    ],
  },
  {
    id: 'row-dec-23',
    date: '2026-12-23',
    steps: 4920,
    km: 4.0,
    kmManual: false,
    caloriesBurned: 2450,
    workStart: '08:30',
    workPeak: '15:00',
    workEnd: '18:30',
    workIntensity: 38,
    activities: [
      { id: 'act-23-1', name: 'Strength', length: 40, time: '19:00' },
    ],
  },
  {
    id: 'row-dec-24',
    date: '2026-12-24',
    steps: 2890,
    km: 2.4,
    kmManual: false,
    caloriesBurned: 2202,
    workStart: '09:00',
    workPeak: '13:00',
    workEnd: '16:30',
    workIntensity: 15,
    activities: [
      { id: 'act-24-1', name: 'Cycling - Move IQ', length: 7, time: '14:36' },
    ],
  },
  {
    id: 'row-dec-25',
    date: '2026-12-25',
    steps: 5396,
    km: 4.4,
    kmManual: true,
    caloriesBurned: 3520,
    workStart: '08:00',
    workPeak: '21:15',
    workEnd: '22:30',
    workIntensity: 48,
    activities: [
      { id: 'act-25-1', name: 'Cycling - Move IQ', length: 18, time: '08:15' },
      { id: 'act-25-2', name: 'Cycling - Move IQ', length: 24, time: '18:20' },
    ],
  },
];

export function nextDateString(rows: DailyEntry[]): string {
  if (rows.length === 0) return '2026-12-26';
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted[sorted.length - 1].date;
  const parts = last.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return '2026-12-26';
  const d = new Date(parts[0], parts[1] - 1, parts[2] + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
