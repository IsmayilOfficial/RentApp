import { store } from '../data/store.js';
import {
  EquipmentCondition,
  MaintenancePlan,
  MaintenancePlanDTO,
  MaintenanceTask,
  OverviewDTO,
  POStatus,
  ScheduleEventDTO,
  ScheduleUnitRowDTO,
  TypeOfWork,
  ValidationError,
  YearlyMaintenanceCostDTO,
} from '../types.js';
import { listInventoryItems } from './inventoryService.js';
import { listAllPurchaseOrders } from './salesService.js';

export function listMaintenancePlans(): MaintenancePlanDTO[] {
  return Array.from(store.maintenancePlans.values())
    .sort((a, b) => b.yearOfAction - a.yearOfAction || b.id - a.id)
    .map((plan) => {
      const item = store.items.get(plan.plantId);
      const entry = item ? store.entries.get(item.plantInfoId) : undefined;
      const tasks = Array.from(store.maintenanceTasks.values())
        .filter((t) => t.planId === plan.id)
        .sort((a, b) => b.schedule.startDate.localeCompare(a.schedule.startDate));
      const totalCost = tasks.reduce((sum, t) => sum + t.price, 0);

      return {
        id: plan.id,
        yearOfAction: plan.yearOfAction,
        plantId: plan.plantId,
        serialNumber: item?.serialNumber ?? `#${plan.plantId}`,
        plantName: entry?.name ?? 'Unknown plant',
        plantDescription: entry?.description ?? '',
        equipmentCondition: item?.equipmentCondition ?? EquipmentCondition.SERVICEABLE,
        tasks,
        totalCost,
      };
    });
}

export function createMaintenancePlan(input: {
  plantId?: number;
  yearOfAction?: number;
}): MaintenancePlanDTO {
  const plantId = Number(input.plantId);
  const yearOfAction = Number(input.yearOfAction);

  if (!store.items.has(plantId)) {
    throw new ValidationError('Valid physical plant item is required');
  }
  if (!Number.isInteger(yearOfAction) || yearOfAction < 2000 || yearOfAction > 2100) {
    throw new ValidationError('Valid year of action is required');
  }

  const existing = Array.from(store.maintenancePlans.values()).find(
    (p) => p.plantId === plantId && p.yearOfAction === yearOfAction
  );
  if (existing) {
    return listMaintenancePlans().find((p) => p.id === existing.id)!;
  }

  const plan: MaintenancePlan = {
    id: store.allocatePlanId(),
    plantId,
    yearOfAction,
  };
  store.maintenancePlans.set(plan.id, plan);
  return listMaintenancePlans().find((p) => p.id === plan.id)!;
}

export function createMaintenanceTask(input: {
  planId?: number;
  plantId?: number;
  yearOfAction?: number;
  description?: string;
  typeOfWork?: TypeOfWork;
  startDate?: string;
  endDate?: string;
  price?: number;
}): MaintenanceTask {
  const description = (input.description ?? '').trim();
  const typeOfWork = input.typeOfWork ?? TypeOfWork.PREVENTIVE;
  const startDate = input.startDate ?? '';
  const endDate = input.endDate ?? startDate;
  const price = Number(input.price);

  if (!description) throw new ValidationError('Task description is required');
  if (!Object.values(TypeOfWork).includes(typeOfWork)) {
    throw new ValidationError('Invalid type of work');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new ValidationError('Valid start and end dates are required');
  }
  if (startDate > endDate) {
    throw new ValidationError('Start date cannot be after end date');
  }
  if (!Number.isFinite(price) || price < 0) {
    throw new ValidationError('Task cost must be zero or greater');
  }

  let planId = Number(input.planId);
  if (!planId || !store.maintenancePlans.has(planId)) {
    const plantId = Number(input.plantId);
    const year = Number(input.yearOfAction) || Number(startDate.slice(0, 4));
    if (!store.items.has(plantId)) {
      throw new ValidationError('Select either an existing maintenance plan or a fleet item');
    }
    const plan = createMaintenancePlan({ plantId, yearOfAction: year });
    planId = plan.id;
  }

  const task: MaintenanceTask = {
    id: store.allocateTaskId(),
    description,
    typeOfWork,
    schedule: { startDate, endDate },
    price,
    planId,
  };
  store.maintenanceTasks.set(task.id, task);
  return task;
}

export function deleteMaintenanceTask(id: number): void {
  if (!store.maintenanceTasks.has(id)) {
    throw new ValidationError('Maintenance task not found', 404);
  }
  store.maintenanceTasks.delete(id);
}

export function getYearlyMaintenanceCosts(): YearlyMaintenanceCostDTO[] {
  const byYear = new Map<number, YearlyMaintenanceCostDTO>();

  for (const task of store.maintenanceTasks.values()) {
    const plan = store.maintenancePlans.get(task.planId);
    const year = plan?.yearOfAction ?? Number(task.schedule.startDate.slice(0, 4));
    const bucket = byYear.get(year) ?? {
      year,
      preventiveCost: 0,
      correctiveCost: 0,
      operativeCost: 0,
      totalCost: 0,
    };

    if (task.typeOfWork === TypeOfWork.PREVENTIVE) bucket.preventiveCost += task.price;
    else if (task.typeOfWork === TypeOfWork.CORRECTIVE) bucket.correctiveCost += task.price;
    else bucket.operativeCost += task.price;

    bucket.totalCost += task.price;
    byYear.set(year, bucket);
  }

  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
}

export function getFleetSchedule(): ScheduleUnitRowDTO[] {
  // Build lookup from reservationId -> PurchaseOrder
  const poByReservationId = new Map<number, { poId: number; status: POStatus; customerName: string; total: number }>();
  for (const po of store.purchaseOrders.values()) {
    for (const resId of po.reservationIds) {
      poByReservationId.set(resId, {
        poId: po.id,
        status: po.status,
        customerName: po.customer.companyName,
        total: po.total,
      });
    }
  }

  return Array.from(store.items.values())
    .sort((a, b) => a.serialNumber.localeCompare(b.serialNumber))
    .map((item) => {
      const entry = store.entries.get(item.plantInfoId);
      const events: ScheduleEventDTO[] = [];

      // Rental reservations assigned to this physical unit
      for (const res of store.reservations.values()) {
        if (res.plantId !== item.id) continue;
        const poInfo = poByReservationId.get(res.id);
        events.push({
          eventId: `rental-${res.id}`,
          type: 'RENTAL',
          title: poInfo ? `PO-${String(poInfo.poId).padStart(4, '0')}` : `RES-${res.id}`,
          subtitle: poInfo?.customerName ?? 'Direct reservation',
          startDate: res.schedule.startDate,
          endDate: res.schedule.endDate,
          poId: poInfo?.poId,
          poStatus: poInfo?.status ?? POStatus.OPEN,
          customerName: poInfo?.customerName,
          cost: poInfo?.total,
        });
      }

      // Maintenance tasks assigned to plans for this physical unit
      const unitPlanIds = new Set(
        Array.from(store.maintenancePlans.values())
          .filter((p) => p.plantId === item.id)
          .map((p) => p.id)
      );
      for (const task of store.maintenanceTasks.values()) {
        if (!unitPlanIds.has(task.planId)) continue;
        events.push({
          eventId: `maint-${task.id}`,
          type: 'MAINTENANCE',
          title: task.description,
          subtitle: `${task.typeOfWork} maintenance`,
          startDate: task.schedule.startDate,
          endDate: task.schedule.endDate,
          taskId: task.id,
          workType: task.typeOfWork,
          cost: task.price,
        });
      }

      events.sort((a, b) => a.startDate.localeCompare(b.startDate));

      return {
        unitId: item.id,
        serialNumber: item.serialNumber,
        plantEntryId: item.plantInfoId,
        plantName: entry?.name ?? 'Unknown plant',
        plantDescription: entry?.description ?? '',
        equipmentCondition: item.equipmentCondition,
        events,
      };
    });
}

export function getOverviewMetrics(baseUrl = ''): OverviewDTO {
  const items = listInventoryItems(baseUrl);
  const orders = listAllPurchaseOrders(baseUrl);
  const yearlyCosts = getYearlyMaintenanceCosts();

  const serviceableCount = items.filter(
    (i) => i.equipmentCondition === EquipmentCondition.SERVICEABLE
  ).length;
  const needsAttentionItems = items.filter(
    (i) => i.equipmentCondition !== EquipmentCondition.SERVICEABLE
  );

  const openRevenue = orders
    .filter((po) => po.status === POStatus.OPEN || po.status === POStatus.PREALLOCATED)
    .reduce((sum, po) => sum + po.total, 0);

  const closedRevenue = orders
    .filter((po) => po.status === POStatus.CLOSED)
    .reduce((sum, po) => sum + po.total, 0);

  const maintenanceCostTotal = yearlyCosts.reduce((sum, y) => sum + y.totalCost, 0);

  return {
    fleetTotal: items.length,
    serviceableCount,
    repairableCount: needsAttentionItems.length,
    catalogEntryCount: store.entries.size,
    pendingPOCount: orders.filter((po) => po.status === POStatus.PENDING).length,
    preallocatedPOCount: orders.filter((po) => po.status === POStatus.PREALLOCATED).length,
    openPOCount: orders.filter((po) => po.status === POStatus.OPEN).length,
    closedPOCount: orders.filter((po) => po.status === POStatus.CLOSED).length,
    rejectedPOCount: orders.filter((po) => po.status === POStatus.REJECTED).length,
    openRevenue,
    closedRevenue,
    maintenanceCostTotal,
    recentOrders: orders.slice(0, 6),
    needsAttentionItems,
    yearlyCosts,
  };
}
