import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  POStatus,
  type CustomerDetails,
  type PurchaseOrderDTO,
} from '../../types';
import {
  downloadCsv,
  formatCurrency,
  formatPaymentStatusLabel,
  formatStatusLabel,
  getPaymentStatusTextClass,
  getStatusTextClass,
} from '../utils';
import { InvoiceModal } from './InvoiceModal';

interface StaffCustomersViewProps {
  orders: PurchaseOrderDTO[];
  loading: boolean;
  onStartOrderForCustomer: (customer: CustomerDetails) => void;
}

interface CustomerSummary {
  key: string;
  companyName: string;
  contactName: string;
  email?: string;
  phone?: string;
  siteAddress: string;
  reference?: string;
  orders: PurchaseOrderDTO[];
  totalOrders: number;
  activeOrders: number;
  lifetimeSpend: number;
  totalPaid: number;
  balanceDue: number;
  overdueBalance: number;
  hasOverdue: boolean;
  lastOrderDate: string;
  latestCustomerDetails: CustomerDetails;
}

type BalanceFilter = 'ALL' | 'BALANCE_DUE' | 'OVERDUE' | 'SETTLED' | 'REPEAT';
type SortField = 'lifetimeSpend' | 'balanceDue' | 'totalOrders' | 'lastOrderDate' | 'companyName';

export function StaffCustomersView({
  orders,
  loading,
  onStartOrderForCustomer,
}: StaffCustomersViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BalanceFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('lifetimeSpend');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<PurchaseOrderDTO | null>(null);

  const customers = useMemo<CustomerSummary[]>(() => {
    const grouped = new Map<string, CustomerSummary>();

    const sortedOrders = [...orders].sort(
      (a, b) => b.issueData.localeCompare(a.issueData) || b._id - a._id
    );

    for (const po of sortedOrders) {
      const normalizedCompany = po.customer.companyName.trim().toLowerCase() || 'unknown';
      const existing = grouped.get(normalizedCompany);
      const isBillable = po.status !== POStatus.REJECTED;
      const isActive =
        po.status === POStatus.PENDING ||
        po.status === POStatus.PREALLOCATED ||
        po.status === POStatus.OPEN;

      if (!existing) {
        grouped.set(normalizedCompany, {
          key: normalizedCompany,
          companyName: po.customer.companyName,
          contactName: po.customer.contactName,
          email: po.customer.email,
          phone: po.customer.phone,
          siteAddress: po.customer.siteAddress,
          reference: po.customer.reference,
          orders: [po],
          totalOrders: 1,
          activeOrders: isActive ? 1 : 0,
          lifetimeSpend: isBillable ? po.total : 0,
          totalPaid: isBillable ? po.amountPaid : 0,
          balanceDue: isBillable ? po.balanceDue : 0,
          overdueBalance: isBillable && po.isOverdue ? po.balanceDue : 0,
          hasOverdue: isBillable && po.isOverdue,
          lastOrderDate: po.issueData,
          latestCustomerDetails: { ...po.customer },
        });
      } else {
        existing.orders.push(po);
        existing.totalOrders += 1;
        if (isActive) existing.activeOrders += 1;
        if (isBillable) {
          existing.lifetimeSpend += po.total;
          existing.totalPaid += po.amountPaid;
          existing.balanceDue += po.balanceDue;
          if (po.isOverdue) {
            existing.overdueBalance += po.balanceDue;
            existing.hasOverdue = true;
          }
        }
        if (!existing.email && po.customer.email) {
          existing.email = po.customer.email;
          existing.latestCustomerDetails.email = po.customer.email;
        }
        if (!existing.phone && po.customer.phone) {
          existing.phone = po.customer.phone;
          existing.latestCustomerDetails.phone = po.customer.phone;
        }
        if (!existing.reference && po.customer.reference) {
          existing.reference = po.customer.reference;
        }
        if (po.issueData > existing.lastOrderDate) {
          existing.lastOrderDate = po.issueData;
        }
      }
    }

    return Array.from(grouped.values());
  }, [orders]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.key === selectedKey) ?? null,
    [customers, selectedKey]
  );

  const summary = useMemo(() => {
    const totalLifetimeSpend = customers.reduce((sum, c) => sum + c.lifetimeSpend, 0);
    const totalBalanceDue = customers.reduce((sum, c) => sum + c.balanceDue, 0);
    const overdueCount = customers.filter((c) => c.hasOverdue).length;
    const overdueBalance = customers.reduce((sum, c) => sum + c.overdueBalance, 0);
    const repeatCount = customers.filter((c) => c.totalOrders >= 2).length;
    return {
      totalCustomers: customers.length,
      repeatCount,
      totalLifetimeSpend,
      totalBalanceDue,
      overdueCount,
      overdueBalance,
    };
  }, [customers]);

  const counts = useMemo(
    () => ({
      ALL: customers.length,
      BALANCE_DUE: customers.filter((c) => c.balanceDue > 0).length,
      OVERDUE: customers.filter((c) => c.hasOverdue).length,
      SETTLED: customers.filter((c) => c.balanceDue === 0).length,
      REPEAT: customers.filter((c) => c.totalOrders >= 2).length,
    }),
    [customers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = customers.filter((c) => {
      if (filter === 'BALANCE_DUE' && c.balanceDue <= 0) return false;
      if (filter === 'OVERDUE' && !c.hasOverdue) return false;
      if (filter === 'SETTLED' && c.balanceDue > 0) return false;
      if (filter === 'REPEAT' && c.totalOrders < 2) return false;
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        c.siteAddress.toLowerCase().includes(q)
      );
    });

    const factor = sortDir === 'asc' ? 1 : -1;
    return [...matched].sort((a, b) => {
      if (sortField === 'companyName') {
        return a.companyName.localeCompare(b.companyName) * factor;
      }
      if (sortField === 'lastOrderDate') {
        return a.lastOrderDate.localeCompare(b.lastOrderDate) * factor;
      }
      return (a[sortField] - b[sortField]) * factor;
    });
  }, [customers, search, filter, sortField, sortDir]);

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'companyName' ? 'asc' : 'desc');
    }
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

  function handleExportCsv() {
    downloadCsv(
      'staff-customers.csv',
      [
        'Company',
        'Contact',
        'Email',
        'Phone',
        'Site Address',
        'Total Orders',
        'Active Orders',
        'Last Order Date',
        'Lifetime Spend EUR',
        'Total Paid EUR',
        'Balance Due EUR',
        'Overdue Balance EUR',
        'Account Status',
      ],
      filtered.map((c) => [
        c.companyName,
        c.contactName,
        c.email ?? '',
        c.phone ?? '',
        c.siteAddress,
        c.totalOrders,
        c.activeOrders,
        c.lastOrderDate,
        c.lifetimeSpend,
        c.totalPaid,
        c.balanceDue,
        c.overdueBalance,
        c.hasOverdue ? 'Overdue' : c.balanceDue > 0 ? 'Balance due' : 'Settled',
      ])
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Customers
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Directory of rental accounts with lifetime spend, open balances, order history, and repeat-booking shortcuts.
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

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total customers</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {summary.totalCustomers}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.repeatCount} repeat {summary.repeatCount === 1 ? 'client' : 'clients'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Lifetime spend</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {formatCurrency(summary.totalLifetimeSpend)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Across non-rejected orders</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Open balance due</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatCurrency(summary.totalBalanceDue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {counts.BALANCE_DUE}{' '}
            {counts.BALANCE_DUE === 1 ? 'account with balance' : 'accounts with balance'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Overdue accounts</div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summary.overdueCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {summary.overdueCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.overdueBalance > 0
              ? `${formatCurrency(summary.overdueBalance)} past due`
              : 'All accounts current'}
          </div>
        </div>
      </div>

      {/* Search & Balance Filters */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, email..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'BALANCE_DUE', label: 'Balance due' },
              { key: 'OVERDUE', label: 'Overdue' },
              { key: 'SETTLED', label: 'Settled' },
              { key: 'REPEAT', label: 'Repeat' },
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

      {/* Customer Directory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                {renderSortHeader('Customer', 'companyName')}
                <th className="px-4 py-3">Contact &amp; site</th>
                {renderSortHeader('Orders', 'totalOrders', true)}
                {renderSortHeader('Last order', 'lastOrderDate')}
                {renderSortHeader('Lifetime spend', 'lifetimeSpend', true)}
                {renderSortHeader('Balance due', 'balanceDue', true)}
                <th className="px-4 py-3">Account</th>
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
                    No customers match your search or balance filter.
                  </td>
                </tr>
              ) : (
                filtered.map((customer) => (
                  <tr
                    key={customer.key}
                    onClick={() => setSelectedKey(customer.key)}
                    className="cursor-pointer hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{customer.companyName}</div>
                      <div className="text-xs text-slate-500">{customer.contactName}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs text-slate-700">{customer.siteAddress}</div>
                      {(customer.email || customer.phone) && (
                        <div className="text-[11px] text-slate-500">
                          {[customer.email, customer.phone].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900">
                      <div>{customer.totalOrders}</div>
                      {customer.activeOrders > 0 && (
                        <div className="font-sans text-[11px] text-emerald-700">
                          {customer.activeOrders} active
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                      {customer.lastOrderDate}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-medium tabular-nums text-slate-900">
                      {formatCurrency(customer.lifetimeSpend)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums ${
                        customer.hasOverdue
                          ? 'text-red-700'
                          : customer.balanceDue > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {formatCurrency(customer.balanceDue)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-medium">
                      {customer.hasOverdue ? (
                        <span className="text-red-700">Overdue</span>
                      ) : customer.balanceDue > 0 ? (
                        <span className="text-amber-700">Balance due</span>
                      ) : (
                        <span className="text-emerald-700">Settled</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedKey(customer.key);
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Profile
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Profile Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-profile-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h3 id="customer-profile-title" className="text-lg font-semibold text-slate-900">
                  {selectedCustomer.companyName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Primary contact: {selectedCustomer.contactName}
                  {selectedCustomer.reference ? ` · Ref: ${selectedCustomer.reference}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedKey(null)}
                aria-label="Close customer profile"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Contact Metadata */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {selectedCustomer.siteAddress}
                </span>
                {selectedCustomer.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {selectedCustomer.email}
                  </span>
                )}
                {selectedCustomer.phone && (
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {selectedCustomer.phone}
                  </span>
                )}
              </div>

              {/* Client Metrics */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Lifetime spend</div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                    {formatCurrency(selectedCustomer.lifetimeSpend)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Paid to date</div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-700">
                    {formatCurrency(selectedCustomer.totalPaid)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Balance due</div>
                  <div
                    className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                      selectedCustomer.hasOverdue
                        ? 'text-red-700'
                        : selectedCustomer.balanceDue > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(selectedCustomer.balanceDue)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">Orders</div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                    {selectedCustomer.totalOrders}{' '}
                    <span className="font-sans text-xs font-normal text-slate-500">
                      ({selectedCustomer.activeOrders} active)
                    </span>
                  </div>
                </div>
              </div>

              {/* Client Order History */}
              <div>
                <h4 className="mb-2 text-xs font-semibold text-slate-600">
                  Order history ({selectedCustomer.orders.length})
                </h4>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                          <th className="px-3.5 py-2.5">Order</th>
                          <th className="px-3.5 py-2.5">Equipment</th>
                          <th className="px-3.5 py-2.5">Period</th>
                          <th className="px-3.5 py-2.5 text-right">Total</th>
                          <th className="px-3.5 py-2.5">Status</th>
                          <th className="px-3.5 py-2.5">Payment</th>
                          <th className="px-3.5 py-2.5 text-right">Invoice</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedCustomer.orders.map((po) => (
                          <tr key={po._id} className="hover:bg-slate-50/70">
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-mono font-medium text-slate-900">
                              PO-{String(po._id).padStart(4, '0')}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <div className="font-medium text-slate-900">{po.plant.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {po.allocatedItems.map((i) => i.serialNumber).join(', ') || 'Unassigned'}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 font-mono tabular-nums text-slate-600">
                              {po.rentalPeriod.startDate} to {po.rentalPeriod.endDate}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900">
                              {formatCurrency(po.total)}
                            </td>
                            <td className={`whitespace-nowrap px-3.5 py-2.5 font-medium ${getStatusTextClass(po.status)}`}>
                              {formatStatusLabel(po.status)}
                            </td>
                            <td
                              className={`whitespace-nowrap px-3.5 py-2.5 font-medium ${
                                po.status === POStatus.REJECTED
                                  ? 'text-slate-400'
                                  : getPaymentStatusTextClass(po.paymentStatus, po.isOverdue)
                              }`}
                            >
                              {po.status === POStatus.REJECTED
                                ? '—'
                                : formatPaymentStatusLabel(po.paymentStatus, po.isOverdue)}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => setInvoiceOrder(po)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <FileText className="h-3 w-3" />
                                View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  const details = selectedCustomer.latestCustomerDetails;
                  setSelectedKey(null);
                  onStartOrderForCustomer(details);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                New rental for client
              </button>
              <button
                type="button"
                onClick={() => setSelectedKey(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </div>
  );
}
