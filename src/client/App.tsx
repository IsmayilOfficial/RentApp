import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarRange,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Package,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { api } from './api';
import type {
  CustomerDetails,
  CustomerNotification,
  FleetAnalyticsDTO,
  MaintenancePlanDTO,
  OverviewDTO,
  PlantInventoryEntryDTO,
  PlantInventoryItemDTO,
  PurchaseOrderDTO,
  ScheduleUnitRowDTO,
  StoreSnapshot,
  YearlyMaintenanceCostDTO,
} from '../types';
import { CustomerRentView } from './components/CustomerRentView';
import { CustomerOrdersView } from './components/CustomerOrdersView';
import { CustomerNotificationsView } from './components/CustomerNotificationsView';
import { StaffOverviewView } from './components/StaffOverviewView';
import { StaffOrdersView } from './components/StaffOrdersView';
import { StaffDispatchView } from './components/StaffDispatchView';
import { StaffBillingView } from './components/StaffBillingView';
import { StaffCustomersView } from './components/StaffCustomersView';
import { StaffAnalyticsView } from './components/StaffAnalyticsView';
import { StaffScheduleView } from './components/StaffScheduleView';
import { StaffCatalogView } from './components/StaffCatalogView';
import { StaffMaintenanceView } from './components/StaffMaintenanceView';

type RoleMode = 'customer' | 'staff';
type CustomerTab = 'rent' | 'my-orders' | 'alerts';
type StaffTab =
  | 'overview'
  | 'orders'
  | 'dispatch'
  | 'billing'
  | 'customers'
  | 'analytics'
  | 'schedule'
  | 'catalog'
  | 'maintenance';

const STORAGE_KEY = 'rentit_store_snapshot_v1';

export default function App() {
  const [role, setRole] = useState<RoleMode>('customer');
  const [customerTab, setCustomerTab] = useState<CustomerTab>('rent');
  const [staffTab, setStaffTab] = useState<StaffTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [orders, setOrders] = useState<PurchaseOrderDTO[]>([]);
  const [entries, setEntries] = useState<PlantInventoryEntryDTO[]>([]);
  const [items, setItems] = useState<PlantInventoryItemDTO[]>([]);
  const [plans, setPlans] = useState<MaintenancePlanDTO[]>([]);
  const [costs, setCosts] = useState<YearlyMaintenanceCostDTO[]>([]);
  const [scheduleRows, setScheduleRows] = useState<ScheduleUnitRowDTO[]>([]);
  const [overview, setOverview] = useState<OverviewDTO | null>(null);
  const [analytics, setAnalytics] = useState<FleetAnalyticsDTO | null>(null);
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [dismissedAlertId, setDismissedAlertId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [prefillCustomer, setPrefillCustomer] = useState<CustomerDetails | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const saveSnapshotToStorage = useCallback((snapshot: StoreSnapshot) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (err) {
      console.warn('Unable to persist Rentit snapshot to localStorage:', err);
    }
  }, []);

  const refreshAll = useCallback(async (persistSnapshot = true) => {
    try {
      const [
        ordersData,
        entriesData,
        itemsData,
        plansData,
        costsData,
        scheduleData,
        overviewData,
        analyticsData,
        notificationsData,
      ] = await Promise.all([
        api.listOrders(),
        api.listCatalogEntries(),
        api.listInventoryItems(),
        api.listMaintenancePlans(),
        api.getYearlyMaintenanceCosts(),
        api.getSchedule(),
        api.getOverview(),
        api.getAnalytics(),
        api.listNotifications(),
      ]);
      setOrders(ordersData);
      setEntries(entriesData);
      setItems(itemsData);
      setPlans(plansData);
      setCosts(costsData);
      setScheduleRows(scheduleData);
      setOverview(overviewData);
      setAnalytics(analyticsData);
      setNotifications(notificationsData);

      if (persistSnapshot) {
        try {
          const snapshot = await api.getSnapshot();
          saveSnapshotToStorage(snapshot);
        } catch (err) {
          console.warn('Unable to read snapshot for local persistence:', err);
        }
      }
    } catch (err) {
      console.error('Failed to refresh dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [saveSnapshotToStorage]);

  useEffect(() => {
    let active = true;
    async function hydrateAndLoad() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as StoreSnapshot;
          if (parsed && Array.isArray(parsed.purchaseOrders) && Array.isArray(parsed.items)) {
            await api.restoreSnapshot(parsed);
          }
        }
      } catch (err) {
        console.warn('Skipping invalid local snapshot and using seed data:', err);
        window.localStorage.removeItem(STORAGE_KEY);
      }
      if (active) {
        await refreshAll(true);
      }
    }
    void hydrateAndLoad();
    return () => {
      active = false;
    };
  }, [refreshAll]);

  async function handleResetSampleData() {
    setResetting(true);
    try {
      const freshSnapshot = await api.resetSampleData();
      saveSnapshotToStorage(freshSnapshot);
      setDismissedAlertId(null);
      setConfirmingReset(false);
      await refreshAll(false);
      setBanner('Sample fleet, orders, maintenance plans, and alerts restored.');
    } catch (err) {
      console.error('Failed to reset sample data:', err);
    } finally {
      setResetting(false);
    }
  }

  function handleSwitchRole(nextRole: RoleMode) {
    setRole(nextRole);
    setBanner(null);
    setMobileMenuOpen(false);
  }

  function handleOrderCreated(po: PurchaseOrderDTO) {
    setBanner(
      `Purchase order PO-${String(po._id).padStart(4, '0')} submitted for ${po.plant.name} (${po.customer.companyName}).`
    );
    setCustomerTab('my-orders');
    void refreshAll();
  }

  async function handleDismissLatestAlert(id: number, markRead: boolean) {
    setDismissedAlertId(id);
    if (markRead) {
      try {
        await api.markNotificationRead(id);
        await refreshAll();
      } catch (err) {
        console.error('Failed to mark alert read:', err);
      }
    }
  }

  const unreadNotifications = notifications.filter((item) => !item.read);
  const latestUnreadAlert = unreadNotifications[0] ?? null;
  const pendingBadgeCount = orders.filter(
    (po) =>
      po.status === 'PENDING' ||
      po.status === 'PREALLOCATED' ||
      po.extensionRequest?.status === 'PENDING'
  ).length;
  const openInvoiceCount = orders.filter(
    (po) => po.status !== 'REJECTED' && po.balanceDue > 0
  ).length;
  const activeDispatchCount = orders.filter(
    (po) => po.status !== 'REJECTED' && po.dispatch.status !== 'RETURNED'
  ).length;

  const breadcrumbLabel =
    role === 'customer'
      ? customerTab === 'rent'
        ? 'Customer / Rent equipment'
        : customerTab === 'my-orders'
          ? 'Customer / My orders'
          : 'Customer / Alerts'
      : staffTab === 'overview'
        ? 'Staff / Overview'
        : staffTab === 'orders'
          ? 'Staff / Purchase orders'
          : staffTab === 'dispatch'
            ? 'Staff / Delivery dispatch'
            : staffTab === 'billing'
              ? 'Staff / Billing & invoices'
              : staffTab === 'customers'
                ? 'Staff / Customers'
                : staffTab === 'analytics'
                  ? 'Staff / Fleet analytics'
                  : staffTab === 'schedule'
                    ? 'Staff / Fleet schedule'
                    : staffTab === 'catalog'
                      ? 'Staff / Catalog & fleet'
                      : 'Staff / Maintenance';

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Rentit
        </span>
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Customer / Staff Workspace Switcher */}
      <div className="px-4 pt-4">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleSwitchRole('customer')}
            className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              role === 'customer'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => handleSwitchRole('staff')}
            className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              role === 'staff'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Staff
          </button>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="mt-5 flex-1 space-y-1 px-3" aria-label="Main navigation">
        {role === 'customer' ? (
          <>
            <button
              type="button"
              onClick={() => {
                setCustomerTab('rent');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                customerTab === 'rent'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Search className="h-4 w-4 shrink-0" />
              <span>Rent equipment</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomerTab('my-orders');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                customerTab === 'my-orders'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShoppingBag className="h-4 w-4 shrink-0" />
                <span>My orders</span>
              </span>
              <span className="font-mono text-xs tabular-nums opacity-75">{orders.length}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomerTab('alerts');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                customerTab === 'alerts'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 shrink-0" />
                <span>Alerts</span>
              </span>
              {unreadNotifications.length > 0 && (
                <span className="font-mono text-xs tabular-nums opacity-85">
                  {unreadNotifications.length}
                </span>
              )}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setStaffTab('overview');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'overview'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('orders');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'orders'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList className="h-4 w-4 shrink-0" />
                <span>Purchase orders</span>
              </span>
              {pendingBadgeCount > 0 && (
                <span className="font-mono text-xs tabular-nums opacity-80">
                  {pendingBadgeCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('dispatch');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'dispatch'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 shrink-0" />
                <span>Dispatch</span>
              </span>
              {activeDispatchCount > 0 && (
                <span className="font-mono text-xs tabular-nums opacity-80">
                  {activeDispatchCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('billing');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'billing'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Receipt className="h-4 w-4 shrink-0" />
                <span>Billing &amp; invoices</span>
              </span>
              {openInvoiceCount > 0 && (
                <span className="font-mono text-xs tabular-nums opacity-80">
                  {openInvoiceCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('customers');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'customers'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span>Customers</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('analytics');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'analytics'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-4 w-4 shrink-0" />
              <span>Analytics</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('schedule');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'schedule'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="h-4 w-4 shrink-0" />
              <span>Fleet schedule</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('catalog');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'catalog'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Package className="h-4 w-4 shrink-0" />
              <span>Catalog &amp; fleet</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('maintenance');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                staffTab === 'maintenance'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Wrench className="h-4 w-4 shrink-0" />
              <span>Maintenance</span>
            </button>
          </>
        )}
      </nav>

      <div className="space-y-3 border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
        <div>
          <div className="font-medium text-slate-700">
            {role === 'customer' ? 'Customer workspace' : 'Staff operations'}
          </div>
          <div className="mt-0.5 font-mono tabular-nums">
            {entries.length} models · {items.length} units
          </div>
        </div>

        {!confirmingReset ? (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset sample data</span>
          </button>
        ) : (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5">
            <p className="text-[11px] leading-snug text-amber-900">
              Restore default fleet, orders, and maintenance records?
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleResetSampleData()}
                className="flex-1 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {resetting ? 'Resetting...' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmingReset(false)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-r border-slate-200 bg-white">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-medium text-slate-600">{breadcrumbLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setRole('customer');
              setCustomerTab('rent');
            }}
            className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800"
          >
            New rental request
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {banner && (
            <div className="no-print mb-6 flex items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <span>{banner}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss message"
                className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {role === 'customer' &&
            customerTab !== 'alerts' &&
            latestUnreadAlert &&
            dismissedAlertId !== latestUnreadAlert.id && (
              <div className="no-print mb-6 flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-start gap-2.5">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">
                      {latestUnreadAlert.title}
                      {unreadNotifications.length > 1 && (
                        <span className="ml-2 font-mono text-xs font-normal tabular-nums text-amber-800">
                          +{unreadNotifications.length - 1} more unread
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{latestUnreadAlert.message}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-end sm:self-center sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => setCustomerTab('alerts')}
                    className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    View alerts
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDismissLatestAlert(latestUnreadAlert.id, true)}
                    className="whitespace-nowrap shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-amber-50"
                  >
                    Mark read
                  </button>
                </div>
              </div>
            )}

          {role === 'customer' && customerTab === 'rent' && (
            <CustomerRentView
              onOrderCreated={(po) => {
                setPrefillCustomer(null);
                handleOrderCreated(po);
              }}
              initialCustomer={prefillCustomer}
            />
          )}

          {role === 'customer' && customerTab === 'my-orders' && (
            <CustomerOrdersView
              orders={orders}
              loading={loading}
              onRefresh={refreshAll}
              onGoToRent={() => setCustomerTab('rent')}
            />
          )}

          {role === 'customer' && customerTab === 'alerts' && (
            <CustomerNotificationsView
              notifications={notifications}
              orders={orders}
              loading={loading}
              onRefresh={refreshAll}
              onGoToOrders={() => setCustomerTab('my-orders')}
            />
          )}

          {role === 'staff' && staffTab === 'overview' && (
            <StaffOverviewView
              overview={overview}
              loading={loading}
              onNavigate={(tab) => setStaffTab(tab)}
            />
          )}

          {role === 'staff' && staffTab === 'orders' && (
            <StaffOrdersView orders={orders} loading={loading} onRefresh={refreshAll} />
          )}

          {role === 'staff' && staffTab === 'dispatch' && (
            <StaffDispatchView orders={orders} loading={loading} onRefresh={refreshAll} />
          )}

          {role === 'staff' && staffTab === 'billing' && (
            <StaffBillingView orders={orders} loading={loading} onRefresh={refreshAll} />
          )}

          {role === 'staff' && staffTab === 'customers' && (
            <StaffCustomersView
              orders={orders}
              loading={loading}
              onStartOrderForCustomer={(customer) => {
                setPrefillCustomer(customer);
                setRole('customer');
                setCustomerTab('rent');
                setBanner(`Booking pre-filled for returning client ${customer.companyName}.`);
              }}
            />
          )}

          {role === 'staff' && staffTab === 'analytics' && (
            <StaffAnalyticsView analytics={analytics} loading={loading} />
          )}

          {role === 'staff' && staffTab === 'schedule' && (
            <StaffScheduleView
              rows={scheduleRows}
              loading={loading}
              onOpenOrders={() => setStaffTab('orders')}
            />
          )}

          {role === 'staff' && staffTab === 'catalog' && (
            <StaffCatalogView
              entries={entries}
              items={items}
              loading={loading}
              onRefresh={refreshAll}
            />
          )}

          {role === 'staff' && staffTab === 'maintenance' && (
            <StaffMaintenanceView
              plans={plans}
              costs={costs}
              items={items}
              loading={loading}
              onRefresh={refreshAll}
            />
          )}
        </main>
      </div>
    </div>
  );
}
