import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, FolderArchive, Loader2 } from 'lucide-react';
import { PhonePreviewPane } from './components/PhoneDashboard/PhonePreviewPane';
import { SpreadsheetPane } from './components/SpreadsheetPane';
import { ActivityEntry, DashboardTab, DailyEntry, UserProfile } from './types/fitness';
import {
  DEFAULT_PROFILE,
  INITIAL_ROWS,
  computeDailyGoals,
  estimateKmFromSteps,
  exportRowsToCsv,
  formatDailyReportBaseName,
  nextDateString,
  normalizeEntry,
  parseCsvToRows,
} from './utils/calculations';

const STORAGE_KEY_ROWS = 'pulsesheet_rows_v2';
const STORAGE_KEY_PROFILE = 'pulsesheet_profile_v2';
const LEGACY_STORAGE_KEY_ROWS = 'pulsesheet_rows_v1';
const LEGACY_STORAGE_KEY_PROFILE = 'pulsesheet_profile_v1';

const TAB_ORDER: DashboardTab[] = ['steps', 'calories', 'intensity'];

function loadInitialProfile(): UserProfile {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY_PROFILE) ??
      localStorage.getItem(LEGACY_STORAGE_KEY_PROFILE);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw);
    return {
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name
          : DEFAULT_PROFILE.name,
      age: Number(parsed.age) || DEFAULT_PROFILE.age,
      weightKg: Number(parsed.weightKg) || DEFAULT_PROFILE.weightKg,
      heightCm: Number(parsed.heightCm) || DEFAULT_PROFILE.heightCm,
      initialStepGoal:
        Number(parsed.initialStepGoal ?? parsed.stepGoal) || DEFAULT_PROFILE.initialStepGoal,
      weeklyIntensityGoal:
        Number(parsed.weeklyIntensityGoal) || DEFAULT_PROFILE.weeklyIntensityGoal,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function loadInitialRows(): DailyEntry[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY_ROWS) ??
      localStorage.getItem(LEGACY_STORAGE_KEY_ROWS);
    if (!raw) return INITIAL_ROWS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((item, idx) => normalizeEntry(item, idx));
    }
    return INITIAL_ROWS;
  } catch {
    return INITIAL_ROWS;
  }
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(loadInitialProfile);
  const [rows, setRows] = useState<DailyEntry[]>(loadInitialRows);
  const [selectedRowId, setSelectedRowId] = useState<string>(() => {
    const loaded = loadInitialRows();
    const sorted = [...loaded].sort((a, b) => a.date.localeCompare(b.date));
    return sorted[sorted.length - 1]?.id ?? INITIAL_ROWS[INITIAL_ROWS.length - 1].id;
  });
  const [activeTab, setActiveTab] = useState<DashboardTab>('steps');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<{
    isZipping: boolean;
    progress: { current: number; total: number } | null;
    isBusy: boolean;
  }>({ isZipping: false, progress: null, isBusy: false });
  const [selectedZipMonth, setSelectedZipMonth] = useState<string>('all');
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);

  const exportTriggerRef = useRef<((monthKey?: string) => void) | null>(null);
  const monthMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!monthMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (monthMenuRef.current && !monthMenuRef.current.contains(e.target as Node)) {
        setMonthMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMonthMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [monthMenuOpen]);

  const handleExportStatusChange = useCallback(
    (status: {
      isZipping: boolean;
      progress: { current: number; total: number } | null;
      isBusy: boolean;
    }) => {
      setExportStatus(status);
    },
    []
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile));
    } catch {
      // ignore storage quota errors
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ROWS, JSON.stringify(rows));
    } catch {
      // ignore storage quota errors
    }
  }, [rows]);

  const handleProfileChange = (next: UserProfile) => {
    const heightChanged = next.heightCm !== profile.heightCm;
    setProfile(next);
    if (heightChanged) {
      setRows((prev) =>
        prev.map((r) =>
          r.kmManual ? r : { ...r, km: estimateKmFromSteps(r.steps, next.heightCm) }
        )
      );
    }
  };

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => a.date.localeCompare(b.date)),
    [rows]
  );

  const availableMonths = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of sortedRows) {
      if (/^\d{4}-\d{2}/.test(r.date)) {
        const key = r.date.slice(0, 7);
        map.set(key, (map.get(key) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, count]) => {
        const [y, m] = key.split('-').map(Number);
        const dt = new Date(y, m - 1, 1);
        return {
          key,
          label: dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          shortLabel: dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          count,
        };
      });
  }, [sortedRows]);

  const effectiveZipMonth = availableMonths.some((m) => m.key === selectedZipMonth)
    ? selectedZipMonth
    : 'all';
  const activeMonthInfo = availableMonths.find((m) => m.key === effectiveZipMonth);

  const goalsMap = useMemo(
    () => computeDailyGoals(sortedRows, profile.initialStepGoal),
    [sortedRows, profile.initialStepGoal]
  );

  const selectedIndex = Math.max(
    0,
    sortedRows.findIndex((r) => r.id === selectedRowId)
  );
  const selectedRow = sortedRows[selectedIndex] ?? sortedRows[0] ?? INITIAL_ROWS[0];

  const handleBackCycle = () => {
    const idx = TAB_ORDER.indexOf(activeTab);
    const next = TAB_ORDER[(idx + 1) % TAB_ORDER.length];
    setActiveTab(next);
  };

  const handleUpdateCell = (
    rowId: string,
    field: keyof DailyEntry,
    rawValue: string | number
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        if (field === 'steps') {
          const steps = Math.max(0, Number(rawValue) || 0);
          return {
            ...row,
            steps,
            km: row.kmManual ? row.km : estimateKmFromSteps(steps, profile.heightCm),
          };
        }
        if (field === 'km') {
          const str = String(rawValue).trim();
          if (str === '') {
            return {
              ...row,
              kmManual: false,
              km: estimateKmFromSteps(row.steps, profile.heightCm),
            };
          }
          const num = Math.max(0, Number(str) || 0);
          return {
            ...row,
            kmManual: true,
            km: Number(num.toFixed(2)),
          };
        }
        if (field === 'activeCalories') {
          const str = String(rawValue).trim();
          if (str === '') {
            return {
              ...row,
              activeCaloriesManual: false,
              activeCalories: undefined,
            };
          }
          const num = Math.max(0, Math.round(Number(str) || 0));
          return {
            ...row,
            activeCaloriesManual: true,
            activeCalories: num,
          };
        }
        if (field === 'restingCalories') {
          const str = String(rawValue).trim();
          if (str === '') {
            return {
              ...row,
              restingCaloriesManual: false,
              restingCalories: undefined,
            };
          }
          const num = Math.max(0, Math.round(Number(str) || 0));
          return {
            ...row,
            restingCaloriesManual: true,
            restingCalories: num,
          };
        }
        return {
          ...row,
          [field]: rawValue,
        };
      })
    );
  };

  const handleAddActivity = (rowId: string) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const nextAct: ActivityEntry = {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: '',
          length: 35,
          time: '07:00',
        };
        return {
          ...row,
          activities: [...row.activities, nextAct],
        };
      })
    );
  };

  const handleUpdateActivity = (
    rowId: string,
    activityId: string,
    field: keyof ActivityEntry,
    rawValue: string | number
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          activities: row.activities.map((a) =>
            a.id === activityId ? { ...a, [field]: rawValue } : a
          ),
        };
      })
    );
  };

  const handleDeleteActivity = (rowId: string, activityId: string) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          activities: row.activities.filter((a) => a.id !== activityId),
        };
      })
    );
  };

  const handleAddRow = () => {
    const newId = `row-${Date.now()}`;
    const newEntry: DailyEntry = {
      id: newId,
      date: nextDateString(rows),
      steps: 5000,
      km: estimateKmFromSteps(5000, profile.heightCm),
      kmManual: false,
      caloriesBurned: 0,
      activeCaloriesManual: false,
      restingCaloriesManual: false,
      workStart: '07:00',
      workPeak: '12:00',
      workEnd: '17:30',
      workIntensity: 35,
      activities: [],
    };
    setRows((prev) => [...prev, newEntry]);
    setSelectedRowId(newId);
  };

  const handleDuplicateRow = (id: string) => {
    const source = rows.find((r) => r.id === id);
    if (!source) return;
    const newId = `row-${Date.now()}`;
    const clone: DailyEntry = {
      ...source,
      id: newId,
      date: nextDateString(rows),
      activities: source.activities.map((a, idx) => ({
        ...a,
        id: `act-${Date.now()}-${idx}`,
      })),
    };
    setRows((prev) => [...prev, clone]);
    setSelectedRowId(newId);
  };

  const handleDeleteRow = (id: string) => {
    if (rows.length <= 1) return;
    const remaining = rows.filter((r) => r.id !== id);
    setRows(remaining);
    if (selectedRowId === id) {
      setSelectedRowId(remaining[remaining.length - 1].id);
    }
  };

  const handleExportCsv = () => {
    const csv = exportRowsToCsv(sortedRows, profile, goalsMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${formatDailyReportBaseName(profile.name, selectedRow.date)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const { rows: imported, firstGoal } = parseCsvToRows(text, profile);
      if (imported.length > 0) {
        if (firstGoal) {
          setProfile((p) => ({ ...p, initialStepGoal: firstGoal }));
        }
        setRows(imported);
        setSelectedRowId(imported[imported.length - 1].id);
      }
    };
    reader.readAsText(file);
  };

  const handleResetSample = () => {
    setProfile(DEFAULT_PROFILE);
    setRows(INITIAL_ROWS);
    setSelectedRowId(INITIAL_ROWS[INITIAL_ROWS.length - 1].id);
  };

  const handleNavigateDate = (dir: -1 | 1) => {
    const nextIdx = selectedIndex + dir;
    if (nextIdx >= 0 && nextIdx < sortedRows.length) {
      setSelectedRowId(sortedRows[nextIdx].id);
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-black xl:bg-[#F3F5F8] text-slate-900">
      {/* Desktop-only Top Bar (title and Download All ZIP controls only) */}
      <header className="hidden xl:flex h-14 shrink-0 bg-white border-b border-slate-200 px-6 items-center justify-between gap-8">
        <div className="font-display text-[17px] font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Dominic&apos;s Health Report
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div ref={monthMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMonthMenuOpen((o) => !o)}
              disabled={exportStatus.isBusy}
              aria-haspopup="listbox"
              aria-expanded={monthMenuOpen}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>{activeMonthInfo ? activeMonthInfo.shortLabel : 'All Months'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            {monthMenuOpen && (
              <div
                role="listbox"
                aria-label="Choose months for ZIP export"
                className="absolute right-0 mt-1.5 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={effectiveZipMonth === 'all'}
                  onClick={() => {
                    setSelectedZipMonth('all');
                    setMonthMenuOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    effectiveZipMonth === 'all'
                      ? 'bg-slate-100 text-slate-950 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">
                    All Months{' '}
                    <span className="text-slate-400 font-normal tabular-nums">
                      ({sortedRows.length})
                    </span>
                  </span>
                  {effectiveZipMonth === 'all' && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                </button>

                {availableMonths.length > 0 && (
                  <div className="my-1 border-t border-slate-100" />
                )}

                <div className="max-h-60 overflow-y-auto">
                  {availableMonths.map((month) => {
                    const selected = effectiveZipMonth === month.key;
                    return (
                      <button
                        key={month.key}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setSelectedZipMonth(month.key);
                          setMonthMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-slate-100 text-slate-950 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">
                          {month.label}{' '}
                          <span className="text-slate-400 font-normal tabular-nums">
                            ({month.count})
                          </span>
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => exportTriggerRef.current?.(effectiveZipMonth)}
            disabled={exportStatus.isBusy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {exportStatus.isZipping ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FolderArchive className="w-3.5 h-3.5" />
            )}
            {exportStatus.isZipping && exportStatus.progress
              ? `Zipping ${exportStatus.progress.current}/${exportStatus.progress.total}`
              : activeMonthInfo
                ? `Download ${activeMonthInfo.shortLabel} (ZIP)`
                : 'Download All (ZIP)'}
          </button>
        </div>
      </header>

      {/* Main Layout: Full phone view on phones & tablets (< xl); Split Excel + Phone studio on PC (>= xl) */}
      <main className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[minmax(0,1.28fr)_minmax(470px,0.72fr)]">
        {/* Left Spreadsheet Pane (desktop only; accessed via HELP / 3-dots on phone & tablet) */}
        <div className="hidden xl:flex flex-col min-h-0 min-w-0 h-full">
          <SpreadsheetPane
            profile={profile}
            onProfileChange={handleProfileChange}
            rows={sortedRows}
            goalsMap={goalsMap}
            selectedRowId={selectedRow.id}
            onSelectRow={setSelectedRowId}
            onUpdateCell={handleUpdateCell}
            onAddActivity={handleAddActivity}
            onUpdateActivity={handleUpdateActivity}
            onDeleteActivity={handleDeleteActivity}
            onAddRow={handleAddRow}
            onDuplicateRow={handleDuplicateRow}
            onDeleteRow={handleDeleteRow}
            onExportCsv={handleExportCsv}
            onImportCsv={handleImportCsv}
            onResetSample={handleResetSample}
          />
        </div>

        {/* Right Phone View (full screen edge-to-edge on phones & tablets) */}
        <PhonePreviewPane
          rows={sortedRows}
          selectedRow={selectedRow}
          profile={profile}
          goalsMap={goalsMap}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onBackCycle={handleBackCycle}
          onNavigateDate={handleNavigateDate}
          canPrev={selectedIndex > 0}
          canNext={selectedIndex < sortedRows.length - 1}
          onOpenMobileSpreadsheet={() => setMobileSheetOpen(true)}
          exportTriggerRef={exportTriggerRef}
          onExportStatusChange={handleExportStatusChange}
        />
      </main>

      {/* Disguised Phone/Tablet Spreadsheet Overlay (opened via HELP on Steps/Calories or ⋮ on Intensity Minutes) */}
      {mobileSheetOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex flex-col bg-white">
          <SpreadsheetPane
            profile={profile}
            onProfileChange={handleProfileChange}
            rows={sortedRows}
            goalsMap={goalsMap}
            selectedRowId={selectedRow.id}
            onSelectRow={setSelectedRowId}
            onUpdateCell={handleUpdateCell}
            onAddActivity={handleAddActivity}
            onUpdateActivity={handleUpdateActivity}
            onDeleteActivity={handleDeleteActivity}
            onAddRow={handleAddRow}
            onDuplicateRow={handleDuplicateRow}
            onDeleteRow={handleDeleteRow}
            onExportCsv={handleExportCsv}
            onImportCsv={handleImportCsv}
            onResetSample={handleResetSample}
            onCloseMobile={() => setMobileSheetOpen(false)}
            onDownloadReport={() => exportTriggerRef.current?.(effectiveZipMonth)}
            availableMonths={availableMonths}
            selectedZipMonth={effectiveZipMonth}
            onSelectZipMonth={setSelectedZipMonth}
          />
        </div>
      )}
    </div>
  );
}
