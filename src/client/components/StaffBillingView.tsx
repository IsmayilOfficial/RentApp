import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Download,
  FileText,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import {
  POStatus,
  PaymentMethod,
  PaymentStatus,
  type PurchaseOrderDTO,
} from '../../types';
import {
  downloadCsv,
  formatCurrency,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  formatStatusLabel,
  getPaymentStatusTextClass,
  todayIso,
} from '../utils';
import { InvoiceModal } from './InvoiceModal';

interface StaffBillingViewProps {
  orders: PurchaseOrderDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

type BillingFilter = 'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID' | 'OVERDUE';

export function StaffBillingView({ orders, loading, onRefresh }: StaffBillingViewProps) {
  const [filter, setFilter] = useState<BillingFilter>('ALL');
  const [search, setSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<PurchaseOrderDTO | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Payment form state
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(() => todayIso());
  const [method, setMethod] = useState<PaymentMethod>(PaymentMethod.BANK_TRANSFER);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [dueDateDraft, setDueDateDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Exclude rejected orders from active billing ledger
  const billableOrders = useMemo(
    () => orders.filter((po) => po.status !== POStatus.REJECTED),
    [orders]
  );

  const selectedOrder = useMemo(
    () => billableOrders.find((po) => po._id === selectedOrderId) ?? null,
    [billableOrders, selectedOrderId]
  );

  const summary = useMemo(() => {
    const totalBilled = billableOrders.reduce((sum, po) => sum + po.total, 0);
    const totalCollected = billableOrders.reduce((sum, po) => sum + po.amountPaid, 0);
    const totalBalance = billableOrders.reduce((sum, po) => sum + po.balanceDue, 0);
    const overdueOrders = billableOrders.filter((po) => po.isOverdue);
    const overdueBalance = overdueOrders.reduce((sum, po) => sum + po.balanceDue, 0);
    return {
      totalBilled,
      totalCollected,
      totalBalance,
      overdueCount: overdueOrders.length,
      overdueBalance,
    };
  }, [billableOrders]);

  const counts = useMemo(
    () => ({
      ALL: billableOrders.length,
      UNPAID: billableOrders.filter((po) => po.paymentStatus === PaymentStatus.UNPAID).length,
      PARTIAL: billableOrders.filter((po) => po.paymentStatus === PaymentStatus.PARTIAL).length,
      PAID: billableOrders.filter((po) => po.paymentStatus === PaymentStatus.PAID).length,
      OVERDUE: billableOrders.filter((po) => po.isOverdue).length,
    }),
    [billableOrders]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return billableOrders.filter((po) => {
      if (filter === 'UNPAID' && po.paymentStatus !== PaymentStatus.UNPAID) return false;
      if (filter === 'PARTIAL' && po.paymentStatus !== PaymentStatus.PARTIAL) return false;
      if (filter === 'PAID' && po.paymentStatus !== PaymentStatus.PAID) return false;
      if (filter === 'OVERDUE' && !po.isOverdue) return false;
      if (!q) return true;
      const invCode = `inv-${String(po._id).padStart(4, '0')}`;
      const poCode = `po-${String(po._id).padStart(4, '0')}`;
      return (
        invCode.includes(q) ||
        poCode.includes(q) ||
        po.customer.companyName.toLowerCase().includes(q) ||
        po.customer.contactName.toLowerCase().includes(q) ||
        po.plant.name.toLowerCase().includes(q) ||
        po.payments.some((p) => (p.reference ?? '').toLowerCase().includes(q))
      );
    });
  }, [billableOrders, filter, search]);

  function openPaymentModal(po: PurchaseOrderDTO) {
    setSelectedOrderId(po._id);
    setAmount(po.balanceDue > 0 ? String(po.balanceDue) : '');
    setPaidAt(todayIso());
    setMethod(PaymentMethod.BANK_TRANSFER);
    setReference('');
    setNote('');
    setDueDateDraft(po.dueDate);
    setModalError(null);
    setFeedback(null);
  }

  function closePaymentModal() {
    setSelectedOrderId(null);
    setModalError(null);
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    const numericAmount = Math.round(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setModalError('Enter a payment amount greater than zero.');
      return;
    }

    setBusy(true);
    setModalError(null);
    try {
      const updated = await api.recordPayment(selectedOrder._id, {
        amount: numericAmount,
        paidAt,
        method,
        reference: reference.trim() || undefined,
        note: note.trim() || undefined,
      });
      await onRefresh();
      setAmount(updated.balanceDue > 0 ? String(updated.balanceDue) : '');
      setReference('');
      setNote('');
      setFeedback({
        type: 'success',
        text: `Recorded ${formatCurrency(numericAmount)} payment on INV-${String(
          updated._id
        ).padStart(4, '0')} (${formatPaymentStatusLabel(
          updated.paymentStatus,
          updated.isOverdue
        )}).`,
      });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePayment(paymentId: number) {
    if (!selectedOrder) return;
    setBusy(true);
    setModalError(null);
    try {
      const updated = await api.deletePayment(selectedOrder._id, paymentId);
      await onRefresh();
      setAmount(updated.balanceDue > 0 ? String(updated.balanceDue) : '');
      setFeedback({
        type: 'success',
        text: `Removed payment entry from INV-${String(updated._id).padStart(4, '0')}.`,
      });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to remove payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateDueDate() {
    if (!selectedOrder || !dueDateDraft || dueDateDraft === selectedOrder.dueDate) return;
    setBusy(true);
    setModalError(null);
    try {
      await api.updateDueDate(selectedOrder._id, dueDateDraft);
      await onRefresh();
      setFeedback({
        type: 'success',
        text: `Updated due date for INV-${String(selectedOrder._id).padStart(4, '0')} to ${dueDateDraft}.`,
      });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to update due date.');
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      'staff-billing-invoices.csv',
      [
        'Invoice',
        'Order',
        'Customer',
        'Equipment',
        'Order Status',
        'Due Date',
        'Rental Subtotal EUR',
        'Damage Fees EUR',
        'Total Billed EUR',
        'Paid EUR',
        'Balance Due EUR',
        'Payment Status',
      ],
      filtered.map((po) => [
        `INV-${String(po._id).padStart(4, '0')}`,
        `PO-${String(po._id).padStart(4, '0')}`,
        po.customer.companyName,
        po.plant.name,
        formatStatusLabel(po.status),
        po.dueDate,
        po.baseRentalTotal,
        po.damageFeeTotal,
        po.total,
        po.amountPaid,
        po.balanceDue,
        formatPaymentStatusLabel(po.paymentStatus, po.isOverdue),
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Billing &amp; invoices
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track rental invoices, record full or partial payments, adjust due dates, and print customer statements.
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

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total billed</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatCurrency(summary.totalBilled)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {billableOrders.length} active {billableOrders.length === 1 ? 'invoice' : 'invoices'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Collected</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {formatCurrency(summary.totalCollected)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {counts.PAID} paid in full · {counts.PARTIAL} partial
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Balance due</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatCurrency(summary.totalBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {counts.UNPAID} unpaid · {counts.PARTIAL} partial
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Overdue</div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summary.overdueCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {formatCurrency(summary.overdueBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.overdueCount}{' '}
            {summary.overdueCount === 1 ? 'invoice past due' : 'invoices past due'}
          </div>
        </div>
      </div>

      {/* Search & Filter Row */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice, customer, ref..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'UNPAID', label: 'Unpaid' },
              { key: 'PARTIAL', label: 'Partial' },
              { key: 'PAID', label: 'Paid' },
              { key: 'OVERDUE', label: 'Overdue' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}{' '}
              <span className="font-mono tabular-nums opacity-70">{counts[tab.key]}</span>
            </button>
          ))}
        </div>
      </div>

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

      {/* Invoices Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Due date</th>
                <th className="px-4 py-3 text-right">Billed</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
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
                    No invoices match your search or payment status filter.
                  </td>
                </tr>
              ) : (
                filtered.map((po) => {
                  const invCode = `INV-${String(po._id).padStart(4, '0')}`;
                  const poCode = `PO-${String(po._id).padStart(4, '0')}`;
                  return (
                    <tr key={po._id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="font-mono text-xs font-medium tabular-nums text-slate-900">
                          {invCode}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {poCode} · {formatStatusLabel(po.status)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{po.customer.companyName}</div>
                        <div className="text-xs text-slate-500">{po.plant.name}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums">
                        <div className={po.isOverdue ? 'font-medium text-red-700' : 'text-slate-700'}>
                          {po.dueDate}
                        </div>
                        {po.isOverdue && (
                          <div className="font-sans text-[11px] text-red-600">Past due</div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900">
                        <div>{formatCurrency(po.total)}</div>
                        {po.damageFeeTotal > 0 && (
                          <div className="text-[11px] text-amber-700">
                            incl. {formatCurrency(po.damageFeeTotal)} fees
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-700">
                        {formatCurrency(po.amountPaid)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900">
                        {formatCurrency(po.balanceDue)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-xs font-medium ${getPaymentStatusTextClass(
                          po.paymentStatus,
                          po.isOverdue
                        )}`}
                      >
                        {formatPaymentStatusLabel(po.paymentStatus, po.isOverdue)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPaymentModal(po)}
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              po.balanceDue > 0
                                ? 'bg-slate-900 text-white hover:bg-slate-800'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <CreditCard className="h-3 w-3" />
                            {po.balanceDue > 0 ? 'Record payment' : 'Payments'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(po)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="h-3 w-3" />
                            Invoice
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

      {/* Record Payment & Payment History Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h3 id="payment-modal-title" className="text-lg font-semibold text-slate-900">
                  INV-{String(selectedOrder._id).padStart(4, '0')} · Payments
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedOrder.customer.companyName} · {selectedOrder.plant.name} ·{' '}
                  <span
                    className={`font-medium ${getPaymentStatusTextClass(
                      selectedOrder.paymentStatus,
                      selectedOrder.isOverdue
                    )}`}
                  >
                    {formatPaymentStatusLabel(
                      selectedOrder.paymentStatus,
                      selectedOrder.isOverdue
                    )}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={closePaymentModal}
                aria-label="Close payment modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Summary Band */}
              <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Total billed</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatCurrency(selectedOrder.total)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Collected</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-emerald-700">
                    {formatCurrency(selectedOrder.amountPaid)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Balance due</div>
                  <div
                    className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                      selectedOrder.balanceDue > 0 ? 'text-slate-900' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(selectedOrder.balanceDue)}
                  </div>
                </div>
              </div>

              {/* Editable Due Date */}
              <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="min-w-[160px] flex-1">
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Invoice due date
                  </label>
                  <input
                    type="date"
                    value={dueDateDraft}
                    onChange={(e) => setDueDateDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !dueDateDraft || dueDateDraft === selectedOrder.dueDate}
                  onClick={() => void handleUpdateDueDate()}
                  className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                >
                  Update due date
                </button>
              </div>

              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                  {modalError}
                </div>
              )}

              {/* Record Payment Form */}
              <form
                onSubmit={(e) => void handleRecordPayment(e)}
                className="space-y-4 rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">Record payment</h4>
                  {selectedOrder.balanceDue > 0 && (
                    <div className="flex items-center gap-1.5">
                      {[
                        { label: 'Full balance', val: selectedOrder.balanceDue },
                        { label: '50%', val: Math.max(1, Math.round(selectedOrder.balanceDue * 0.5)) },
                        { label: '25%', val: Math.max(1, Math.round(selectedOrder.balanceDue * 0.25)) },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setAmount(String(preset.val))}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Amount (EUR)
                    </label>
                    <input
                      required
                      type="number"
                      min={1}
                      step="1"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Payment date
                    </label>
                    <input
                      required
                      type="date"
                      value={paidAt}
                      onChange={(e) => setPaidAt(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Method</label>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                    >
                      {Object.values(PaymentMethod).map((m) => (
                        <option key={m} value={m}>
                          {formatPaymentMethodLabel(m)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Reference (optional)
                    </label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="SEPA-2027-041"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Note (optional)
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Deposit, final settlement..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {busy ? 'Saving...' : 'Save payment'}
                  </button>
                </div>
              </form>

              {/* Recorded Payments History */}
              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-600">
                  Recorded payments ({selectedOrder.payments.length})
                </h4>
                {selectedOrder.payments.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                    No payments recorded yet for this invoice.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {selectedOrder.payments.map((payment) => (
                      <div
                        key={payment.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-900">
                            <span className="font-mono font-semibold tabular-nums">
                              {formatCurrency(payment.amount)}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span>{formatPaymentMethodLabel(payment.method)}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {payment.paidAt}
                            </span>
                          </div>
                          {(payment.reference || payment.note) && (
                            <div className="mt-0.5 truncate text-[11px] text-slate-500">
                              {[payment.reference, payment.note].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Remove ${formatCurrency(payment.amount)} payment`}
                          onClick={() => void handleDeletePayment(payment.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setInvoiceOrder(selectedOrder)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5" />
                View invoice
              </button>
              <button
                type="button"
                onClick={closePaymentModal}
                className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </div>
  );
}
