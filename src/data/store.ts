import {
  EquipmentCondition,
  MaintenancePlan,
  MaintenanceTask,
  PlantInventoryEntry,
  PlantInventoryItem,
  PlantReservation,
  PurchaseOrder,
  TypeOfWork,
} from '../types.js';

// In-memory store seeded directly from /master/src/test/resources/plants-dataset.sql
// Replaces H2 / PostgreSQL JPA repositories for the Node.js runtime.
class InMemoryStore {
  entries: Map<number, PlantInventoryEntry> = new Map();
  items: Map<number, PlantInventoryItem> = new Map();
  reservations: Map<number, PlantReservation> = new Map();
  maintenancePlans: Map<number, MaintenancePlan> = new Map();
  maintenanceTasks: Map<number, MaintenanceTask> = new Map();
  purchaseOrders: Map<number, PurchaseOrder> = new Map();

  private nextReservationId = 2;
  private nextPurchaseOrderId = 1;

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
      { id: 9, name: 'FT dumper', description: '2 Tonne Front Tip Dumper', price: 200 },
      { id: 10, name: 'FT dumper', description: '2 Tonne Front Tip Dumper', price: 300 },
      { id: 11, name: 'FT dumper', description: '3 Tonne Front Tip Dumper', price: 400 },
      { id: 12, name: 'Loader', description: 'Hewden Backhoe Loader', price: 200 },
      { id: 13, name: 'D-Truck', description: '15 Tonne Articulating Dump Truck', price: 250 },
      { id: 14, name: 'D-Truck', description: '30 Tonne Articulating Dump Truck', price: 300 },
    ];
    for (const entry of entries) {
      this.entries.set(entry.id, entry);
    }

    const items: PlantInventoryItem[] = [
      { id: 1, plantInfoId: 1, serialNumber: 'A01', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 2, plantInfoId: 2, serialNumber: 'A02', equipmentCondition: EquipmentCondition.SERVICEABLE },
      { id: 3, plantInfoId: 3, serialNumber: 'A03', equipmentCondition: EquipmentCondition.UNSERVICEABLEREPAIRABLE },
    ];
    for (const item of items) {
      this.items.set(item.id, item);
    }

    const reservations: PlantReservation[] = [
      { id: 1, plantId: 1, schedule: { startDate: '2019-03-22', endDate: '2019-03-24' } },
    ];
    for (const res of reservations) {
      this.reservations.set(res.id, res);
    }

    const plans: MaintenancePlan[] = [
      { id: 1, yearOfAction: 2018, plantId: 1 },
      { id: 2, yearOfAction: 2017, plantId: 1 },
    ];
    for (const plan of plans) {
      this.maintenancePlans.set(plan.id, plan);
    }

    const tasks: MaintenanceTask[] = [
      {
        id: 1,
        description: 'cleaning',
        typeOfWork: TypeOfWork.PREVENTIVE,
        schedule: { startDate: '2018-06-11', endDate: '2018-06-12' },
        price: 100.0,
        planId: 1,
      },
      {
        id: 2,
        description: 'engine change',
        typeOfWork: TypeOfWork.CORRECTIVE,
        schedule: { startDate: '2018-06-15', endDate: '2018-06-22' },
        price: 1000.0,
        planId: 1,
      },
      {
        id: 3,
        description: 'cleaning',
        typeOfWork: TypeOfWork.PREVENTIVE,
        schedule: { startDate: '2017-02-02', endDate: '2017-02-02' },
        price: 60.0,
        planId: 2,
      },
    ];
    for (const task of tasks) {
      this.maintenanceTasks.set(task.id, task);
    }
  }

  allocateReservationId(): number {
    return this.nextReservationId++;
  }

  allocatePurchaseOrderId(): number {
    return this.nextPurchaseOrderId++;
  }
}

export const store = new InMemoryStore();
