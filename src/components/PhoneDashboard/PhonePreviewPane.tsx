import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toBlob, toPng } from 'html-to-image';
import JSZip from 'jszip';
import {
  Check,
  Clock,
  Download,
  Eye,
  Flame,
  Footprints,
  Images,
  Loader2,
  X,
} from 'lucide-react';
import {
  DashboardTab,
  DailyEntry,
  DailyGoalInfo,
  TimeRange,
  UserProfile,
} from '../../types/fitness';
import {
  DEFAULT_PROFILE,
  calculateCaloriesBreakdown,
  calculateIntensityMinutes,
  formatDailyReportBaseName,
  formatGarminLongDate,
  formatZipReportFilename,
} from '../../utils/calculations';
import { CaloriesScreen } from './CaloriesScreen';
import { IntensityScreen } from './IntensityScreen';
import { StepsScreen } from './StepsScreen';

interface PhonePreviewPaneProps {
  rows: DailyEntry[];
  selectedRow: DailyEntry;
  profile: UserProfile;
  goalsMap: Map<string, DailyGoalInfo>;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  onBackCycle: () => void;
  onNavigateDate: (dir: -1 | 1) => void;
  canPrev: boolean;
  canNext: boolean;
  onOpenMobileSpreadsheet: () => void;
  exportTriggerRef?: React.MutableRefObject<((monthKey?: string) => void) | null>;
  onExportStatusChange?: (status: {
    isZipping: boolean;
    progress: { current: number; total: number } | null;
    isBusy: boolean;
  }) => void;
}

const NAV_ITEMS: {
  id: DashboardTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  activeClass: string;
}[] = [
  {
    id: 'steps',
    label: 'Steps',
    icon: Footprints,
    activeClass: 'bg-neutral-950 text-[#6AD86D] shadow-md ring-1 ring-neutral-900',
  },
  {
    id: 'calories',
    label: 'Calories',
    icon: Flame,
    activeClass: 'bg-neutral-950 text-[#F05252] shadow-md ring-1 ring-neutral-900',
  },
  {
    id: 'intensity',
    label: 'Time',
    icon: Clock,
    activeClass: 'bg-neutral-950 text-[#60A5FA] shadow-md ring-1 ring-neutral-900',
  },
];

async function waitFrames(ms = 90): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font readiness errors
    }
  }
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.setTimeout(resolve, ms);
      });
    });
  });
}

export const PhonePreviewPane: React.FC<PhonePreviewPaneProps> = ({
  rows,
  selectedRow,
  profile,
  goalsMap,
  activeTab,
  onTabChange,
  onBackCycle,
  onNavigateDate,
  canPrev,
  canNext,
  onOpenMobileSpreadsheet,
  exportTriggerRef,
  onExportStatusChange,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRange>('1d');
  const [showHelp, setShowHelp] = useState(false);
  const [exporting, setExporting] = useState<'single' | 'date' | 'zip' | 'preview' | null>(null);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [zipTargetRow, setZipTargetRow] = useState<DailyEntry | null>(null);
  const [lastSavedLabel, setLastSavedLabel] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewSize, setPreviewSize] = useState<{ w: number; h: number } | null>(null);

  const phoneScreenRef = useRef<HTMLDivElement>(null);
  const bundleRef = useRef<HTMLDivElement>(null);

  const bundleRow = zipTargetRow ?? selectedRow;

  useEffect(() => {
    onExportStatusChange?.({
      isZipping: exporting === 'zip',
      progress: zipProgress,
      isBusy: exporting !== null,
    });
  }, [exporting, zipProgress, onExportStatusChange]);

  useEffect(() => {
    if (!previewDataUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewDataUrl(null);
        setPreviewSize(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewDataUrl]);

  const cal = useMemo(
    () => calculateCaloriesBreakdown(selectedRow, profile),
    [selectedRow, profile]
  );
  const inten = useMemo(
    () => calculateIntensityMinutes(selectedRow),
    [selectedRow]
  );
  const dayGoalInfo = goalsMap.get(selectedRow.id);
  const dayGoal = dayGoalInfo?.goal ?? profile.initialStepGoal;

  const showSavedFeedback = (msg: string) => {
    setLastSavedLabel(msg);
    window.setTimeout(() => setLastSavedLabel(null), 3000);
  };

  // On phone AND tablet viewports (< 1280px), HELP and 3-dots open the spreadsheet overlay.
  // On desktop (>= 1280px), they toggle the live calculation formula sheet.
  const handleRightAction = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      onOpenMobileSpreadsheet();
    } else {
      setShowHelp((s) => !s);
    }
  };

  const downloadSingleScreen = async () => {
    if (!phoneScreenRef.current || exporting) return;
    setExporting('single');
    setShowHelp(false);
    try {
      await waitFrames(60);
      const dataUrl = await toPng(phoneScreenRef.current, {
        cacheBust: true,
        pixelRatio: 3,
        backgroundColor: '#000000',
      });
      const tabLabel =
        activeTab === 'steps'
          ? 'Steps'
          : activeTab === 'calories'
            ? 'Calories'
            : 'Intensity';
      const link = document.createElement('a');
      link.download = `${formatDailyReportBaseName(profile.name, selectedRow.date)} - ${tabLabel}.png`;
      link.href = dataUrl;
      link.click();
      showSavedFeedback(`Saved ${activeTab} (${selectedRow.date})`);
    } catch (err) {
      console.error('Failed to export phone screen PNG:', err);
      showSavedFeedback('Export failed — retry');
    } finally {
      setExporting(null);
    }
  };

  const downloadCurrentDateBundle = async () => {
    if (!bundleRef.current || exporting) return;
    setExporting('date');
    setZipTargetRow(selectedRow);
    try {
      await waitFrames(110);
      const dataUrl = await toPng(bundleRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#0A0A0C',
      });
      const link = document.createElement('a');
      link.download = `${formatDailyReportBaseName(profile.name, selectedRow.date)}.png`;
      link.href = dataUrl;
      link.click();
      showSavedFeedback(`Saved ${selectedRow.date} report`);
    } catch (err) {
      console.error('Failed to export date report PNG:', err);
      showSavedFeedback('Export failed — retry');
    } finally {
      setZipTargetRow(null);
      setExporting(null);
    }
  };

  const openReportPreview = async () => {
    if (!bundleRef.current || exporting) return;
    setExporting('preview');
    setZipTargetRow(selectedRow);
    try {
      await waitFrames(110);
      const dataUrl = await toPng(bundleRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#0A0A0C',
      });
      setPreviewDataUrl(dataUrl);
      const img = new Image();
      img.onload = () => {
        setPreviewSize({ w: img.naturalWidth, h: img.naturalHeight });
      };
      img.src = dataUrl;
    } catch (err) {
      console.error('Failed to render 3-screen preview:', err);
      showSavedFeedback('Preview failed — retry');
    } finally {
      setZipTargetRow(null);
      setExporting(null);
    }
  };

  const downloadFromPreview = () => {
    if (!previewDataUrl) return;
    const link = document.createElement('a');
    link.download = `${formatDailyReportBaseName(profile.name, selectedRow.date)}.png`;
    link.href = previewDataUrl;
    link.click();
    showSavedFeedback(`Saved ${selectedRow.date} report`);
  };

  const downloadAllDatesZip = async (monthKey?: string) => {
    if (!bundleRef.current || exporting || rows.length === 0) return;
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    const activeMonth = monthKey && monthKey !== 'all' ? monthKey : null;
    const targetRows = activeMonth
      ? sorted.filter((r) => r.date.startsWith(activeMonth))
      : sorted;
    if (targetRows.length === 0) {
      showSavedFeedback('No dates in selected month');
      return;
    }

    setExporting('zip');
    setZipProgress({ current: 0, total: targetRows.length });

    try {
      const zip = new JSZip();
      const seenDates = new Map<string, number>();

      for (let i = 0; i < targetRows.length; i++) {
        const row = targetRows[i];
        setZipTargetRow(row);
        setZipProgress({ current: i + 1, total: targetRows.length });
        await waitFrames(110);

        const blob = await toBlob(bundleRef.current, {
          cacheBust: true,
          pixelRatio: 2,
          backgroundColor: '#0A0A0C',
        });
        if (!blob) continue;

        const count = (seenDates.get(row.date) ?? 0) + 1;
        seenDates.set(row.date, count);
        const baseName = formatDailyReportBaseName(profile.name, row.date);
        const filename = count === 1 ? `${baseName}.png` : `${baseName} (${count}).png`;

        zip.file(filename, blob);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = formatZipReportFilename(
        profile.name,
        targetRows.map((r) => r.date),
        activeMonth
      );
      link.click();
      URL.revokeObjectURL(url);
      showSavedFeedback(
        `Downloaded ${targetRows.length} report${targetRows.length === 1 ? '' : 's'} (ZIP)`
      );
    } catch (err) {
      console.error('Failed to export ZIP archive:', err);
      showSavedFeedback('ZIP export failed — retry');
    } finally {
      setZipTargetRow(null);
      setZipProgress(null);
      setExporting(null);
    }
  };

  if (exportTriggerRef) {
    exportTriggerRef.current = downloadAllDatesZip;
  }

  return (
    <aside className="flex flex-col items-stretch xl:items-center justify-center h-full w-full min-h-0 bg-black xl:bg-[#EEF1F5] xl:px-5 xl:py-4 relative overflow-hidden xl:overflow-y-auto">
      {/* Phone/Tablet view: pure full-screen phone dashboard only; Desktop (xl+): separated icon bar + framed phone */}
      <div className="flex items-stretch xl:items-center justify-center w-full h-full xl:w-auto xl:h-auto xl:gap-6">
        {/* Clickable Vertical Icon Navigation Bar (Desktop only; phone/tablet use ← back arrow) */}
        <nav
          aria-label="Dashboard pages"
          className="hidden xl:flex flex-col items-center gap-3 p-2 bg-white border border-slate-200/90 rounded-2xl shadow-sm shrink-0"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onTabChange(item.id);
                  setShowHelp(false);
                }}
                aria-pressed={active}
                title={`${item.label} page`}
                className={`w-[58px] h-[62px] rounded-xl flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? item.activeClass
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Phone Screen Container */}
        <div className="flex flex-col items-center w-full h-full xl:w-auto xl:h-auto">
          <div className="relative w-full h-full xl:w-auto xl:h-auto xl:rounded-[44px] xl:bg-[#18181B] xl:p-[10px] xl:shadow-[0_24px_60px_-20px_rgba(15,23,42,0.45)] xl:ring-1 xl:ring-white/10">
            {/* Side hardware buttons decoration (desktop only) */}
            <div className="hidden xl:block absolute -left-[2.5px] top-28 w-[3px] h-9 bg-[#2A2A2E] rounded-l-sm" />
            <div className="hidden xl:block absolute -left-[2.5px] top-40 w-[3px] h-12 bg-[#2A2A2E] rounded-l-sm" />
            <div className="hidden xl:block absolute -right-[2.5px] top-36 w-[3px] h-14 bg-[#2A2A2E] rounded-r-sm" />

            {/* Clean Exportable Phone Screen (no time / battery bar on top) */}
            <div
              ref={phoneScreenRef}
              className="relative w-full h-full xl:w-[348px] xl:h-[676px] xl:rounded-[35px] bg-black overflow-hidden flex flex-col"
            >
              {/* On tablet width, cap content column nicely centered inside pitch black canvas */}
              <div className="flex-1 min-h-0 w-full max-w-[480px] mx-auto xl:max-w-none flex flex-col">
                {activeTab === 'steps' && (
                  <StepsScreen
                    rows={rows}
                    selectedRow={selectedRow}
                    profile={profile}
                    goalsMap={goalsMap}
                    timeRange={timeRange}
                    onTimeRangeChange={setTimeRange}
                    onNavigateDate={onNavigateDate}
                    canPrev={canPrev}
                    canNext={canNext}
                    onToggleHelp={handleRightAction}
                    onBackCycle={onBackCycle}
                  />
                )}
                {activeTab === 'calories' && (
                  <CaloriesScreen
                    rows={rows}
                    selectedRow={selectedRow}
                    profile={profile}
                    goalsMap={goalsMap}
                    timeRange={timeRange}
                    onTimeRangeChange={setTimeRange}
                    onNavigateDate={onNavigateDate}
                    canPrev={canPrev}
                    canNext={canNext}
                    onToggleHelp={handleRightAction}
                    onBackCycle={onBackCycle}
                  />
                )}
                {activeTab === 'intensity' && (
                  <IntensityScreen
                    rows={rows}
                    selectedRow={selectedRow}
                    profile={profile}
                    goalsMap={goalsMap}
                    timeRange={timeRange}
                    onTimeRangeChange={setTimeRange}
                    onNavigateDate={onNavigateDate}
                    canPrev={canPrev}
                    canNext={canNext}
                    onToggleHelp={handleRightAction}
                    onBackCycle={onBackCycle}
                  />
                )}
              </div>

              {/* Formula & Help Sheet inside Phone (desktop) */}
              {showHelp && (
                <div className="absolute inset-0 bg-black/85 backdrop-blur-sm z-30 flex items-end p-4">
                  <div className="w-full bg-[#1C1C1E] border border-[#2C2C2E] rounded-2xl p-4 text-white">
                    <div className="flex items-center justify-between mb-2.5">
                      <h4 className="text-[14px] font-semibold">Live Calculation Formula</h4>
                      <button
                        type="button"
                        onClick={() => setShowHelp(false)}
                        className="p-1 rounded-full hover:bg-white/10 text-white/70 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="space-y-2.5 text-[12px] text-[#D1D1D6] leading-relaxed">
                      <div>
                        <span className="text-white font-medium">Daily Steps Goal:</span>{' '}
                        <span className="font-mono text-[#6AD86D] tabular-nums">
                          {dayGoal.toLocaleString()}
                        </span>
                        {dayGoalInfo && (
                          <div className="text-[11px] text-[#8E8E93] mt-0.5">
                            {dayGoalInfo.reasonText}
                          </div>
                        )}
                      </div>
                      <div>
                        <span className="text-white font-medium">Resting Calories:</span>{' '}
                        <span className="font-mono text-[#60A5FA] tabular-nums">
                          {cal.resting.toLocaleString()} kcal
                        </span>
                        <div className="text-[11px] text-[#8E8E93] mt-0.5 tabular-nums">
                          {cal.restingIsManual
                            ? 'Manual override (clear cell to auto-calc)'
                            : `Estimated 2,600–2,900 kcal (${cal.nonMovingMinutes.toLocaleString()}m non-moving)`}
                        </div>
                      </div>
                      <div>
                        <span className="text-white font-medium">Active Calories:</span>{' '}
                        <span className="font-mono text-[#F05252] tabular-nums">
                          {cal.active.toLocaleString()} kcal
                        </span>{' '}
                        <div className="text-[11px] text-[#8E8E93] mt-0.5 tabular-nums">
                          {cal.activeIsManual
                            ? 'Manual override (clear cell to auto-calc)'
                            : `Reference table from ${selectedRow.steps.toLocaleString()} steps`}
                        </div>
                      </div>
                      <div>
                        <span className="text-white font-medium">Intensity Minutes:</span>{' '}
                        <span className="font-mono text-[#6AD86D] tabular-nums">
                          {inten.total} min
                        </span>
                        <div className="text-[11px] text-[#8E8E93] mt-0.5 tabular-nums">
                          Steps ({inten.stepModerate}m) + Work ({inten.workModerate}m Mod,{' '}
                          {inten.workVigorous}m Vig ×2)
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Download Controls Below Phone (desktop only) */}
          <div className="hidden xl:flex mt-4 items-center gap-2">
            <button
              type="button"
              onClick={downloadSingleScreen}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {exporting === 'single' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Screen
            </button>

            <button
              type="button"
              onClick={downloadCurrentDateBundle}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {exporting === 'date' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Images className="w-3.5 h-3.5" />
              )}
              This Date
            </button>

            <button
              type="button"
              onClick={openReportPreview}
              disabled={exporting !== null}
              title="Preview all three screens rendered as one report image"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors shadow-sm disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {exporting === 'preview' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              {exporting === 'preview' ? 'Rendering...' : 'Preview'}
            </button>
          </div>

          {lastSavedLabel && (
            <div className="hidden xl:inline-flex mt-2 items-center gap-1.5 text-xs font-medium text-emerald-700">
              <Check className="w-3.5 h-3.5" />
              <span>{lastSavedLabel}</span>
            </div>
          )}
        </div>
      </div>

      {/* Rendered 3-Screen Image Preview Modal */}
      {previewDataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rendered 3-screen fitness report preview"
          onClick={() => {
            setPreviewDataUrl(null);
            setPreviewSize(null);
          }}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-4 pb-3 shrink-0 max-w-6xl w-full mx-auto text-white"
          >
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold tracking-tight truncate">
                Rendered 3-Screen Report — {formatGarminLongDate(selectedRow.date)}
              </h3>
              {previewSize && (
                <p className="text-xs text-white/60 tabular-nums mt-0.5">
                  {previewSize.w} × {previewSize.h} px
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadFromPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewDataUrl(null);
                  setPreviewSize(null);
                }}
                aria-label="Close preview"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-h-0 w-full max-w-6xl mx-auto flex items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#0A0A0C] p-2 sm:p-4"
          >
            <img
              src={previewDataUrl}
              alt={`Daily Fitness Report for ${formatGarminLongDate(selectedRow.date)}`}
              className="max-w-full max-h-full w-auto h-auto min-w-0 min-h-0 object-contain rounded-lg shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* Hidden Offscreen 3-Screen Composite Export Stage (used for preview, single date & batch ZIP) */}
      <div
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 pointer-events-none"
      >
        <div
          ref={bundleRef}
          className="bg-[#0A0A0C] p-10 text-white inline-flex flex-col gap-6"
          style={{ width: 1172 }}
        >
          <div className="flex items-start justify-between gap-6 border-b border-white/10 pb-4">
            <div className="shrink-0">
              <div className="text-[22px] font-semibold tracking-tight leading-snug text-white whitespace-nowrap">
                Daily Fitness Report
              </div>
              <div className="text-[22px] font-semibold tracking-tight leading-snug text-white whitespace-nowrap">
                {formatGarminLongDate(bundleRow.date)}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[22px] font-semibold tracking-tight leading-snug text-white whitespace-nowrap">
                {profile.name.trim() || DEFAULT_PROFILE.name}
              </div>
              <div className="text-[12px] text-[#8E8E93] tabular-nums leading-snug mt-1 whitespace-nowrap">
                Age <span className="font-bold">{profile.age}</span>, Weight{' '}
                <span className="font-bold">{profile.weightKg} kg</span>, Height{' '}
                <span className="font-bold">{profile.heightCm} cm</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 items-start">
            <div className="w-[348px] min-h-[773px] rounded-[34px] overflow-hidden border border-white/15 bg-black">
              <StepsScreen
                rows={rows}
                selectedRow={bundleRow}
                profile={profile}
                goalsMap={goalsMap}
                timeRange="1d"
                onTimeRangeChange={() => {}}
                onNavigateDate={() => {}}
                canPrev={false}
                canNext={false}
                onToggleHelp={() => {}}
                onBackCycle={() => {}}
                fullHeight
              />
            </div>
            <div className="w-[348px] min-h-[773px] rounded-[34px] overflow-hidden border border-white/15 bg-black">
              <CaloriesScreen
                rows={rows}
                selectedRow={bundleRow}
                profile={profile}
                goalsMap={goalsMap}
                timeRange="1d"
                onTimeRangeChange={() => {}}
                onNavigateDate={() => {}}
                canPrev={false}
                canNext={false}
                onToggleHelp={() => {}}
                onBackCycle={() => {}}
                fullHeight
              />
            </div>
            <div className="w-[348px] min-h-[773px] rounded-[34px] overflow-hidden border border-white/15 bg-black">
              <IntensityScreen
                rows={rows}
                selectedRow={bundleRow}
                profile={profile}
                goalsMap={goalsMap}
                timeRange="1d"
                onTimeRangeChange={() => {}}
                onNavigateDate={() => {}}
                canPrev={false}
                canNext={false}
                onToggleHelp={() => {}}
                onBackCycle={() => {}}
                fullHeight
              />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
