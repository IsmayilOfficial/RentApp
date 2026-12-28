import { store } from '../data/store.js';
import {
  BusinessPeriod,
  EquipmentCondition,
  PlantInventoryEntry,
  PlantInventoryEntryDTO,
  PlantInventoryItem,
  PlantInventoryItemDTO,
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

function isReservedDuring(plantItemId: number, period: BusinessPeriod): boolean {
  for (const res of store.reservations.values()) {
    if (res.plantId !== plantItemId) continue;
    // Matches JPQL: ?2 < pr.schedule.endDate and ?3 > pr.schedule.startDate
    if (period.startDate < res.schedule.endDate && period.endDate > res.schedule.startDate) {
      return true;
    }
  }
  return false;
}

export function toEntryDTO(entry: PlantInventoryEntry, baseUrl = ''): PlantInventoryEntryDTO {
  return {
    _id: entry.id,
    name: entry.name,
    description: entry.description,
    price: entry.price,
    _links: {
      self: { href: `${baseUrl}/api/sales/plants/${entry.id}` },
    },
  };
}

export function toItemDTO(item: PlantInventoryItem, baseUrl = ''): PlantInventoryItemDTO {
  const entry = store.entries.get(item.plantInfoId);
  return {
    _id: item.id,
    name: entry?.name ?? '',
    description: entry?.description ?? '',
    price: entry?.price ?? 0,
    serialNumber: item.serialNumber,
    equipmentCondition: item.equipmentCondition,
    plantEntry_Id: item.plantInfoId,
    _links: {
      self: { href: `${baseUrl}/api/sales/findapplicableplants?entryId=${item.plantInfoId}` },
    },
  };
}

export function findAvailableItems(name: string, period: BusinessPeriod): PlantInventoryItem[] {
  const normalized = name.toLowerCase();
  const result: PlantInventoryItem[] = [];

  for (const item of store.items.values()) {
    const entry = store.entries.get(item.plantInfoId);
    if (!entry) continue;
    if (!entry.name.toLowerCase().includes(normalized)) continue;
    if (isReservedDuring(item.id, period)) continue;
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
  const normalized = (name ?? '').toLowerCase();
  const start = parseIsoDate(period.startDate);
  const today = todayUtc();
  const matchingEntries = new Map<number, PlantInventoryEntry>();

  for (const item of store.items.values()) {
    const entry = store.entries.get(item.plantInfoId);
    if (!entry) continue;
    if (!entry.name.toLowerCase().includes(normalized)) continue;
    if (item.equipmentCondition === EquipmentCondition.UNSERVICEABLECONDEMNED) continue;

    if (item.equipmentCondition === EquipmentCondition.SERVICEABLE) {
      matchingEntries.set(entry.id, entry);
      continue;
    }

    // Matches JPQL maintenance check for repairable/incomplete items
    const plans = Array.from(store.maintenancePlans.values()).filter((p) => p.plantId === item.id);
    const planIds = new Set(plans.map((p) => p.id));
    const tasks = Array.from(store.maintenanceTasks.values()).filter((t) => planIds.has(t.planId));
    const eligible =
      diffInDays(today, start) >= 21 &&
      tasks.some((t) => diffInDays(parseIsoDate(t.schedule.startDate), start) >= 7);

    if (eligible) {
      matchingEntries.set(entry.id, entry);
    }
  }

  return Array.from(matchingEntries.values()).map((entry) => toEntryDTO(entry, baseUrl));
}
