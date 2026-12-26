export type DashboardTab = 'steps' | 'calories' | 'intensity';

export type TimeRange = '1d' | '7d' | '4w' | '1y';

export interface UserProfile {
  name: string;
  age: number;
  weightKg: number;
  heightCm: number;
  initialStepGoal: number; // Editable only on the oldest date row
  weeklyIntensityGoal: number;
}

export interface ActivityEntry {
  id: string;
  name: string;
  length: number; // minutes
  time: string; // HH:MM
}

export interface DailyEntry {
  id: string;
  date: string; // YYYY-MM-DD
  steps: number;
  km: number;
  kmManual: boolean; // If false, auto-recalculated from steps & height
  caloriesBurned: number;
  activeCalories?: number;
  activeCaloriesManual?: boolean;
  restingCalories?: number;
  restingCaloriesManual?: boolean;
  workStart: string; // HH:MM
  workPeak: string; // HH:MM
  workEnd: string; // HH:MM
  workIntensity: number; // 0-100 % approx total moving intensity
  activities: ActivityEntry[];
}

export interface DailyGoalInfo {
  goal: number;
  isBase: boolean;
  deltaFromPrev: number;
  pctChange: number;
  consecutiveMisses: number;
  reasonText: string;
  formulaText: string;
}

export interface IntensityBreakdown {
  moderate: number;
  vigorous: number;
  total: number; // moderate + vigorous * 2 (Garmin formula)
  stepModerate: number;
  workDurationMin: number;
  workModerate: number;
  workVigorous: number;
  formulaText: string;
}

export interface CaloriesBreakdown {
  total: number;
  resting: number;
  active: number;
  movingMinutes: number;
  nonMovingMinutes: number;
  activeIsManual: boolean;
  restingIsManual: boolean;
}

export interface ActivityBreakdown {
  id: string;
  name: string;
  time: string;
  lengthMin: number;
  moderate: number;
  vigorous: number;
  totalCredit: number;
  isDefaultWalking: boolean;
}

export interface TimelinePoint {
  hour: number; // 0..24
  value: number;
}

export interface TimelineMarker {
  hour: number;
  type: 'sleep' | 'wake' | 'activity';
  label: string;
  activityName?: string;
}

export interface ActiveCell {
  rowId: string;
  colKey: string;
}

export interface BarDatum {
  label: string;
  subLabel?: string;
  value: number;
  secondaryValue?: number;
  goal?: number;
  isSelected?: boolean;
}
