import { store } from '../data/store.js';
import {
  CustomerNotification,
  EquipmentCondition,
  NotificationEventType,
  PurchaseOrder,
  ValidationError,
} from '../types.js';

function formatPoCode(id: number): string {
  return `PO-${String(id).padStart(4, '0')}`;
}

function formatConditionLabel(condition?: EquipmentCondition): string {
  switch (condition) {
    case EquipmentCondition.SERVICEABLE:
      return 'Serviceable';
    case EquipmentCondition.UNSERVICEABLEREPAIRABLE:
      return 'Unserviceable (Repairable)';
    case EquipmentCondition.UNSERVICEABLEINCOMPLETE:
      return 'Unserviceable (Incomplete)';
    case EquipmentCondition.UNSERVICEABLECONDEMNED:
      return 'Unserviceable (Condemned)';
    default:
      return 'Serviceable';
  }
}

function resolveSerialNumbers(po: PurchaseOrder): string[] {
  const liveSerials = po.reservationIds
    .map((resId) => {
      const res = store.reservations.get(resId);
      if (!res) return null;
      return store.items.get(res.plantId)?.serialNumber ?? null;
    })
    .filter((serial): serial is string => serial !== null);

  if (liveSerials.length > 0) return liveSerials;
  return (po.allocatedSummary ?? []).map((item) => item.serialNumber);
}

export function emitOrderStatusNotification(
  po: PurchaseOrder,
  eventType: NotificationEventType
): CustomerNotification {
  const poCode = formatPoCode(po.id);
  const plant = store.entries.get(po.plantId);
  const plantName = plant?.name ?? `Plant #${po.plantId}`;
  const plantDesc = plant?.description ?? plantName;
  const serialNumbers = resolveSerialNumbers(po);
  const serialLabel = serialNumbers.length > 0 ? serialNumbers.join(', ') : 'Unassigned';
  const contactName = po.customer.contactName || 'Customer';
  const companyName = po.customer.companyName || 'Customer';
  const recipientEmail = po.customer.email ?? null;
  const periodLabel = `${po.period.startDate} to ${po.period.endDate}`;

  let title = '';
  let message = '';
  let emailSubject = '';
  let emailBody = '';

  if (eventType === 'PREALLOCATED') {
    title = `${poCode} preallocated to unit ${serialLabel}`;
    message = `${plantName} (${serialLabel}) has been preallocated for ${companyName} (${periodLabel}).`;
    emailSubject = `[Rentit] Order ${poCode} Preallocated — ${plantName} Held`;
    emailBody = [
      `Hello ${contactName},`,
      '',
      `A fleet unit has been preallocated for your rental purchase order ${poCode} (${companyName}) pending final dispatch confirmation.`,
      '',
      'Order Summary:',
      `- Equipment: ${plantName} (${plantDesc})`,
      `- Preallocated unit(s): ${serialLabel}`,
      `- Rental period: ${periodLabel}`,
      `- Site address: ${po.customer.siteAddress}`,
      `- Estimated total: EUR ${po.total}`,
      '',
      'We will send a follow-up confirmation once dispatch acceptance is finalized.',
    ].join('\n');
  } else if (eventType === 'ACCEPTED') {
    title = `${poCode} accepted for active rental`;
    message = `${plantName} (${serialLabel}) is confirmed for ${companyName} from ${periodLabel}.`;
    emailSubject = `[Rentit] Order ${poCode} Accepted — ${plantName} Ready`;
    emailBody = [
      `Hello ${contactName},`,
      '',
      `Your rental purchase order ${poCode} for ${companyName} has been accepted and is now open.`,
      '',
      'Order Summary:',
      `- Equipment: ${plantName} (${plantDesc})`,
      `- Assigned unit(s): ${serialLabel}`,
      `- Rental period: ${periodLabel}`,
      `- Site address: ${po.customer.siteAddress}`,
      `- Total rental fee: EUR ${po.total}`,
      '',
      'Thank you for renting with Rentit.',
    ].join('\n');
  } else {
    const conditionLabel = formatConditionLabel(po.returnCondition);
    const returnDate = po.returnedAt ?? po.period.endDate;
    const inspection = po.returnInspection;
    const damageFeeTotal = inspection?.damageFeeTotal ?? po.damageFeeTotal ?? 0;
    const baseRentalTotal = po.baseRentalTotal ?? Math.max(0, po.total - damageFeeTotal);
    const flaggedItems = (inspection?.checklist ?? []).filter((item) => item.status === 'ISSUE');

    title =
      damageFeeTotal > 0
        ? `${poCode} closed with EUR ${damageFeeTotal} in inspection fees`
        : `${poCode} closed and return inspection recorded`;
    message =
      damageFeeTotal > 0
        ? `${plantName} (${serialLabel}) was returned on ${returnDate} (${conditionLabel}) with ${flaggedItems.length} flagged ${flaggedItems.length === 1 ? 'item' : 'items'}. Final total: EUR ${po.total} (incl. EUR ${damageFeeTotal} fees).`
        : `${plantName} (${serialLabel}) was returned on ${returnDate} (${conditionLabel}). Final total: EUR ${po.total}.`;
    emailSubject = `[Rentit] Order ${poCode} Closed — ${plantName} Return Complete`;
    emailBody = [
      `Hello ${contactName},`,
      '',
      `Your rental purchase order ${poCode} for ${companyName} has been returned and closed.`,
      '',
      'Order Summary:',
      `- Equipment: ${plantName} (${plantDesc})`,
      `- Assigned unit(s): ${serialLabel}`,
      `- Rental period: ${periodLabel}`,
      `- Return date: ${returnDate}`,
      `- Inspection condition: ${conditionLabel}`,
      ...(inspection?.inspectorName ? [`- Inspector: ${inspection.inspectorName}`] : []),
      ...(inspection ? [`- Fuel level: ${inspection.fuelLevelPct}%`] : []),
      ...(inspection?.engineHours !== undefined
        ? [`- Engine meter hours: ${inspection.engineHours} hrs`]
        : []),
      ...(flaggedItems.length > 0
        ? [
            '',
            'Inspection Charges:',
            ...flaggedItems.map(
              (item) =>
                `- ${item.label}: EUR ${item.fee}${item.note ? ` (${item.note})` : ''}`
            ),
            '',
          ]
        : []),
      ...(po.inspectionNotes ? [`- Inspection notes: ${po.inspectionNotes}`] : []),
      `- Base rental subtotal: EUR ${baseRentalTotal}`,
      ...(damageFeeTotal > 0 ? [`- Damage & service fees: EUR ${damageFeeTotal}`] : []),
      `- Final total: EUR ${po.total}`,
      '',
      'Thank you for renting with Rentit.',
    ].join('\n');
  }

  const notification: CustomerNotification = {
    id: store.allocateNotificationId(),
    poId: po.id,
    eventType,
    title,
    message,
    emailSubject,
    emailBody,
    recipientEmail,
    companyName,
    contactName,
    plantName,
    serialNumbers,
    total: po.total,
    createdAt: new Date().toISOString(),
    read: false,
  };

  store.notifications.set(notification.id, notification);
  return notification;
}

export function listCustomerNotifications(): CustomerNotification[] {
  return Array.from(store.notifications.values()).sort((a, b) => {
    const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (!Number.isNaN(timeDiff) && timeDiff !== 0) return timeDiff;
    return b.id - a.id;
  });
}

export function markNotificationRead(id: number): CustomerNotification {
  const existing = store.notifications.get(id);
  if (!existing) {
    throw new ValidationError('Notification not found', 404);
  }
  const updated: CustomerNotification = { ...existing, read: true };
  store.notifications.set(id, updated);
  return updated;
}

export function markAllNotificationsRead(): {
  updatedCount: number;
  notifications: CustomerNotification[];
} {
  let updatedCount = 0;
  for (const [id, item] of store.notifications.entries()) {
    if (!item.read) {
      store.notifications.set(id, { ...item, read: true });
      updatedCount += 1;
    }
  }
  return {
    updatedCount,
    notifications: listCustomerNotifications(),
  };
}
