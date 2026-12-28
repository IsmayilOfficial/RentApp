import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarRange,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import { api } from './api';
import type {
  CustomerNotification,
  MaintenancePlanDTO,
  OverviewDTO,
  PlantInventoryEntryDTO,
  PlantInventoryItemDTO,
  PurchaseOrderDTO,
  ScheduleUnitRowDTO,
  YearlyMaintenanceCostDTO,
} from '../types';
import { CustomerRentView } from './components/CustomerRentView';
import { CustomerOrdersView } from './components/CustomerOrdersView';
import { CustomerNotificationsView } from './components/CustomerNotificationsView';
import { StaffOverviewView } from './components/StaffOverviewView';
import { StaffOrdersView } from './components/StaffOrdersView';
import { StaffScheduleView } from './components/StaffScheduleView';
import { StaffCatalogView } from './components/StaffCatalogView';
import { StaffMaintenanceView } from './components/StaffMaintenanceView';

type RoleMode = 'customer' | 'staff';
type CustomerTab = 'rent' | 'my-orders' | 'alerts';
type StaffTab = 'overview' | 'orders' | 'schedule' | 'catalog' | 'maintenance';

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
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [dismissedAlertId, setDismissedAlertId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    try {
      const [
        ordersData,
        entriesData,
        itemsData,
        plansData,
        costsData,
        scheduleData,
        overviewData,
        notificationsData,
      ] = await Promise.all([
        api.listOrders(),
        api.listCatalogEntries(),
        api.listInventoryItems(),
        api.listMaintenancePlans(),
        api.getYearlyMaintenanceCosts(),
        api.getSchedule(),
        api.getOverview(),
        api.listNotifications(),
      ]);
      setOrders(ordersData);
      setEntries(entriesData);
      setItems(itemsData);
      setPlans(plansData);
      setCosts(costsData);
      setScheduleRows(scheduleData);
      setOverview(overviewData);
      setNotifications(notificationsData);
    } catch (err) {
      console.error('Failed to refresh dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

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
    (po) => po.status === 'PENDING' || po.status === 'PREALLOCATED'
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

      <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
        <div className="font-medium text-slate-700">
          {role === 'customer' ? 'Customer workspace' : 'Staff operations'}
        </div>
        <div className="mt-0.5 font-mono tabular-nums">
          {entries.length} models · {items.length} units
        </div>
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
            <CustomerRentView onOrderCreated={handleOrderCreated} />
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
