import excavatorImg from '../assets/images/plant_excavator_1798442045361.jpg';
import dumperImg from '../assets/images/plant_dumper_1798442045873.jpg';
import loaderImg from '../assets/images/plant_loader_1798442047914.jpg';
import dumptruckImg from '../assets/images/plant_dumptruck_1798442045694.jpg';
import {
  DispatchStatus,
  EquipmentCondition,
  POStatus,
  PaymentMethod,
  PaymentStatus,
  TypeOfWork,
} from '../types';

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

export function addDaysIso(days: number, baseIso?: string): string {
  let baseUtc: number;
  if (baseIso) {
    const [by, bm, bd] = baseIso.split('-').map(Number);
    baseUtc = Date.UTC(by, (bm || 1) - 1, bd || 1);
  } else {
    const now = new Date();
    baseUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }
  const target = new Date(baseUtc + days * 24 * 60 * 60 * 1000);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const start = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const end = Date.UTC(ey, (em || 1) - 1, ed || 1);
  return Math.floor((end - start) / (24 * 60 * 60 * 1000));
}

export function calculateRentalDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate || startDate > endDate) return 0;
  return Math.max(1, diffDaysIso(startDate, endDate) + 1);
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
    case POStatus.CLOSED:
      return 'text-slate-600';
    case POStatus.REJECTED:
      return 'text-red-700';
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

export function formatPaymentStatusLabel(status: PaymentStatus, isOverdue = false): string {
  if (isOverdue) return 'Overdue';
  switch (status) {
    case PaymentStatus.PAID:
      return 'Paid';
    case PaymentStatus.PARTIAL:
      return 'Partial';
    case PaymentStatus.UNPAID:
      return 'Unpaid';
  }
}

export function getPaymentStatusTextClass(status: PaymentStatus, isOverdue = false): string {
  if (isOverdue) return 'text-red-700';
  switch (status) {
    case PaymentStatus.PAID:
      return 'text-emerald-700';
    case PaymentStatus.PARTIAL:
      return 'text-amber-700';
    case PaymentStatus.UNPAID:
      return 'text-slate-600';
  }
}

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case PaymentMethod.BANK_TRANSFER:
      return 'Bank transfer';
    case PaymentMethod.CARD:
      return 'Card';
    case PaymentMethod.CASH:
      return 'Cash';
    case PaymentMethod.CHECK:
      return 'Check';
  }
}

export function formatDispatchStatusLabel(status: DispatchStatus): string {
  switch (status) {
    case DispatchStatus.SCHEDULED:
      return 'Scheduled';
    case DispatchStatus.EN_ROUTE:
      return 'En route';
    case DispatchStatus.ON_SITE:
      return 'On site';
    case DispatchStatus.PICKUP_SCHEDULED:
      return 'Pickup scheduled';
    case DispatchStatus.RETURNED:
      return 'Returned';
  }
}

export function getDispatchStatusTextClass(status: DispatchStatus): string {
  switch (status) {
    case DispatchStatus.SCHEDULED:
      return 'text-slate-700';
    case DispatchStatus.EN_ROUTE:
      return 'text-amber-700';
    case DispatchStatus.ON_SITE:
      return 'text-emerald-700';
    case DispatchStatus.PICKUP_SCHEDULED:
      return 'text-amber-800';
    case DispatchStatus.RETURNED:
      return 'text-slate-500';
  }
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | undefined | null)[][]
): void {
  const escapeCell = (val: string | number | undefined | null): string => {
    const str = val === undefined || val === null ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
