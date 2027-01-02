import type {
  ClosePurchaseOrderInput,
  CustomerDetails,
  CustomerNotification,
  EquipmentCondition,
  FleetAnalyticsDTO,
  MaintenancePlanDTO,
  MaintenanceTask,
  OverviewDTO,
  PlantInventoryEntryDTO,
  PlantInventoryItemDTO,
  PurchaseOrderDTO,
  RecordPaymentInput,
  RequestExtensionInput,
  ReviewExtensionInput,
  ScheduleUnitRowDTO,
  StoreSnapshot,
  TypeOfWork,
  UpdateDispatchInput,
  YearlyMaintenanceCostDTO,
} from '../types';

async function requestJson<T>(url: string, options?: RequestInit, allowStatuses: number[] = []): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (!res.ok && !allowStatuses.includes(res.status)) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  getOverview: () => requestJson<OverviewDTO>('/api/overview'),

  getAnalytics: () => requestJson<FleetAnalyticsDTO>('/api/analytics'),

  getSchedule: () => requestJson<ScheduleUnitRowDTO[]>('/api/schedule'),

  findAvailablePlants: (name: string, startDate: string, endDate: string) => {
    const params = new URLSearchParams({ name, startDate, endDate });
    return requestJson<PlantInventoryEntryDTO[]>(`/api/sales/plants?${params.toString()}`);
  },

  findApplicableItems: (entryId: number, startDate: string, endDate: string) => {
    const params = new URLSearchParams({ entryId: String(entryId), startDate, endDate });
    return requestJson<PlantInventoryItemDTO[]>(`/api/sales/findapplicableplants?${params.toString()}`);
  },

  listOrders: () => requestJson<PurchaseOrderDTO[]>('/api/po/orders'),

  createOrder: (
    plantId: number,
    startDate: string,
    endDate: string,
    customer?: Partial<CustomerDetails>
  ) =>
    requestJson<PurchaseOrderDTO>('/api/po/orders', {
      method: 'POST',
      body: JSON.stringify({
        plant: { _id: plantId },
        rentalPeriod: { startDate, endDate },
        customer,
      }),
    }),

  acceptOrder: (id: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/${id}/accept`, { method: 'POST' }),

  rejectPendingOrder: (id: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/${id}/reject`, { method: 'DELETE' }, [409]),

  preallocateOrder: (id: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/preallocate`, { method: 'POST' }),

  confirmPreallocation: (id: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/confirmpreallocate`, { method: 'POST' }),

  rejectPreallocation: (id: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/rejectpreallocate`, { method: 'DELETE' }, [409]),

  allocateItem: (poId: number, itemId: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${poId}/allocateItem/${itemId}`, { method: 'POST' }),

  extendOrder: (id: number, payload: { startDate?: string; endDate: string }) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/extend`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  requestExtension: (id: number, payload: RequestExtensionInput) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/extension-request`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelExtensionRequest: (id: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/extension-request`, {
      method: 'DELETE',
    }),

  approveExtensionRequest: (id: number, payload: ReviewExtensionInput = {}) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/extension-request/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  rejectExtensionRequest: (id: number, payload: ReviewExtensionInput = {}) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/extension-request/reject`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  closeOrder: (id: number, payload: ClosePurchaseOrderInput) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/close`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  recordPayment: (id: number, payload: RecordPaymentInput) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${id}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deletePayment: (poId: number, paymentId: number) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${poId}/payments/${paymentId}`, {
      method: 'DELETE',
    }),

  updateDueDate: (poId: number, dueDate: string) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${poId}/due-date`, {
      method: 'PATCH',
      body: JSON.stringify({ dueDate }),
    }),

  updateDispatch: (poId: number, payload: UpdateDispatchInput) =>
    requestJson<PurchaseOrderDTO>(`/api/po/order/${poId}/dispatch`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listCatalogEntries: () => requestJson<PlantInventoryEntryDTO[]>('/api/catalog/entries'),

  createCatalogEntry: (payload: { name: string; description: string; price: number }) =>
    requestJson<PlantInventoryEntryDTO>('/api/catalog/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCatalogEntry: (id: number, payload: { name: string; description: string; price: number }) =>
    requestJson<PlantInventoryEntryDTO>(`/api/catalog/entries/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCatalogEntry: (id: number) =>
    requestJson<void>(`/api/catalog/entries/${id}`, { method: 'DELETE' }),

  listInventoryItems: () => requestJson<PlantInventoryItemDTO[]>('/api/catalog/items'),

  createInventoryItem: (payload: {
    plantEntry_Id: number;
    serialNumber: string;
    equipmentCondition: EquipmentCondition;
  }) =>
    requestJson<PlantInventoryItemDTO>('/api/catalog/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateInventoryItem: (
    id: number,
    payload: {
      plantEntry_Id?: number;
      serialNumber?: string;
      equipmentCondition?: EquipmentCondition;
    }
  ) =>
    requestJson<PlantInventoryItemDTO>(`/api/catalog/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listMaintenancePlans: () => requestJson<MaintenancePlanDTO[]>('/api/maintenance/plans'),

  getYearlyMaintenanceCosts: () => requestJson<YearlyMaintenanceCostDTO[]>('/api/maintenance/costs'),

  createMaintenanceTask: (payload: {
    plantId: number;
    yearOfAction?: number;
    description: string;
    typeOfWork: TypeOfWork;
    startDate: string;
    endDate: string;
    price: number;
  }) =>
    requestJson<MaintenanceTask>('/api/maintenance/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteMaintenanceTask: (id: number) =>
    requestJson<void>(`/api/maintenance/tasks/${id}`, { method: 'DELETE' }),

  listNotifications: () => requestJson<CustomerNotification[]>('/api/notifications'),

  markNotificationRead: (id: number) =>
    requestJson<CustomerNotification>(`/api/notifications/${id}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: () =>
    requestJson<{ updatedCount: number; notifications: CustomerNotification[] }>(
      '/api/notifications/read-all',
      { method: 'POST' }
    ),

  getSnapshot: () => requestJson<StoreSnapshot>('/api/store/snapshot'),

  restoreSnapshot: (snapshot: StoreSnapshot) =>
    requestJson<StoreSnapshot>('/api/store/snapshot', {
      method: 'PUT',
      body: JSON.stringify(snapshot),
    }),

  resetSampleData: () =>
    requestJson<StoreSnapshot>('/api/store/reset', { method: 'POST' }),
};
