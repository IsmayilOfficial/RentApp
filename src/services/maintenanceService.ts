import { calculateRentalDays, dateOffsetIso, store } from '../data/store.js';
import {
  EquipmentCondition,
  FleetAnalyticsDTO,
  MaintenancePlan,
  MaintenancePlanDTO,
  MaintenanceTask,
  ModelProfitabilityDTO,
  MonthlyRevenuePointDTO,
  OverviewDTO,
  POStatus,
  PurchaseOrderDTO,
  ScheduleEventDTO,
  ScheduleUnitRowDTO,
  TypeOfWork,
  UnitProfitabilityDTO,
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

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getMonthlyRevenueSeries(orders: PurchaseOrderDTO[]): MonthlyRevenuePointDTO[] {
  const now = new Date();
  const baseYear = now.getUTCFullYear();
  const baseMonth = now.getUTCMonth();

  const buckets = new Map<string, MonthlyRevenuePointDTO>();

  // Continuous 7-month window: trailing 5 months + current month + next month
  for (let offset = -5; offset <= 1; offset++) {
    const dt = new Date(Date.UTC(baseYear, baseMonth + offset, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    buckets.set(monthKey, {
      monthKey,
      label: `${SHORT_MONTHS[m]} ${String(y).slice(2)}`,
      settledRevenue: 0,
      committedRevenue: 0,
      pendingRevenue: 0,
      totalRevenue: 0,
      orderCount: 0,
    });
  }

  for (const po of orders) {
    if (po.status === POStatus.REJECTED) continue;
    const monthKey = po.rentalPeriod.startDate.slice(0, 7);
    let bucket = buckets.get(monthKey);
    if (!bucket) {
      const [yStr, mStr] = monthKey.split('-');
      const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
      bucket = {
        monthKey,
        label: `${SHORT_MONTHS[mIdx]} ${yStr.slice(2)}`,
        settledRevenue: 0,
        committedRevenue: 0,
        pendingRevenue: 0,
        totalRevenue: 0,
        orderCount: 0,
      };
      buckets.set(monthKey, bucket);
    }

    bucket.orderCount += 1;
    if (po.status === POStatus.CLOSED) {
      bucket.settledRevenue += po.total;
    } else if (po.status === POStatus.OPEN || po.status === POStatus.PREALLOCATED) {
      bucket.committedRevenue += po.total;
    } else if (po.status === POStatus.PENDING) {
      bucket.pendingRevenue += po.total;
    }
    bucket.totalRevenue = bucket.settledRevenue + bucket.committedRevenue + bucket.pendingRevenue;
  }

  return Array.from(buckets.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

export function getOverviewMetrics(baseUrl = ''): OverviewDTO {
  const items = listInventoryItems(baseUrl);
  const orders = listAllPurchaseOrders(baseUrl);
  const yearlyCosts = getYearlyMaintenanceCosts();
  const monthlyRevenue = getMonthlyRevenueSeries(orders);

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
    monthlyRevenue,
  };
}

function overlapDaysInWindow(
  startDate: string,
  endDate: string,
  windowStart: string,
  windowEnd: string
): number {
  const clampedStart = startDate > windowStart ? startDate : windowStart;
  const clampedEnd = endDate < windowEnd ? endDate : windowEnd;
  if (clampedStart > clampedEnd) return 0;
  return calculateRentalDays(clampedStart, clampedEnd);
}

export function getFleetAnalytics(): FleetAnalyticsDTO {
  const windowDays = 180;
  const windowStart = dateOffsetIso(-159);
  const windowEnd = dateOffsetIso(20);

  const revenueByItem = new Map<number, number>();
  const ordersByItem = new Map<number, Set<number>>();
  const rentedDaysByItem = new Map<number, number>();

  for (const po of store.purchaseOrders.values()) {
    if (po.status === POStatus.REJECTED) continue;
    const assignedResIds = po.reservationIds.filter((rid) => store.reservations.has(rid));
    const shareCount = assignedResIds.length;
    if (shareCount === 0) continue;

    const poRevenueShare = (po.total || 0) / shareCount;
    for (const rid of assignedResIds) {
      const res = store.reservations.get(rid);
      if (!res) continue;
      const itemId = res.plantId;
      revenueByItem.set(itemId, (revenueByItem.get(itemId) ?? 0) + poRevenueShare);
      const poSet = ordersByItem.get(itemId) ?? new Set<number>();
      poSet.add(po.id);
      ordersByItem.set(itemId, poSet);

      const days = overlapDaysInWindow(
        res.schedule.startDate,
        res.schedule.endDate,
        windowStart,
        windowEnd
      );
      rentedDaysByItem.set(itemId, (rentedDaysByItem.get(itemId) ?? 0) + days);
    }
  }

  const maintCostByItem = new Map<number, number>();
  const maintDaysByItem = new Map<number, number>();
  for (const task of store.maintenanceTasks.values()) {
    const plan = store.maintenancePlans.get(task.planId);
    if (!plan) continue;
    const itemId = plan.plantId;
    maintCostByItem.set(itemId, (maintCostByItem.get(itemId) ?? 0) + task.price);
    const days = calculateRentalDays(task.schedule.startDate, task.schedule.endDate);
    maintDaysByItem.set(itemId, (maintDaysByItem.get(itemId) ?? 0) + days);
  }

  const units: UnitProfitabilityDTO[] = Array.from(store.items.values())
    .map((item) => {
      const entry = store.entries.get(item.plantInfoId);
      const rentalRevenue = Math.round(revenueByItem.get(item.id) ?? 0);
      const maintenanceCost = Math.round(maintCostByItem.get(item.id) ?? 0);
      const netProfit = rentalRevenue - maintenanceCost;
      const rentedDays = rentedDaysByItem.get(item.id) ?? 0;
      const maintenanceDays = maintDaysByItem.get(item.id) ?? 0;
      const rentalOrderCount = ordersByItem.get(item.id)?.size ?? 0;
      const roiPct =
        maintenanceCost > 0 ? Math.round(((rentalRevenue - maintenanceCost) / maintenanceCost) * 100) : null;
      const utilizationPct = Math.min(100, Math.round((rentedDays / windowDays) * 100));

      return {
        unitId: item.id,
        serialNumber: item.serialNumber,
        plantEntryId: item.plantInfoId,
        plantName: entry?.name ?? 'Unknown plant',
        plantDescription: entry?.description ?? '',
        dailyRate: entry?.price ?? 0,
        equipmentCondition: item.equipmentCondition,
        rentalOrderCount,
        rentedDays,
        maintenanceDays,
        rentalRevenue,
        maintenanceCost,
        netProfit,
        roiPct,
        utilizationPct,
      };
    })
    .sort((a, b) => b.netProfit - a.netProfit || b.rentalRevenue - a.rentalRevenue || a.serialNumber.localeCompare(b.serialNumber));

  const modelBuckets = new Map<number, ModelProfitabilityDTO & { utilSum: number }>();
  for (const unit of units) {
    const existing = modelBuckets.get(unit.plantEntryId) ?? {
      plantEntryId: unit.plantEntryId,
      plantName: unit.plantName,
      plantDescription: unit.plantDescription,
      unitCount: 0,
      rentedDays: 0,
      rentalRevenue: 0,
      maintenanceCost: 0,
      netProfit: 0,
      avgUtilizationPct: 0,
      utilSum: 0,
    };
    existing.unitCount += 1;
    existing.rentedDays += unit.rentedDays;
    existing.rentalRevenue += unit.rentalRevenue;
    existing.maintenanceCost += unit.maintenanceCost;
    existing.netProfit += unit.netProfit;
    existing.utilSum += unit.utilizationPct;
    modelBuckets.set(unit.plantEntryId, existing);
  }

  const models: ModelProfitabilityDTO[] = Array.from(modelBuckets.values())
    .map(({ utilSum, ...model }) => ({
      ...model,
      avgUtilizationPct: model.unitCount > 0 ? Math.round(utilSum / model.unitCount) : 0,
    }))
    .sort((a, b) => b.netProfit - a.netProfit || b.rentalRevenue - a.rentalRevenue);

  const totalRentalRevenue = units.reduce((sum, u) => sum + u.rentalRevenue, 0);
  const totalMaintenanceCost = units.reduce((sum, u) => sum + u.maintenanceCost, 0);
  const totalNetProfit = totalRentalRevenue - totalMaintenanceCost;
  const overallRoiPct =
    totalMaintenanceCost > 0
      ? Math.round(((totalRentalRevenue - totalMaintenanceCost) / totalMaintenanceCost) * 100)
      : null;
  const avgUtilizationPct =
    units.length > 0
      ? Math.round(units.reduce((sum, u) => sum + u.utilizationPct, 0) / units.length)
      : 0;
  const activeUnitCount = units.filter((u) => u.rentalOrderCount > 0 || u.maintenanceCost > 0).length;
  const topPerformer =
    units.length > 0 && units[0].netProfit > 0
      ? {
          serialNumber: units[0].serialNumber,
          plantName: units[0].plantName,
          netProfit: units[0].netProfit,
        }
      : null;

  return {
    windowDays,
    totalRentalRevenue,
    totalMaintenanceCost,
    totalNetProfit,
    overallRoiPct,
    avgUtilizationPct,
    activeUnitCount,
    topPerformer,
    units,
    models,
  };
}
