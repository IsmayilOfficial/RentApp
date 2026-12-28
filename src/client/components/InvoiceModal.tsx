import React from 'react';
import { Printer, X } from 'lucide-react';
import type { PurchaseOrderDTO } from '../../types';
import { formatConditionLabel, formatCurrency, formatStatusLabel } from '../utils';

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
              <div className="font-mono text-xs text-slate-500">Issued: {order.issueData}</div>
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
                  <th className="px-4 py-2.5">Equipment</th>
                  <th className="px-4 py-2.5">Unit serial</th>
                  <th className="px-4 py-2.5 text-right">Days</th>
                  <th className="px-4 py-2.5 text-right">Daily rate</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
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
                    {order.rentalDays}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                    {formatCurrency(order.dailyRate)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatCurrency(order.total)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-end gap-1 border-t border-slate-200 pt-4 text-sm">
            <div className="flex w-56 justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.total)}</span>
            </div>
            <div className="flex w-56 justify-between text-base font-semibold text-slate-900">
              <span>Total due</span>
              <span className="font-mono tabular-nums">{formatCurrency(order.total)}</span>
            </div>
          </div>

          {order.returnedAt && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <div className="font-semibold text-slate-900">Return inspection record</div>
              <div className="mt-1">
                Returned on <span className="font-mono">{order.returnedAt}</span> · Condition:{' '}
                <span className="font-medium">
                  {order.returnCondition ? formatConditionLabel(order.returnCondition) : 'Recorded'}
                </span>
              </div>
              {order.inspectionNotes && <p className="mt-1 text-slate-600">{order.inspectionNotes}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
