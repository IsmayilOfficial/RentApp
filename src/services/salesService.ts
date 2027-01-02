import { calculateRentalDays, store } from '../data/store.js';
import {
  BusinessPeriod,
  ClosePurchaseOrderInput,
  CreatePurchaseOrderInput,
  CustomerDetails,
  DispatchDetails,
  DispatchStatus,
  EquipmentCondition,
  POStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  PlantReservation,
  PurchaseOrder,
  PurchaseOrderDTO,
  RecordPaymentInput,
  RequestExtensionInput,
  ReturnChecklistItem,
  ReviewExtensionInput,
  TypeOfWork,
  UpdateDispatchInput,
  ValidationError,
} from '../types.js';
import { findAvailableItems, isReservedDuring, toEntryDTO } from './inventoryService.js';
import { emitOrderStatusNotification } from './notificationService.js';
import { createMaintenanceTask } from './maintenanceService.js';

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

function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(Date.UTC(y || 2027, (m || 1) - 1, (d || 1) + days));
  const ty = target.getUTCFullYear();
  const tm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const td = String(target.getUTCDate()).padStart(2, '0');
  return `${ty}-${tm}-${td}`;
}

function resolveDispatch(po: PurchaseOrder): DispatchDetails {
  if (po.dispatch) {
    return { ...po.dispatch };
  }
  const status =
    po.status === POStatus.CLOSED
      ? DispatchStatus.RETURNED
      : po.status === POStatus.OPEN
        ? DispatchStatus.ON_SITE
        : DispatchStatus.SCHEDULED;
  return {
    status,
    updatedAt: `${po.returnedAt ?? po.issueData}T08:00:00.000Z`,
  };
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

  const baseRentalTotal = po.baseRentalTotal ?? computePOPrice(po);
  const damageFeeTotal = po.returnInspection?.damageFeeTotal ?? po.damageFeeTotal ?? 0;
  const total = po.total || baseRentalTotal + damageFeeTotal;
  const payments = (po.payments ?? [])
    .slice()
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.id - a.id);
  const amountPaid = Math.round(payments.reduce((sum, p) => sum + Math.max(0, p.amount), 0));
  const balanceDue = Math.max(0, total - amountPaid);
  const paymentStatus: PaymentStatus =
    total > 0 && amountPaid >= total
      ? PaymentStatus.PAID
      : amountPaid > 0
        ? PaymentStatus.PARTIAL
        : PaymentStatus.UNPAID;
  const defaultDueDate = addDaysToIso(po.returnedAt ?? po.period.endDate, 14);
  const dueDate = po.dueDate && isValidIsoDate(po.dueDate) ? po.dueDate : defaultDueDate;
  const isOverdue =
    po.status !== POStatus.REJECTED && balanceDue > 0 && dueDate < todayIso();
  const dispatch = resolveDispatch(po);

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
    returnInspection: po.returnInspection,
    baseRentalTotal,
    damageFeeTotal,
    dueDate,
    amountPaid,
    balanceDue,
    paymentStatus,
    isOverdue,
    payments,
    dispatch,
    extensionRequest: po.extensionRequest ? { ...po.extensionRequest } : undefined,
    status: po.status,
    total,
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
  const recalculatedBase = computePOPrice(po);
  po.baseRentalTotal = recalculatedBase;
  po.total = recalculatedBase + (po.damageFeeTotal ?? 0);
  if (po.extensionRequest?.status === 'PENDING') {
    po.extensionRequest = undefined;
  }
  store.purchaseOrders.set(po.id, po);

  return toPurchaseOrderDTO(po, baseUrl);
}

function assertModifiableOrderPeriod(
  po: PurchaseOrder,
  startDateInput?: string,
  endDateInput?: string
): BusinessPeriod {
  if (
    po.status !== POStatus.OPEN &&
    po.status !== POStatus.PENDING &&
    po.status !== POStatus.PREALLOCATED
  ) {
    throw new ValidationError(
      'Only pending, preallocated, or open orders can request date changes',
      400
    );
  }

  const nextStart = startDateInput?.trim() || po.period.startDate;
  const nextEnd = endDateInput?.trim() || po.period.endDate;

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

  return { startDate: nextStart, endDate: nextEnd };
}

function assertNoReservationConflicts(po: PurchaseOrder, nextPeriod: BusinessPeriod): void {
  const excludeIds = new Set(po.reservationIds);
  for (const resId of po.reservationIds) {
    const res = store.reservations.get(resId);
    if (!res) continue;
    if (isReservedDuring(res.plantId, nextPeriod, excludeIds)) {
      const item = store.items.get(res.plantId);
      throw new ValidationError(
        `Unit ${item?.serialNumber ?? res.plantId} is already reserved during ${nextPeriod.startDate} to ${nextPeriod.endDate}`,
        409
      );
    }
  }
}

export function requestOrderExtension(
  id: number,
  input: RequestExtensionInput,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(id, null, 'Invalid purchase order');
  const nextPeriod = assertModifiableOrderPeriod(po, input.startDate, input.endDate);

  if (
    nextPeriod.startDate === po.period.startDate &&
    nextPeriod.endDate === po.period.endDate
  ) {
    throw new ValidationError('Requested dates must differ from the current rental period', 400);
  }

  assertNoReservationConflicts(po, nextPeriod);

  po.extensionRequest = {
    requestedStartDate: nextPeriod.startDate,
    requestedEndDate: nextPeriod.endDate,
    reason: input.reason?.trim() || undefined,
    requestedAt: todayIso(),
    status: 'PENDING',
  };
  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function cancelOrderExtensionRequest(
  id: number,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(id, null, 'Invalid purchase order');
  if (!po.extensionRequest || po.extensionRequest.status !== 'PENDING') {
    throw new ValidationError('No pending extension request to cancel', 400);
  }
  po.extensionRequest = undefined;
  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function approveOrderExtension(
  id: number,
  input: ReviewExtensionInput,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(id, null, 'Invalid purchase order');
  const ext = po.extensionRequest;
  if (!ext || ext.status !== 'PENDING') {
    throw new ValidationError('No pending extension request to approve', 400);
  }

  const nextPeriod = assertModifiableOrderPeriod(po, ext.requestedStartDate, ext.requestedEndDate);
  assertNoReservationConflicts(po, nextPeriod);

  po.period = nextPeriod;
  for (const resId of po.reservationIds) {
    const res = store.reservations.get(resId);
    if (res) {
      res.schedule = { ...nextPeriod };
      store.reservations.set(res.id, res);
    }
  }

  const recalculatedBase = computePOPrice(po);
  po.baseRentalTotal = recalculatedBase;
  po.total = recalculatedBase + (po.damageFeeTotal ?? 0);
  po.extensionRequest = {
    ...ext,
    status: 'APPROVED',
    reviewedAt: todayIso(),
    reviewNote: input.note?.trim() || undefined,
  };

  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function rejectOrderExtension(
  id: number,
  input: ReviewExtensionInput,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(id, null, 'Invalid purchase order');
  const ext = po.extensionRequest;
  if (!ext || ext.status !== 'PENDING') {
    throw new ValidationError('No pending extension request to decline', 400);
  }

  po.extensionRequest = {
    ...ext,
    status: 'REJECTED',
    reviewedAt: todayIso(),
    reviewNote: input.note?.trim() || undefined,
  };

  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function closePurchaseOrder(
  id: number,
  input: ClosePurchaseOrderInput,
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
  const inspectorName = (input.inspectorName ?? '').trim() || undefined;

  const rawFuel = Number(input.fuelLevelPct);
  const fuelLevelPct = Number.isFinite(rawFuel) ? Math.min(100, Math.max(0, Math.round(rawFuel))) : 100;

  const rawHours = input.engineHours !== undefined ? Number(input.engineHours) : NaN;
  const engineHours = Number.isFinite(rawHours) && rawHours >= 0 ? Math.round(rawHours) : undefined;

  const checklist: ReturnChecklistItem[] = Array.isArray(input.checklist)
    ? input.checklist
        .filter((item) => item && typeof item.label === 'string' && item.label.trim().length > 0)
        .map((item, index) => {
          const status = item.status === 'ISSUE' ? 'ISSUE' : 'PASS';
          const numericFee = Number(item.fee);
          const fee =
            status === 'ISSUE' && Number.isFinite(numericFee) && numericFee > 0
              ? Math.round(numericFee)
              : 0;
          return {
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `item-${index + 1}`,
            label: item.label.trim(),
            status,
            fee,
            note: typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined,
          };
        })
    : [];

  const damageFeeTotal = checklist
    .filter((item) => item.status === 'ISSUE')
    .reduce((sum, item) => sum + item.fee, 0);

  const baseRentalTotal = computePOPrice(po);

  const summary: NonNullable<PurchaseOrder['allocatedSummary']> = [];
  let primaryItemId: number | null = null;
  for (const resId of po.reservationIds) {
    const res = store.reservations.get(resId);
    if (!res) continue;
    res.completed = true;
    store.reservations.set(res.id, res);

    const item = store.items.get(res.plantId);
    if (item) {
      if (primaryItemId === null) primaryItemId = item.id;
      item.equipmentCondition = returnCondition;
      store.items.set(item.id, item);
      summary.push({
        id: item.id,
        serialNumber: item.serialNumber,
        equipmentCondition: returnCondition,
      });
    }
  }

  let createdMaintenanceTaskId: number | undefined;
  const flaggedLabels = checklist.filter((c) => c.status === 'ISSUE').map((c) => c.label);
  if (input.autoCreateMaintenanceTask && primaryItemId !== null) {
    const defaultDesc =
      flaggedLabels.length > 0
        ? `Post-return service (PO-${String(po.id).padStart(4, '0')}): ${flaggedLabels.join(', ')}`
        : `Post-return inspection service (PO-${String(po.id).padStart(4, '0')})`;
    const description = (input.maintenanceDescription ?? '').trim() || defaultDesc;
    const workType =
      input.maintenanceWorkType && Object.values(TypeOfWork).includes(input.maintenanceWorkType)
        ? input.maintenanceWorkType
        : TypeOfWork.CORRECTIVE;
    const startDate =
      input.maintenanceStartDate && isValidIsoDate(input.maintenanceStartDate)
        ? input.maintenanceStartDate
        : returnedAt;
    const endDate =
      input.maintenanceEndDate && isValidIsoDate(input.maintenanceEndDate) && input.maintenanceEndDate >= startDate
        ? input.maintenanceEndDate
        : startDate;
    const rawCost = input.maintenanceCost !== undefined ? Number(input.maintenanceCost) : damageFeeTotal;
    const price = Number.isFinite(rawCost) && rawCost >= 0 ? Math.round(rawCost) : 0;

    const createdTask = createMaintenanceTask({
      plantId: primaryItemId,
      description,
      typeOfWork: workType,
      startDate,
      endDate,
      price,
    });
    createdMaintenanceTaskId = createdTask.id;
  }

  po.allocatedSummary = summary;
  po.status = POStatus.CLOSED;
  po.returnedAt = returnedAt;
  po.returnCondition = returnCondition;
  po.inspectionNotes = inspectionNotes;
  po.baseRentalTotal = baseRentalTotal;
  po.damageFeeTotal = damageFeeTotal;
  po.total = baseRentalTotal + damageFeeTotal;
  po.returnInspection = {
    returnedAt,
    condition: returnCondition,
    checklist,
    fuelLevelPct,
    engineHours,
    damageFeeTotal,
    inspectorName,
    notes: inspectionNotes,
    createdMaintenanceTaskId,
  };
  po.dispatch = {
    ...resolveDispatch(po),
    status: DispatchStatus.RETURNED,
    updatedAt: new Date().toISOString(),
  };
  store.purchaseOrders.set(po.id, po);
  emitOrderStatusNotification(po, 'CLOSED');

  return toPurchaseOrderDTO(po, baseUrl);
}

export function recordOrderPayment(
  poId: number,
  input: RecordPaymentInput,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(poId, null, 'Invalid purchase order');
  if (po.status === POStatus.REJECTED) {
    throw new ValidationError('Cannot record a payment on a rejected purchase order', 400);
  }

  const amount = Math.round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ValidationError('Payment amount must be greater than zero', 400);
  }

  const paidAt =
    input.paidAt && isValidIsoDate(input.paidAt) ? input.paidAt : todayIso();
  const method =
    input.method && Object.values(PaymentMethod).includes(input.method)
      ? input.method
      : PaymentMethod.BANK_TRANSFER;
  const reference = input.reference?.trim() || undefined;
  const note = input.note?.trim() || undefined;

  const payment: PaymentRecord = {
    id: store.allocatePaymentId(),
    amount,
    paidAt,
    method,
    reference,
    note,
  };

  po.payments = [...(po.payments ?? []), payment];
  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function deleteOrderPayment(
  poId: number,
  paymentId: number,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(poId, null, 'Invalid purchase order');
  const existing = po.payments ?? [];
  const next = existing.filter((p) => p.id !== paymentId);
  if (next.length === existing.length) {
    throw new ValidationError('Payment record not found', 404);
  }
  po.payments = next;
  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function updateOrderDueDate(
  poId: number,
  dueDate: string,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(poId, null, 'Invalid purchase order');
  if (!isValidIsoDate(dueDate)) {
    throw new ValidationError('Valid YYYY-MM-DD due date is required', 400);
  }
  po.dueDate = dueDate;
  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}

export function updateOrderDispatch(
  poId: number,
  input: UpdateDispatchInput,
  baseUrl = ''
): PurchaseOrderDTO {
  const po = checkPO(poId, null, 'Invalid purchase order');
  if (po.status === POStatus.REJECTED) {
    throw new ValidationError('Cannot update dispatch on a rejected purchase order', 400);
  }

  const current = resolveDispatch(po);
  const nextStatus =
    input.status !== undefined ? input.status : current.status;

  if (!Object.values(DispatchStatus).includes(nextStatus)) {
    throw new ValidationError('Invalid dispatch status', 400);
  }

  po.dispatch = {
    status: nextStatus,
    driverName:
      input.driverName !== undefined ? input.driverName.trim() || undefined : current.driverName,
    vehiclePlate:
      input.vehiclePlate !== undefined
        ? input.vehiclePlate.trim() || undefined
        : current.vehiclePlate,
    deliveryWindow:
      input.deliveryWindow !== undefined
        ? input.deliveryWindow.trim() || undefined
        : current.deliveryWindow,
    notes: input.notes !== undefined ? input.notes.trim() || undefined : current.notes,
    updatedAt: new Date().toISOString(),
  };

  store.purchaseOrders.set(po.id, po);
  return toPurchaseOrderDTO(po, baseUrl);
}
