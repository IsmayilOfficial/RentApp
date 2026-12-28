import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  FileText,
  Mail,
  Search,
} from 'lucide-react';
import { api } from '../api';
import type {
  CustomerNotification,
  NotificationEventType,
  PurchaseOrderDTO,
} from '../../types';
import { formatCurrency } from '../utils';
import { InvoiceModal } from './InvoiceModal';

interface CustomerNotificationsViewProps {
  notifications: CustomerNotification[];
  orders: PurchaseOrderDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onGoToOrders: () => void;
}

type FilterMode = 'ALL' | 'UNREAD' | NotificationEventType;

function formatEventLabel(eventType: NotificationEventType): string {
  switch (eventType) {
    case 'ACCEPTED':
      return 'Accepted';
    case 'PREALLOCATED':
      return 'Preallocated';
    case 'CLOSED':
      return 'Closed';
  }
}

function getEventTextClass(eventType: NotificationEventType): string {
  switch (eventType) {
    case 'ACCEPTED':
      return 'text-emerald-700';
    case 'PREALLOCATED':
      return 'text-amber-700';
    case 'CLOSED':
      return 'text-slate-600';
  }
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(date) + ' UTC';
}

export function CustomerNotificationsView({
  notifications,
  orders,
  loading,
  onRefresh,
  onGoToOrders,
}: CustomerNotificationsViewProps) {
  const [filter, setFilter] = useState<FilterMode>('ALL');
  const [search, setSearch] = useState('');
  const [expandedEmailIds, setExpandedEmailIds] = useState<Record<number, boolean>>({});
  const [busyId, setBusyId] = useState<number | 'all' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<PurchaseOrderDTO | null>(null);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  );

  const ordersById = useMemo(() => {
    const map = new Map<number, PurchaseOrderDTO>();
    for (const po of orders) {
      map.set(po._id, po);
    }
    return map;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((item) => {
      if (filter === 'UNREAD' && item.read) return false;
      if (
        filter !== 'ALL' &&
        filter !== 'UNREAD' &&
        item.eventType !== filter
      ) {
        return false;
      }
      if (!q) return true;
      const poCode = `po-${String(item.poId).padStart(4, '0')}`;
      return (
        poCode.includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.plantName.toLowerCase().includes(q) ||
        (item.recipientEmail ?? '').toLowerCase().includes(q) ||
        item.serialNumbers.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [notifications, filter, search]);

  async function handleMarkRead(id: number) {
    setBusyId(id);
    setError(null);
    try {
      await api.markNotificationRead(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notification as read.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    setBusyId('all');
    setError(null);
    try {
      await api.markAllNotificationsRead();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notifications as read.');
    } finally {
      setBusyId(null);
    }
  }

  function toggleEmailPreview(id: number) {
    setExpandedEmailIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Order alerts &amp; email notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Automated customer updates sent when a rental purchase order is accepted, preallocated, or closed.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleMarkAllRead()}
          disabled={unreadCount === 0 || busyId !== null}
          className="inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          Mark all read ({unreadCount})
        </button>
      </div>

      {/* Search & Filter Tabs */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order, customer, email, unit..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'UNREAD', label: `Unread (${unreadCount})` },
              { key: 'ACCEPTED', label: 'Accepted' },
              { key: 'PREALLOCATED', label: 'Preallocated' },
              { key: 'CLOSED', label: 'Closed' },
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
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
              <div className="mt-2.5 h-3.5 w-1/2 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            No customer notifications match this filter
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Alerts appear automatically when staff preallocates, accepts, or closes a purchase order.
          </p>
          <button
            type="button"
            onClick={onGoToOrders}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            View purchase orders
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const poCode = `PO-${String(item.poId).padStart(4, '0')}`;
            const matchingOrder = ordersById.get(item.poId) ?? null;
            const isEmailExpanded = Boolean(expandedEmailIds[item.id]);

            return (
              <article
                key={item.id}
                className={`rounded-xl border border-slate-200 bg-white p-5 transition-colors ${
                  !item.read ? 'border-l-2 border-l-amber-600' : ''
                }`}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono font-medium tabular-nums text-slate-900">
                        {poCode}
                      </span>
                      <span>·</span>
                      <span className={`font-medium ${getEventTextClass(item.eventType)}`}>
                        {formatEventLabel(item.eventType)}
                      </span>
                      <span>·</span>
                      <span>{item.companyName}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {formatTimestamp(item.createdAt)}
                      </span>
                      {!item.read && (
                        <>
                          <span>·</span>
                          <span className="font-medium text-amber-700">Unread</span>
                        </>
                      )}
                    </div>

                    <h2
                      className={`mt-1.5 text-sm ${
                        !item.read ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'
                      }`}
                    >
                      {item.title}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">{item.message}</p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        {item.recipientEmail ?? 'In-app only (no email provided)'}
                      </span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        Total {formatCurrency(item.total)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleEmailPreview(item.id)}
                      className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Mail className="h-3.5 w-3.5 text-slate-500" />
                      <span>Email copy</span>
                      {isEmailExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </button>

                    {matchingOrder && (
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(matchingOrder)}
                        className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-500" />
                        <span>Invoice</span>
                      </button>
                    )}

                    {!item.read && (
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void handleMarkRead(item.id)}
                        className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Mark read</span>
                      </button>
                    )}
                  </div>
                </div>

                {isEmailExpanded && (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                    <div className="grid gap-1 border-b border-slate-200 pb-2.5 text-slate-600">
                      <div>
                        <span className="font-medium text-slate-800">To:</span>{' '}
                        {item.recipientEmail
                          ? `${item.contactName} <${item.recipientEmail}>`
                          : `${item.contactName} (in-app notification — no email on order)`}
                      </div>
                      <div>
                        <span className="font-medium text-slate-800">Subject:</span>{' '}
                        {item.emailSubject}
                      </div>
                    </div>
                    <pre className="mt-3 whitespace-pre-wrap font-sans leading-relaxed text-slate-700">
                      {item.emailBody}
                    </pre>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </div>
  );
}
