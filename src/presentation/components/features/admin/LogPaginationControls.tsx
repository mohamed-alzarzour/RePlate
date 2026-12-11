'use client';

import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import type {
  LogDayBucket,
  LogPaginationMeta,
  LogRangePreset,
} from '@/lib/log-pagination';
import { shiftIsoDay } from '@/lib/log-pagination';

function formatDayChipLabel(isoDay: string): string {
  const d = new Date(`${isoDay}T12:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return isoDay;
  const todayKey = new Date().toISOString().slice(0, 10);
  const yKey = shiftIsoDay(todayKey, -1);
  if (isoDay === todayKey) return 'Today';
  if (isoDay === yKey) return 'Yesterday';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

interface LogHistoryFilterBarProps {
  range: LogRangePreset;
  selectedDate: string;
  dateFrom: string;
  dateTo: string;
  searchQuery?: string;
  showSearch?: boolean;
  searchPlaceholder?: string;
  availableDays: LogDayBucket[];
  accent?: 'purple' | 'blue' | 'emerald';
  onSelectRange: (range: LogRangePreset) => void;
  onSelectDate: (isoDay: string) => void;
  onDateFromChange: (isoDay: string) => void;
  onDateToChange: (isoDay: string) => void;
  onSearchChange?: (q: string) => void;
}

export function LogHistoryFilterBar({
  range,
  selectedDate,
  dateFrom,
  dateTo,
  searchQuery = '',
  showSearch = true,
  searchPlaceholder = 'Search activity, order #, note...',
  availableDays,
  accent = 'purple',
  onSelectRange,
  onSelectDate,
  onDateFromChange,
  onDateToChange,
  onSearchChange,
}: LogHistoryFilterBarProps) {
  const activeBg =
    accent === 'emerald'
      ? 'bg-emerald-600 text-white'
      : accent === 'blue'
        ? 'bg-blue-600 text-white'
        : 'bg-purple-600 text-white';

  const activeDayClass =
    accent === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-600'
      : accent === 'blue'
        ? 'bg-blue-600 text-white border-blue-600'
        : 'bg-purple-600 text-white border-purple-600';

  const todayIso = new Date().toISOString().slice(0, 10);
  const activeIsoDay =
    selectedDate ||
    (range === 'today' ? todayIso : range === 'yesterday' ? shiftIsoDay(todayIso, -1) : '');

  return (
    <div className="space-y-2.5 bg-gray-50 border border-gray-200 rounded-xl p-3">
      {/* Row 1: Quick Range Presets + Specific Day Stepper + Search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap items-center gap-1">
          {[
            { id: 'all' as const, label: 'All Time' },
            { id: 'today' as const, label: 'Today' },
            { id: 'yesterday' as const, label: 'Yesterday' },
            { id: '7d' as const, label: 'Last 7 Days' },
            { id: '30d' as const, label: 'Last 30 Days' },
            { id: 'custom' as const, label: 'Date Range' },
          ].map((preset) => {
            const isSelected = range === preset.id && !selectedDate;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectRange(preset.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  isSelected
                    ? activeBg
                    : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Specific Day Picker with Prev/Next Day Steppers */}
        <div className="inline-flex items-center gap-1 bg-white border border-gray-200 rounded-lg px-1.5 py-0.5">
          <button
            type="button"
            title="Previous day"
            aria-label="Previous day"
            onClick={() => onSelectDate(shiftIsoDay(activeIsoDay || todayIso, -1))}
            className="p-1 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <input
            type="date"
            aria-label="Select specific log day"
            value={activeIsoDay}
            onChange={(e) => {
              if (e.target.value) {
                onSelectDate(e.target.value);
              } else {
                onSelectRange('all');
              }
            }}
            className="text-[11px] font-medium text-gray-800 bg-transparent outline-none py-0.5"
          />
          <button
            type="button"
            title="Next day"
            aria-label="Next day"
            onClick={() => onSelectDate(shiftIsoDay(activeIsoDay || todayIso, 1))}
            className="p-1 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {activeIsoDay && (
            <button
              type="button"
              title="Clear selected day"
              aria-label="Clear selected day"
              onClick={() => onSelectRange('all')}
              className="p-0.5 text-gray-400 hover:text-gray-700"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {showSearch && onSearchChange && (
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-8 pr-7 py-1.5 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-purple-500"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear log search"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Optional Custom From-To Date Range */}
      {range === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
          <label className="inline-flex items-center gap-1.5 text-gray-600 font-medium">
            From:
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => onDateFromChange(e.target.value)}
              className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-gray-600 font-medium">
            To:
            <input
              type="date"
              value={dateTo}
              onChange={(e) => onDateToChange(e.target.value)}
              className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs"
            />
          </label>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => onSelectRange('all')}
              className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 underline"
            >
              Reset range
            </button>
          )}
        </div>
      )}

      {/* Row 2: Day-by-Day History Navigator (Days & Page Counts per Day) */}
      {availableDays.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 shrink-0">
            Days:
          </span>
          <button
            type="button"
            onClick={() => onSelectRange('all')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 transition-colors ${
              !activeIsoDay && range === 'all'
                ? activeDayClass
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-100'
            }`}
          >
            All Days
          </button>
          {availableDays.slice(0, 21).map((day) => {
            const isDayActive = activeIsoDay === day.date;
            return (
              <button
                key={day.date}
                type="button"
                title={`${day.date}: ${day.count} activities across ${day.pages} ${day.pages === 1 ? 'page' : 'pages'} (20/page)`}
                onClick={() => onSelectDate(day.date)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                  isDayActive
                    ? activeDayClass
                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                }`}
              >
                <span>{formatDayChipLabel(day.date)}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    isDayActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {day.count}
                  {day.pages > 1 ? ` · ${day.pages}p` : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface LogPageBarProps {
  pagination: LogPaginationMeta;
  activeDate?: string | null;
  accent?: 'purple' | 'blue' | 'emerald';
  onPageChange: (nextPage: number) => void;
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export function LogPageBar({
  pagination,
  activeDate,
  accent = 'purple',
  onPageChange,
}: LogPageBarProps) {
  const activeBtn =
    accent === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-600'
      : accent === 'blue'
        ? 'bg-blue-600 text-white border-blue-600'
        : 'bg-purple-600 text-white border-purple-600';

  const pages = buildPageNumbers(pagination.page, pagination.totalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs">
      <div className="flex flex-wrap items-center gap-2 text-gray-600">
        {activeDate && (
          <span className="px-2 py-0.5 bg-white border border-gray-200 rounded-md font-semibold text-gray-800">
            {activeDate}
          </span>
        )}
        <span>
          {pagination.total === 0 ? (
            '0 entries'
          ) : (
            <>
              Showing <strong>{pagination.startItem}</strong>–<strong>{pagination.endItem}</strong>{' '}
              of <strong>{pagination.total}</strong> ({pagination.limit}/page)
            </>
          )}
        </span>
        <span className="text-gray-400">
          · Page {pagination.page} of {pagination.totalPages}
        </span>
      </div>

      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          disabled={!pagination.hasPrev}
          onClick={() => onPageChange(pagination.page - 1)}
          className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-40 inline-flex items-center gap-0.5"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>

        {pages.map((p, idx) =>
          p === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-1.5 text-gray-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`min-w-[28px] px-2 py-1 rounded-lg border text-xs font-bold transition-colors ${
                p === pagination.page
                  ? activeBtn
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
              }`}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          disabled={!pagination.hasNext}
          onClick={() => onPageChange(pagination.page + 1)}
          className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-40 inline-flex items-center gap-0.5"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
