import { calculateRentalDays, store } from '../data/store.js';
import {
  BusinessPeriod,
  CreatePurchaseOrderInput,
  CustomerDetails,
  EquipmentCondition,
  POStatus,
  PlantReservation,
  PurchaseOrder,
  PurchaseOrderDTO,
  ValidationError,
} from '../types.js';
import { findAvailableItems, isReservedDuring, toEntryDTO } from './inventoryService.js';
import { emitOrderStatusNotification } from './notificationService.js';

function todayIso(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function validateBusinessPeriod(period?: Partial<BusinessPeriod>): BusinessPeriod {
  if (!period || !isValidIsoDate(period.startDate)) {
    throw new ValidationError('Invalid period: start date is required');
  }
  if (!isValidIsoDate(period.endDate)) {
    throw new ValidationError('Invalid period: end date is required');
  }
  if (period.startDate > period.endDate) {
    throw new ValidationError('Invalid period: start date cannot be after end date');
  }
  const today = todayIso();
  if (period.startDate < today) {
    throw new ValidationError('Invalid period: start date cannot be in the past');
  }
  if (period.endDate < today) {
    throw new ValidationError('Invalid period: end date cannot be in the past');
  }
  return { startDate: period.startDate, endDate: period.endDate };
}

function normalizeCustomerDetails(input?: Partial<CustomerDetails>): CustomerDetails {
  const companyName = (input?.companyName ?? '').trim() || 'Direct Walk-in Customer';
  const contactName = (input?.contactName ?? '').trim() || 'Site Contact';
  const siteAddress = (input?.siteAddress ?? '').trim() || 'To be confirmed';
  const email = input?.email?.trim() || undefined;
  const phone = input?.phone?.trim() || undefined;
  const reference = input?.reference?.trim() || undefined;

  return { companyName, contactName, siteAddress, email, phone, reference };
}

function computePOPrice(po: PurchaseOrder): number {
  const days = calculateRentalDays(po.period.startDate, po.period.endDate);
  if (po.reservationIds.length > 0) {
    let total = 0;
    for (const resId of po.reservationIds) {
      const res = store.reservations.get(resId);
      if (!res) continue;
      const item = store.items.get(res.plantId);
      if (!item) continue;
      const entry = store.entries.get(item.plantInfoId);
      if (!entry) continue;
      total += entry.price * days;
    }
    if (total > 0) return total;
  }
  const plant = store.entries.get(po.plantId);
  return (plant?.price ?? 0) * days;
}

function toPurchaseOrderDTO(po: PurchaseOrder, baseUrl = ''): PurchaseOrderDTO {
  const plant = store.entries.get(po.plantId);
  if (!plant) {
    throw new ValidationError('plant not found', 404);
  }

  const rentalDays = calculateRentalDays(po.period.startDate, po.period.endDate);
  const liveAllocated = po.reservationIds
    .map((resId) => {
      const res = store.reservations.get(resId);
      if (!res) return null;
      const item = store.items.get(res.plantId);
      if (!item) return null;
      return {
        id: item.id,
        serialNumber: item.serialNumber,
        equipmentCondition: item.equipmentCondition,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const allocatedItems =
    liveAllocated.length > 0 ? liveAllocated : (po.allocatedSummary ?? []);

  const links: Record<string, { href: string }> = {
    self: { href: `${baseUrl}/api/po/orders/${po.id}` },
  };

  if (po.status === POStatus.PENDING) {
    links.accept = { href: `${baseUrl}/api/po/${po.id}/accept` };
    links.reject = { href: `${baseUrl}/api/po/${po.id}/reject` };
    links.preallocate = { href: `${baseUrl}/api/po/order/${po.id}/preallocate` };
  } else if (po.status === POStatus.PREALLOCATED) {
    links.confirm = { href: `${baseUrl}/api/po/order/${po.id}/confirmpreallocate` };
    links.reject = { href: `${baseUrl}/api/po/order/${po.id}/rejectpreallocate` };
  } else if (po.status === POStatus.OPEN) {
    links.close = { href: `${baseUrl}/api/po/order/${po.id}/close` };
    links.extend = { href: `${baseUrl}/api/po/order/${po.id}/extend` };
  }

  return {
    _id: po.id,
    rentalPeriod: { ...po.period },
    rentalDays,
    dailyRate: plant.price,
    issueData: po.issueData,
    plant: toEntryDTO(plant, baseUrl),
    allocatedItems,
    customer: { ...po.customer },
    returnedAt: po.returnedAt,
    returnCondition: po.returnCondition,
    inspectionNotes: po.inspectionNotes,
    status: po.status,
    total: po.total || computePOPrice(po),
    _links: links,
  };
}

function checkPO(id: number, requiredStatus: POStatus | null, errorText: string): PurchaseOrder {
  const po = store.purchaseOrders.get(id);
  if (!po) {
    throw new ValidationError('Invalid purchase order', 404);
  }
  if (requiredStatus !== null && po.status !== requiredStatus) {
    throw new ValidationError(errorText, 400);
  }
  return po;
}

function allocatePlantToPO(po: PurchaseOrder): void {
  const plant = store.entries.get(po.plantId);
  if (!plant) {
    throw new ValidationError('Plant not found', 404);
  }

  const exactItems = findAvailableItems(plant.id, po.period);
  const availableItems = exactItems.length > 0 ? exactItems : findAvailableItems(plant.name, po.period);

  if (availableItems.length === 0) {
    po.status = POStatus.REJECTED;
    throw new ValidationError('No available units for the selected dates', 409);
  }

  const reservation: PlantReservation = {
    id: store.allocateReservationId(),
    plantId: availableItems[0].id,
    schedule: { ...po.period },
  };
  store.reservations.set(reservation.id, reservation);
  po.reservationIds.push(reservation.id);
}

function rejectPO(po: PurchaseOrder, baseUrl = ''): PurchaseOrderDTO {
  while (po.reservationIds.length > 0) {
    const resId = po.reservationIds.shift();
    if (resId !== undefined) {
      store.reservations.delete(resId);
    }
  }
  po.status = POStatus.REJECTED;
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function fetchPurchaseOrder(id: number, baseUrl = ''): PurchaseOrderDTO | null {
  const po = store.purchaseOrders.get(id);
  if (!po) return null;
  return toPurchaseOrderDTO(po, baseUrl);
}

export function listAllPurchaseOrders(baseUrl = ''): PurchaseOrderDTO[] {
  return Array.from(store.purchaseOrders.values())
    .sort((a, b) => b.id - a.id)
    .map((po) => toPurchaseOrderDTO(po, baseUrl));
}

export function createPO(input: CreatePurchaseOrderInput, baseUrl = ''): PurchaseOrderDTO {
  const period = validateBusinessPeriod(input.rentalPeriod);
  const plantId = input.plant?._id ?? input.plant?.id;

  if (!plantId || typeof plantId !== 'number' || Number.isNaN(plantId)) {
    throw new ValidationError('Invalid plant selection');
  }

  const plant = store.entries.get(plantId);
  if (!plant) {
    throw new ValidationError('Plant not found', 404);
  }

  const po: PurchaseOrder = {
    id: store.allocatePurchaseOrderId(),
    reservationIds: [],
    plantId: plant.id,
    issueData: todayIso(),
    total: 0,
    status: POStatus.PENDING,
    period,
    customer: normalizeCustomerDetails(input.customer),
  };

  allocatePlantToPO(po);
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);

  return toPurchaseOrderDTO(po, baseUrl);
}

export function findPendingPOs(baseUrl = ''): PurchaseOrderDTO[] {
  return Array.from(store.purchaseOrders.values())
    .filter((po) => po.status === POStatus.PENDING)
    .sort((a, b) => b.id - a.id)
    .map((po) => toPurchaseOrderDTO(po, baseUrl));
}

export function findPreallocatedPOs(baseUrl = ''): PurchaseOrderDTO[] {
  return Array.from(store.purchaseOrders.values())
    .filter((po) => po.status === POStatus.PREALLOCATED)
    .sort((a, b) => b.id - a.id)
    .map((po) => toPurchaseOrderDTO(po, baseUrl));
}

export function preallocatePlantPO(id: number, baseUrl = ''): PurchaseOrderDTO {
  const po = checkPO(id, POStatus.PENDING, "Can't preallocate non-pending purchase order");
  if (po.reservationIds.length === 0) {
    allocatePlantToPO(po);
  }
  po.status = POStatus.PREALLOCATED;
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);
  emitOrderStatusNotification(po, 'PREALLOCATED');
  return toPurchaseOrderDTO(po, baseUrl);
}

export function acceptPO(id: number, baseUrl = ''): PurchaseOrderDTO {
  const po = checkPO(id, POStatus.PENDING, "Can't accept non-pending purchase order");
  po.status = POStatus.OPEN;
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);
  emitOrderStatusNotification(po, 'ACCEPTED');
  return toPurchaseOrderDTO(po, baseUrl);
}

export function rejectPendingPO(id: number, baseUrl = ''): PurchaseOrderDTO {
  const po = checkPO(id, POStatus.PENDING, "Can't reject non-pending purchase order");
  return rejectPO(po, baseUrl);
}

export function confirmPreAllocation(id: number, baseUrl = ''): PurchaseOrderDTO {
  const po = checkPO(id, POStatus.PREALLOCATED, "Can't confirm non-preallocated purchase order");
  po.status = POStatus.OPEN;
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);
  emitOrderStatusNotification(po, 'ACCEPTED');
  return toPurchaseOrderDTO(po, baseUrl);
}

export function rejectPreAllocation(id: number, baseUrl = ''): PurchaseOrderDTO {
  const po = checkPO(id, POStatus.PREALLOCATED, "Can't reject non-preallocated purchase order");
  return rejectPO(po, baseUrl);
}

export function directPlantAllocation(
  poId: number,
  itemId: number,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(poId, POStatus.PENDING, "Can't allocate to non-pending purchase order");
  const item = store.items.get(itemId);
  if (!item) {
    throw new ValidationError('Invalid plant inventory item', 404);
  }

  while (po.reservationIds.length > 0) {
    const oldResId = po.reservationIds.shift();
    if (oldResId !== undefined) store.reservations.delete(oldResId);
  }

  const reservation: PlantReservation = {
    id: store.allocateReservationId(),
    plantId: item.id,
    schedule: { ...po.period },
  };
  store.reservations.set(reservation.id, reservation);
  po.reservationIds.push(reservation.id);
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);

  return toPurchaseOrderDTO(po, baseUrl);
}

export function extendPurchaseOrder(
  id: number,
  input: { startDate?: string; endDate?: string },
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(id, null, 'Invalid purchase order');
  if (
    po.status !== POStatus.OPEN &&
    po.status !== POStatus.PENDING &&
    po.status !== POStatus.PREALLOCATED
  ) {
    throw new ValidationError('Only pending, preallocated, or open orders can have dates modified', 400);
  }

  const nextStart = input.startDate?.trim() || po.period.startDate;
  const nextEnd = input.endDate?.trim() || po.period.endDate;

  if (!isValidIsoDate(nextStart) || !isValidIsoDate(nextEnd)) {
    throw new ValidationError('Valid YYYY-MM-DD start and end dates are required');
  }
  if (nextStart > nextEnd) {
    throw new ValidationError('Start date cannot be after end date');
  }
  const today = todayIso();
  if (nextEnd < today) {
    throw new ValidationError('End date cannot be in the past');
  }
  if (po.status !== POStatus.OPEN && nextStart < today) {
    throw new ValidationError('Start date cannot be in the past for unconfirmed orders');
  }

  const nextPeriod: BusinessPeriod = { startDate: nextStart, endDate: nextEnd };
  const excludeIds = new Set(po.reservationIds);

  for (const resId of po.reservationIds) {
    const res = store.reservations.get(resId);
    if (!res) continue;
    if (isReservedDuring(res.plantId, nextPeriod, excludeIds)) {
      const item = store.items.get(res.plantId);
      throw new ValidationError(
        `Unit ${item?.serialNumber ?? res.plantId} is already reserved during ${nextStart} to ${nextEnd}`,
        409
      );
    }
  }

  po.period = nextPeriod;
  for (const resId of po.reservationIds) {
    const res = store.reservations.get(resId);
    if (res) {
      res.schedule = { ...nextPeriod };
      store.reservations.set(res.id, res);
    }
  }
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);

  return toPurchaseOrderDTO(po, baseUrl);
}

export function closePurchaseOrder(
  id: number,
  input: {
    returnCondition?: EquipmentCondition;
    inspectionNotes?: string;
    returnedAt?: string;
  },
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(id, POStatus.OPEN, 'Only open purchase orders can be returned and closed');
  const returnCondition = input.returnCondition ?? EquipmentCondition.SERVICEABLE;

  if (!Object.values(EquipmentCondition).includes(returnCondition)) {
    throw new ValidationError('Invalid return inspection condition');
  }

  const returnedAt =
    input.returnedAt && isValidIsoDate(input.returnedAt) ? input.returnedAt : todayIso();
  const inspectionNotes = (input.inspectionNotes ?? '').trim() || undefined;

  const summary: NonNullable<PurchaseOrder['allocatedSummary']> = [];
  for (const resId of po.reservationIds) {
    const res = store.reservations.get(resId);
    if (!res) continue;
    res.completed = true;
    store.reservations.set(res.id, res);

    const item = store.items.get(res.plantId);
    if (item) {
      item.equipmentCondition = returnCondition;
      store.items.set(item.id, item);
      summary.push({
        id: item.id,
        serialNumber: item.serialNumber,
        equipmentCondition: returnCondition,
      });
    }
  }

  po.allocatedSummary = summary;
  po.status = POStatus.CLOSED;
  po.returnedAt = returnedAt;
  po.returnCondition = returnCondition;
  po.inspectionNotes = inspectionNotes;
  po.total = computePOPrice(po);
  store.purchaseOrders.set(po.id, po);
  emitOrderStatusNotification(po, 'CLOSED');

  return toPurchaseOrderDTO(po, baseUrl);
}
