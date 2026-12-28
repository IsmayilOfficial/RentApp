export enum POStatus {
  PENDING = 'PENDING',
  REJECTED = 'REJECTED',
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
  PREALLOCATED = 'PREALLOCATED',
}

export enum EquipmentCondition {
  SERVICEABLE = 'SERVICEABLE',
  UNSERVICEABLEREPAIRABLE = 'UNSERVICEABLEREPAIRABLE',
  UNSERVICEABLEINCOMPLETE = 'UNSERVICEABLEINCOMPLETE',
  UNSERVICEABLECONDEMNED = 'UNSERVICEABLECONDEMNED',
}

export enum TypeOfWork {
  PREVENTIVE = 'PREVENTIVE',
  CORRECTIVE = 'CORRECTIVE',
  OPERATIVE = 'OPERATIVE',
}

export interface BusinessPeriod {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface PlantInventoryEntry {
  id: number;
  name: string;
  description: string;
  price: number;
}

export interface PlantInventoryItem {
  id: number;
  plantInfoId: number;
  serialNumber: string;
  equipmentCondition: EquipmentCondition;
}

export interface PlantReservation {
  id: number;
  plantId: number;
  schedule: BusinessPeriod;
}

export interface MaintenancePlan {
  id: number;
  yearOfAction: number;
  plantId: number;
}

export interface MaintenanceTask {
  id: number;
  description: string;
  typeOfWork: TypeOfWork;
  schedule: BusinessPeriod;
  price: number;
  planId: number;
}

export interface PurchaseOrder {
  id: number;
  reservationIds: number[];
  plantId: number;
  issueData: string;
  paymentSchedule?: string;
  total: number;
  status: POStatus;
  period: BusinessPeriod;
}

export interface HateoasLink {
  href: string;
}

export interface PlantInventoryEntryDTO {
  _id: number;
  name: string;
  description: string;
  price: number;
  _links: Record<string, HateoasLink>;
}

export interface PlantInventoryItemDTO {
  _id: number;
  name: string;
  description: string;
  price: number;
  serialNumber: string;
  equipmentCondition: EquipmentCondition;
  plantEntry_Id: number;
  _links: Record<string, HateoasLink>;
}

export interface PurchaseOrderDTO {
  _id: number;
  rentalPeriod: BusinessPeriod;
  plant: PlantInventoryEntryDTO;
  status: POStatus;
  total: number;
  _links: Record<string, HateoasLink>;
}

export interface CreatePurchaseOrderInput {
  rentalPeriod?: Partial<BusinessPeriod>;
  plant?: {
    _id?: number;
    id?: number;
    name?: string;
  };
}

export class PlantNotFoundException extends Error {
  constructor(message = 'Plant not found') {
    super(message);
    this.name = 'PlantNotFoundException';
  }
}

export class ValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = statusCode;
  }
}
