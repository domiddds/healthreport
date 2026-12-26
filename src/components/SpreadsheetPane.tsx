import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  Eye,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ActiveCell,
  ActivityEntry,
  DailyEntry,
  DailyGoalInfo,
  UserProfile,
} from '../types/fitness';
import {
  calculateCaloriesBreakdown,
  calculateIntensityMinutes,
  calculateRestingCalories,
  clampNumber,
  formatWeekdayShort,
  getDayOfWeek,
} from '../utils/calculations';

interface SpreadsheetPaneProps {
  profile: UserProfile;
  onProfileChange: (next: UserProfile) => void;
  rows: DailyEntry[];
  goalsMap: Map<string, DailyGoalInfo>;
  selectedRowId: string;
  onSelectRow: (id: string) => void;
  onUpdateCell: (rowId: string, field: keyof DailyEntry, rawValue: string | number) => void;
  onAddActivity: (rowId: string) => void;
  onUpdateActivity: (
    rowId: string,
    activityId: string,
    field: keyof ActivityEntry,
    rawValue: string | number
  ) => void;
  onDeleteActivity: (rowId: string, activityId: string) => void;
  onAddRow: () => void;
  onDuplicateRow: (id: string) => void;
  onDeleteRow: (id: string) => void;
  onExportCsv: () => void;
  onImportCsv: (file: File) => void;
  onResetSample: () => void;
  onCloseMobile?: () => void;
  onDownloadReport?: () => void;
  availableMonths?: { key: string; label: string; shortLabel: string; count: number }[];
  selectedZipMonth?: string;
  onSelectZipMonth?: (key: string) => void;
}

const COLUMN_LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
];
const NAV_COLUMNS = [
  'date',
  'goal',
  'steps',
  'km',
  'activeCalories',
  'restingCalories',
  'intensityFormula',
  'workStart',
  'workPeak',
  'workEnd',
  'workIntensity',
  'activityName',
  'activityLength',
  'activityTime',
] as const;

export const SpreadsheetPane: React.FC<SpreadsheetPaneProps> = ({
  profile,
  onProfileChange,
  rows,
  goalsMap,
  selectedRowId,
  onSelectRow,
  onUpdateCell,
  onAddActivity,
  onUpdateActivity,
  onDeleteActivity,
  onAddRow,
  onDuplicateRow,
  onDeleteRow,
  onExportCsv,
  onImportCsv,
  onResetSample,
  onCloseMobile,
  onDownloadReport,
  availableMonths = [],
  selectedZipMonth = 'all',
  onSelectZipMonth,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const footerScrollRef = useRef<HTMLDivElement>(null);
  const [activeCell, setActiveCell] = useState<ActiveCell>({
    rowId: selectedRowId,
    colKey: 'steps',
  });

  const renderColGroup = () => (
    <colgroup>
      <col className="w-[38px]" />
      <col className="w-[164px]" />
      <col className="w-[82px]" />
      <col className="w-[78px]" />
      <col className="w-[62px]" />
      <col className="w-[82px]" />
      <col className="w-[82px]" />
      <col className="w-[96px]" />
      <col className="w-[80px]" />
      <col className="w-[80px]" />
      <col className="w-[80px]" />
      <col className="w-[72px]" />
      <col className="w-[144px]" />
      <col className="w-[66px]" />
      <col className="w-[82px]" />
      <col className="w-[62px]" />
    </colgroup>
  );

  const restingCalories = useMemo(() => calculateRestingCalories(profile), [profile]);

  // Display newest dates at the top while keeping calculations chronological ascending
  const displayRows = useMemo(() => [...rows].reverse(), [rows]);

  const selectedRowIndex = Math.max(
    0,
    displayRows.findIndex((r) => r.id === activeCell.rowId)
  );
  const activeRow = displayRows[selectedRowIndex] ?? displayRows[0];
  const activeColIdx = Math.max(
    0,
    NAV_COLUMNS.indexOf(activeCell.colKey as (typeof NAV_COLUMNS)[number])
  );
  const cellCoord = `${COLUMN_LETTERS[activeColIdx] ?? 'A'}${selectedRowIndex + 1}`;

  const formulaBarContent = useMemo(() => {
    if (!activeRow) return '';
    const inten = calculateIntensityMinutes(activeRow);
    const cal = calculateCaloriesBreakdown(activeRow, profile);
    const goalInfo = goalsMap.get(activeRow.id);
    const dayGoal = goalInfo?.goal ?? profile.initialStepGoal;

    switch (activeCell.colKey) {
      case 'goal':
        return goalInfo ? `${goalInfo.formulaText}   (${goalInfo.reasonText})` : String(dayGoal);
      case 'intensityFormula':
        return `${inten.formulaText}   →  ${inten.moderate} Mod + ${inten.vigorous} Vig (×2) = ${inten.total} min`;
      case 'km':
        return activeRow.kmManual
          ? `${activeRow.km} km (manual override — clear to auto-calc from Height & Steps)`
          : `=ROUND(Steps * (${profile.heightCm} * 0.455 / 100000), 1)   →  ${activeRow.km} km`;
      case 'activeCalories':
        return cal.activeIsManual
          ? `${cal.active.toLocaleString()} kcal Active (manual override — clear to auto-calc from Steps reference table)`
          : `=STEPS_CAL_TABLE(${activeRow.steps.toLocaleString()} steps, ${activeRow.workIntensity}% intensity)   →  ${cal.active.toLocaleString()} kcal Active (Total ${cal.total.toLocaleString()} kcal)`;
      case 'restingCalories':
        return cal.restingIsManual
          ? `${cal.resting.toLocaleString()} kcal Resting (manual override — clear to auto-calc from non-moving time)`
          : `=RESTING_RANGE(2600..2900, ${cal.nonMovingMinutes.toLocaleString()}m non-moving / ${cal.movingMinutes}m moving)   →  ${cal.resting.toLocaleString()} kcal Resting (Total ${cal.total.toLocaleString()} kcal)`;
      case 'workIntensity':
        return `${activeRow.workIntensity}% approx. moving intensity (Work span: ${Math.round((inten.workDurationMin / 60) * 10) / 10} hrs)`;
      case 'steps':
        return `${activeRow.steps.toLocaleString()} steps   (${Math.round((activeRow.steps / Math.max(1, dayGoal)) * 100)}% of ${dayGoal.toLocaleString()} daily goal)`;
      case 'activityName':
      case 'activityLength':
      case 'activityTime':
        return activeRow.activities.length === 0
          ? 'No activity entered — defaults to ordinary Walking (35 min @ 07:00) on phone report.'
          : `${activeRow.activities.length} logged ${activeRow.activities.length === 1 ? 'activity' : 'activities'} for ${activeRow.date}`;
      default: {
        const key = activeCell.colKey as keyof DailyEntry;
        const val = activeRow[key];
        return typeof val === 'string' || typeof val === 'number' ? String(val) : '';
      }
    }
  }, [activeRow, activeCell.colKey, profile, goalsMap]);

  const totals = useMemo(() => {
    if (rows.length === 0) {
      return { avgGoal: 0, avgSteps: 0, totalKm: 0, avgActive: 0, avgResting: 0, totalIntensity: 0 };
    }
    const sumGoal = rows.reduce(
      (s, r) => s + (goalsMap.get(r.id)?.goal ?? profile.initialStepGoal),
      0
    );
    const sumSteps = rows.reduce((s, r) => s + r.steps, 0);
    const sumKm = rows.reduce((s, r) => s + r.km, 0);
    const sumActive = rows.reduce((s, r) => s + calculateCaloriesBreakdown(r, profile).active, 0);
    const sumResting = rows.reduce((s, r) => s + calculateCaloriesBreakdown(r, profile).resting, 0);
    const sumInt = rows.reduce((s, r) => s + calculateIntensityMinutes(r).total, 0);
    return {
      avgGoal: Math.round(sumGoal / rows.length),
      avgSteps: Math.round(sumSteps / rows.length),
      totalKm: Number(sumKm.toFixed(1)),
      avgActive: Math.round(sumActive / rows.length),
      avgResting: Math.round(sumResting / rows.length),
      totalIntensity: sumInt,
    };
  }, [rows, goalsMap, profile]);

  const focusCell = (rowIndex: number, colIndex: number) => {
    const clampedRow = Math.max(0, Math.min(displayRows.length - 1, rowIndex));
    const clampedCol = Math.max(0, Math.min(NAV_COLUMNS.length - 1, colIndex));
    const targetRow = displayRows[clampedRow];
    const targetCol = NAV_COLUMNS[clampedCol];
    if (!targetRow) return;
    setActiveCell({ rowId: targetRow.id, colKey: targetCol });
    onSelectRow(targetRow.id);
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-cell="${targetRow.id}:${targetCol}"]`
      );
      if (el) el.focus();
    });
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLDivElement>,
    rowIndex: number,
    colIndex: number
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      focusCell(rowIndex + (e.shiftKey ? -1 : 1), colIndex);
    }
  };

  const isCellFocused = (rowId: string, colKey: string) =>
    activeCell.rowId === rowId && activeCell.colKey === colKey;

  const cellOutline = (rowId: string, colKey: string) =>
    isCellFocused(rowId, colKey)
      ? 'ring-2 ring-inset ring-emerald-700 bg-white z-10 relative'
      : '';

  return (
    <section className="spreadsheet-calibri flex flex-col h-full min-h-0 bg-white border-r border-slate-300 text-slate-950">
      {/* Mobile/Tablet Drawer Header (only shown when opened via HELP / 3-dots) */}
      {onCloseMobile && (
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white shrink-0">
          <div className="text-[16px] font-bold tracking-tight">
            Input Spreadsheet
          </div>
          <div className="flex items-center gap-2">
            {onDownloadReport && availableMonths.length > 0 && onSelectZipMonth && (
              <select
                aria-label="Select month to export"
                value={selectedZipMonth}
                onChange={(e) => onSelectZipMonth(e.target.value)}
                className="h-8 px-2 rounded-md text-[12.5px] font-semibold bg-white/10 border border-white/20 text-white focus:outline-none cursor-pointer"
              >
                <option value="all" className="text-slate-900">
                  All ({rows.length})
                </option>
                {availableMonths.map((m) => (
                  <option key={m.key} value={m.key} className="text-slate-900">
                    {m.shortLabel} ({m.count})
                  </option>
                ))}
              </select>
            )}
            {onDownloadReport && (
              <button
                type="button"
                onClick={onDownloadReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                ZIP
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top Profile Inputs: Age, Weight, Height + Daily Steps Goal & Weekly Intensity Goal */}
      <div className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-slate-300 bg-slate-50">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-bold text-slate-800">
                Age (yrs)
              </span>
              <input
                type="number"
                min={10}
                max={120}
                value={profile.age}
                onChange={(e) =>
                  onProfileChange({
                    ...profile,
                    age: clampNumber(Number(e.target.value) || 0, 10, 120),
                  })
                }
                className="w-[82px] h-9 px-2.5 bg-white border border-slate-400 rounded-md text-[15px] tabular-nums font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-700"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-bold text-slate-800">
                Weight (kg)
              </span>
              <input
                type="number"
                min={25}
                max={300}
                step={0.5}
                value={profile.weightKg}
                onChange={(e) =>
                  onProfileChange({
                    ...profile,
                    weightKg: clampNumber(Number(e.target.value) || 0, 25, 300),
                  })
                }
                className="w-[90px] h-9 px-2.5 bg-white border border-slate-400 rounded-md text-[15px] tabular-nums font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-700"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-bold text-slate-800">
                Height (cm)
              </span>
              <input
                type="number"
                min={100}
                max={250}
                value={profile.heightCm}
                onChange={(e) =>
                  onProfileChange({
                    ...profile,
                    heightCm: clampNumber(Number(e.target.value) || 0, 100, 250),
                  })
                }
                className="w-[90px] h-9 px-2.5 bg-white border border-slate-400 rounded-md text-[15px] tabular-nums font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-700"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-bold text-slate-800">
                Name
              </span>
              <input
                type="text"
                value={profile.name}
                placeholder="Fanny Yolan Tamba"
                onChange={(e) =>
                  onProfileChange({
                    ...profile,
                    name: e.target.value,
                  })
                }
                className="w-[200px] sm:w-[210px] h-9 px-2.5 bg-white border border-slate-400 rounded-md text-[14px] font-bold text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-700"
              />
            </label>

            <div className="h-9 px-3 flex items-center gap-1.5 border-l border-slate-300">
              <span className="text-[13px] font-semibold text-slate-700 whitespace-nowrap">
                Resting BMR:
              </span>
              <span className="text-[15px] tabular-nums font-bold text-blue-800 whitespace-nowrap">
                {restingCalories.toLocaleString()} kcal
              </span>
            </div>
          </div>

          <div className="flex items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-bold text-emerald-900 whitespace-nowrap">
                Daily Steps Goal
              </span>
              <input
                type="number"
                min={500}
                max={100000}
                step={50}
                value={profile.initialStepGoal}
                onChange={(e) =>
                  onProfileChange({
                    ...profile,
                    initialStepGoal: Math.max(500, Number(e.target.value) || 500),
                  })
                }
                className="w-[104px] h-9 px-2.5 bg-white border-2 border-emerald-600/70 rounded-md text-[15px] tabular-nums font-bold text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-700"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-bold text-slate-800 whitespace-nowrap">
                Weekly Min Goal
              </span>
              <input
                type="number"
                min={30}
                max={1000}
                step={10}
                value={profile.weeklyIntensityGoal}
                onChange={(e) =>
                  onProfileChange({
                    ...profile,
                    weeklyIntensityGoal: Math.max(30, Number(e.target.value) || 150),
                  })
                }
                className="w-[96px] h-9 px-2.5 bg-white border border-slate-400 rounded-md text-[15px] tabular-nums font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-700"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Spreadsheet Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-slate-300 bg-white">
        <div className="flex items-center gap-2 text-[13.5px] text-slate-700">
          <span className="font-bold text-slate-950 text-[15px]">
            Daily Log Sheet
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums font-medium">{rows.length} dates</span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span className="hidden sm:inline text-slate-700">
            Shaded cells are auto-calculated (read-only)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onAddRow();
              requestAnimationFrame(() => {
                if (tableScrollRef.current) {
                  tableScrollRef.current.scrollTop = 0;
                }
              });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-bold bg-emerald-700 text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Date
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportCsv(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-semibold text-slate-900 bg-slate-100 border border-slate-300 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-semibold text-slate-900 bg-slate-100 border border-slate-300 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={onResetSample}
            title="Restore sample dataset"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[13px] font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Excel Formula Bar */}
      <div className="flex items-center border-b border-slate-300 bg-slate-50 h-9 text-[13.5px]">
        <div className="w-12 h-full flex items-center justify-center border-r border-slate-300 bg-slate-200/80 text-slate-950 font-bold tabular-nums shrink-0">
          {cellCoord}
        </div>
        <div className="w-9 h-full flex items-center justify-center border-r border-slate-300 text-emerald-800 font-bold italic shrink-0 text-[15px]">
          fx
        </div>
        <div
          className="flex-1 px-3 text-slate-900 font-medium truncate tabular-nums"
          title={formulaBarContent}
        >
          {formulaBarContent}
        </div>
      </div>

      {/* Scrollable Excel Grid */}
      <div
        ref={tableScrollRef}
        onScroll={(e) => {
          if (footerScrollRef.current) {
            footerScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
          }
        }}
        className="flex-1 min-h-0 overflow-auto sheet-scroll bg-white"
      >
        <table className="w-full border-collapse table-fixed min-w-[1300px] text-[13.5px]">
          {renderColGroup()}
          <thead className="sticky top-0 z-20 select-none">
            {/* Row 0: Excel Column Letters */}
            <tr className="bg-slate-200/75 text-[12px] font-bold text-slate-700">
              <th className="w-[38px] h-6 border-r border-b border-slate-400/70 bg-slate-200" />
              <th className="w-[164px] h-6 border-r border-b border-slate-400/70">A</th>
              <th className="w-[82px] h-6 border-r border-b border-slate-400/70">B</th>
              <th className="w-[78px] h-6 border-r border-b border-slate-400/70">C</th>
              <th className="w-[62px] h-6 border-r border-b border-slate-400/70">D</th>
              <th className="w-[82px] h-6 border-r border-b border-slate-400/70">E</th>
              <th className="w-[82px] h-6 border-r border-b border-slate-400/70">F</th>
              <th className="w-[96px] h-6 border-r border-b border-slate-400/70">G</th>
              <th className="w-[80px] h-6 border-r border-b border-slate-400/70">H</th>
              <th className="w-[80px] h-6 border-r border-b border-slate-400/70">I</th>
              <th className="w-[80px] h-6 border-r border-b border-slate-400/70">J</th>
              <th className="w-[72px] h-6 border-r border-b border-slate-400/70">K</th>
              <th className="w-[144px] h-6 border-r border-b border-slate-400/70">L</th>
              <th className="w-[66px] h-6 border-r border-b border-slate-400/70">M</th>
              <th className="w-[82px] h-6 border-r border-b border-slate-400/70">N</th>
              <th className="w-[62px] h-6 border-b border-slate-400/70" />
            </tr>

            {/* Row 1: Primary Grouped Headers */}
            <tr className="bg-slate-100 text-slate-950 text-[13px] font-bold">
              <th
                rowSpan={2}
                className="border-r border-b border-slate-400/80 bg-slate-200 text-slate-700"
              >
                #
              </th>
              <th
                rowSpan={2}
                className="border-r border-b border-slate-400/80 px-2 py-1.5 text-left"
              >
                Date
              </th>
              <th
                colSpan={3}
                className="border-r border-b border-slate-400/80 px-2 py-1.5 text-center bg-emerald-100 text-emerald-950"
              >
                Steps
              </th>
              <th
                colSpan={2}
                className="border-r border-b border-slate-400/80 px-2 py-1.5 text-center bg-rose-100 text-rose-950"
              >
                Calories Burned
              </th>
              <th
                rowSpan={2}
                className="border-r border-b border-slate-400/80 px-1.5 py-1.5 text-center leading-tight bg-sky-100 text-sky-950"
                title="Auto-formulated from Steps and Work (Moderate + Vigorous × 2)"
              >
                Intensity
                <br />
                Minutes
              </th>
              <th
                colSpan={4}
                className="border-r border-b border-slate-400/80 px-2 py-1.5 text-center bg-amber-100 text-amber-950"
              >
                Work
              </th>
              <th
                colSpan={3}
                className="border-r border-b border-slate-400/80 px-2 py-1.5 text-center bg-indigo-100 text-indigo-950"
              >
                Activity
              </th>
              <th
                rowSpan={2}
                className="border-b border-slate-400/80 px-1 py-1.5 text-center text-[12px] text-slate-800"
              >
                Row
              </th>
            </tr>

            {/* Row 2: Sub-headers underneath Steps, Calories Burned, Work, and Activity */}
            <tr className="bg-slate-100 text-[12px] font-bold text-slate-900">
              <th
                className="border-r border-b border-slate-400/80 px-1.5 py-1.5 text-right bg-emerald-100/70"
                title="Referenced from Daily Steps Goal input above; adapts automatically"
              >
                Goal
              </th>
              <th className="border-r border-b border-slate-400/80 px-1.5 py-1.5 text-right bg-emerald-50">
                Steps
              </th>
              <th className="border-r border-b border-slate-400/80 px-1.5 py-1.5 text-right bg-emerald-50">
                KM
              </th>
              <th
                className="border-r border-b border-slate-400/80 px-1.5 py-1.5 text-right bg-rose-50 leading-tight"
                title="Auto-calculated from daily steps reference table (clear cell to reset)"
              >
                Active Calories
              </th>
              <th
                className="border-r border-b border-slate-400/80 px-1.5 py-1.5 text-right bg-rose-50/75 leading-tight"
                title="Auto-calculated 2,600–2,900 kcal from non-moving time (clear cell to reset)"
              >
                Resting Calories
              </th>
              <th className="border-r border-b border-slate-400/80 px-1 py-1.5 text-center bg-amber-50">
                Start
              </th>
              <th className="border-r border-b border-slate-400/80 px-1 py-1.5 text-center bg-amber-50">
                Peak Time
              </th>
              <th className="border-r border-b border-slate-400/80 px-1 py-1.5 text-center bg-amber-50">
                Ends
              </th>
              <th
                className="border-r border-b border-slate-400/80 px-1 py-1.5 text-right bg-amber-50"
                title="Approximate total moving intensity (%)"
              >
                Intensity %
              </th>
              <th className="border-r border-b border-slate-400/80 px-2 py-1.5 text-left bg-indigo-50">
                Name
              </th>
              <th className="border-r border-b border-slate-400/80 px-1 py-1.5 text-right bg-indigo-50">
                Len (m)
              </th>
              <th className="border-r border-b border-slate-400/80 px-1 py-1.5 text-center bg-indigo-50">
                Time
              </th>
            </tr>
          </thead>

          <tbody>
            {displayRows.map((row, rowIdx) => {
              const isSelected = row.id === selectedRowId;
              const goalInfo = goalsMap.get(row.id);
              const isOldest = Boolean(goalInfo?.isBase);
              const dayGoal = goalInfo?.goal ?? profile.initialStepGoal;
              const inten = calculateIntensityMinutes(row);
              const cal = calculateCaloriesBreakdown(row, profile);
              const isLowIntensity = inten.total < 30;
              const dow = getDayOfWeek(row.date);
              const isWeekend = dow === 0 || dow === 6;
              const dayShort = formatWeekdayShort(row.date);
              const weekendRowBorder = isWeekend
                ? 'border-t-2 border-t-amber-500 border-b-2 border-b-amber-500'
                : 'border-b border-slate-300';
              const actRows: (ActivityEntry | null)[] =
                row.activities.length > 0 ? row.activities : [null];
              const span = actRows.length;

              const rowBg = isSelected
                ? 'bg-emerald-50/55'
                : isWeekend
                  ? 'bg-amber-50/50 hover:bg-amber-50/80'
                  : rowIdx % 2 === 1
                    ? 'bg-slate-50/45 hover:bg-slate-100/70'
                    : 'bg-white hover:bg-slate-50';

              return (
                <React.Fragment key={row.id}>
                  {actRows.map((act, actIdx) => {
                    const isFirstAct = actIdx === 0;
                    const isLastAct = actIdx === span - 1;
                    const borderBottomClass = isWeekend
                      ? isLastAct
                        ? 'border-b-2 border-b-amber-500'
                        : 'border-b border-slate-200'
                      : isLastAct
                        ? 'border-b border-slate-300'
                        : 'border-b border-slate-200';
                    const borderTopClass =
                      isWeekend && isFirstAct ? 'border-t-2 border-t-amber-500' : '';

                    return (
                      <tr
                        key={act ? act.id : `${row.id}-empty-act`}
                        onClick={() => onSelectRow(row.id)}
                        className={`${rowBg} transition-colors`}
                      >
                        {isFirstAct && (
                          <>
                            {/* Row Number */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} text-center text-[13px] font-bold tabular-nums select-none cursor-pointer align-middle ${
                                isSelected
                                  ? 'bg-emerald-700 text-white'
                                  : isWeekend
                                    ? 'bg-amber-100 text-amber-950'
                                    : 'bg-slate-200/70 text-slate-800'
                              }`}
                            >
                              {rowIdx + 1}
                            </td>

                            {/* Date with Day of Week */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${cellOutline(
                                row.id,
                                'date'
                              )}`}
                            >
                              <div className="flex items-center h-10 pl-1.5 pr-0.5 gap-1">
                                <span
                                  className={`w-[32px] text-center text-[11px] font-bold rounded py-0.5 shrink-0 select-none ${
                                    isWeekend
                                      ? 'bg-amber-200/80 text-amber-950'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  {dayShort}
                                </span>
                                <input
                                  data-cell={`${row.id}:date`}
                                  type="date"
                                  value={row.date}
                                  onFocus={() => {
                                    setActiveCell({ rowId: row.id, colKey: 'date' });
                                    onSelectRow(row.id);
                                  }}
                                  onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 0)}
                                  onChange={(e) => onUpdateCell(row.id, 'date', e.target.value)}
                                  className="cell-input flex-1 min-w-0 h-10 px-1 bg-transparent text-[13px] tabular-nums font-medium text-slate-950 focus:outline-none"
                                />
                              </div>
                            </td>

                            {/* Adaptive Daily Steps Goal (ALL cells read-only; soft emerald background) */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle bg-emerald-50/90 ${cellOutline(
                                row.id,
                                'goal'
                              )}`}
                            >
                              <div
                                role="button"
                                tabIndex={0}
                                data-cell={`${row.id}:goal`}
                                onClick={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'goal' });
                                  onSelectRow(row.id);
                                }}
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'goal' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 1)}
                                title={goalInfo?.reasonText}
                                className="w-full h-10 px-2 flex flex-col justify-center items-end cursor-default select-none focus:outline-none"
                              >
                                <span className="tabular-nums text-[14px] font-bold text-emerald-950 leading-tight">
                                  {dayGoal.toLocaleString()}
                                </span>
                                {goalInfo && (
                                  <span
                                    className={`tabular-nums text-[11px] font-semibold leading-tight ${
                                      isOldest
                                        ? 'text-emerald-900'
                                        : goalInfo.deltaFromPrev >= 0
                                          ? 'text-emerald-800'
                                          : 'text-rose-700'
                                    }`}
                                  >
                                    {isOldest
                                      ? 'base'
                                      : `${goalInfo.deltaFromPrev >= 0 ? '+' : ''}${goalInfo.pctChange.toFixed(1)}%`}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Steps */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${cellOutline(
                                row.id,
                                'steps'
                              )}`}
                            >
                              <input
                                data-cell={`${row.id}:steps`}
                                type="number"
                                min={0}
                                max={200000}
                                value={row.steps}
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'steps' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 2)}
                                onChange={(e) =>
                                  onUpdateCell(
                                    row.id,
                                    'steps',
                                    Math.max(0, Number(e.target.value) || 0)
                                  )
                                }
                                className="cell-input w-full h-10 px-2 bg-transparent text-right text-[14px] tabular-nums font-bold text-slate-950 focus:outline-none"
                              />
                            </td>

                            {/* KM */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${
                                row.kmManual ? '' : 'bg-slate-100'
                              } ${cellOutline(row.id, 'km')}`}
                            >
                              <input
                                data-cell={`${row.id}:km`}
                                type="number"
                                min={0}
                                step={0.1}
                                value={row.km}
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'km' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 3)}
                                onChange={(e) => onUpdateCell(row.id, 'km', e.target.value)}
                                className={`cell-input w-full h-10 px-2 bg-transparent text-right text-[14px] tabular-nums focus:outline-none ${
                                  row.kmManual
                                    ? 'text-slate-950 font-bold'
                                    : 'text-slate-700 italic font-medium'
                                }`}
                              />
                            </td>

                            {/* Active Calories (auto from Steps table; editable override) */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${
                                cal.activeIsManual ? '' : 'bg-rose-50/60'
                              } ${cellOutline(row.id, 'activeCalories')}`}
                            >
                              <input
                                data-cell={`${row.id}:activeCalories`}
                                type="number"
                                min={0}
                                max={10000}
                                value={cal.active}
                                title={
                                  cal.activeIsManual
                                    ? 'Manual override (clear cell to revert to Steps table)'
                                    : `Auto from ${row.steps.toLocaleString()} steps (clear or edit to override)`
                                }
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'activeCalories' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 4)}
                                onChange={(e) =>
                                  onUpdateCell(row.id, 'activeCalories', e.target.value)
                                }
                                className={`cell-input w-full h-10 px-2 bg-transparent text-right text-[14px] tabular-nums focus:outline-none ${
                                  cal.activeIsManual
                                    ? 'text-slate-950 font-bold'
                                    : 'text-rose-900 italic font-medium'
                                }`}
                              />
                            </td>

                            {/* Resting Calories (auto 2600-2900 from non-moving time; editable override) */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${
                                cal.restingIsManual ? '' : 'bg-rose-50/40'
                              } ${cellOutline(row.id, 'restingCalories')}`}
                            >
                              <input
                                data-cell={`${row.id}:restingCalories`}
                                type="number"
                                min={0}
                                max={10000}
                                value={cal.resting}
                                title={
                                  cal.restingIsManual
                                    ? 'Manual override (clear cell to revert to non-moving estimate)'
                                    : `Auto 2,600–2,900 kcal (${cal.nonMovingMinutes.toLocaleString()}m non-moving)`
                                }
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'restingCalories' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 5)}
                                onChange={(e) =>
                                  onUpdateCell(row.id, 'restingCalories', e.target.value)
                                }
                                className={`cell-input w-full h-10 px-2 bg-transparent text-right text-[14px] tabular-nums focus:outline-none ${
                                  cal.restingIsManual
                                    ? 'text-slate-950 font-bold'
                                    : 'text-blue-900 italic font-medium'
                                }`}
                              />
                            </td>

                            {/* Intensity Minutes (Formulated Read-Only Cell; red warning if < 30 min) */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${
                                isLowIntensity ? 'bg-rose-100/90' : 'bg-sky-50/95'
                              } ${cellOutline(row.id, 'intensityFormula')}`}
                            >
                              <div
                                role="button"
                                tabIndex={0}
                                data-cell={`${row.id}:intensityFormula`}
                                onClick={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'intensityFormula' });
                                  onSelectRow(row.id);
                                }}
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'intensityFormula' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 6)}
                                title={`${
                                  isLowIntensity ? 'Warning: under 30 min — ' : ''
                                }${inten.moderate} Moderate + ${inten.vigorous} Vigorous (×2) = ${inten.total} min`}
                                className="w-full h-10 px-2 flex flex-col justify-center items-end cursor-default focus:outline-none"
                              >
                                <span
                                  className={`inline-flex items-center gap-1 tabular-nums text-[14px] font-bold leading-tight whitespace-nowrap ${
                                    isLowIntensity ? 'text-rose-700' : 'text-sky-950'
                                  }`}
                                >
                                  {isLowIntensity && (
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                  )}
                                  {inten.total} min
                                </span>
                                <span
                                  className={`tabular-nums text-[11px] font-semibold leading-tight ${
                                    isLowIntensity ? 'text-rose-600' : 'text-sky-900'
                                  }`}
                                >
                                  {inten.moderate}m · {inten.vigorous}v
                                </span>
                              </div>
                            </td>

                            {/* Work Start */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${cellOutline(
                                row.id,
                                'workStart'
                              )}`}
                            >
                              <input
                                data-cell={`${row.id}:workStart`}
                                type="time"
                                value={row.workStart}
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'workStart' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 7)}
                                onChange={(e) => onUpdateCell(row.id, 'workStart', e.target.value)}
                                className="cell-input w-full h-10 px-1.5 bg-transparent text-center text-[13px] tabular-nums font-medium text-slate-950 focus:outline-none"
                              />
                            </td>

                            {/* Work Peak Time */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${cellOutline(
                                row.id,
                                'workPeak'
                              )}`}
                            >
                              <input
                                data-cell={`${row.id}:workPeak`}
                                type="time"
                                value={row.workPeak}
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'workPeak' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 8)}
                                onChange={(e) => onUpdateCell(row.id, 'workPeak', e.target.value)}
                                className="cell-input w-full h-10 px-1.5 bg-transparent text-center text-[13px] tabular-nums font-medium text-slate-950 focus:outline-none"
                              />
                            </td>

                            {/* Work Ends */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${cellOutline(
                                row.id,
                                'workEnd'
                              )}`}
                            >
                              <input
                                data-cell={`${row.id}:workEnd`}
                                type="time"
                                value={row.workEnd}
                                onFocus={() => {
                                  setActiveCell({ rowId: row.id, colKey: 'workEnd' });
                                  onSelectRow(row.id);
                                }}
                                onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 9)}
                                onChange={(e) => onUpdateCell(row.id, 'workEnd', e.target.value)}
                                className="cell-input w-full h-10 px-1.5 bg-transparent text-center text-[13px] tabular-nums font-medium text-slate-950 focus:outline-none"
                              />
                            </td>

                            {/* Work Approx Moving Intensity (%) */}
                            <td
                              rowSpan={span}
                              className={`border-r ${weekendRowBorder} p-0 align-middle ${cellOutline(
                                row.id,
                                'workIntensity'
                              )}`}
                            >
                              <div className="relative flex items-center">
                                <input
                                  data-cell={`${row.id}:workIntensity`}
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={row.workIntensity}
                                  onFocus={() => {
                                    setActiveCell({ rowId: row.id, colKey: 'workIntensity' });
                                    onSelectRow(row.id);
                                  }}
                                  onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 10)}
                                  onChange={(e) =>
                                    onUpdateCell(
                                      row.id,
                                      'workIntensity',
                                      clampNumber(Number(e.target.value) || 0, 0, 100)
                                    )
                                  }
                                  className="cell-input w-full h-10 pl-2 pr-5 bg-transparent text-right text-[14px] tabular-nums font-bold text-slate-950 focus:outline-none"
                                />
                                <span className="absolute right-1.5 text-[12px] font-semibold text-slate-700 pointer-events-none">
                                  %
                                </span>
                              </div>
                            </td>
                          </>
                        )}

                        {/* Activity Name + inline (+) button on first activity line */}
                        <td
                          className={`border-r ${borderTopClass} ${borderBottomClass} p-0 ${
                            act ? '' : 'bg-slate-100'
                          } ${isFirstAct ? cellOutline(row.id, 'activityName') : ''}`}
                        >
                          <div className="flex items-center h-9.5">
                            {act ? (
                              <>
                                <input
                                  data-cell={isFirstAct ? `${row.id}:activityName` : undefined}
                                  type="text"
                                  placeholder="Walking (default)"
                                  value={act.name}
                                  onFocus={() => {
                                    setActiveCell({ rowId: row.id, colKey: 'activityName' });
                                    onSelectRow(row.id);
                                  }}
                                  onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 11)}
                                  onChange={(e) =>
                                    onUpdateActivity(row.id, act.id, 'name', e.target.value)
                                  }
                                  className="cell-input flex-1 min-w-0 h-full px-2 bg-transparent text-[13.5px] font-medium text-slate-950 placeholder:text-slate-600 placeholder:italic focus:outline-none truncate"
                                />
                                {isFirstAct ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onAddActivity(row.id);
                                    }}
                                    title="Add another activity for this date"
                                    className="w-6 h-6 mr-1 rounded flex items-center justify-center text-indigo-700 hover:bg-indigo-100 shrink-0 cursor-pointer"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteActivity(row.id, act.id);
                                    }}
                                    title="Remove this activity"
                                    className="w-6 h-6 mr-1 rounded flex items-center justify-center text-slate-600 hover:text-rose-700 hover:bg-rose-50 shrink-0 cursor-pointer text-[15px] font-bold leading-none"
                                  >
                                    ×
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <div
                                  onClick={() => {
                                    setActiveCell({ rowId: row.id, colKey: 'activityName' });
                                    onSelectRow(row.id);
                                  }}
                                  className="flex-1 px-2 text-[13px] italic font-medium text-slate-700 truncate cursor-default"
                                  title="No activity added — automatically counted as ordinary Walking"
                                >
                                  Walking (default)
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onAddActivity(row.id);
                                  }}
                                  title="Add activity for this date"
                                  className="w-6 h-6 mr-1 rounded flex items-center justify-center text-indigo-700 hover:bg-indigo-100 shrink-0 cursor-pointer"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>

                        {/* Activity Length */}
                        <td
                          className={`border-r ${borderTopClass} ${borderBottomClass} p-0 ${
                            act ? '' : 'bg-slate-100'
                          } ${isFirstAct ? cellOutline(row.id, 'activityLength') : ''}`}
                        >
                          {act ? (
                            <input
                              data-cell={isFirstAct ? `${row.id}:activityLength` : undefined}
                              type="number"
                              min={0}
                              max={600}
                              value={act.length}
                              onFocus={() => {
                                setActiveCell({ rowId: row.id, colKey: 'activityLength' });
                                onSelectRow(row.id);
                              }}
                              onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 12)}
                              onChange={(e) =>
                                onUpdateActivity(
                                  row.id,
                                  act.id,
                                  'length',
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                              }
                              className="cell-input w-full h-9.5 px-2 bg-transparent text-right text-[14px] tabular-nums font-bold text-slate-950 focus:outline-none"
                            />
                          ) : (
                            <div
                              className="h-9.5 px-2 flex items-center justify-end text-[12.5px] font-medium italic text-slate-600 select-none tabular-nums"
                              title="Default Walking duration (35 min before edited)"
                            >
                              {Math.max(35, Math.min(60, Math.round(row.steps / 450)))}
                            </div>
                          )}
                        </td>

                        {/* Activity Time */}
                        <td
                          className={`border-r ${borderTopClass} ${borderBottomClass} p-0 ${
                            act ? '' : 'bg-slate-100'
                          } ${isFirstAct ? cellOutline(row.id, 'activityTime') : ''}`}
                        >
                          {act ? (
                            <input
                              data-cell={isFirstAct ? `${row.id}:activityTime` : undefined}
                              type="time"
                              value={act.time}
                              onFocus={() => {
                                setActiveCell({ rowId: row.id, colKey: 'activityTime' });
                                onSelectRow(row.id);
                              }}
                              onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 13)}
                              onChange={(e) =>
                                onUpdateActivity(row.id, act.id, 'time', e.target.value)
                              }
                              className="cell-input w-full h-9.5 px-1.5 bg-transparent text-center text-[13px] tabular-nums font-medium text-slate-950 focus:outline-none"
                            />
                          ) : (
                            <div
                              className="h-9.5 px-1.5 flex items-center justify-center text-[12.5px] font-medium italic text-slate-600 select-none tabular-nums"
                              title="Default Activity Time (07:00 before edited)"
                            >
                              07:00
                            </div>
                          )}
                        </td>

                        {/* Row Actions (merged) */}
                        {isFirstAct ? (
                          <td
                            rowSpan={span}
                            className={`${weekendRowBorder} px-1 align-middle`}
                          >
                            <div className="flex items-center justify-center gap-0.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDuplicateRow(row.id);
                                }}
                                title="Duplicate date row"
                                className="p-1 text-slate-600 hover:text-slate-950 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteRow(row.id);
                                }}
                                disabled={rows.length <= 1}
                                title="Delete date row"
                                className="p-1 text-slate-600 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none rounded transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pinned Spreadsheet Summary Footer (always anchored at bottom, horizontally synced) */}
      <div
        ref={footerScrollRef}
        className="shrink-0 overflow-hidden bg-slate-100 border-t-2 border-slate-400"
      >
        <table className="w-full border-collapse table-fixed min-w-[1300px] text-[13.5px] tabular-nums">
          {renderColGroup()}
          <tbody>
            <tr>
              <td className="border-r border-slate-300 text-center text-slate-800 font-bold h-10">
                Σ
              </td>
              <td className="border-r border-slate-300 px-2 font-bold text-slate-950 whitespace-nowrap">
                Avg / Total
              </td>
              <td className="border-r border-slate-300 px-2 text-right font-bold text-emerald-950 bg-emerald-50/70">
                {totals.avgGoal.toLocaleString()}
              </td>
              <td className="border-r border-slate-300 px-2 text-right font-bold text-emerald-950">
                {totals.avgSteps.toLocaleString()}
              </td>
              <td className="border-r border-slate-300 px-2 text-right font-bold text-emerald-950">
                {totals.totalKm}
              </td>
              <td className="border-r border-slate-300 px-2 text-right font-bold text-rose-950 bg-rose-50/50">
                {totals.avgActive.toLocaleString()}
              </td>
              <td className="border-r border-slate-300 px-2 text-right font-bold text-blue-950 bg-rose-50/30">
                {totals.avgResting.toLocaleString()}
              </td>
              <td className="border-r border-slate-300 px-2 text-right font-bold text-sky-950 bg-sky-50/80">
                {totals.totalIntensity} min
              </td>
              <td colSpan={8} className="px-3 text-[12.5px] font-medium text-slate-700 truncate">
                Active calories follow the steps table; resting estimates 2,600–2,900 kcal from non-moving time.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Floating Eye Preview Button in bottom-right corner when editing spreadsheet on phone/tablet */}
      {onCloseMobile && (
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Preview phone dashboard"
          title="View phone dashboard"
          className="fixed bottom-5 right-5 z-[60] w-14 h-14 rounded-full bg-slate-900 hover:bg-emerald-700 text-white shadow-[0_12px_32px_rgba(15,23,42,0.35)] ring-2 ring-white/90 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Eye className="w-6 h-6" />
        </button>
      )}
    </section>
  );
};
