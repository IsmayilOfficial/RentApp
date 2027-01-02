import {
  CustomerNotification,
  DispatchStatus,
  EquipmentCondition,
  MaintenancePlan,
  MaintenanceTask,
  POStatus,
  PaymentMethod,
  PaymentRecord,
  PlantInventoryEntry,
  PlantInventoryItem,
  PlantReservation,
  PurchaseOrder,
  ReturnChecklistItem,
  StoreSnapshot,
  TypeOfWork,
} from '../types.js';

export function dateOffsetIso(daysFromToday: number): string {
  const now = new Date();
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysFromToday));
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateRentalDays(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const start = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const end = Date.UTC(ey, (em || 1) - 1, ed || 1);
  const diff = Math.floor((end - start) / (24 * 60 * 60 * 1000));
  return Math.max(1, diff + 1);
}

// In-memory store seeded with all 14 catalog plants from plants-dataset.sql
// plus full physical stock items, maintenance plans/tasks, and sample POs across all lifecycle states.
class InMemoryStore {
  entries: Map<number, PlantInventoryEntry> = new Map();
  items: Map<number, PlantInventoryItem> = new Map();
  reservations: Map<number, PlantReservation> = new Map();
  maintenancePlans: Map<number, MaintenancePlan> = new Map();
  maintenanceTasks: Map<number, MaintenanceTask> = new Map();
  purchaseOrders: Map<number, PurchaseOrder> = new Map();
  notifications: Map<number, CustomerNotification> = new Map();

  private nextEntryId = 15;
  private nextItemId = 26;
  private nextReservationId = 14;
  private nextPlanId = 5;
  private nextTaskId = 8;
  private nextPurchaseOrderId = 14;
  private nextNotificationId = 4;
  private nextPaymentId = 10;

  constructor() {
    this.seed();
  }

  private seed(): void {
    const entries: PlantInventoryEntry[] = [
      { id: 1, name: 'Mini excavator', description: '1.5 Tonne Mini excavator', price: 150 },
      { id: 2, name: 'Mini excavator', description: '3 Tonne Mini excavator', price: 200 },
      { id: 3, name: 'Midi excavator', description: '5 Tonne Midi excavator', price: 250 },
      { id: 4, name: 'Midi excavator', description: '8 Tonne Midi excavator', price: 300 },
      { id: 5, name: 'Maxi excavator', description: '15 Tonne Large excavator', price: 400 },
      { id: 6, name: 'Maxi excavator', description: '20 Tonne Large excavator', price: 450 },
      { id: 7, name: 'HS dumper', description: '1.5 Tonne Hi-Swivel Dumper', price: 150 },
      { id: 8, name: 'FT dumper', description: '2 Tonne Front Tip Dumper', price: 180 },
      { id: 9, name: 'FT dumper', description: '2 Tonne Front Tip Dumper (HD)', price: 200 },
      { id: 10, name: 'FT dumper', description: '2 Tonne Front Tip Dumper (Cab)', price: 300 },
      { id: 11, name: 'FT dumper', description: '3 Tonne Front Tip Dumper', price: 400 },
      { id: 12, name: 'Loader', description: 'Hewden Backhoe Loader', price: 200 },
      { id: 13, name: 'D-Truck', description: '15 Tonne Articulating Dump Truck', price: 250 },
      { id: 14, name: 'D-Truck', description: '30 Tonne Articulating Dump Truck', price: 300 },
    ];
    for (const entry of entries) {
      this.entries.set(entry.id, entry);
    }

    // Stocked physical items covering all 14 catalog plants
    const items: PlantInventoryItem[] = [
      { id: 1, plantInfoId: 1, serialNumber: 'A01', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 2, plantInfoId: 1, serialNumber: 'A02', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 3, plantInfoId: 2, serialNumber: 'A03', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 4, plantInfoId: 2, serialNumber: 'A04', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 5, plantInfoId: 3, serialNumber: 'B01', equipmentCondition: EquipmentCondition.UNSERVICEABLEREPAIRABLE },
      { id: 6, plantInfoId: 3, serialNumber: 'B02', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 7, plantInfoId: 4, serialNumber: 'B03', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 8, plantInfoId: 4, serialNumber: 'B04', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 9, plantInfoId: 5, serialNumber: 'C01', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 10, plantInfoId: 5, serialNumber: 'C02', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 11, plantInfoId: 6, serialNumber: 'C03', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 12, plantInfoId: 7, serialNumber: 'D01', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 13, plantInfoId: 7, serialNumber: 'D02', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 14, plantInfoId: 8, serialNumber: 'D03', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 15, plantInfoId: 8, serialNumber: 'D04', equipmentCondition: EquipmentCondition.UNSERVICEABLEINCOMPLETE },
      { id: 16, plantInfoId: 9, serialNumber: 'D05', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 17, plantInfoId: 10, serialNumber: 'D06', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 18, plantInfoId: 11, serialNumber: 'D07', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 19, plantInfoId: 11, serialNumber: 'D08', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 20, plantInfoId: 12, serialNumber: 'L01', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 21, plantInfoId: 12, serialNumber: 'L02', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 22, plantInfoId: 13, serialNumber: 'T01', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 23, plantInfoId: 13, serialNumber: 'T02', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 24, plantInfoId: 14, serialNumber: 'T03', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 25, plantInfoId: 14, serialNumber: 'T04', equipmentCondition: EquipmentCondition.UNSERVICEABLECONDEMNED },
    ];
    for (const item of items) {
      this.items.set(item.id, item);
    }

    const reservations: PlantReservation[] = [
      { id: 1, plantId: 1, schedule: { startDate: dateOffsetIso(2), endDate: dateOffsetIso(5) } },
      { id: 2, plantId: 9, schedule: { startDate: dateOffsetIso(4), endDate: dateOffsetIso(7) } },
      { id: 3, plantId: 20, schedule: { startDate: dateOffsetIso(0), endDate: dateOffsetIso(5) } },
      { id: 4, plantId: 22, schedule: { startDate: dateOffsetIso(10), endDate: dateOffsetIso(14) } },
      { id: 5, plantId: 12, schedule: { startDate: dateOffsetIso(-6), endDate: dateOffsetIso(-2) }, completed: true },
      // Historical completed reservations across prior months
      { id: 6, plantId: 3, schedule: { startDate: dateOffsetIso(-155), endDate: dateOffsetIso(-148) }, completed: true },
      { id: 7, plantId: 18, schedule: { startDate: dateOffsetIso(-142), endDate: dateOffsetIso(-137) }, completed: true },
      { id: 8, plantId: 10, schedule: { startDate: dateOffsetIso(-122), endDate: dateOffsetIso(-115) }, completed: true },
      { id: 9, plantId: 24, schedule: { startDate: dateOffsetIso(-96), endDate: dateOffsetIso(-88) }, completed: true },
      { id: 10, plantId: 7, schedule: { startDate: dateOffsetIso(-68), endDate: dateOffsetIso(-60) }, completed: true },
      { id: 11, plantId: 11, schedule: { startDate: dateOffsetIso(-56), endDate: dateOffsetIso(-50) }, completed: true },
      { id: 12, plantId: 17, schedule: { startDate: dateOffsetIso(-38), endDate: dateOffsetIso(-31) }, completed: true },
      { id: 13, plantId: 21, schedule: { startDate: dateOffsetIso(-27), endDate: dateOffsetIso(-21) }, completed: true },
    ];
    for (const res of reservations) {
      this.reservations.set(res.id, res);
    }

    const currentYear = new Date().getUTCFullYear();
    const plans: MaintenancePlan[] = [
      { id: 1, yearOfAction: currentYear - 1, plantId: 1 },
      { id: 2, yearOfAction: currentYear, plantId: 5 },
      { id: 3, yearOfAction: currentYear, plantId: 15 },
      { id: 4, yearOfAction: currentYear - 2, plantId: 20 },
    ];
    for (const plan of plans) {
      this.maintenancePlans.set(plan.id, plan);
    }

    const tasks: MaintenanceTask[] = [
      {
        id: 1,
        description: 'Hydraulic flush and full cleaning',
        typeOfWork: TypeOfWork.PREVENTIVE,
        schedule: { startDate: `${currentYear - 1}-06-11`, endDate: `${currentYear - 1}-06-12` },
        price: 180,
        planId: 1,
      },
      {
        id: 2,
        description: 'Engine mount replacement',
        typeOfWork: TypeOfWork.CORRECTIVE,
        schedule: { startDate: `${currentYear - 1}-06-15`, endDate: `${currentYear - 1}-06-22` },
        price: 1050,
        planId: 1,
      },
      {
        id: 3,
        description: 'Boom cylinder seal rebuild',
        typeOfWork: TypeOfWork.CORRECTIVE,
        schedule: { startDate: dateOffsetIso(1), endDate: dateOffsetIso(5) },
        price: 680,
        planId: 2,
      },
      {
        id: 4,
        description: 'Annual safety inspection and lubrication',
        typeOfWork: TypeOfWork.PREVENTIVE,
        schedule: { startDate: dateOffsetIso(-14), endDate: dateOffsetIso(-13) },
        price: 220,
        planId: 2,
      },
      {
        id: 5,
        description: 'Replace missing tipper lock pin',
        typeOfWork: TypeOfWork.OPERATIVE,
        schedule: { startDate: dateOffsetIso(2), endDate: dateOffsetIso(3) },
        price: 140,
        planId: 3,
      },
      {
        id: 6,
        description: 'Chassis pressure wash and filter service',
        typeOfWork: TypeOfWork.PREVENTIVE,
        schedule: { startDate: `${currentYear - 2}-04-02`, endDate: `${currentYear - 2}-04-03` },
        price: 160,
        planId: 4,
      },
      {
        id: 7,
        description: 'Rear axle differential overhaul',
        typeOfWork: TypeOfWork.CORRECTIVE,
        schedule: { startDate: `${currentYear - 2}-09-10`, endDate: `${currentYear - 2}-09-14` },
        price: 890,
        planId: 4,
      },
    ];
    for (const task of tasks) {
      this.maintenanceTasks.set(task.id, task);
    }

    const po1Start = dateOffsetIso(2);
    const po1End = dateOffsetIso(5);
    const po2Start = dateOffsetIso(4);
    const po2End = dateOffsetIso(7);
    const po3Start = dateOffsetIso(0);
    const po3End = dateOffsetIso(5);
    const po4Start = dateOffsetIso(10);
    const po4End = dateOffsetIso(14);
    const po5Start = dateOffsetIso(-6);
    const po5End = dateOffsetIso(-2);

    const makeClosedOrder = (
      id: number,
      resId: number,
      plantId: number,
      dailyRate: number,
      startOffset: number,
      endOffset: number,
      companyName: string,
      contactName: string,
      siteAddress: string,
      extra?: { dueDateOffset?: number; payments?: PaymentRecord[] }
    ): PurchaseOrder => {
      const startDate = dateOffsetIso(startOffset);
      const endDate = dateOffsetIso(endOffset);
      const total = calculateRentalDays(startDate, endDate) * dailyRate;
      const dueDate = dateOffsetIso(extra?.dueDateOffset ?? endOffset + 14);
      const payments: PaymentRecord[] = extra?.payments ?? [
        {
          id: id - 5,
          amount: total,
          paidAt: dateOffsetIso(endOffset + 5),
          method: PaymentMethod.BANK_TRANSFER,
          reference: `SEPA-${id}041`,
        },
      ];
      return {
        id,
        reservationIds: [resId],
        plantId,
        issueData: dateOffsetIso(startOffset - 2),
        baseRentalTotal: total,
        damageFeeTotal: 0,
        total,
        dueDate,
        payments,
        status: POStatus.CLOSED,
        period: { startDate, endDate },
        returnedAt: endDate,
        returnCondition: EquipmentCondition.SERVICEABLE,
        inspectionNotes: 'Returned in serviceable condition.',
        customer: {
          companyName,
          contactName,
          siteAddress,
        },
      };
    };

    const po3TotalSeed = calculateRentalDays(po3Start, po3End) * 200;
    const po5TotalSeed = calculateRentalDays(po5Start, po5End) * 150;

    const purchaseOrders: PurchaseOrder[] = [
      {
        id: 1,
        reservationIds: [1],
        plantId: 1,
        issueData: dateOffsetIso(-1),
        dueDate: dateOffsetIso(13),
        payments: [],
        dispatch: {
          status: DispatchStatus.SCHEDULED,
          deliveryWindow: '08:00–10:00',
          notes: 'Narrow gate entrance — call site contact on arrival.',
          updatedAt: `${dateOffsetIso(-1)}T09:00:00.000Z`,
        },
        total: calculateRentalDays(po1Start, po1End) * 150,
        status: POStatus.PENDING,
        period: { startDate: po1Start, endDate: po1End },
        customer: {
          companyName: 'NordBuild OÜ',
          contactName: 'Kalle Tamm',
          email: 'kalle@nordbuild.ee',
          phone: '+372 512 4890',
          siteAddress: 'Narva mnt 44, Tartu',
          reference: 'NB-2026-14',
        },
      },
      {
        id: 2,
        reservationIds: [2],
        plantId: 5,
        issueData: dateOffsetIso(-2),
        dueDate: dateOffsetIso(12),
        payments: [],
        dispatch: {
          status: DispatchStatus.EN_ROUTE,
          driverName: 'Andres Lepp',
          vehiclePlate: '482 BTR',
          deliveryWindow: '09:30–11:30',
          notes: 'Low-loader trailer carrying 15t excavator with hydraulic thumb.',
          updatedAt: `${dateOffsetIso(0)}T07:45:00.000Z`,
        },
        total: calculateRentalDays(po2Start, po2End) * 400,
        status: POStatus.PREALLOCATED,
        period: { startDate: po2Start, endDate: po2End },
        customer: {
          companyName: 'Harju Earthworks AS',
          contactName: 'Marten Kask',
          email: 'ops@harjuearthworks.ee',
          phone: '+372 509 7731',
          siteAddress: 'Paldiski mnt 112, Tallinn',
          reference: 'HE-908',
        },
      },
      {
        id: 3,
        reservationIds: [3],
        plantId: 12,
        issueData: dateOffsetIso(-4),
        dueDate: dateOffsetIso(10),
        payments: [
          {
            id: 9,
            amount: Math.round(po3TotalSeed / 2),
            paidAt: dateOffsetIso(-2),
            method: PaymentMethod.BANK_TRANSFER,
            reference: 'BRG-DEP-441',
            note: '50% dispatch deposit',
          },
        ],
        dispatch: {
          status: DispatchStatus.ON_SITE,
          driverName: 'Mikk Rebane',
          vehiclePlate: '917 MKV',
          deliveryWindow: '07:30–09:00',
          notes: 'Delivered to east laydown yard; signed by Liisa Saar.',
          updatedAt: `${dateOffsetIso(0)}T08:30:00.000Z`,
        },
        extensionRequest: {
          requestedStartDate: po3Start,
          requestedEndDate: dateOffsetIso(8),
          reason: 'Additional trench backfilling and compaction scheduled on east yard.',
          requestedAt: dateOffsetIso(0),
          status: 'PENDING',
        },
        total: po3TotalSeed,
        status: POStatus.OPEN,
        period: { startDate: po3Start, endDate: po3End },
        customer: {
          companyName: 'Baltic Roadway Group',
          contactName: 'Liisa Saar',
          email: 'liisa.saar@balticroadway.ee',
          phone: '+372 534 1120',
          siteAddress: 'Ringtee 19, Tartu',
          reference: 'BRG-441',
        },
      },
      {
        id: 4,
        reservationIds: [],
        plantId: 13,
        issueData: dateOffsetIso(-6),
        dueDate: dateOffsetIso(8),
        payments: [],
        total: calculateRentalDays(po4Start, po4End) * 250,
        status: POStatus.REJECTED,
        period: { startDate: po4Start, endDate: po4End },
        customer: {
          companyName: 'Pärnu Civil Contractors',
          contactName: 'Rasmus Sepp',
          email: 'rasmus@parnucivil.ee',
          siteAddress: 'Tallinna mnt 71, Pärnu',
        },
      },
      {
        id: 5,
        reservationIds: [5],
        plantId: 7,
        issueData: dateOffsetIso(-7),
        dueDate: dateOffsetIso(7),
        payments: [
          {
            id: 7,
            amount: po5TotalSeed,
            paidAt: dateOffsetIso(-1),
            method: PaymentMethod.CARD,
            reference: 'POS-9914',
            note: 'Paid on equipment return',
          },
        ],
        dispatch: {
          status: DispatchStatus.RETURNED,
          driverName: 'Mikk Rebane',
          vehiclePlate: '917 MKV',
          notes: 'Collected cleanly back to Tartu depot.',
          updatedAt: `${dateOffsetIso(-2)}T16:15:00.000Z`,
        },
        baseRentalTotal: po5TotalSeed,
        damageFeeTotal: 0,
        total: po5TotalSeed,
        status: POStatus.CLOSED,
        period: { startDate: po5Start, endDate: po5End },
        returnedAt: dateOffsetIso(-2),
        returnCondition: EquipmentCondition.SERVICEABLE,
        inspectionNotes: 'Returned clean with full fuel and intact swivel hydraulic lines.',
        returnInspection: {
          returnedAt: dateOffsetIso(-2),
          condition: EquipmentCondition.SERVICEABLE,
          fuelLevelPct: 100,
          engineHours: 412,
          damageFeeTotal: 0,
          inspectorName: 'Toomas Kask',
          notes: 'Returned clean with full fuel and intact swivel hydraulic lines.',
          checklist: [
            { id: 'hydraulics', label: 'Hydraulic lines & cylinders', status: 'PASS', fee: 0 },
            { id: 'engine', label: 'Engine oil, coolant & filters', status: 'PASS', fee: 0 },
            { id: 'undercarriage', label: 'Tracks, tyres & undercarriage', status: 'PASS', fee: 0 },
            { id: 'cab', label: 'Cab, glass, mirrors & safety lights', status: 'PASS', fee: 0 },
            { id: 'fuel', label: 'Fuel tank topped up', status: 'PASS', fee: 0 },
            { id: 'cleaning', label: 'Exterior wash & bucket/body cleaning', status: 'PASS', fee: 0 },
            { id: 'attachments', label: 'Attachments, pins & quick-coupler locks', status: 'PASS', fee: 0 },
          ] as ReturnChecklistItem[],
        },
        customer: {
          companyName: 'Tartu Infra Partners',
          contactName: 'Laura Mägi',
          email: 'laura@tartuinfra.ee',
          phone: '+372 556 3209',
          siteAddress: 'Riia 82, Tartu',
          reference: 'TIP-204',
        },
      },
      makeClosedOrder(6, 6, 2, 200, -155, -148, 'Viru Excavation OÜ', 'Andres Kukk', 'Rakvere tee 12, Rakvere'),
      makeClosedOrder(7, 7, 11, 400, -142, -137, 'NordBuild OÜ', 'Kalle Tamm', 'Narva mnt 44, Tartu'),
      makeClosedOrder(8, 8, 5, 400, -122, -115, 'Baltic Roadway Group', 'Liisa Saar', 'Ringtee 19, Tartu'),
      makeClosedOrder(9, 9, 14, 300, -96, -88, 'Harju Earthworks AS', 'Marten Kask', 'Paldiski mnt 112, Tallinn'),
      makeClosedOrder(10, 10, 4, 300, -68, -60, 'Tartu Infra Partners', 'Laura Mägi', 'Riia 82, Tartu'),
      makeClosedOrder(11, 11, 6, 450, -56, -50, 'Pärnu Civil Contractors', 'Rasmus Sepp', 'Tallinna mnt 71, Pärnu'),
      makeClosedOrder(12, 12, 10, 300, -38, -31, 'NordBuild OÜ', 'Kalle Tamm', 'Narva mnt 44, Tartu', {
        dueDateOffset: -14,
        payments: [],
      }),
      makeClosedOrder(13, 13, 12, 200, -27, -21, 'Viru Excavation OÜ', 'Andres Kukk', 'Rakvere tee 12, Rakvere', {
        dueDateOffset: -7,
        payments: [
          {
            id: 8,
            amount: 600,
            paidAt: dateOffsetIso(-18),
            method: PaymentMethod.BANK_TRANSFER,
            reference: 'VE-PART-13',
            note: 'Initial installment',
          },
        ],
      }),
    ];
    for (const po of purchaseOrders) {
      this.purchaseOrders.set(po.id, po);
    }

    const po2Total = calculateRentalDays(po2Start, po2End) * 400;
    const po3Total = calculateRentalDays(po3Start, po3End) * 200;
    const po5Total = calculateRentalDays(po5Start, po5End) * 150;

    const notifications: CustomerNotification[] = [
      {
        id: 1,
        poId: 5,
        eventType: 'CLOSED',
        title: 'PO-0005 closed and return inspection recorded',
        message: `HS dumper (D01) was returned on ${dateOffsetIso(-2)} in serviceable condition. Final total: EUR ${po5Total}.`,
        emailSubject: '[Rentit] Order PO-0005 Closed — HS dumper Return Complete',
        emailBody: [
          'Hello Laura Mägi,',
          '',
          'Your rental purchase order PO-0005 for Tartu Infra Partners has been returned and closed.',
          '',
          'Order Summary:',
          `- Equipment: HS dumper (1.5 Tonne Hi-Swivel Dumper)`,
          `- Assigned unit(s): D01`,
          `- Rental period: ${po5Start} to ${po5End}`,
          `- Return date: ${dateOffsetIso(-2)}`,
          '- Inspection condition: Serviceable',
          '- Inspection notes: Returned clean with full fuel and intact swivel hydraulic lines.',
          `- Final total: EUR ${po5Total}`,
          '',
          'Thank you for renting with Rentit.',
        ].join('\n'),
        recipientEmail: 'laura@tartuinfra.ee',
        companyName: 'Tartu Infra Partners',
        contactName: 'Laura Mägi',
        plantName: 'HS dumper',
        serialNumbers: ['D01'],
        total: po5Total,
        createdAt: `${dateOffsetIso(-2)}T16:30:00.000Z`,
        read: true,
      },
      {
        id: 2,
        poId: 3,
        eventType: 'ACCEPTED',
        title: 'PO-0003 accepted for active rental',
        message: `Loader (L01) is confirmed for Baltic Roadway Group from ${po3Start} to ${po3End}.`,
        emailSubject: '[Rentit] Order PO-0003 Accepted — Loader Ready',
        emailBody: [
          'Hello Liisa Saar,',
          '',
          'Your rental purchase order PO-0003 for Baltic Roadway Group has been accepted and is now open.',
          '',
          'Order Summary:',
          '- Equipment: Loader (Hewden Backhoe Loader)',
          '- Assigned unit(s): L01',
          `- Rental period: ${po3Start} to ${po3End}`,
          '- Site address: Ringtee 19, Tartu',
          `- Total rental fee: EUR ${po3Total}`,
          '',
          'Thank you for renting with Rentit.',
        ].join('\n'),
        recipientEmail: 'liisa.saar@balticroadway.ee',
        companyName: 'Baltic Roadway Group',
        contactName: 'Liisa Saar',
        plantName: 'Loader',
        serialNumbers: ['L01'],
        total: po3Total,
        createdAt: `${dateOffsetIso(-1)}T10:15:00.000Z`,
        read: false,
      },
      {
        id: 3,
        poId: 2,
        eventType: 'PREALLOCATED',
        title: 'PO-0002 preallocated to unit C01',
        message: `Maxi excavator (C01) has been preallocated for Harju Earthworks AS (${po2Start} to ${po2End}).`,
        emailSubject: '[Rentit] Order PO-0002 Preallocated — Maxi excavator Held',
        emailBody: [
          'Hello Marten Kask,',
          '',
          'A fleet unit has been preallocated for your rental purchase order PO-0002 (Harju Earthworks AS) pending final dispatch confirmation.',
          '',
          'Order Summary:',
          '- Equipment: Maxi excavator (15 Tonne Large excavator)',
          '- Preallocated unit(s): C01',
          `- Rental period: ${po2Start} to ${po2End}`,
          '- Site address: Paldiski mnt 112, Tallinn',
          `- Estimated total: EUR ${po2Total}`,
          '',
          'We will send a follow-up confirmation once dispatch acceptance is finalized.',
        ].join('\n'),
        recipientEmail: 'ops@harjuearthworks.ee',
        companyName: 'Harju Earthworks AS',
        contactName: 'Marten Kask',
        plantName: 'Maxi excavator',
        serialNumbers: ['C01'],
        total: po2Total,
        createdAt: `${dateOffsetIso(0)}T08:45:00.000Z`,
        read: false,
      },
    ];
    for (const notification of notifications) {
      this.notifications.set(notification.id, notification);
    }
  }

  allocateEntryId(): number {
    return this.nextEntryId++;
  }

  allocateItemId(): number {
    return this.nextItemId++;
  }

  allocateReservationId(): number {
    return this.nextReservationId++;
  }

  allocatePlanId(): number {
    return this.nextPlanId++;
  }

  allocateTaskId(): number {
    return this.nextTaskId++;
  }

  allocatePurchaseOrderId(): number {
    return this.nextPurchaseOrderId++;
  }

  allocateNotificationId(): number {
    return this.nextNotificationId++;
  }

  allocatePaymentId(): number {
    return this.nextPaymentId++;
  }

  exportSnapshot(): StoreSnapshot {
    return {
      version: 1,
      savedAt: new Date().toISOString(),
      entries: Array.from(this.entries.values()),
      items: Array.from(this.items.values()),
      reservations: Array.from(this.reservations.values()),
      maintenancePlans: Array.from(this.maintenancePlans.values()),
      maintenanceTasks: Array.from(this.maintenanceTasks.values()),
      purchaseOrders: Array.from(this.purchaseOrders.values()),
      notifications: Array.from(this.notifications.values()),
      counters: {
        nextEntryId: this.nextEntryId,
        nextItemId: this.nextItemId,
        nextReservationId: this.nextReservationId,
        nextPlanId: this.nextPlanId,
        nextTaskId: this.nextTaskId,
        nextPurchaseOrderId: this.nextPurchaseOrderId,
        nextNotificationId: this.nextNotificationId,
        nextPaymentId: this.nextPaymentId,
      },
    };
  }

  importSnapshot(snapshot: StoreSnapshot): void {
    this.entries = new Map(snapshot.entries.map((entry) => [entry.id, entry]));
    this.items = new Map(snapshot.items.map((item) => [item.id, item]));
    this.reservations = new Map(snapshot.reservations.map((res) => [res.id, res]));
    this.maintenancePlans = new Map(snapshot.maintenancePlans.map((plan) => [plan.id, plan]));
    this.maintenanceTasks = new Map(snapshot.maintenanceTasks.map((task) => [task.id, task]));
    this.purchaseOrders = new Map(snapshot.purchaseOrders.map((po) => [po.id, po]));
    this.notifications = new Map(snapshot.notifications.map((note) => [note.id, note]));

    const maxId = (keys: Iterable<number>, floor: number) => {
      let max = floor - 1;
      for (const k of keys) {
        if (typeof k === 'number' && k > max) max = k;
      }
      return max + 1;
    };

    const paymentIds: number[] = [];
    for (const po of this.purchaseOrders.values()) {
      for (const payment of po.payments ?? []) {
        paymentIds.push(payment.id);
      }
    }

    const c = snapshot.counters;
    this.nextEntryId = Math.max(c?.nextEntryId ?? 1, maxId(this.entries.keys(), 1));
    this.nextItemId = Math.max(c?.nextItemId ?? 1, maxId(this.items.keys(), 1));
    this.nextReservationId = Math.max(c?.nextReservationId ?? 1, maxId(this.reservations.keys(), 1));
    this.nextPlanId = Math.max(c?.nextPlanId ?? 1, maxId(this.maintenancePlans.keys(), 1));
    this.nextTaskId = Math.max(c?.nextTaskId ?? 1, maxId(this.maintenanceTasks.keys(), 1));
    this.nextPurchaseOrderId = Math.max(
      c?.nextPurchaseOrderId ?? 1,
      maxId(this.purchaseOrders.keys(), 1)
    );
    this.nextNotificationId = Math.max(
      c?.nextNotificationId ?? 1,
      maxId(this.notifications.keys(), 1)
    );
    this.nextPaymentId = Math.max(c?.nextPaymentId ?? 1, maxId(paymentIds, 1));
  }

  resetToSeed(): StoreSnapshot {
    this.entries.clear();
    this.items.clear();
    this.reservations.clear();
    this.maintenancePlans.clear();
    this.maintenanceTasks.clear();
    this.purchaseOrders.clear();
    this.notifications.clear();

    this.nextEntryId = 15;
    this.nextItemId = 26;
    this.nextReservationId = 14;
    this.nextPlanId = 5;
    this.nextTaskId = 8;
    this.nextPurchaseOrderId = 14;
    this.nextNotificationId = 4;
    this.nextPaymentId = 10;

    this.seed();
    return this.exportSnapshot();
  }
}

export const store = new InMemoryStore();
