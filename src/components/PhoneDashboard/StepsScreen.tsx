import React, { useMemo } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Footprints } from 'lucide-react';
import { DailyEntry, DailyGoalInfo, TimeRange, UserProfile } from '../../types/fitness';
import {
  buildRangeBars,
  calculateCaloriesBreakdown,
  formatGarminLongDate,
  generateStepsTimeline,
} from '../../utils/calculations';
import { GarminBarChart, StepsDailyTimeline, StepsProgressRing } from './GarminCharts';

interface StepsScreenProps {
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
}

const RANGES: TimeRange[] = ['1d', '7d', '4w', '1y'];

export const StepsScreen: React.FC<StepsScreenProps> = ({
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
}) => {
  const goalInfo = goalsMap.get(selectedRow.id);
  const goal = goalInfo?.goal ?? profile.initialStepGoal;
  const pct = goal > 0 ? Math.round((selectedRow.steps / goal) * 100) : 0;
  const goalReached = selectedRow.steps >= goal && goal > 0;
  const remaining = Math.max(0, goal - selectedRow.steps);

  const cal = useMemo(
    () => calculateCaloriesBreakdown(selectedRow, profile),
    [selectedRow, profile]
  );

  const timeline = useMemo(
    () => generateStepsTimeline(selectedRow, goal),
    [selectedRow, goal]
  );

  const rangeSummary = useMemo(
    () => buildRangeBars(rows, selectedRow.id, timeRange, 'steps', profile, goalsMap),
    [rows, selectedRow.id, timeRange, profile, goalsMap]
  );

  return (
    <div className="flex flex-col h-full bg-black text-white select-none">
      {/* Top Garmin App Bar */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBackCycle}
            aria-label="Next dashboard page"
            className="p-1 -ml-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 text-white stroke-[2]" />
          </button>
          <h2 className="text-[19px] font-medium tracking-[-0.01em]">Steps</h2>
        </div>
        <button
          type="button"
          onClick={onToggleHelp}
          className="text-[12.5px] font-medium tracking-wider text-white/90 hover:text-white px-1 py-1 cursor-pointer"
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
      <div className="flex items-center justify-between px-5 pb-3">
        <button
          type="button"
          onClick={() => onNavigateDate(-1)}
          disabled={!canPrev}
          aria-label="Previous date"
          className="w-7 h-7 rounded-full bg-[#2A2A2D] flex items-center justify-center text-white/85 disabled:opacity-30 hover:bg-[#3A3A3E] transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span className="text-[14.5px] font-semibold tracking-[-0.01em] text-white">
          {timeRange === '1d' ? formatGarminLongDate(selectedRow.date) : rangeSummary.label}
        </span>

        <button
          type="button"
          onClick={() => onNavigateDate(1)}
          disabled={!canNext}
          aria-label="Next date"
          className="w-7 h-7 rounded-full bg-[#2A2A2D] flex items-center justify-center text-white/85 disabled:opacity-30 hover:bg-[#3A3A3E] transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {timeRange === '1d' ? (
        <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-6">
          {/* Center Progress Ring */}
          <div className="flex flex-col items-center pt-1 pb-3">
            <StepsProgressRing steps={selectedRow.steps} goal={goal} />

            <div className="mt-3 text-[13.5px] text-[#B0B0B5] tabular-nums">
              {pct}% of Goal
            </div>

            <div className="mt-3.5 inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#5A5A5E] text-[13px] font-medium text-white">
              <Footprints className="w-4 h-4 fill-white text-white" />
              <span>{goalReached ? 'Daily Goal!' : `${remaining.toLocaleString()} to Goal`}</span>
            </div>
          </div>

          {/* 2-Column Stat Divider Row */}
          <div className="grid grid-cols-2 gap-4 mt-2 pb-5">
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[20px] font-normal leading-tight tabular-nums">
                {selectedRow.km.toFixed(1)}{' '}
                <span className="text-[13px] text-[#C7C7CC]">km</span>
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5">Distance</div>
            </div>
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[20px] font-normal leading-tight tabular-nums">
                {cal.total.toLocaleString()}
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5">Calories</div>
            </div>
          </div>

          {/* Daily Timeline */}
          <div className="pt-1">
            <h3 className="text-[16px] font-semibold text-white mb-2">Daily Timeline</h3>
            <StepsDailyTimeline
              points={timeline.points}
              markers={timeline.markers}
              goal={goal}
              goalCross={timeline.goalCross}
              yMax={timeline.yMax}
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-6">
          <div className="grid grid-cols-2 gap-4 pt-3 pb-4">
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[24px] font-normal tabular-nums leading-tight">
                {rangeSummary.total.toLocaleString()}
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5">Total Steps</div>
            </div>
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[24px] font-normal tabular-nums leading-tight">
                {rangeSummary.average.toLocaleString()}
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5">Daily Avg</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pb-5">
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[20px] font-normal tabular-nums leading-tight">
                {rangeSummary.secondaryTotal.toFixed(1)}{' '}
                <span className="text-[13px] text-[#C7C7CC]">km</span>
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5">Total Distance</div>
            </div>
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[20px] font-normal tabular-nums leading-tight">
                {goal.toLocaleString()}
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5">Selected Day Goal</div>
            </div>
          </div>

          <h3 className="text-[16px] font-semibold text-white mb-2">
            Steps Overview ({timeRange})
          </h3>
          <GarminBarChart
            data={rangeSummary.bars}
            accentColor="#6AD86D"
            goalLine={timeRange === '1y' ? undefined : goal}
          />
        </div>
      )}
    </div>
  );
};
