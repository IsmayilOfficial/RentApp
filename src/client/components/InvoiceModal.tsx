import React from 'react';
import { Printer, X } from 'lucide-react';
import type { PurchaseOrderDTO } from '../../types';
import {
  formatConditionLabel,
  formatCurrency,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  formatStatusLabel,
  getPaymentStatusTextClass,
} from '../utils';

interface InvoiceModalProps {
  order: PurchaseOrderDTO;
  onClose: () => void;
}

export function InvoiceModal({ order, onClose }: InvoiceModalProps) {
  const invoiceNumber = `INV-${String(order._id).padStart(4, '0')}`;
  const poNumber = `PO-${String(order._id).padStart(4, '0')}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 print-only-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-8 print-only-sheet">
        <div className="no-print mb-6 flex items-center justify-between border-b border-slate-100 pb-4">
          <span className="text-xs font-medium text-slate-500">Order invoice preview</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print invoice
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Content */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
            <div>
              <h2 id="invoice-title" className="text-2xl font-bold tracking-tight text-slate-900">
                Rentit
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Heavy Plant &amp; Equipment Rental Operations
              </p>
              <p className="text-xs text-slate-500">Tehnika 14, 50104 Tartu</p>
            </div>
            <div className="text-right">
              <div className="font-mono text-lg font-semibold text-slate-900">{invoiceNumber}</div>
              <div className="mt-1 font-mono text-xs text-slate-500">
                Order: {poNumber} · Status: {formatStatusLabel(order.status)}
              </div>
              <div className="font-mono text-xs text-slate-500">
                Issued: {order.issueData} · Due:{' '}
                <span className={order.isOverdue ? 'font-semibold text-red-700' : ''}>
                  {order.dueDate}
                </span>
              </div>
              <div
                className={`mt-0.5 text-xs font-semibold ${getPaymentStatusTextClass(
                  order.paymentStatus,
                  order.isOverdue
                )}`}
              >
                Payment: {formatPaymentStatusLabel(order.paymentStatus, order.isOverdue)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-500">Bill to</h3>
              <p className="mt-1.5 text-sm font-semibold text-slate-900">
                {order.customer.companyName}
              </p>
              <p className="text-sm text-slate-700">{order.customer.contactName}</p>
              {order.customer.email && (
                <p className="text-xs text-slate-500">{order.customer.email}</p>
              )}
              {order.customer.phone && (
                <p className="font-mono text-xs text-slate-500">{order.customer.phone}</p>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500">Delivery site &amp; reference</h3>
              <p className="mt-1.5 text-sm text-slate-800">{order.customer.siteAddress}</p>
              <p className="mt-1 font-mono text-xs text-slate-500">
                Period: {order.rentalPeriod.startDate} to {order.rentalPeriod.endDate}
              </p>
              {order.customer.reference && (
                <p className="font-mono text-xs text-slate-500">
                  Client ref: {order.customer.reference}
                </p>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5">Unit / Ref</th>
                  <th className="px-4 py-2.5 text-right">Qty / Days</th>
                  <th className="px-4 py-2.5 text-right">Rate</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{order.plant.name}</div>
                    <div className="text-xs text-slate-500">{order.plant.description}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {order.allocatedItems.length > 0
                      ? order.allocatedItems.map((i) => i.serialNumber).join(', ')
                      : 'Pending assignment'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                    {order.rentalDays}d
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                    {formatCurrency(order.dailyRate)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatCurrency(order.baseRentalTotal)}
                  </td>
                </tr>
                {(order.returnInspection?.checklist ?? [])
                  .filter((item) => item.status === 'ISSUE')
                  .map((item) => (
                    <tr key={item.id} className="bg-amber-50/40">
                      <td className="px-4 py-2.5">
                        <div className="text-xs font-medium text-slate-900">{item.label}</div>
                        {item.note && (
                          <div className="text-[11px] text-slate-500">{item.note}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-amber-800">Return fee</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600">
                        1
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600">
                        {formatCurrency(item.fee)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {formatCurrency(item.fee)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-end gap-1 border-t border-slate-200 pt-4 text-sm">
            <div className="flex w-64 justify-between text-slate-600">
              <span>Rental subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.baseRentalTotal)}</span>
            </div>
            {order.damageFeeTotal > 0 && (
              <div className="flex w-64 justify-between text-amber-800">
                <span>Damage &amp; service fees</span>
                <span className="font-mono tabular-nums">{formatCurrency(order.damageFeeTotal)}</span>
              </div>
            )}
            <div className="flex w-64 justify-between border-t border-slate-100 pt-1 text-base font-semibold text-slate-900">
              <span>Total billed</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.total)}</span>
            </div>
            <div className="flex w-64 justify-between text-emerald-700">
              <span>Amount paid</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.amountPaid)}</span>
            </div>
            <div
              className={`flex w-64 justify-between font-semibold ${
                order.balanceDue > 0 ? (order.isOverdue ? 'text-red-700' : 'text-slate-900') : 'text-emerald-700'
              }`}
            >
              <span>Balance due</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.balanceDue)}</span>
            </div>
          </div>

          {order.payments.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs">
              <div className="font-semibold text-slate-900">Recorded payments</div>
              <div className="mt-2 divide-y divide-slate-100">
                {order.payments.map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between gap-3 py-1.5">
                    <div className="text-slate-600">
                      <span className="font-mono text-slate-800">{payment.paidAt}</span> ·{' '}
                      {formatPaymentMethodLabel(payment.method)}
                      {payment.reference ? ` · ${payment.reference}` : ''}
                    </div>
                    <span className="font-mono font-medium tabular-nums text-emerald-700">
                      {formatCurrency(payment.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {order.returnedAt && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">Return inspection record</span>
                {order.returnInspection && (
                  <span className="font-mono text-[11px] text-slate-500">
                    Fuel {order.returnInspection.fuelLevelPct}%
                    {order.returnInspection.engineHours !== undefined
                      ? ` · ${order.returnInspection.engineHours} hrs`
                      : ''}
                    {order.returnInspection.inspectorName
                      ? ` · ${order.returnInspection.inspectorName}`
                      : ''}
                  </span>
                )}
              </div>
              <div className="mt-1">
                Returned on <span className="font-mono">{order.returnedAt}</span> · Condition:{' '}
                <span className="font-medium">
                  {order.returnCondition ? formatConditionLabel(order.returnCondition) : 'Recorded'}
                </span>
              </div>
              {order.inspectionNotes && <p className="mt-1 text-slate-600">{order.inspectionNotes}</p>}

              {order.returnInspection && order.returnInspection.checklist.length > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 border-t border-slate-200 pt-2.5 sm:grid-cols-2">
                  {order.returnInspection.checklist.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-600">{item.label}</span>
                      <span
                        className={`shrink-0 font-mono text-[11px] font-medium ${
                          item.status === 'ISSUE' ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {item.status === 'ISSUE' ? formatCurrency(item.fee) : 'Pass'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
