import React, { useMemo } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, MoreVertical } from 'lucide-react';
import { DailyEntry, DailyGoalInfo, TimeRange, UserProfile } from '../../types/fitness';
import {
  buildRangeBars,
  calculateActivitiesBreakdown,
  calculateIntensityMinutes,
  formatGarminLongDate,
  generateIntensityTimeline,
} from '../../utils/calculations';
import { GarminBarChart, IntensityDailyTimeline } from './GarminCharts';

interface IntensityScreenProps {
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

export const IntensityScreen: React.FC<IntensityScreenProps> = ({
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
  const intensity = useMemo(
    () => calculateIntensityMinutes(selectedRow),
    [selectedRow]
  );

  const activityCards = useMemo(
    () => calculateActivitiesBreakdown(selectedRow),
    [selectedRow]
  );

  const priorBaseline = useMemo(() => {
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    const idx = sorted.findIndex((r) => r.id === selectedRow.id);
    if (idx <= 0) return 0;
    const prevSlice = sorted.slice(Math.max(0, idx - 6), idx);
    return prevSlice.reduce((sum, r) => sum + calculateIntensityMinutes(r).total, 0);
  }, [rows, selectedRow.id]);

  const timeline = useMemo(
    () =>
      generateIntensityTimeline(
        selectedRow,
        Math.min(priorBaseline, profile.weeklyIntensityGoal),
        profile.weeklyIntensityGoal
      ),
    [selectedRow, priorBaseline, profile.weeklyIntensityGoal]
  );

  const rangeSummary = useMemo(
    () => buildRangeBars(rows, selectedRow.id, timeRange, 'intensity', profile, goalsMap),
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
            Intensity Minutes
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggleHelp}
          aria-label="Options"
          className="p-1 text-white/90 hover:text-white cursor-pointer shrink-0"
        >
          <MoreVertical className="w-5 h-5" />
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
          className={`flex-1 px-4 pb-6 ${
            fullHeight ? '' : 'overflow-y-auto phone-scroll'
          }`}
        >
          {/* Daily Timeline */}
          <h3 className="text-[16px] font-semibold text-white mb-2 pt-1 whitespace-nowrap">
            Daily Timeline
          </h3>
          <IntensityDailyTimeline
            points={timeline.points}
            markers={timeline.markers}
            weeklyGoal={profile.weeklyIntensityGoal}
            yMin={timeline.yMin}
            yMax={timeline.yMax}
            ticks={timeline.ticks}
          />

          {/* Moderate / Vigorous x2 / Total Metrics */}
          <div className="grid grid-cols-2 gap-4 mt-4">
            <div className="border-t border-[#2E2E30] pt-2.5 min-w-0">
              <div className="text-[22px] font-normal leading-tight tabular-nums whitespace-nowrap">
                {intensity.moderate}{' '}
                <span className="text-[14px] text-[#E5E5EA]">min</span>
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5 whitespace-nowrap">Moderate</div>
            </div>

            <div className="border-t border-[#2E2E30] pt-2.5 min-w-0">
              <div className="flex items-center gap-2 text-[22px] font-normal leading-tight tabular-nums whitespace-nowrap">
                <span className="whitespace-nowrap">
                  {intensity.vigorous}{' '}
                  <span className="text-[14px] text-[#E5E5EA]">min</span>
                </span>
                <span className="w-6 h-6 rounded-full bg-white text-black text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  x2
                </span>
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5 whitespace-nowrap">Vigorous</div>
            </div>

            <div className="border-t border-[#2E2E30] pt-2.5 min-w-0">
              <div className="text-[22px] font-normal leading-tight tabular-nums whitespace-nowrap">
                {intensity.total}{' '}
                <span className="text-[14px] text-[#E5E5EA]">min</span>
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5 whitespace-nowrap">Total</div>
            </div>
          </div>

          {/* Activity Intensity Minutes Cards (multiple + default ordinary walking) */}
          <div className="mt-6">
            <h3 className="text-[15px] font-semibold text-white mb-2.5 whitespace-nowrap">
              Activity Intensity Minutes
            </h3>

            <div className="flex flex-col gap-2.5">
              {activityCards.map((activityCard) => (
                <div
                  key={activityCard.id}
                  className="bg-[#151517] rounded-xl px-3.5 py-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold text-white truncate whitespace-nowrap">
                      {activityCard.name}
                    </div>
                    <div className="text-[11.5px] text-[#A1A1A6] mt-0.5 tabular-nums whitespace-nowrap">
                      @ {activityCard.time} · {activityCard.moderate} Moderate{' '}
                      {activityCard.vigorous} Vigorous
                    </div>
                  </div>
                  <div className="text-[14.5px] font-medium text-white shrink-0 whitespace-nowrap tabular-nums">
                    {activityCard.lengthMin} min
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto phone-scroll px-4 pb-6">
          <div className="grid grid-cols-2 gap-4 pt-3 pb-5">
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[24px] font-normal tabular-nums leading-tight whitespace-nowrap">
                {rangeSummary.total}{' '}
                <span className="text-[13px] text-[#C7C7CC]">min</span>
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5 whitespace-nowrap">Total Minutes</div>
            </div>
            <div className="border-t border-[#2E2E30] pt-2.5">
              <div className="text-[24px] font-normal tabular-nums leading-tight whitespace-nowrap">
                {rangeSummary.average}{' '}
                <span className="text-[13px] text-[#C7C7CC]">min</span>
              </div>
              <div className="text-[12px] text-[#8E8E93] mt-0.5 whitespace-nowrap">Daily Avg</div>
            </div>
          </div>

          <h3 className="text-[16px] font-semibold text-white mb-2 whitespace-nowrap">
            Intensity Minutes ({timeRange})
          </h3>
          <GarminBarChart
            data={rangeSummary.bars}
            accentColor="#FFFFFF"
            goalLine={timeRange === '1y' ? undefined : Math.round(profile.weeklyIntensityGoal / 7)}
          />
        </div>
      )}
    </div>
  );
};
