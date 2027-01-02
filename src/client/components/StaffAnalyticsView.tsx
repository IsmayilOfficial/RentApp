import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EquipmentCondition,
  type FleetAnalyticsDTO,
  type ModelProfitabilityDTO,
  type UnitProfitabilityDTO,
} from '../../types';
import {
  downloadCsv,
  formatConditionLabel,
  formatCurrency,
  getConditionTextClass,
} from '../utils';

interface StaffAnalyticsViewProps {
  analytics: FleetAnalyticsDTO | null;
  loading: boolean;
}

type ChartMode = 'units' | 'models' | 'utilization';
type ActivityFilter = 'ALL' | 'ACTIVE' | 'REVIEW';
type SortField = 'netProfit' | 'rentalRevenue' | 'maintenanceCost' | 'roiPct' | 'utilizationPct' | 'rentedDays' | 'serialNumber';

function formatRoi(roiPct: number | null, revenue: number): string {
  if (roiPct !== null) return `${roiPct > 0 ? '+' : ''}${roiPct}%`;
  return revenue > 0 ? 'No maint.' : '—';
}

interface UnitChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: UnitProfitabilityDTO }>;
}

function UnitChartTooltip({ active, payload }: UnitChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const u = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-sm">
      <div className="border-b border-slate-100 pb-1.5">
        <div className="font-mono font-semibold text-slate-900">
          {u.serialNumber} · <span className="font-sans">{u.plantName}</span>
        </div>
        <div className="text-[11px] text-slate-500">
          {u.rentalOrderCount} {u.rentalOrderCount === 1 ? 'order' : 'orders'} · {u.rentedDays}d booked ({u.utilizationPct}%)
        </div>
      </div>
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between gap-5">
          <span className="text-emerald-700">Rental revenue</span>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {formatCurrency(u.rentalRevenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-amber-700">Maintenance cost</span>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {formatCurrency(u.maintenanceCost)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-slate-100 pt-1 font-semibold">
          <span className="text-slate-900">Net profit</span>
          <span
            className={`font-mono tabular-nums ${
              u.netProfit >= 0 ? 'text-slate-900' : 'text-red-700'
            }`}
          >
            {formatCurrency(u.netProfit)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 text-[11px] text-slate-500">
          <span>ROI</span>
          <span className="font-mono tabular-nums">{formatRoi(u.roiPct, u.rentalRevenue)}</span>
        </div>
      </div>
    </div>
  );
}

interface ModelChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ModelProfitabilityDTO }>;
}

function ModelChartTooltip({ active, payload }: ModelChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const m = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-sm">
      <div className="border-b border-slate-100 pb-1.5">
        <div className="font-semibold text-slate-900">{m.plantName}</div>
        <div className="text-[11px] text-slate-500">
          {m.plantDescription} · {m.unitCount} {m.unitCount === 1 ? 'unit' : 'units'} · avg {m.avgUtilizationPct}% util
        </div>
      </div>
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between gap-5">
          <span className="text-emerald-700">Revenue</span>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {formatCurrency(m.rentalRevenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-amber-700">Maintenance</span>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {formatCurrency(m.maintenanceCost)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-slate-100 pt-1 font-semibold">
          <span className="text-slate-900">Net profit</span>
          <span
            className={`font-mono tabular-nums ${
              m.netProfit >= 0 ? 'text-slate-900' : 'text-red-700'
            }`}
          >
            {formatCurrency(m.netProfit)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function StaffAnalyticsView({ analytics, loading }: StaffAnalyticsViewProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('units');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('ALL');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('netProfit');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'serialNumber' ? 'asc' : 'desc');
    }
  }

  const filteredUnits = useMemo(() => {
    const units = analytics?.units ?? [];
    const q = search.trim().toLowerCase();
    const matched = units.filter((u) => {
      if (activityFilter === 'ACTIVE' && u.rentalOrderCount === 0 && u.maintenanceCost === 0) {
        return false;
      }
      if (
        activityFilter === 'REVIEW' &&
        u.netProfit >= 0 &&
        u.equipmentCondition === EquipmentCondition.SERVICEABLE
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.serialNumber.toLowerCase().includes(q) ||
        u.plantName.toLowerCase().includes(q) ||
        u.plantDescription.toLowerCase().includes(q)
      );
    });

    const factor = sortDir === 'asc' ? 1 : -1;
    return [...matched].sort((a, b) => {
      if (sortField === 'serialNumber') {
        return a.serialNumber.localeCompare(b.serialNumber) * factor;
      }
      if (sortField === 'roiPct') {
        const av = a.roiPct ?? (a.rentalRevenue > 0 ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER);
        const bv = b.roiPct ?? (b.rentalRevenue > 0 ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER);
        return (av - bv) * factor;
      }
      return (a[sortField] - b[sortField]) * factor;
    });
  }, [analytics, search, activityFilter, sortField, sortDir]);

  const chartUnits = useMemo(() => {
    return (analytics?.units ?? [])
      .filter((u) => u.rentalRevenue > 0 || u.maintenanceCost > 0)
      .slice(0, 12);
  }, [analytics]);

  const chartModels = useMemo(() => {
    return (analytics?.models ?? [])
      .filter((m) => m.rentalRevenue > 0 || m.maintenanceCost > 0)
      .slice(0, 10)
      .map((m) => ({
        ...m,
        shortLabel: m.plantDescription.length > 18 ? `${m.plantName}` : m.plantDescription,
      }));
  }, [analytics]);

  const utilizationUnits = useMemo(() => {
    return [...(analytics?.units ?? [])]
      .sort((a, b) => b.utilizationPct - a.utilizationPct || b.rentedDays - a.rentedDays)
      .slice(0, 12);
  }, [analytics]);

  function handleExportCsv() {
    downloadCsv(
      'fleet-unit-roi-analytics.csv',
      [
        'Rank',
        'Serial',
        'Model',
        'Description',
        'Condition',
        'Orders',
        'Rented Days',
        'Maintenance Days',
        'Utilization %',
        'Rental Revenue EUR',
        'Maintenance Cost EUR',
        'Net Profit EUR',
        'ROI %',
      ],
      filteredUnits.map((u, idx) => [
        idx + 1,
        u.serialNumber,
        u.plantName,
        u.plantDescription,
        formatConditionLabel(u.equipmentCondition),
        u.rentalOrderCount,
        u.rentedDays,
        u.maintenanceDays,
        u.utilizationPct,
        u.rentalRevenue,
        u.maintenanceCost,
        u.netProfit,
        u.roiPct ?? '',
      ])
    );
  }

  function renderSortHeader(label: string, field: SortField, alignRight = false) {
    const active = sortField === field;
    return (
      <th className={`px-4 py-3 ${alignRight ? 'text-right' : ''}`}>
        <button
          type="button"
          onClick={() => toggleSort(field)}
          className={`inline-flex items-center gap-1 whitespace-nowrap font-medium hover:text-slate-900 ${
            active ? 'text-slate-900' : 'text-slate-500'
          } ${alignRight ? 'ml-auto' : ''}`}
        >
          <span>{label}</span>
          {active &&
            (sortDir === 'desc' ? (
              <ArrowDown className="h-3 w-3" />
            ) : (
              <ArrowUp className="h-3 w-3" />
            ))}
        </button>
      </th>
    );
  }

  const maintRatio =
    analytics && analytics.totalRentalRevenue > 0
      ? Math.round((analytics.totalMaintenanceCost / analytics.totalRentalRevenue) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Fleet analytics &amp; ROI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare per-unit rental revenue against maintenance spend, utilization rate, and net profit ranking.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!analytics || filteredUnits.length === 0}
          className="inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Net fleet profit</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {loading || !analytics ? '—' : formatCurrency(analytics.totalNetProfit)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Overall ROI:{' '}
            <span className="font-mono font-medium text-slate-700">
              {loading || !analytics
                ? '—'
                : formatRoi(analytics.overallRoiPct, analytics.totalRentalRevenue)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Rental revenue</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {loading || !analytics ? '—' : formatCurrency(analytics.totalRentalRevenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {loading || !analytics
              ? '—'
              : `${analytics.activeUnitCount} active of ${analytics.units.length} units`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Maintenance cost</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {loading || !analytics ? '—' : formatCurrency(analytics.totalMaintenanceCost)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {loading || !analytics ? '—' : `${maintRatio}% of rental revenue`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Avg utilization</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {loading || !analytics ? '—' : `${analytics.avgUtilizationPct}%`}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {analytics?.topPerformer
              ? `Top: ${analytics.topPerformer.serialNumber} (${formatCurrency(
                  analytics.topPerformer.netProfit
                )})`
              : `${analytics?.windowDays ?? 180}-day booking window`}
          </div>
        </div>
      </div>

      {/* Interactive Recharts Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {chartMode === 'units'
                ? 'Unit revenue vs. maintenance cost'
                : chartMode === 'models'
                  ? 'Model profitability comparison'
                  : 'Unit booking utilization (%)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {chartMode === 'utilization'
                ? `Share of the ${analytics?.windowDays ?? 180}-day window booked on active or completed orders.`
                : 'Hover any bar for order counts, net profit, and return on maintenance spend.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {chartMode !== 'utilization' && (
              <div className="flex items-center gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
                  Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" />
                  Maintenance
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-slate-900" />
                  Net profit
                </span>
              </div>
            )}

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { key: 'units', label: 'By unit' },
                  { key: 'models', label: 'By model' },
                  { key: 'utilization', label: 'Utilization' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setChartMode(tab.key)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    chartMode === tab.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 h-72 w-full">
          {loading || !analytics ? (
            <div className="h-full w-full animate-pulse rounded-lg bg-slate-100" />
          ) : chartMode === 'units' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartUnits} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="serialNumber"
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val: number) =>
                    `${val < 0 ? '-' : ''}€${Math.abs(val) >= 1000 ? `${(Math.abs(val) / 1000).toFixed(1)}k` : Math.abs(val)}`
                  }
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <ReferenceLine y={0} stroke="#94a3b8" />
                <Tooltip content={<UnitChartTooltip />} />
                <Bar dataKey="rentalRevenue" fill="#16a34a" radius={[3, 3, 0, 0]} />
                <Bar dataKey="maintenanceCost" fill="#d97706" radius={[3, 3, 0, 0]} />
                <Bar dataKey="netProfit" radius={[3, 3, 0, 0]}>
                  {chartUnits.map((entry) => (
                    <Cell
                      key={entry.unitId}
                      fill={entry.netProfit >= 0 ? '#0f172a' : '#b91c1c'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : chartMode === 'models' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartModels} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="plantName"
                  tick={{ fill: '#334155', fontSize: 11 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val: number) =>
                    `${val < 0 ? '-' : ''}€${Math.abs(val) >= 1000 ? `${(Math.abs(val) / 1000).toFixed(1)}k` : Math.abs(val)}`
                  }
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <ReferenceLine y={0} stroke="#94a3b8" />
                <Tooltip content={<ModelChartTooltip />} />
                <Bar dataKey="rentalRevenue" fill="#16a34a" radius={[3, 3, 0, 0]} />
                <Bar dataKey="maintenanceCost" fill="#d97706" radius={[3, 3, 0, 0]} />
                <Bar dataKey="netProfit" radius={[3, 3, 0, 0]}>
                  {chartModels.map((entry) => (
                    <Cell
                      key={entry.plantEntryId}
                      fill={entry.netProfit >= 0 ? '#0f172a' : '#b91c1c'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={utilizationUnits} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="serialNumber"
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val: number) => `${val}%`}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip content={<UnitChartTooltip />} />
                <Bar dataKey="utilizationPct" fill="#0f172a" radius={[3, 3, 0, 0]}>
                  {utilizationUnits.map((entry) => (
                    <Cell
                      key={entry.unitId}
                      fill={entry.utilizationPct >= 5 ? '#d97706' : '#64748b'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Filters for Ranking Table */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search unit serial or model..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { key: 'ALL', label: 'All units' },
              { key: 'ACTIVE', label: 'Active only' },
              { key: 'REVIEW', label: 'Needs review' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActivityFilter(tab.key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activityFilter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sortable Per-Unit ROI Ranking Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Rank</th>
                {renderSortHeader('Unit', 'serialNumber')}
                <th className="px-4 py-3">Model &amp; condition</th>
                {renderSortHeader('Booked days', 'rentedDays', true)}
                {renderSortHeader('Util %', 'utilizationPct', true)}
                {renderSortHeader('Revenue', 'rentalRevenue', true)}
                {renderSortHeader('Maint. cost', 'maintenanceCost', true)}
                {renderSortHeader('Net profit', 'netProfit', true)}
                {renderSortHeader('ROI', 'roiPct', true)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading || !analytics ? (
                [1, 2, 3, 4].map((n) => (
                  <tr key={n}>
                    <td colSpan={9} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                    No fleet units match your search or filter.
                  </td>
                </tr>
              ) : (
                filteredUnits.map((unit, index) => (
                  <tr key={unit.unitId} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-500">
                      #{index + 1}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {unit.serialNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{unit.plantName}</div>
                      <div className="text-xs text-slate-500">
                        {unit.plantDescription} ·{' '}
                        <span className={getConditionTextClass(unit.equipmentCondition)}>
                          {formatConditionLabel(unit.equipmentCondition)}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {unit.rentedDays}d
                      {unit.maintenanceDays > 0 && (
                        <div className="text-[11px] text-amber-700">
                          {unit.maintenanceDays}d maint
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <div className="hidden h-1.5 w-14 overflow-hidden rounded-xs bg-slate-100 sm:block">
                          <div
                            className="h-full bg-amber-600"
                            style={{ width: `${Math.min(100, unit.utilizationPct * 5)}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-slate-700">
                          {unit.utilizationPct}%
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-700">
                      {formatCurrency(unit.rentalRevenue)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-amber-700">
                      {formatCurrency(unit.maintenanceCost)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums ${
                        unit.netProfit > 0
                          ? 'text-slate-900'
                          : unit.netProfit < 0
                            ? 'text-red-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {formatCurrency(unit.netProfit)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-medium tabular-nums ${
                        unit.roiPct !== null && unit.roiPct < 0
                          ? 'text-red-700'
                          : unit.roiPct !== null && unit.roiPct > 0
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {formatRoi(unit.roiPct, unit.rentalRevenue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
