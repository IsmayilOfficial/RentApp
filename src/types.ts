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

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PARTIAL = 'PARTIAL',
  PAID = 'PAID',
}

export enum PaymentMethod {
  BANK_TRANSFER = 'BANK_TRANSFER',
  CARD = 'CARD',
  CASH = 'CASH',
  CHECK = 'CHECK',
}

export enum DispatchStatus {
  SCHEDULED = 'SCHEDULED',
  EN_ROUTE = 'EN_ROUTE',
  ON_SITE = 'ON_SITE',
  PICKUP_SCHEDULED = 'PICKUP_SCHEDULED',
  RETURNED = 'RETURNED',
}

export interface DispatchDetails {
  status: DispatchStatus;
  driverName?: string;
  vehiclePlate?: string;
  deliveryWindow?: string;
  notes?: string;
  updatedAt: string;
}

export interface UpdateDispatchInput {
  status?: DispatchStatus;
  driverName?: string;
  vehiclePlate?: string;
  deliveryWindow?: string;
  notes?: string;
}

export type ExtensionRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ExtensionRequest {
  requestedStartDate: string; // YYYY-MM-DD
  requestedEndDate: string; // YYYY-MM-DD
  reason?: string;
  requestedAt: string; // YYYY-MM-DD
  status: ExtensionRequestStatus;
  reviewedAt?: string; // YYYY-MM-DD
  reviewNote?: string;
}

export interface RequestExtensionInput {
  startDate?: string;
  endDate: string;
  reason?: string;
}

export interface ReviewExtensionInput {
  note?: string;
}

export interface PaymentRecord {
  id: number;
  amount: number;
  paidAt: string; // YYYY-MM-DD
  method: PaymentMethod;
  reference?: string;
  note?: string;
}

export interface BusinessPeriod {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface CustomerDetails {
  companyName: string;
  contactName: string;
  email?: string;
  phone?: string;
  siteAddress: string;
  reference?: string;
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
  completed?: boolean;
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

export type ReturnChecklistStatus = 'PASS' | 'ISSUE';

export interface ReturnChecklistItem {
  id: string;
  label: string;
  status: ReturnChecklistStatus;
  fee: number;
  note?: string;
}

export interface ReturnInspectionRecord {
  returnedAt: string;
  condition: EquipmentCondition;
  checklist: ReturnChecklistItem[];
  fuelLevelPct: number;
  engineHours?: number;
  damageFeeTotal: number;
  inspectorName?: string;
  notes?: string;
  createdMaintenanceTaskId?: number;
}

export interface PurchaseOrder {
  id: number;
  reservationIds: number[];
  plantId: number;
  issueData: string;
  paymentSchedule?: string;
  total: number;
  baseRentalTotal?: number;
  damageFeeTotal?: number;
  status: POStatus;
  period: BusinessPeriod;
  customer: CustomerDetails;
  dueDate?: string;
  payments?: PaymentRecord[];
  dispatch?: DispatchDetails;
  extensionRequest?: ExtensionRequest;
  returnedAt?: string;
  returnCondition?: EquipmentCondition;
  inspectionNotes?: string;
  returnInspection?: ReturnInspectionRecord;
  allocatedSummary?: {
    id: number;
    serialNumber: string;
    equipmentCondition: EquipmentCondition;
  }[];
}

export interface HateoasLink {
  href: string;
}

export interface PlantInventoryEntryDTO {
  _id: number;
  name: string;
  description: string;
  price: number;
  totalUnits?: number;
  availableUnits?: number;
  serviceableUnits?: number;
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
  activeReservations?: number;
  _links: Record<string, HateoasLink>;
}

export interface PurchaseOrderDTO {
  _id: number;
  rentalPeriod: BusinessPeriod;
  rentalDays: number;
  dailyRate: number;
  issueData: string;
  plant: PlantInventoryEntryDTO;
  allocatedItems: {
    id: number;
    serialNumber: string;
    equipmentCondition: EquipmentCondition;
  }[];
  customer: CustomerDetails;
  returnedAt?: string;
  returnCondition?: EquipmentCondition;
  inspectionNotes?: string;
  returnInspection?: ReturnInspectionRecord;
  baseRentalTotal: number;
  damageFeeTotal: number;
  dueDate: string;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  isOverdue: boolean;
  payments: PaymentRecord[];
  dispatch: DispatchDetails;
  extensionRequest?: ExtensionRequest;
  status: POStatus;
  total: number;
  _links: Record<string, HateoasLink>;
}

export interface MaintenanceTaskDTO {
  id: number;
  description: string;
  typeOfWork: TypeOfWork;
  schedule: BusinessPeriod;
  price: number;
  planId: number;
}

export interface MaintenancePlanDTO {
  id: number;
  yearOfAction: number;
  plantId: number;
  serialNumber: string;
  plantName: string;
  plantDescription: string;
  equipmentCondition: EquipmentCondition;
  tasks: MaintenanceTaskDTO[];
  totalCost: number;
}

export interface YearlyMaintenanceCostDTO {
  year: number;
  preventiveCost: number;
  correctiveCost: number;
  operativeCost: number;
  totalCost: number;
}

export interface ScheduleEventDTO {
  eventId: string;
  type: 'RENTAL' | 'MAINTENANCE';
  title: string;
  subtitle: string;
  startDate: string;
  endDate: string;
  poId?: number;
  poStatus?: POStatus;
  customerName?: string;
  taskId?: number;
  workType?: TypeOfWork;
  cost?: number;
}

export interface ScheduleUnitRowDTO {
  unitId: number;
  serialNumber: string;
  plantEntryId: number;
  plantName: string;
  plantDescription: string;
  equipmentCondition: EquipmentCondition;
  events: ScheduleEventDTO[];
}

export interface MonthlyRevenuePointDTO {
  monthKey: string; // YYYY-MM
  label: string;
  settledRevenue: number;
  committedRevenue: number;
  pendingRevenue: number;
  totalRevenue: number;
  orderCount: number;
}

export interface UnitProfitabilityDTO {
  unitId: number;
  serialNumber: string;
  plantEntryId: number;
  plantName: string;
  plantDescription: string;
  dailyRate: number;
  equipmentCondition: EquipmentCondition;
  rentalOrderCount: number;
  rentedDays: number;
  maintenanceDays: number;
  rentalRevenue: number;
  maintenanceCost: number;
  netProfit: number;
  roiPct: number | null;
  utilizationPct: number;
}

export interface ModelProfitabilityDTO {
  plantEntryId: number;
  plantName: string;
  plantDescription: string;
  unitCount: number;
  rentedDays: number;
  rentalRevenue: number;
  maintenanceCost: number;
  netProfit: number;
  avgUtilizationPct: number;
}

export interface FleetAnalyticsDTO {
  windowDays: number;
  totalRentalRevenue: number;
  totalMaintenanceCost: number;
  totalNetProfit: number;
  overallRoiPct: number | null;
  avgUtilizationPct: number;
  activeUnitCount: number;
  topPerformer: {
    serialNumber: string;
    plantName: string;
    netProfit: number;
  } | null;
  units: UnitProfitabilityDTO[];
  models: ModelProfitabilityDTO[];
}

export interface OverviewDTO {
  fleetTotal: number;
  serviceableCount: number;
  repairableCount: number;
  catalogEntryCount: number;
  pendingPOCount: number;
  preallocatedPOCount: number;
  openPOCount: number;
  closedPOCount: number;
  rejectedPOCount: number;
  openRevenue: number;
  closedRevenue: number;
  maintenanceCostTotal: number;
  recentOrders: PurchaseOrderDTO[];
  needsAttentionItems: PlantInventoryItemDTO[];
  yearlyCosts: YearlyMaintenanceCostDTO[];
  monthlyRevenue: MonthlyRevenuePointDTO[];
}

export type NotificationEventType = 'ACCEPTED' | 'PREALLOCATED' | 'CLOSED';

export interface CustomerNotification {
  id: number;
  poId: number;
  eventType: NotificationEventType;
  title: string;
  message: string;
  emailSubject: string;
  emailBody: string;
  recipientEmail: string | null;
  companyName: string;
  contactName: string;
  plantName: string;
  serialNumbers: string[];
  total: number;
  createdAt: string;
  read: boolean;
}

export interface ClosePurchaseOrderInput {
  returnCondition?: EquipmentCondition;
  inspectionNotes?: string;
  returnedAt?: string;
  fuelLevelPct?: number;
  engineHours?: number;
  inspectorName?: string;
  checklist?: ReturnChecklistItem[];
  autoCreateMaintenanceTask?: boolean;
  maintenanceDescription?: string;
  maintenanceWorkType?: TypeOfWork;
  maintenanceStartDate?: string;
  maintenanceEndDate?: string;
  maintenanceCost?: number;
}

export interface RecordPaymentInput {
  amount: number;
  paidAt?: string;
  method?: PaymentMethod;
  reference?: string;
  note?: string;
}

export interface StoreSnapshot {
  version: number;
  savedAt: string;
  entries: PlantInventoryEntry[];
  items: PlantInventoryItem[];
  reservations: PlantReservation[];
  maintenancePlans: MaintenancePlan[];
  maintenanceTasks: MaintenanceTask[];
  purchaseOrders: PurchaseOrder[];
  notifications: CustomerNotification[];
  counters: {
    nextEntryId: number;
    nextItemId: number;
    nextReservationId: number;
    nextPlanId: number;
    nextTaskId: number;
    nextPurchaseOrderId: number;
    nextNotificationId: number;
    nextPaymentId?: number;
  };
}

export interface CreatePurchaseOrderInput {
  rentalPeriod?: Partial<BusinessPeriod>;
  plant?: {
    _id?: number;
    id?: number;
    name?: string;
  };
  customer?: Partial<CustomerDetails>;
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
