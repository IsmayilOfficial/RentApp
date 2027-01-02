import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  MapPin,
  Pencil,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../api';
import {
  DispatchStatus,
  POStatus,
  type PurchaseOrderDTO,
  type UpdateDispatchInput,
} from '../../types';
import {
  downloadCsv,
  formatDispatchStatusLabel,
  formatStatusLabel,
  getDispatchStatusTextClass,
  getStatusTextClass,
} from '../utils';

interface StaffDispatchViewProps {
  orders: PurchaseOrderDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

type DispatchFilter = 'ALL' | DispatchStatus;

const DISPATCH_ORDER: Record<DispatchStatus, number> = {
  [DispatchStatus.EN_ROUTE]: 0,
  [DispatchStatus.SCHEDULED]: 1,
  [DispatchStatus.ON_SITE]: 2,
  [DispatchStatus.PICKUP_SCHEDULED]: 3,
  [DispatchStatus.RETURNED]: 4,
};

function getNextDispatchStep(
  status: DispatchStatus
): { nextStatus: DispatchStatus; label: string } | null {
  switch (status) {
    case DispatchStatus.SCHEDULED:
      return { nextStatus: DispatchStatus.EN_ROUTE, label: 'Dispatch' };
    case DispatchStatus.EN_ROUTE:
      return { nextStatus: DispatchStatus.ON_SITE, label: 'Mark on site' };
    case DispatchStatus.ON_SITE:
      return { nextStatus: DispatchStatus.PICKUP_SCHEDULED, label: 'Schedule pickup' };
    case DispatchStatus.PICKUP_SCHEDULED:
      return { nextStatus: DispatchStatus.RETURNED, label: 'Mark returned' };
    case DispatchStatus.RETURNED:
      return null;
  }
}

export function StaffDispatchView({
  orders,
  loading,
  onRefresh,
}: StaffDispatchViewProps) {
  const [filter, setFilter] = useState<DispatchFilter>('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingOrder, setEditingOrder] = useState<PurchaseOrderDTO | null>(null);
  const [formStatus, setFormStatus] = useState<DispatchStatus>(DispatchStatus.SCHEDULED);
  const [formDriver, setFormDriver] = useState('');
  const [formPlate, setFormPlate] = useState('');
  const [formWindow, setFormWindow] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const dispatchableOrders = useMemo(
    () => orders.filter((po) => po.status !== POStatus.REJECTED),
    [orders]
  );

  const counts = useMemo(() => {
    const result = {
      ALL: dispatchableOrders.length,
      [DispatchStatus.SCHEDULED]: 0,
      [DispatchStatus.EN_ROUTE]: 0,
      [DispatchStatus.ON_SITE]: 0,
      [DispatchStatus.PICKUP_SCHEDULED]: 0,
      [DispatchStatus.RETURNED]: 0,
    };
    for (const po of dispatchableOrders) {
      result[po.dispatch.status] += 1;
    }
    return result;
  }, [dispatchableOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = dispatchableOrders.filter((po) => {
      if (filter !== 'ALL' && po.dispatch.status !== filter) return false;
      if (!q) return true;
      const poCode = `po-${String(po._id).padStart(4, '0')}`;
      return (
        poCode.includes(q) ||
        po.plant.name.toLowerCase().includes(q) ||
        po.customer.companyName.toLowerCase().includes(q) ||
        po.customer.contactName.toLowerCase().includes(q) ||
        po.customer.siteAddress.toLowerCase().includes(q) ||
        po.allocatedItems.some((item) => item.serialNumber.toLowerCase().includes(q)) ||
        (po.dispatch.driverName ?? '').toLowerCase().includes(q) ||
        (po.dispatch.vehiclePlate ?? '').toLowerCase().includes(q) ||
        (po.dispatch.deliveryWindow ?? '').toLowerCase().includes(q) ||
        (po.dispatch.notes ?? '').toLowerCase().includes(q)
      );
    });

    return [...matched].sort((a, b) => {
      const stageDiff = DISPATCH_ORDER[a.dispatch.status] - DISPATCH_ORDER[b.dispatch.status];
      if (stageDiff !== 0) return stageDiff;
      return a.rentalPeriod.startDate.localeCompare(b.rentalPeriod.startDate) || b._id - a._id;
    });
  }, [dispatchableOrders, filter, search]);

  async function handleQuickAdvance(po: PurchaseOrderDTO, nextStatus: DispatchStatus) {
    setBusyId(po._id);
    setError(null);
    try {
      await api.updateDispatch(po._id, { status: nextStatus });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update dispatch status.');
    } finally {
      setBusyId(null);
    }
  }

  function openEditModal(po: PurchaseOrderDTO) {
    setEditingOrder(po);
    setFormStatus(po.dispatch.status);
    setFormDriver(po.dispatch.driverName ?? '');
    setFormPlate(po.dispatch.vehiclePlate ?? '');
    setFormWindow(po.dispatch.deliveryWindow ?? '');
    setFormNotes(po.dispatch.notes ?? '');
    setModalError(null);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOrder) return;
    setSavingEdit(true);
    setModalError(null);
    try {
      const payload: UpdateDispatchInput = {
        status: formStatus,
        driverName: formDriver.trim(),
        vehiclePlate: formPlate.trim(),
        deliveryWindow: formWindow.trim(),
        notes: formNotes.trim(),
      };
      await api.updateDispatch(editingOrder._id, payload);
      await onRefresh();
      setEditingOrder(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save dispatch details.');
    } finally {
      setSavingEdit(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'staff-dispatch-schedule.csv',
      [
        'Order',
        'Order Status',
        'Equipment',
        'Serials',
        'Company',
        'Contact',
        'Site Address',
        'Rental Start',
        'Rental End',
        'Dispatch Status',
        'Driver',
        'Vehicle Plate',
        'Delivery Window',
        'Notes',
        'Updated At',
      ],
      filtered.map((po) => [
        `PO-${String(po._id).padStart(4, '0')}`,
        po.status,
        `${po.plant.name} (${po.plant.description})`,
        po.allocatedItems.map((i) => i.serialNumber).join(' '),
        po.customer.companyName,
        po.customer.contactName,
        po.customer.siteAddress,
        po.rentalPeriod.startDate,
        po.rentalPeriod.endDate,
        formatDispatchStatusLabel(po.dispatch.status),
        po.dispatch.driverName ?? '',
        po.dispatch.vehiclePlate ?? '',
        po.dispatch.deliveryWindow ?? '',
        po.dispatch.notes ?? '',
        po.dispatch.updatedAt,
      ])
    );
  }

  const filterOptions: { key: DispatchFilter; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: DispatchStatus.SCHEDULED, label: 'Scheduled' },
    { key: DispatchStatus.EN_ROUTE, label: 'En route' },
    { key: DispatchStatus.ON_SITE, label: 'On site' },
    { key: DispatchStatus.PICKUP_SCHEDULED, label: 'Pickup scheduled' },
    { key: DispatchStatus.RETURNED, label: 'Returned' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Delivery dispatch
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Coordinate drivers, site drop-offs, delivery windows, and return pickups across active orders.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Scheduled</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {counts[DispatchStatus.SCHEDULED]}
          </div>
          <div className="mt-1 text-xs text-slate-500">Awaiting departure</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">En route</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {counts[DispatchStatus.EN_ROUTE]}
          </div>
          <div className="mt-1 text-xs text-slate-500">In transit to job site</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">On site</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {counts[DispatchStatus.ON_SITE]}
          </div>
          <div className="mt-1 text-xs text-slate-500">Delivered and active</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Pickup / returned</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {counts[DispatchStatus.PICKUP_SCHEDULED]}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              / {counts[DispatchStatus.RETURNED]}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Pending pickup / completed</div>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order, site, driver, plate, notes..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {filterOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                filter === opt.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}{' '}
              <span className="ml-0.5 font-mono text-[11px] tabular-nums opacity-70">
                {counts[opt.key]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Dispatch Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Equipment &amp; unit</th>
                <th className="px-4 py-3">Customer &amp; site</th>
                <th className="px-4 py-3">Schedule &amp; window</th>
                <th className="px-4 py-3">Driver &amp; notes</th>
                <th className="px-4 py-3">Dispatch stage</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                [1, 2, 3, 4].map((n) => (
                  <tr key={n}>
                    <td colSpan={7} className="px-4 py-3.5">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <Truck className="mx-auto h-6 w-6 text-slate-300" />
                    <p className="mt-2 text-sm font-medium text-slate-900">
                      No dispatch records match this filter
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try clearing your search or switching to a different status tab.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((po) => {
                  const nextStep = getNextDispatchStep(po.dispatch.status);
                  const isBusy = busyId === po._id;
                  return (
                    <tr key={po._id} className="align-top hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="font-mono text-xs font-medium tabular-nums text-slate-900">
                          PO-{String(po._id).padStart(4, '0')}
                        </div>
                        <div className={`mt-0.5 text-[11px] font-medium ${getStatusTextClass(po.status)}`}>
                          {formatStatusLabel(po.status)}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{po.plant.name}</div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500">
                          {po.allocatedItems.length > 0
                            ? po.allocatedItems.map((i) => i.serialNumber).join(', ')
                            : 'Unassigned'}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{po.customer.companyName}</div>
                        <div className="mt-0.5 flex items-start gap-1 text-xs text-slate-500">
                          <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                          <span>{po.customer.siteAddress}</span>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="font-mono text-xs tabular-nums text-slate-700">
                          {po.rentalPeriod.startDate} to {po.rentalPeriod.endDate}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {po.dispatch.deliveryWindow
                            ? `Window: ${po.dispatch.deliveryWindow}`
                            : 'Window not set'}
                        </div>
                      </td>

                      <td className="max-w-[230px] px-4 py-3">
                        {po.dispatch.driverName || po.dispatch.vehiclePlate ? (
                          <div className="text-xs font-medium text-slate-900">
                            {po.dispatch.driverName || 'Driver unassigned'}
                            {po.dispatch.vehiclePlate && (
                              <span className="ml-1.5 font-mono font-normal text-slate-500">
                                ({po.dispatch.vehiclePlate})
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="text-xs text-slate-400">No driver assigned</div>
                        )}
                        {po.dispatch.notes && (
                          <p
                            className="mt-0.5 truncate text-xs text-slate-500"
                            title={po.dispatch.notes}
                          >
                            {po.dispatch.notes}
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        <div
                          className={`text-xs font-medium ${getDispatchStatusTextClass(
                            po.dispatch.status
                          )}`}
                        >
                          {formatDispatchStatusLabel(po.dispatch.status)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                          {po.dispatch.updatedAt}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {nextStep && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickAdvance(po, nextStep.nextStatus)}
                              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              <span>{isBusy ? 'Updating...' : nextStep.label}</span>
                              {!isBusy && <ArrowRight className="h-3 w-3" />}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(po)}
                            className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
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

      {/* Edit Dispatch Modal */}
      {editingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dispatch-modal-title"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="dispatch-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Edit dispatch · PO-{String(editingOrder._id).padStart(4, '0')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingOrder.plant.name} · {editingOrder.customer.companyName} —{' '}
                  {editingOrder.customer.siteAddress}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditingOrder(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="space-y-4 px-5 py-4">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}

              <div>
                <label
                  htmlFor="dispatch-status"
                  className="block text-xs font-medium text-slate-700"
                >
                  Dispatch status
                </label>
                <select
                  id="dispatch-status"
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as DispatchStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                >
                  <option value={DispatchStatus.SCHEDULED}>Scheduled</option>
                  <option value={DispatchStatus.EN_ROUTE}>En route</option>
                  <option value={DispatchStatus.ON_SITE}>On site</option>
                  <option value={DispatchStatus.PICKUP_SCHEDULED}>Pickup scheduled</option>
                  <option value={DispatchStatus.RETURNED}>Returned</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="dispatch-driver"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Driver name
                  </label>
                  <input
                    id="dispatch-driver"
                    type="text"
                    value={formDriver}
                    onChange={(e) => setFormDriver(e.target.value)}
                    placeholder="e.g. Andres Lepp"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="dispatch-plate"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Vehicle plate
                  </label>
                  <input
                    id="dispatch-plate"
                    type="text"
                    value={formPlate}
                    onChange={(e) => setFormPlate(e.target.value)}
                    placeholder="e.g. 482 BTR"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="dispatch-window"
                  className="block text-xs font-medium text-slate-700"
                >
                  Delivery / pickup window
                </label>
                <input
                  id="dispatch-window"
                  type="text"
                  value={formWindow}
                  onChange={(e) => setFormWindow(e.target.value)}
                  placeholder="e.g. 08:00 – 10:00"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="dispatch-notes"
                  className="block text-xs font-medium text-slate-700"
                >
                  Driver &amp; site notes
                </label>
                <textarea
                  id="dispatch-notes"
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Gate access code, unloading clearance, site contact instructions..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingOrder(null)}
                  className="whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
