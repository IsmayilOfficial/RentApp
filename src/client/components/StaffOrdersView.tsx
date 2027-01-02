import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Download, FileText, Search, X } from 'lucide-react';
import { api } from '../api';
import {
  POStatus,
  type ClosePurchaseOrderInput,
  type PlantInventoryItemDTO,
  type PurchaseOrderDTO,
} from '../../types';
import {
  calculateRentalDays,
  downloadCsv,
  formatConditionLabel,
  formatCurrency,
  formatPaymentStatusLabel,
  formatStatusLabel,
  getConditionTextClass,
  getPaymentStatusTextClass,
  getStatusTextClass,
} from '../utils';
import { InvoiceModal } from './InvoiceModal';
import { ReturnInspectionModal } from './ReturnInspectionModal';

interface StaffOrdersViewProps {
  orders: PurchaseOrderDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

export function StaffOrdersView({ orders, loading, onRefresh }: StaffOrdersViewProps) {
  const [filter, setFilter] = useState<'ALL' | POStatus>('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [allocatingOrder, setAllocatingOrder] = useState<PurchaseOrderDTO | null>(null);
  const [applicableItems, setApplicableItems] = useState<PlantInventoryItemDTO[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  const [extendingOrder, setExtendingOrder] = useState<PurchaseOrderDTO | null>(null);
  const [extendStart, setExtendStart] = useState('');
  const [extendEnd, setExtendEnd] = useState('');

  const [closingOrder, setClosingOrder] = useState<PurchaseOrderDTO | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<PurchaseOrderDTO | null>(null);

  const [onlyPendingExtensions, setOnlyPendingExtensions] = useState(false);
  const [reviewingOrder, setReviewingOrder] = useState<PurchaseOrderDTO | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  const pendingExtensionCount = useMemo(
    () => orders.filter((po) => po.extensionRequest?.status === 'PENDING').length,
    [orders]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((po) => {
      if (onlyPendingExtensions && po.extensionRequest?.status !== 'PENDING') return false;
      if (filter !== 'ALL' && po.status !== filter) return false;
      if (!q) return true;
      const poCode = `po-${String(po._id).padStart(4, '0')}`;
      return (
        poCode.includes(q) ||
        po.plant.name.toLowerCase().includes(q) ||
        po.customer.companyName.toLowerCase().includes(q) ||
        po.customer.contactName.toLowerCase().includes(q) ||
        po.customer.siteAddress.toLowerCase().includes(q) ||
        po.allocatedItems.some((i) => i.serialNumber.toLowerCase().includes(q))
      );
    });
  }, [orders, filter, search, onlyPendingExtensions]);

  async function runAction(id: number, action: () => Promise<PurchaseOrderDTO>, successMsg: string) {
    setBusyId(id);
    setFeedback(null);
    try {
      await action();
      await onRefresh();
      setFeedback({ type: 'success', text: successMsg });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update purchase order.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function openAllocateModal(po: PurchaseOrderDTO) {
    setAllocatingOrder(po);
    setLoadingItems(true);
    setFeedback(null);
    try {
      const items = await api.findApplicableItems(
        po.plant._id,
        po.rentalPeriod.startDate,
        po.rentalPeriod.endDate
      );
      setApplicableItems(items);
    } catch (err) {
      setApplicableItems([]);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load available fleet items.',
      });
    } finally {
      setLoadingItems(false);
    }
  }

  async function handleAssignItem(item: PlantInventoryItemDTO) {
    if (!allocatingOrder) return;
    const poId = allocatingOrder._id;
    setBusyId(poId);
    try {
      await api.allocateItem(poId, item._id);
      setAllocatingOrder(null);
      await onRefresh();
      setFeedback({
        type: 'success',
        text: `Assigned unit ${item.serialNumber} to PO-${String(poId).padStart(4, '0')}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to assign item.',
      });
    } finally {
      setBusyId(null);
    }
  }

  function openExtendModal(po: PurchaseOrderDTO) {
    setExtendingOrder(po);
    setExtendStart(po.rentalPeriod.startDate);
    setExtendEnd(po.rentalPeriod.endDate);
    setFeedback(null);
  }

  async function handleExtendSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!extendingOrder) return;
    const poId = extendingOrder._id;
    setBusyId(poId);
    setFeedback(null);
    try {
      await api.extendOrder(poId, { startDate: extendStart, endDate: extendEnd });
      setExtendingOrder(null);
      await onRefresh();
      setFeedback({
        type: 'success',
        text: `Updated rental dates for PO-${String(poId).padStart(4, '0')} (${extendStart} to ${extendEnd}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to extend rental dates.',
      });
    } finally {
      setBusyId(null);
    }
  }

  function openReviewModal(po: PurchaseOrderDTO) {
    setReviewingOrder(po);
    setReviewNote('');
    setReviewError(null);
    setFeedback(null);
  }

  async function handleReviewDecision(decision: 'APPROVE' | 'REJECT') {
    if (!reviewingOrder) return;
    const poId = reviewingOrder._id;
    const code = `PO-${String(poId).padStart(4, '0')}`;
    setBusyId(poId);
    setReviewError(null);
    try {
      const updated =
        decision === 'APPROVE'
          ? await api.approveExtensionRequest(poId, { note: reviewNote.trim() || undefined })
          : await api.rejectExtensionRequest(poId, { note: reviewNote.trim() || undefined });
      setReviewingOrder(null);
      await onRefresh();
      if (decision === 'APPROVE') {
        setFeedback({
          type: 'success',
          text: `Approved extension for ${code} (${updated.rentalPeriod.startDate} to ${updated.rentalPeriod.endDate}). Total updated to ${formatCurrency(updated.total)}.`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Declined extension request for ${code}. Original rental dates retained.`,
        });
      }
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Unable to process extension request.'
      );
    } finally {
      setBusyId(null);
    }
  }

  function openCloseModal(po: PurchaseOrderDTO) {
    setClosingOrder(po);
    setFeedback(null);
  }

  async function handleCloseSubmit(payload: ClosePurchaseOrderInput) {
    if (!closingOrder) return;
    const poId = closingOrder._id;
    setBusyId(poId);
    setFeedback(null);
    try {
      const closed = await api.closeOrder(poId, payload);
      setClosingOrder(null);
      await onRefresh();
      const feePart =
        closed.damageFeeTotal > 0
          ? ` with ${formatCurrency(closed.damageFeeTotal)} in inspection fees`
          : '';
      const taskPart = closed.returnInspection?.createdMaintenanceTaskId
        ? ' and scheduled a follow-up maintenance task'
        : '';
      setFeedback({
        type: 'success',
        text: `Closed PO-${String(poId).padStart(4, '0')} (${formatConditionLabel(
          closed.returnCondition ?? payload.returnCondition!
        )})${feePart}${taskPart}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to close purchase order.',
      });
      throw err;
    } finally {
      setBusyId(null);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'staff-purchase-orders.csv',
      [
        'Order',
        'Issue Date',
        'Company',
        'Contact',
        'Site Address',
        'Equipment',
        'Assigned Unit',
        'Start Date',
        'End Date',
        'Days',
        'Rental Subtotal EUR',
        'Damage Fees EUR',
        'Total EUR',
        'Status',
        'Returned At',
        'Return Condition',
      ],
      filtered.map((po) => [
        `PO-${String(po._id).padStart(4, '0')}`,
        po.issueData,
        po.customer.companyName,
        po.customer.contactName,
        po.customer.siteAddress,
        po.plant.name,
        po.allocatedItems.map((i) => i.serialNumber).join(' '),
        po.rentalPeriod.startDate,
        po.rentalPeriod.endDate,
        po.rentalDays,
        po.baseRentalTotal,
        po.damageFeeTotal,
        po.total,
        po.status,
        po.returnedAt ?? '',
        po.returnCondition ?? '',
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Purchase orders
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review incoming requests, assign or extend units, record returns, and print invoices.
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

      {/* Search & Filter Row */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PO, customer, unit, model..."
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
          ).map((key) => {
            const count =
              key === 'ALL' ? orders.length : orders.filter((po) => po.status === key).length;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {key === 'ALL' ? 'All' : formatStatusLabel(key)}{' '}
                <span className="font-mono tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {pendingExtensionCount > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-amber-900">
            <CalendarClock className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <span className="font-mono font-semibold tabular-nums">{pendingExtensionCount}</span>{' '}
              pending rental extension {pendingExtensionCount === 1 ? 'request' : 'requests'} awaiting review.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setFilter('ALL');
              setOnlyPendingExtensions((prev) => !prev);
            }}
            className="whitespace-nowrap shrink-0 self-start rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-50 sm:self-center"
          >
            {onlyPendingExtensions ? 'Show all orders' : 'Show pending extensions'}
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Equipment</th>
                <th className="px-4 py-3">Rental period</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Workflow actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3, 4].map((n) => (
                  <tr key={n}>
                    <td colSpan={8} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    No purchase orders match your search or status filter.
                  </td>
                </tr>
              ) : (
                filtered.map((po) => {
                  const busy = busyId === po._id;
                  return (
                    <tr key={po._id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium tabular-nums text-slate-900">
                        PO-{String(po._id).padStart(4, '0')}
                        <div className="font-sans text-[11px] font-normal text-slate-400">
                          Issued {po.issueData}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{po.customer.companyName}</div>
                        <div className="text-xs text-slate-500">{po.customer.contactName}</div>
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
                            Requested: to {po.extensionRequest.requestedEndDate}
                          </div>
                        )}
                        {po.extensionRequest?.status === 'APPROVED' && (
                          <div className="mt-0.5 font-sans text-[11px] font-medium text-emerald-700">
                            Extension approved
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
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                        {po.allocatedItems.length > 0
                          ? po.allocatedItems.map((i) => i.serialNumber).join(', ')
                          : 'Unassigned'}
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
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className={`text-xs font-medium ${getStatusTextClass(po.status)}`}>
                          {formatStatusLabel(po.status)}
                        </div>
                        {po.returnCondition && (
                          <div className="text-[11px] text-slate-500">
                            {formatConditionLabel(po.returnCondition)}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {po.extensionRequest?.status === 'PENDING' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openReviewModal(po)}
                              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                            >
                              <CalendarClock className="h-3 w-3" />
                              Review extension
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(po)}
                            title="View printable invoice"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="h-3 w-3" />
                            Invoice
                          </button>

                          {po.status === POStatus.PENDING && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void openAllocateModal(po)}
                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                Assign unit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(
                                    po._id,
                                    () => api.preallocateOrder(po._id),
                                    `PO-${String(po._id).padStart(4, '0')} moved to Preallocated.`
                                  )
                                }
                                className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                              >
                                Preallocate
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(
                                    po._id,
                                    () => api.acceptOrder(po._id),
                                    `PO-${String(po._id).padStart(4, '0')} accepted and opened.`
                                  )
                                }
                                className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(
                                    po._id,
                                    () => api.rejectPendingOrder(po._id),
                                    `PO-${String(po._id).padStart(4, '0')} rejected.`
                                  )
                                }
                                className="px-1.5 py-1.5 text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {po.status === POStatus.PREALLOCATED && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openExtendModal(po)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                <CalendarClock className="h-3 w-3" />
                                Dates
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(
                                    po._id,
                                    () => api.confirmPreallocation(po._id),
                                    `Preallocation confirmed for PO-${String(po._id).padStart(4, '0')}.`
                                  )
                                }
                                className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(
                                    po._id,
                                    () => api.rejectPreallocation(po._id),
                                    `Preallocation rejected for PO-${String(po._id).padStart(4, '0')}.`
                                  )
                                }
                                className="px-1.5 py-1.5 text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {po.status === POStatus.OPEN && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openExtendModal(po)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                <CalendarClock className="h-3 w-3" />
                                Extend dates
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openCloseModal(po)}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Return &amp; close
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Direct Item Allocation Modal */}
      {allocatingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="allocate-item-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <h3 id="allocate-item-title" className="text-lg font-semibold text-slate-900">
              Assign unit to PO-{String(allocatingOrder._id).padStart(4, '0')}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {allocatingOrder.plant.name} · {allocatingOrder.rentalPeriod.startDate} to{' '}
              {allocatingOrder.rentalPeriod.endDate}
            </p>

            <div className="mt-4 max-h-64 overflow-y-auto rounded-lg border border-slate-200">
              {loadingItems ? (
                <div className="p-4 text-sm text-slate-500">Checking available units...</div>
              ) : applicableItems.length === 0 ? (
                <div className="p-4 text-sm text-slate-500">
                  No additional unreserved units found for this model and date range.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {applicableItems.map((item) => (
                    <li
                      key={item._id}
                      className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                    >
                      <div>
                        <div className="font-mono font-medium text-slate-900">
                          {item.serialNumber}
                        </div>
                        <div className={`text-xs ${getConditionTextClass(item.equipmentCondition)}`}>
                          {formatConditionLabel(item.equipmentCondition)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === allocatingOrder._id}
                        onClick={() => void handleAssignItem(item)}
                        className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        Assign
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setAllocatingOrder(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extend / Modify Dates Modal */}
      {extendingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleExtendSubmit(e)}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6"
          >
            <h3 className="text-lg font-semibold text-slate-900">
              Modify rental dates · PO-{String(extendingOrder._id).padStart(4, '0')}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Availability will be checked for assigned unit{' '}
              <span className="font-mono font-medium text-slate-900">
                {extendingOrder.allocatedItems.map((i) => i.serialNumber).join(', ') || 'Pending'}
              </span>{' '}
              and total price will recalculate automatically.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Start date</label>
                <input
                  required
                  type="date"
                  value={extendStart}
                  onChange={(e) => setExtendStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">End date</label>
                <input
                  required
                  type="date"
                  min={extendStart}
                  value={extendEnd}
                  onChange={(e) => setExtendEnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setExtendingOrder(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === extendingOrder._id}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Update dates
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Guided 3-Step Return & Close Inspection Modal */}
      {closingOrder && (
        <ReturnInspectionModal
          order={closingOrder}
          submitting={busyId === closingOrder._id}
          onClose={() => setClosingOrder(null)}
          onSubmit={handleCloseSubmit}
        />
      )}

      {/* Staff Extension Request Review Modal */}
      {reviewingOrder && reviewingOrder.extensionRequest && (() => {
        const ext = reviewingOrder.extensionRequest;
        const nextDays = calculateRentalDays(ext.requestedStartDate, ext.requestedEndDate);
        const dayDelta = nextDays - reviewingOrder.rentalDays;
        const unitCount = Math.max(1, reviewingOrder.allocatedItems.length);
        const nextBaseTotal = nextDays * reviewingOrder.dailyRate * unitCount;
        const nextTotal = nextBaseTotal + reviewingOrder.damageFeeTotal;
        const priceDelta = nextTotal - reviewingOrder.total;
        const isBusy = busyId === reviewingOrder._id;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-ext-title"
          >
            <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 id="review-ext-title" className="text-base font-semibold text-slate-900">
                    Review extension · PO-{String(reviewingOrder._id).padStart(4, '0')}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {reviewingOrder.customer.companyName} · {reviewingOrder.plant.name}
                    {reviewingOrder.allocatedItems.length > 0
                      ? ` (${reviewingOrder.allocatedItems.map((i) => i.serialNumber).join(', ')})`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setReviewingOrder(null)}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 px-5 py-4">
                {reviewError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {reviewError}
                  </div>
                )}

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Current period</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {reviewingOrder.rentalPeriod.startDate} to {reviewingOrder.rentalPeriod.endDate} ({reviewingOrder.rentalDays}d)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Requested period</span>
                    <span className="font-mono font-medium tabular-nums text-slate-900">
                      {ext.requestedStartDate} to {ext.requestedEndDate} ({nextDays}d)
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                    <span className="text-slate-500">Price impact</span>
                    <span className="font-mono font-medium tabular-nums text-slate-900">
                      {formatCurrency(reviewingOrder.total)} → {formatCurrency(nextTotal)}{' '}
                      <span className={priceDelta >= 0 ? 'text-amber-700' : 'text-emerald-700'}>
                        ({dayDelta >= 0 ? '+' : ''}
                        {dayDelta}d, {priceDelta >= 0 ? '+' : ''}
                        {formatCurrency(priceDelta)})
                      </span>
                    </span>
                  </div>
                </div>

                {ext.reason && (
                  <div>
                    <div className="text-xs font-medium text-slate-700">Customer reason</div>
                    <p className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                      {ext.reason}
                    </p>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="staff-review-note"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Staff note <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    id="staff-review-note"
                    rows={2}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Add a note for the customer or scheduling record..."
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleReviewDecision('REJECT')}
                    className="whitespace-nowrap shrink-0 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleReviewDecision('APPROVE')}
                    className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {isBusy ? 'Saving...' : 'Approve extension'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </div>
  );
}
