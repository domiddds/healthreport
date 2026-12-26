import React, { useMemo } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { DailyEntry, DailyGoalInfo, TimeRange, UserProfile } from '../../types/fitness';
import {
  buildRangeBars,
  calculateCaloriesBreakdown,
  formatGarminLongDate,
} from '../../utils/calculations';
import { CaloriesDonutRing, GarminBarChart } from './GarminCharts';

interface CaloriesScreenProps {
  rows: DailyEntry[];
  selectedRow: DailyEntry;
  profile: UserProfile;
  goalsMap: Map<string, DailyGoalInfo>;
  timeRange: TimeRange;
  onTimeRangeChange: (r: TimeRange) => void;
  onNavigateDate: (dir: -1 | 1) => void;
  canPrev: boolean;
  canNext: boolean;
  onToggleHelp: () => void;
  onBackCycle: () => void;
  fullHeight?: boolean;
}

const RANGES: TimeRange[] = ['1d', '7d', '4w', '1y'];

export const CaloriesScreen: React.FC<CaloriesScreenProps> = ({
  rows,
  selectedRow,
  profile,
  goalsMap,
  timeRange,
  onTimeRangeChange,
  onNavigateDate,
  canPrev,
  canNext,
  onToggleHelp,
  onBackCycle,
  fullHeight = false,
}) => {
  const cal = useMemo(
    () => calculateCaloriesBreakdown(selectedRow, profile),
    [selectedRow, profile]
  );

  const rangeSummary = useMemo(
    () => buildRangeBars(rows, selectedRow.id, timeRange, 'calories', profile, goalsMap),
    [rows, selectedRow.id, timeRange, profile, goalsMap]
  );

  return (
    <div
      className={`flex flex-col bg-black text-white select-none ${
        fullHeight ? 'min-h-[773px] w-full' : 'h-full'
      }`}
    >
      {/* Top Garmin App Bar */}
      <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackCycle}
            aria-label="Next dashboard page"
            className="p-1 -ml-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-white stroke-[2]" />
          </button>
          <h2 className="text-[19px] font-medium tracking-[-0.01em] whitespace-nowrap shrink-0">
            Calories Burned
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggleHelp}
          className="text-[12.5px] font-medium tracking-wider text-white/90 hover:text-white px-1 py-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          HELP
        </button>
      </div>

      {/* Segmented Range Switcher */}
      <div className="px-4 pb-3">
        <div className="grid grid-cols-4 bg-[#262629] rounded-[6px] p-[2px]">
          {RANGES.map((r) => {
            const active = timeRange === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => onTimeRangeChange(r)}
                className={`h-8 rounded-[5px] text-[13px] font-medium transition-colors cursor-pointer ${
                  active ? 'bg-[#3D3D40] text-white' : 'text-[#A1A1A6] hover:text-white/80'
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>

      {/* Date Navigation Row */}
      <div className="flex items-center justify-between gap-1.5 px-3.5 pb-3 shrink-0">
        <button
          type="button"
          onClick={() => onNavigateDate(-1)}
          disabled={!canPrev}
          aria-label="Previous date"
          className="w-7 h-7 rounded-full bg-[#2A2A2D] flex items-center justify-center text-white/85 disabled:opacity-30 hover:bg-[#3A3A3E] transition-colors cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span className="flex-1 text-center text-[13.5px] font-semibold tracking-[-0.01em] text-white whitespace-nowrap">
          {timeRange === '1d' ? formatGarminLongDate(selectedRow.date) : rangeSummary.label}
        </span>

        <button
          type="button"
          onClick={() => onNavigateDate(1)}
          disabled={!canNext}
          aria-label="Next date"
          className="w-7 h-7 rounded-full bg-[#2A2A2D] flex items-center justify-center text-white/85 disabled:opacity-30 hover:bg-[#3A3A3E] transition-colors cursor-pointer shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {timeRange === '1d' ? (
        <div
          className={`flex-1 px-4 pb-6 flex flex-col ${
            fullHeight ? '' : 'overflow-y-auto phone-scroll'
          }`}
        >
          {/* Dual Segment Ring */}
          <div className="flex flex-col items-center pt-5 pb-5">
            <CaloriesDonutRing
              active={cal.active}
              resting={cal.resting}
              total={cal.total}
            />
            <p className="mt-6 text-[13px] text-white/95 font-normal tracking-[-0.01em] whitespace-nowrap shrink-0 text-center">
              Active + Resting = Total Calories
            </p>
          </div>

          {/* Active & Resting Columns */}
          <div className="grid grid-cols-2 gap-4 mt-2">
            <div className="border-t border-[#2E2E30] pt-2.5 min-w-0">
              <div className="text-[22px] font-normal leading-tight tabular-nums whitespace-nowrap">
                {cal.active.toLocaleString()}
              </div>
              <div className="flex items-center gap-1.5 text-[12px] text-[#A1A1A6] mt-1 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-[#DF2E2E] inline-block shrink-0" />
                <span>Active</span>
              </div>
            </div>

            <div className="border-t border-[#2E2E30] pt-2.5 min-w-0">
              <div className="text-[22px] font-normal leading-tight tabular-nums whitespace-nowrap">
                {cal.resting.toLocaleString()}
              </div>
              <div className="flex items-center gap-1.5 text-[12px] text-[#A1A1A6] mt-1 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-[#1D6FE0] inline-block shrink-0" />
                <span>Resting</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-6">
          <div className="grid grid-cols-2 gap-4 pt-3 pb-5">
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[24px] font-normal tabular-nums leading-tight whitespace-nowrap">
                {rangeSummary.average.toLocaleString()}
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5 whitespace-nowrap">Avg Daily Total</div>
            </div>
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[24px] font-normal tabular-nums leading-tight whitespace-nowrap">
                {Math.round(rangeSummary.secondaryTotal / Math.max(1, rows.length)).toLocaleString()}
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5 whitespace-nowrap">Avg Active</div>
            </div>
          </div>

          <h3 className="text-[16px] font-semibold text-white mb-2 whitespace-nowrap">
            Calories Overview ({timeRange})
          </h3>
          <GarminBarChart data={rangeSummary.bars} accentColor="#1D6FE0" />
        </div>
      )}
    </div>
  );
};
