import { store } from '../data/store.js';
import {
  BusinessPeriod,
  EquipmentCondition,
  PlantInventoryEntry,
  PlantInventoryEntryDTO,
  PlantInventoryItem,
  PlantInventoryItemDTO,
  ValidationError,
} from '../types.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseIsoDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1));
}

function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function diffInDays(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY);
}

export function isReservedDuring(
  plantItemId: number,
  period: BusinessPeriod,
  excludeReservationIds?: Set<number>
): boolean {
  for (const res of store.reservations.values()) {
    if (res.completed) continue;
    if (excludeReservationIds?.has(res.id)) continue;
    if (res.plantId !== plantItemId) continue;
    if (period.startDate <= res.schedule.endDate && period.endDate >= res.schedule.startDate) {
      return true;
    }
  }
  return false;
}

function isItemEligibleForPeriod(item: PlantInventoryItem, period: BusinessPeriod): boolean {
  if (item.equipmentCondition === EquipmentCondition.UNSERVICEABLECONDEMNED) return false;
  if (isReservedDuring(item.id, period)) return false;

  if (item.equipmentCondition === EquipmentCondition.SERVICEABLE) {
    return true;
  }

  const start = parseIsoDate(period.startDate);
  const today = todayUtc();
  const plans = Array.from(store.maintenancePlans.values()).filter((p) => p.plantId === item.id);
  const planIds = new Set(plans.map((p) => p.id));
  const tasks = Array.from(store.maintenanceTasks.values()).filter((t) => planIds.has(t.planId));
  return (
    diffInDays(today, start) >= 21 &&
    tasks.some((t) => diffInDays(parseIsoDate(t.schedule.startDate), start) >= 7)
  );
}

export function toEntryDTO(
  entry: PlantInventoryEntry,
  baseUrl = '',
  period?: BusinessPeriod
): PlantInventoryEntryDTO {
  const items = Array.from(store.items.values()).filter((i) => i.plantInfoId === entry.id);
  const serviceableUnits = items.filter(
    (i) => i.equipmentCondition === EquipmentCondition.SERVICEABLE
  ).length;
  const availableUnits = period
    ? items.filter((i) => isItemEligibleForPeriod(i, period)).length
    : serviceableUnits;

  return {
    _id: entry.id,
    name: entry.name,
    description: entry.description,
    price: entry.price,
    totalUnits: items.length,
    serviceableUnits,
    availableUnits,
    _links: {
      self: { href: `${baseUrl}/api/sales/plants/${entry.id}` },
    },
  };
}

export function toItemDTO(item: PlantInventoryItem, baseUrl = ''): PlantInventoryItemDTO {
  const entry = store.entries.get(item.plantInfoId);
  const activeReservations = Array.from(store.reservations.values()).filter(
    (r) => !r.completed && r.plantId === item.id
  ).length;

  return {
    _id: item.id,
    name: entry?.name ?? '',
    description: entry?.description ?? '',
    price: entry?.price ?? 0,
    serialNumber: item.serialNumber,
    equipmentCondition: item.equipmentCondition,
    plantEntry_Id: item.plantInfoId,
    activeReservations,
    _links: {
      self: { href: `${baseUrl}/api/sales/findapplicableplants?entryId=${item.plantInfoId}` },
    },
  };
}

export function findAvailableItems(entryIdOrName: number | string, period: BusinessPeriod): PlantInventoryItem[] {
  const result: PlantInventoryItem[] = [];

  for (const item of store.items.values()) {
    const entry = store.entries.get(item.plantInfoId);
    if (!entry) continue;

    if (typeof entryIdOrName === 'number') {
      if (entry.id !== entryIdOrName) continue;
    } else if (!entry.name.toLowerCase().includes(entryIdOrName.toLowerCase())) {
      continue;
    }

    if (!isItemEligibleForPeriod(item, period)) continue;
    result.push(item);
  }

  return result;
}

export function findApplicablePlants(
  entryId: number,
  period: BusinessPeriod,
  baseUrl = ''
): PlantInventoryItemDTO[] {
  const result: PlantInventoryItemDTO[] = [];

  for (const item of store.items.values()) {
    if (item.plantInfoId !== entryId) continue;
    if (item.equipmentCondition === EquipmentCondition.UNSERVICEABLECONDEMNED) continue;
    if (isReservedDuring(item.id, period)) continue;
    result.push(toItemDTO(item, baseUrl));
  }

  return result;
}

export function findAvailablePlants(
  name: string,
  period: BusinessPeriod,
  baseUrl = ''
): PlantInventoryEntryDTO[] {
  const normalized = (name ?? '').trim().toLowerCase();
  const matchingEntries = new Map<number, PlantInventoryEntry>();

  for (const item of store.items.values()) {
    const entry = store.entries.get(item.plantInfoId);
    if (!entry) continue;
    if (
      normalized &&
      !entry.name.toLowerCase().includes(normalized) &&
      !entry.description.toLowerCase().includes(normalized)
    ) {
      continue;
    }
    if (!isItemEligibleForPeriod(item, period)) continue;
    matchingEntries.set(entry.id, entry);
  }

  return Array.from(matchingEntries.values())
    .sort((a, b) => a.id - b.id)
    .map((entry) => toEntryDTO(entry, baseUrl, period));
}

// Catalog CRUD
export function listCatalogEntries(baseUrl = ''): PlantInventoryEntryDTO[] {
  return Array.from(store.entries.values())
    .sort((a, b) => a.id - b.id)
    .map((entry) => toEntryDTO(entry, baseUrl));
}

export function createCatalogEntry(
  input: { name?: string; description?: string; price?: number },
  baseUrl = ''
): PlantInventoryEntryDTO {
  const name = (input.name ?? '').trim();
  const description = (input.description ?? '').trim();
  const price = Number(input.price);

  if (!name) throw new ValidationError('Plant name is required');
  if (!description) throw new ValidationError('Plant description is required');
  if (!Number.isFinite(price) || price <= 0) {
    throw new ValidationError('Daily price must be a positive number');
  }

  const entry: PlantInventoryEntry = {
    id: store.allocateEntryId(),
    name,
    description,
    price,
  };
  store.entries.set(entry.id, entry);
  return toEntryDTO(entry, baseUrl);
}

export function updateCatalogEntry(
  id: number,
  input: { name?: string; description?: string; price?: number },
  baseUrl = ''
): PlantInventoryEntryDTO {
  const existing = store.entries.get(id);
  if (!existing) throw new ValidationError('Catalog entry not found', 404);

  const name = input.name !== undefined ? input.name.trim() : existing.name;
  const description = input.description !== undefined ? input.description.trim() : existing.description;
  const price = input.price !== undefined ? Number(input.price) : existing.price;

  if (!name) throw new ValidationError('Plant name is required');
  if (!description) throw new ValidationError('Plant description is required');
  if (!Number.isFinite(price) || price <= 0) {
    throw new ValidationError('Daily price must be a positive number');
  }

  const updated: PlantInventoryEntry = { id, name, description, price };
  store.entries.set(id, updated);
  return toEntryDTO(updated, baseUrl);
}

export function deleteCatalogEntry(id: number): void {
  const existing = store.entries.get(id);
  if (!existing) throw new ValidationError('Catalog entry not found', 404);

  const hasOrders = Array.from(store.purchaseOrders.values()).some((po) => po.plantId === id);
  if (hasOrders) {
    throw new ValidationError('Cannot delete a catalog plant referenced by purchase orders', 409);
  }

  for (const item of Array.from(store.items.values())) {
    if (item.plantInfoId === id) {
      store.items.delete(item.id);
    }
  }
  store.entries.delete(id);
}

// Physical Fleet Item CRUD
export function listInventoryItems(baseUrl = ''): PlantInventoryItemDTO[] {
  return Array.from(store.items.values())
    .sort((a, b) => a.serialNumber.localeCompare(b.serialNumber))
    .map((item) => toItemDTO(item, baseUrl));
}

export function createInventoryItem(
  input: { plantEntry_Id?: number; serialNumber?: string; equipmentCondition?: EquipmentCondition },
  baseUrl = ''
): PlantInventoryItemDTO {
  const plantInfoId = Number(input.plantEntry_Id);
  const serialNumber = (input.serialNumber ?? '').trim().toUpperCase();
  const equipmentCondition = input.equipmentCondition ?? EquipmentCondition.SERVICEABLE;

  if (!store.entries.has(plantInfoId)) {
    throw new ValidationError('Valid catalog plant entry is required');
  }
  if (!serialNumber) {
    throw new ValidationError('Serial number is required');
  }
  const duplicate = Array.from(store.items.values()).some(
    (i) => i.serialNumber.toUpperCase() === serialNumber
  );
  if (duplicate) {
    throw new ValidationError(`Serial number ${serialNumber} already exists`, 409);
  }
  if (!Object.values(EquipmentCondition).includes(equipmentCondition)) {
    throw new ValidationError('Invalid equipment condition');
  }

  const item: PlantInventoryItem = {
    id: store.allocateItemId(),
    plantInfoId,
    serialNumber,
    equipmentCondition,
  };
  store.items.set(item.id, item);
  return toItemDTO(item, baseUrl);
}

export function updateInventoryItem(
  id: number,
  input: { plantEntry_Id?: number; serialNumber?: string; equipmentCondition?: EquipmentCondition },
  baseUrl = ''
): PlantInventoryItemDTO {
  const existing = store.items.get(id);
  if (!existing) throw new ValidationError('Inventory item not found', 404);

  const plantInfoId =
    input.plantEntry_Id !== undefined ? Number(input.plantEntry_Id) : existing.plantInfoId;
  const serialNumber =
    input.serialNumber !== undefined ? input.serialNumber.trim().toUpperCase() : existing.serialNumber;
  const equipmentCondition =
    input.equipmentCondition !== undefined ? input.equipmentCondition : existing.equipmentCondition;

  if (!store.entries.has(plantInfoId)) {
    throw new ValidationError('Valid catalog plant entry is required');
  }
  if (!serialNumber) {
    throw new ValidationError('Serial number is required');
  }
  const duplicate = Array.from(store.items.values()).some(
    (i) => i.id !== id && i.serialNumber.toUpperCase() === serialNumber
  );
  if (duplicate) {
    throw new ValidationError(`Serial number ${serialNumber} already exists`, 409);
  }
  if (!Object.values(EquipmentCondition).includes(equipmentCondition)) {
    throw new ValidationError('Invalid equipment condition');
  }

  const updated: PlantInventoryItem = { id, plantInfoId, serialNumber, equipmentCondition };
  store.items.set(id, updated);
  return toItemDTO(updated, baseUrl);
}
