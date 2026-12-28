import React, { useState } from 'react';
import { api } from '../api';
import { POStatus, type PurchaseOrderDTO } from '../../types';
import { formatCurrency, formatStatusLabel, getStatusTextClass } from '../utils';

interface CustomerOrdersViewProps {
  orders: PurchaseOrderDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onGoToRent: () => void;
}

export function CustomerOrdersView({
  orders,
  loading,
  onRefresh,
  onGoToRent,
}: CustomerOrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | POStatus>('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered =
    statusFilter === 'ALL' ? orders : orders.filter((po) => po.status === statusFilter);

  async function handleCancel(id: number) {
    setBusyId(id);
    setError(null);
    try {
      await api.rejectPendingOrder(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            My purchase orders
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track approval status, assigned fleet serials, and calculated rental totals.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(['ALL', POStatus.PENDING, POStatus.PREALLOCATED, POStatus.OPEN, POStatus.REJECTED] as const).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {key === 'ALL' ? 'All' : formatStatusLabel(key)}
              </button>
            )
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Equipment</th>
                <th className="px-4 py-3">Rental period</th>
                <th className="px-4 py-3">Assigned unit</th>
                <th className="px-4 py-3 text-right">Days</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3].map((n) => (
                  <tr key={n}>
                    <td colSpan={8} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center">
                    <p className="text-sm font-medium text-slate-900">No purchase orders match this view</p>
                    <button
                      type="button"
                      onClick={onGoToRent}
                      className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Browse available equipment
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((po) => (
                  <tr key={po._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium tabular-nums text-slate-900">
                      PO-{String(po._id).padStart(4, '0')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{po.plant.name}</div>
                      <div className="text-xs text-slate-500">{po.plant.description}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                      {po.rentalPeriod.startDate} to {po.rentalPeriod.endDate}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                      {po.allocatedItems.length > 0
                        ? po.allocatedItems.map((i) => i.serialNumber).join(', ')
                        : 'Unassigned'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {po.rentalDays}d × {formatCurrency(po.dailyRate)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900">
                      {formatCurrency(po.total)}
                    </td>
                    <td className={`whitespace-nowrap px-4 py-3 text-xs font-medium ${getStatusTextClass(po.status)}`}>
                      {formatStatusLabel(po.status)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {po.status === POStatus.PENDING ? (
                        <button
                          type="button"
                          disabled={busyId === po._id}
                          onClick={() => void handleCancel(po._id)}
                          className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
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
