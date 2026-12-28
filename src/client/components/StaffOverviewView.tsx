import React from 'react';
import type { OverviewDTO } from '../../types';
import {
  formatConditionLabel,
  formatCurrency,
  formatStatusLabel,
  getConditionTextClass,
  getStatusTextClass,
} from '../utils';
import { FinancialMetricsChart } from './FinancialMetricsChart';

interface StaffOverviewViewProps {
  overview: OverviewDTO | null;
  loading: boolean;
  onNavigate: (tab: 'orders' | 'schedule' | 'catalog' | 'maintenance') => void;
}

export function StaffOverviewView({ overview, loading, onNavigate }: StaffOverviewViewProps) {
  if (loading || !overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  const maxYearlyCost = Math.max(1, ...overview.yearlyCosts.map((c) => c.totalCost));
  const serviceablePct =
    overview.fleetTotal > 0 ? Math.round((overview.serviceableCount / overview.fleetTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Operations overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live snapshot across fleet stock, purchase orders, and maintenance spend.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Open fleet schedule
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Fleet units stocked</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {overview.fleetTotal}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.catalogEntryCount} catalog models · {serviceablePct}% serviceable
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Awaiting review</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {overview.pendingPOCount + overview.preallocatedPOCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.pendingPOCount} pending · {overview.preallocatedPOCount} preallocated
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active &amp; settled revenue</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatCurrency(overview.openRevenue + overview.closedRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.openPOCount} open · {overview.closedPOCount} closed
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Units needing service</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {overview.repairableCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatCurrency(overview.maintenanceCostTotal)} logged maintenance
          </p>
        </div>
      </div>

      {/* Monthly Rental Revenue Analytics */}
      <FinancialMetricsChart data={overview.monthlyRevenue} />

      {/* Main Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent purchase orders</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              Manage all orders
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                  <th className="px-5 py-2.5">Order</th>
                  <th className="px-5 py-2.5">Customer &amp; unit</th>
                  <th className="px-5 py-2.5">Dates</th>
                  <th className="px-5 py-2.5 text-right">Total</th>
                  <th className="px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.recentOrders.map((po) => (
                  <tr key={po._id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs tabular-nums text-slate-900">
                      PO-{String(po._id).padStart(4, '0')}
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-medium text-slate-900">{po.customer.companyName}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        {po.plant.name} ({po.allocatedItems.map((i) => i.serialNumber).join(', ') || 'Unassigned'})
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs tabular-nums text-slate-600">
                      {po.rentalPeriod.startDate} ({po.rentalDays}d)
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-mono text-xs font-medium tabular-nums text-slate-900">
                      {formatCurrency(po.total)}
                    </td>
                    <td className={`whitespace-nowrap px-5 py-3 text-xs font-medium ${getStatusTextClass(po.status)}`}>
                      {formatStatusLabel(po.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Yearly Maintenance Spend */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Maintenance by year</h2>
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="text-xs font-medium text-amber-700 hover:underline"
            >
              View plans
            </button>
          </div>
          <div className="mt-5 space-y-4">
            {overview.yearlyCosts.length === 0 ? (
              <p className="text-sm text-slate-500">No maintenance tasks logged yet.</p>
            ) : (
              overview.yearlyCosts.map((row) => (
                <div key={row.year} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-mono font-medium tabular-nums text-slate-800">{row.year}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {formatCurrency(row.totalCost)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                    <div
                      className="h-full bg-slate-800"
                      style={{ width: `${Math.round((row.totalCost / maxYearlyCost) * 100)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Prev {formatCurrency(row.preventiveCost)} · Corr {formatCurrency(row.correctiveCost)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Fleet Units Requiring Attention */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Units requiring attention</h2>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="text-xs font-medium text-amber-700 hover:underline"
          >
            Open fleet register
          </button>
        </div>
        {overview.needsAttentionItems.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">All fleet units are currently serviceable.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                  <th className="px-5 py-2.5">Serial</th>
                  <th className="px-5 py-2.5">Model</th>
                  <th className="px-5 py-2.5">Specification</th>
                  <th className="px-5 py-2.5">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.needsAttentionItems.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-medium text-slate-900">
                      {item.serialNumber}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">{item.name}</td>
                    <td className="px-5 py-3 text-slate-600">{item.description}</td>
                    <td className={`whitespace-nowrap px-5 py-3 text-xs font-medium ${getConditionTextClass(item.equipmentCondition)}`}>
                      {formatConditionLabel(item.equipmentCondition)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
