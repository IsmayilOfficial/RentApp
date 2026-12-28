import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlyRevenuePointDTO } from '../../types';
import { formatCurrency } from '../utils';

interface FinancialMetricsChartProps {
  data: MonthlyRevenuePointDTO[];
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: MonthlyRevenuePointDTO;
  }>;
}

function RevenueTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-sm">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5">
        <span className="font-semibold text-slate-900">{point.label}</span>
        <span className="font-mono tabular-nums text-slate-500">
          {point.orderCount} {point.orderCount === 1 ? 'order' : 'orders'}
        </span>
      </div>
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between gap-5">
          <span className="text-emerald-700">Settled (Closed)</span>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {formatCurrency(point.settledRevenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-800">Committed (Open / Prealloc)</span>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {formatCurrency(point.committedRevenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-amber-700">Pending approval</span>
          <span className="font-mono font-medium tabular-nums text-slate-900">
            {formatCurrency(point.pendingRevenue)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-slate-100 pt-1 font-semibold text-slate-900">
          <span>Total monthly revenue</span>
          <span className="font-mono tabular-nums">{formatCurrency(point.totalRevenue)}</span>
        </div>
      </div>
    </div>
  );
}

export function FinancialMetricsChart({ data }: FinancialMetricsChartProps) {
  const [chartView, setChartView] = useState<'trend' | 'breakdown'>('trend');

  const totalPeriodRevenue = data.reduce((sum, d) => sum + d.totalRevenue, 0);
  const totalOrders = data.reduce((sum, d) => sum + d.orderCount, 0);
  const peakMonth = data.reduce<MonthlyRevenuePointDTO | null>(
    (best, cur) => (!best || cur.totalRevenue > best.totalRevenue ? cur : best),
    null
  );
  const avgOrderValue = totalOrders > 0 ? Math.round(totalPeriodRevenue / totalOrders) : 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Monthly rental revenue trends
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>
              Window total{' '}
              <strong className="font-mono font-semibold tabular-nums text-slate-900">
                {formatCurrency(totalPeriodRevenue)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Avg order{' '}
              <strong className="font-mono font-semibold tabular-nums text-slate-900">
                {formatCurrency(avgOrderValue)}
              </strong>
            </span>
            {peakMonth && peakMonth.totalRevenue > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Peak {peakMonth.label}{' '}
                  <strong className="font-mono font-semibold tabular-nums text-slate-900">
                    {formatCurrency(peakMonth.totalRevenue)}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {chartView === 'breakdown' && (
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
                Settled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-800" />
                Committed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
                Pending
              </span>
            </div>
          )}

          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setChartView('trend')}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                chartView === 'trend'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Revenue trend
            </button>
            <button
              type="button"
              onClick={() => setChartView('breakdown')}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                chartView === 'breakdown'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By order stage
            </button>
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-sm text-slate-500">
          No rental revenue recorded yet.
        </div>
      ) : (
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartView === 'trend' ? (
              <AreaChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="rentitRevenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val: number) => `€${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}`}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip content={<RevenueTooltip />} />
                <Area
                  type="monotone"
                  dataKey="totalRevenue"
                  stroke="#d97706"
                  strokeWidth={2.25}
                  fill="url(#rentitRevenueFill)"
                  activeDot={{ r: 5, fill: '#0f172a', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            ) : (
              <BarChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val: number) => `€${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}`}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip content={<RevenueTooltip />} />
                <Bar dataKey="settledRevenue" stackId="rev" fill="#16a34a" radius={[0, 0, 0, 0]} />
                <Bar dataKey="committedRevenue" stackId="rev" fill="#1e293b" radius={[0, 0, 0, 0]} />
                <Bar dataKey="pendingRevenue" stackId="rev" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
