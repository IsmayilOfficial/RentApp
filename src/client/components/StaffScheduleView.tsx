import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import {
  POStatus,
  type ScheduleEventDTO,
  type ScheduleUnitRowDTO,
} from '../../types';
import {
  addDaysIso,
  diffDaysIso,
  formatConditionLabel,
  formatCurrency,
  formatStatusLabel,
  formatWorkType,
  getConditionTextClass,
  todayIso,
} from '../utils';

interface StaffScheduleViewProps {
  rows: ScheduleUnitRowDTO[];
  loading: boolean;
  onOpenOrders: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDayHeader(iso: string): { weekday: string; dayNum: string; month: string; isWeekend: boolean } {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay();
  return {
    weekday: WEEKDAYS[day],
    dayNum: String(d).padStart(2, '0'),
    month: MONTHS[(m || 1) - 1],
    isWeekend: day === 0 || day === 6,
  };
}

function getEventBarStyle(event: ScheduleEventDTO): string {
  if (event.type === 'MAINTENANCE') {
    return 'border-red-300 bg-red-100 text-red-900 hover:bg-red-200/80';
  }
  switch (event.poStatus) {
    case POStatus.OPEN:
      return 'border-emerald-700 bg-emerald-600 text-white hover:bg-emerald-700';
    case POStatus.PREALLOCATED:
      return 'border-amber-600 bg-amber-500 text-white hover:bg-amber-600';
    case POStatus.PENDING:
      return 'border-slate-700 bg-slate-800 text-white hover:bg-slate-900';
    case POStatus.CLOSED:
      return 'border-slate-300 bg-slate-200 text-slate-700 hover:bg-slate-300';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-700';
  }
}

export function StaffScheduleView({ rows, loading, onOpenOrders }: StaffScheduleViewProps) {
  const [windowStart, setWindowStart] = useState(() => addDaysIso(-3));
  const [windowDays, setWindowDays] = useState<14 | 21 | 30>(14);
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState<'ALL' | 'RENTAL' | 'MAINTENANCE'>('ALL');
  const [selectedEvent, setSelectedEvent] = useState<{
    row: ScheduleUnitRowDTO;
    event: ScheduleEventDTO;
  } | null>(null);

  const today = todayIso();

  const days = useMemo(() => {
    return Array.from({ length: windowDays }, (_, idx) => {
      const iso = addDaysIso(idx, windowStart);
      return { iso, ...formatDayHeader(iso) };
    });
  }, [windowStart, windowDays]);

  const windowEnd = days[days.length - 1]?.iso ?? windowStart;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .map((row) => {
        const events = row.events.filter((ev) => {
          if (eventFilter !== 'ALL' && ev.type !== eventFilter) return false;
          return ev.endDate >= windowStart && ev.startDate <= windowEnd;
        });
        return { ...row, visibleEvents: events };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.serialNumber.toLowerCase().includes(q) ||
          row.plantName.toLowerCase().includes(q) ||
          row.plantDescription.toLowerCase().includes(q) ||
          row.visibleEvents.some(
            (ev) =>
              ev.title.toLowerCase().includes(q) ||
              (ev.customerName ?? '').toLowerCase().includes(q)
          )
        );
      });
  }, [rows, search, eventFilter, windowStart, windowEnd]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Fleet schedule
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Timeline view of unit reservations, active rentals, and scheduled maintenance across the fleet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() => setWindowStart((prev) => addDaysIso(-7, prev))}
              className="p-2 text-slate-600 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setWindowStart(addDaysIso(-3))}
              className="border-x border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next period"
              onClick={() => setWindowStart((prev) => addDaysIso(7, prev))}
              className="p-2 text-slate-600 hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {([14, 21, 30] as const).map((span) => (
              <button
                key={span}
                type="button"
                onClick={() => setWindowDays(span)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  windowDays === span
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {span}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters & Legend */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter serial, model, customer..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'ALL', label: 'All events' },
                { id: 'RENTAL', label: 'Rentals' },
                { id: 'MAINTENANCE', label: 'Maintenance' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEventFilter(opt.id)}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  eventFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            Open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
            Preallocated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-800" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" />
            Closed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-red-300 bg-red-100" />
            Maintenance
          </span>
        </div>
      </div>

      {/* Gantt Grid */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="h-64 animate-pulse bg-slate-50" />
        ) : filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No fleet units match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div style={{ minWidth: `${240 + windowDays * 46}px` }}>
              {/* Header Row */}
              <div
                className="grid border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500"
                style={{ gridTemplateColumns: `240px repeat(${windowDays}, minmax(44px, 1fr))` }}
              >
                <div className="sticky left-0 z-20 border-r border-slate-200 bg-slate-50 px-4 py-2.5">
                  Fleet unit
                </div>
                {days.map((d) => (
                  <div
                    key={d.iso}
                    className={`border-r border-slate-100 py-1.5 text-center font-mono tabular-nums ${
                      d.iso === today
                        ? 'bg-amber-50 text-amber-800 font-semibold'
                        : d.isWeekend
                          ? 'bg-slate-100/70 text-slate-400'
                          : ''
                    }`}
                  >
                    <div className="text-[10px]">{d.weekday}</div>
                    <div className="text-xs">{d.dayNum}</div>
                    {d.dayNum === '01' && <div className="text-[9px] text-slate-400">{d.month}</div>}
                  </div>
                ))}
              </div>

              {/* Unit Rows */}
              <div className="divide-y divide-slate-100">
                {filteredRows.map((row) => (
                  <div
                    key={row.unitId}
                    className="grid items-center hover:bg-slate-50/40"
                    style={{ gridTemplateColumns: `240px repeat(${windowDays}, minmax(44px, 1fr))` }}
                  >
                    <div className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {row.serialNumber}
                        </span>
                        <span className={`text-[11px] font-medium ${getConditionTextClass(row.equipmentCondition)}`}>
                          {formatConditionLabel(row.equipmentCondition)}
                        </span>
                      </div>
                      <div className="truncate text-xs text-slate-600">{row.plantName}</div>
                    </div>

                    {/* Timeline track spanning all day columns */}
                    <div
                      className="relative h-12"
                      style={{ gridColumn: `2 / span ${windowDays}` }}
                    >
                      {/* Background day grid cells */}
                      <div
                        className="absolute inset-0 grid"
                        style={{ gridTemplateColumns: `repeat(${windowDays}, minmax(44px, 1fr))` }}
                      >
                        {days.map((d) => (
                          <div
                            key={d.iso}
                            className={`border-r border-slate-100 ${
                              d.iso === today
                                ? 'bg-amber-50/50'
                                : d.isWeekend
                                  ? 'bg-slate-50/70'
                                  : ''
                            }`}
                          />
                        ))}
                      </div>

                      {/* Event bars */}
                      {row.visibleEvents.map((ev, index) => {
                        const clampedStart = ev.startDate < windowStart ? windowStart : ev.startDate;
                        const clampedEnd = ev.endDate > windowEnd ? windowEnd : ev.endDate;
                        const offsetCols = Math.max(0, diffDaysIso(windowStart, clampedStart));
                        const spanCols = Math.max(1, diffDaysIso(clampedStart, clampedEnd) + 1);

                        const leftPct = (offsetCols / windowDays) * 100;
                        const widthPct = (spanCols / windowDays) * 100;

                        return (
                          <button
                            key={ev.eventId}
                            type="button"
                            onClick={() => setSelectedEvent({ row, event: ev })}
                            title={`${ev.title} (${ev.startDate} to ${ev.endDate})`}
                            style={{
                              left: `calc(${leftPct}% + 2px)`,
                              width: `calc(${widthPct}% - 4px)`,
                              top: `${6 + (index % 2) * 18}px`,
                            }}
                            className={`absolute z-10 flex h-5 items-center truncate rounded border px-1.5 text-left text-[11px] font-medium transition-colors ${getEventBarStyle(
                              ev
                            )}`}
                          >
                            <span className="truncate">
                              {ev.title}
                              {ev.customerName ? ` · ${ev.customerName}` : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Selected Event Detail Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-lg font-semibold text-slate-900">
              {selectedEvent.event.title}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Unit <span className="font-mono font-semibold">{selectedEvent.row.serialNumber}</span> ·{' '}
              {selectedEvent.row.plantName}
            </p>

            <dl className="mt-4 space-y-2 border-y border-slate-100 py-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Event type</dt>
                <dd className="font-medium text-slate-900">
                  {selectedEvent.event.type === 'RENTAL'
                    ? `Rental (${selectedEvent.event.poStatus ? formatStatusLabel(selectedEvent.event.poStatus) : 'Open'})`
                    : `${selectedEvent.event.workType ? formatWorkType(selectedEvent.event.workType) : ''} maintenance`}
                </dd>
              </div>
              {selectedEvent.event.customerName && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Customer</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {selectedEvent.event.customerName}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Dates</dt>
                <dd className="font-mono tabular-nums text-slate-800">
                  {selectedEvent.event.startDate} to {selectedEvent.event.endDate}
                </dd>
              </div>
              {selectedEvent.event.cost !== undefined && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Value / cost</dt>
                  <dd className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatCurrency(selectedEvent.event.cost)}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-5 flex justify-end gap-3">
              {selectedEvent.event.type === 'RENTAL' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEvent(null);
                    onOpenOrders();
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Open in Purchase orders
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
