import excavatorImg from '../assets/images/plant_excavator_1798442045361.jpg';
import dumperImg from '../assets/images/plant_dumper_1798442045873.jpg';
import loaderImg from '../assets/images/plant_loader_1798442047914.jpg';
import dumptruckImg from '../assets/images/plant_dumptruck_1798442045694.jpg';
import { EquipmentCondition, POStatus, TypeOfWork } from '../types';

export function getPlantImage(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('d-truck') || lower.includes('dump truck') || lower.includes('truck')) {
    return dumptruckImg;
  }
  if (lower.includes('loader')) {
    return loaderImg;
  }
  if (lower.includes('dumper')) {
    return dumperImg;
  }
  return excavatorImg;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(days: number): string {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateRentalDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate || startDate > endDate) return 0;
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const start = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const end = Date.UTC(ey, (em || 1) - 1, ed || 1);
  return Math.max(1, Math.floor((end - start) / (24 * 60 * 60 * 1000)) + 1);
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatStatusLabel(status: POStatus): string {
  switch (status) {
    case POStatus.PENDING:
      return 'Pending';
    case POStatus.PREALLOCATED:
      return 'Preallocated';
    case POStatus.OPEN:
      return 'Open';
    case POStatus.CLOSED:
      return 'Closed';
    case POStatus.REJECTED:
      return 'Rejected';
  }
}

export function getStatusTextClass(status: POStatus): string {
  switch (status) {
    case POStatus.OPEN:
      return 'text-emerald-700';
    case POStatus.PREALLOCATED:
      return 'text-amber-700';
    case POStatus.PENDING:
      return 'text-slate-700';
    case POStatus.REJECTED:
      return 'text-red-700';
    default:
      return 'text-slate-500';
  }
}

export function formatConditionLabel(condition: EquipmentCondition): string {
  switch (condition) {
    case EquipmentCondition.SERVICEABLE:
      return 'Serviceable';
    case EquipmentCondition.UNSERVICEABLEREPAIRABLE:
      return 'Repairable';
    case EquipmentCondition.UNSERVICEABLEINCOMPLETE:
      return 'Incomplete';
    case EquipmentCondition.UNSERVICEABLECONDEMNED:
      return 'Condemned';
  }
}

export function getConditionTextClass(condition: EquipmentCondition): string {
  switch (condition) {
    case EquipmentCondition.SERVICEABLE:
      return 'text-emerald-700';
    case EquipmentCondition.UNSERVICEABLEREPAIRABLE:
      return 'text-amber-700';
    case EquipmentCondition.UNSERVICEABLEINCOMPLETE:
      return 'text-amber-700';
    case EquipmentCondition.UNSERVICEABLECONDEMNED:
      return 'text-red-700';
  }
}

export function formatWorkType(type: TypeOfWork): string {
  switch (type) {
    case TypeOfWork.PREVENTIVE:
      return 'Preventive';
    case TypeOfWork.CORRECTIVE:
      return 'Corrective';
    case TypeOfWork.OPERATIVE:
      return 'Operative';
  }
}
