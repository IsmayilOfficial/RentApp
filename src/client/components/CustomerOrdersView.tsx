import React, { useMemo, useState } from 'react';
import { CalendarClock, Download, FileText, Search, X } from 'lucide-react';
import { api } from '../api';
import { POStatus, type PurchaseOrderDTO } from '../../types';
import {
  addDaysIso,
  calculateRentalDays,
  downloadCsv,
  formatCurrency,
  formatDispatchStatusLabel,
  formatPaymentStatusLabel,
  formatStatusLabel,
  getDispatchStatusTextClass,
  getPaymentStatusTextClass,
  getStatusTextClass,
} from '../utils';
import { InvoiceModal } from './InvoiceModal';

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
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<PurchaseOrderDTO | null>(null);

  const [extOrder, setExtOrder] = useState<PurchaseOrderDTO | null>(null);
  const [extStart, setExtStart] = useState('');
  const [extEnd, setExtEnd] = useState('');
  const [extReason, setExtReason] = useState('');
  const [extModalError, setExtModalError] = useState<string | null>(null);
  const [extSubmitting, setExtSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((po) => {
      if (statusFilter !== 'ALL' && po.status !== statusFilter) return false;
      if (!q) return true;
      const poCode = `po-${String(po._id).padStart(4, '0')}`;
      return (
        poCode.includes(q) ||
        po.plant.name.toLowerCase().includes(q) ||
        po.customer.companyName.toLowerCase().includes(q) ||
        po.customer.siteAddress.toLowerCase().includes(q) ||
        po.allocatedItems.some((i) => i.serialNumber.toLowerCase().includes(q))
      );
    });
  }, [orders, statusFilter, search]);

  async function handleCancel(id: number) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await api.rejectPendingOrder(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setBusyId(null);
    }
  }

  function openExtensionModal(po: PurchaseOrderDTO) {
    setExtOrder(po);
    setExtStart(po.extensionRequest?.status === 'PENDING' ? po.extensionRequest.requestedStartDate : po.rentalPeriod.startDate);
    setExtEnd(
      po.extensionRequest?.status === 'PENDING'
        ? po.extensionRequest.requestedEndDate
        : addDaysIso(3, po.rentalPeriod.endDate)
    );
    setExtReason(po.extensionRequest?.status === 'PENDING' ? (po.extensionRequest.reason ?? '') : '');
    setExtModalError(null);
    setError(null);
    setNotice(null);
  }

  async function handleSubmitExtension(e: React.FormEvent) {
    e.preventDefault();
    if (!extOrder) return;
    setExtSubmitting(true);
    setExtModalError(null);
    try {
      await api.requestExtension(extOrder._id, {
        startDate: extOrder.status === POStatus.OPEN ? extOrder.rentalPeriod.startDate : extStart,
        endDate: extEnd,
        reason: extReason.trim() || undefined,
      });
      const code = `PO-${String(extOrder._id).padStart(4, '0')}`;
      setExtOrder(null);
      await onRefresh();
      setNotice(`Extension request submitted for ${code}. Waiting for staff approval.`);
    } catch (err) {
      setExtModalError(
        err instanceof Error ? err.message : 'Unable to submit extension request.'
      );
    } finally {
      setExtSubmitting(false);
    }
  }

  async function handleWithdrawExtension(poId: number) {
    setExtSubmitting(true);
    setExtModalError(null);
    try {
      await api.cancelExtensionRequest(poId);
      const code = `PO-${String(poId).padStart(4, '0')}`;
      setExtOrder(null);
      await onRefresh();
      setNotice(`Pending extension request withdrawn for ${code}.`);
    } catch (err) {
      setExtModalError(
        err instanceof Error ? err.message : 'Unable to cancel extension request.'
      );
    } finally {
      setExtSubmitting(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'customer-purchase-orders.csv',
      ['Order', 'Company', 'Site Address', 'Equipment', 'Serials', 'Start Date', 'End Date', 'Days', 'Daily Rate', 'Damage Fees EUR', 'Total EUR', 'Status'],
      filtered.map((po) => [
        `PO-${String(po._id).padStart(4, '0')}`,
        po.customer.companyName,
        po.customer.siteAddress,
        `${po.plant.name} (${po.plant.description})`,
        po.allocatedItems.map((i) => i.serialNumber).join(' '),
        po.rentalPeriod.startDate,
        po.rentalPeriod.endDate,
        po.rentalDays,
        po.dailyRate,
        po.damageFeeTotal,
        po.total,
        po.status,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            My purchase orders
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track approval status, assigned fleet serials, invoices, and calculated rental totals.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 self-start whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {/* Search & Status Tabs */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order, plant, customer, serial..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              'ALL',
              POStatus.PENDING,
              POStatus.PREALLOCATED,
              POStatus.OPEN,
              POStatus.CLOSED,
              POStatus.REJECTED,
            ] as const
          ).map((key) => (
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
          ))}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setNotice(null)}
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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
                <th className="px-4 py-3">Customer &amp; site</th>
                <th className="px-4 py-3">Equipment</th>
                <th className="px-4 py-3">Rental period</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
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
                      <div className="font-medium text-slate-900">{po.customer.companyName}</div>
                      <div className="text-xs text-slate-500">{po.customer.siteAddress}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{po.plant.name}</div>
                      <div className="text-xs text-slate-500">{po.plant.description}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                      <div>{po.rentalPeriod.startDate} to {po.rentalPeriod.endDate}</div>
                      <div className="text-[11px] text-slate-500">
                        {po.rentalDays}d × {formatCurrency(po.dailyRate)}
                      </div>
                      {po.extensionRequest?.status === 'PENDING' && (
                        <div className="mt-0.5 font-sans text-[11px] font-medium text-amber-700">
                          Extension pending · to {po.extensionRequest.requestedEndDate}
                        </div>
                      )}
                      {po.extensionRequest?.status === 'APPROVED' && (
                        <div className="mt-0.5 font-sans text-[11px] font-medium text-emerald-700">
                          Extended ({po.extensionRequest.reviewedAt ?? 'approved'})
                        </div>
                      )}
                      {po.extensionRequest?.status === 'REJECTED' && (
                        <div
                          className="mt-0.5 font-sans text-[11px] font-medium text-red-700"
                          title={po.extensionRequest.reviewNote}
                        >
                          Extension declined
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                      <div>
                        {po.allocatedItems.length > 0
                          ? po.allocatedItems.map((i) => i.serialNumber).join(', ')
                          : 'Unassigned'}
                      </div>
                      {po.status !== POStatus.REJECTED && (
                        <div
                          className={`mt-0.5 font-sans text-[11px] font-medium ${getDispatchStatusTextClass(
                            po.dispatch.status
                          )}`}
                        >
                          {formatDispatchStatusLabel(po.dispatch.status)}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900">
                      <div>{formatCurrency(po.total)}</div>
                      {po.damageFeeTotal > 0 && (
                        <div className="text-[11px] font-normal text-amber-700">
                          incl. {formatCurrency(po.damageFeeTotal)} fees
                        </div>
                      )}
                      {po.status !== POStatus.REJECTED && (
                        <div
                          className={`font-sans text-[11px] font-medium ${getPaymentStatusTextClass(
                            po.paymentStatus,
                            po.isOverdue
                          )}`}
                        >
                          {formatPaymentStatusLabel(po.paymentStatus, po.isOverdue)}
                        </div>
                      )}
                    </td>
                    <td className={`whitespace-nowrap px-4 py-3 text-xs font-medium ${getStatusTextClass(po.status)}`}>
                      {formatStatusLabel(po.status)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {(po.status === POStatus.PENDING ||
                          po.status === POStatus.PREALLOCATED ||
                          po.status === POStatus.OPEN) && (
                          <button
                            type="button"
                            onClick={() => openExtensionModal(po)}
                            className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                              po.extensionRequest?.status === 'PENDING'
                                ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <CalendarClock className="h-3 w-3" />
                            {po.extensionRequest?.status === 'PENDING' ? 'Edit request' : 'Extend'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceOrder(po)}
                          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FileText className="h-3 w-3" />
                          Invoice
                        </button>
                        {po.status === POStatus.PENDING && (
                          <button
                            type="button"
                            disabled={busyId === po._id}
                            onClick={() => void handleCancel(po._id)}
                            className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Rental Extension Request Modal */}
      {extOrder && (() => {
        const effectiveStart =
          extOrder.status === POStatus.OPEN ? extOrder.rentalPeriod.startDate : extStart;
        const nextDays = calculateRentalDays(effectiveStart, extEnd);
        const dayDelta = nextDays - extOrder.rentalDays;
        const unitCount = Math.max(1, extOrder.allocatedItems.length);
        const nextBaseTotal = nextDays * extOrder.dailyRate * unitCount;
        const nextTotal = nextBaseTotal + extOrder.damageFeeTotal;
        const priceDelta = nextTotal - extOrder.total;
        const isPendingReq = extOrder.extensionRequest?.status === 'PENDING';

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ext-request-title"
          >
            <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 id="ext-request-title" className="text-base font-semibold text-slate-900">
                    Request extension · PO-{String(extOrder._id).padStart(4, '0')}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {extOrder.plant.name}
                    {extOrder.allocatedItems.length > 0
                      ? ` (${extOrder.allocatedItems.map((i) => i.serialNumber).join(', ')})`
                      : ''}
                    {' · '}Current: {extOrder.rentalPeriod.startDate} to {extOrder.rentalPeriod.endDate}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setExtOrder(null)}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitExtension(e)} className="space-y-4 px-5 py-4">
                {extModalError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {extModalError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cust-ext-start"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Start date
                    </label>
                    <input
                      id="cust-ext-start"
                      type="date"
                      required
                      disabled={extOrder.status === POStatus.OPEN}
                      value={effectiveStart}
                      onChange={(e) => setExtStart(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cust-ext-end"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Requested end date
                    </label>
                    <input
                      id="cust-ext-end"
                      type="date"
                      required
                      min={effectiveStart}
                      value={extEnd}
                      onChange={(e) => setExtEnd(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium text-slate-500">Quick extend:</span>
                  {[2, 4, 7].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setExtEnd(addDaysIso(days, extOrder.rentalPeriod.endDate))}
                      className="whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      +{days} days
                    </button>
                  ))}
                </div>

                <div>
                  <label
                    htmlFor="cust-ext-reason"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Reason or site note <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    id="cust-ext-reason"
                    rows={2}
                    value={extReason}
                    onChange={(e) => setExtReason(e.target.value)}
                    placeholder="e.g. Weather delay or additional excavation phase..."
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                {nextDays > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Duration change</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {extOrder.rentalDays}d → {nextDays}d ({dayDelta >= 0 ? '+' : ''}
                        {dayDelta}d)
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-medium text-slate-900">
                      <span>Estimated new total</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(nextTotal)}
                        <span
                          className={`ml-1.5 text-[11px] font-normal ${
                            priceDelta > 0
                              ? 'text-amber-700'
                              : priceDelta < 0
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                          }`}
                        >
                          ({priceDelta >= 0 ? '+' : ''}
                          {formatCurrency(priceDelta)})
                        </span>
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div>
                    {isPendingReq && (
                      <button
                        type="button"
                        disabled={extSubmitting}
                        onClick={() => void handleWithdrawExtension(extOrder._id)}
                        className="whitespace-nowrap shrink-0 text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                      >
                        Withdraw request
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={extSubmitting}
                      onClick={() => setExtOrder(null)}
                      className="whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={extSubmitting || nextDays <= 0}
                      className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {extSubmitting
                        ? 'Submitting...'
                        : isPendingReq
                          ? 'Update request'
                          : 'Send request'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </div>
  );
}
