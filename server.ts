import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { Request, Response, NextFunction } from 'express';
import {
  createCatalogEntry,
  createInventoryItem,
  deleteCatalogEntry,
  findApplicablePlants,
  findAvailablePlants,
  listCatalogEntries,
  listInventoryItems,
  updateCatalogEntry,
  updateInventoryItem,
} from './src/services/inventoryService.js';
import {
  acceptPO,
  approveOrderExtension,
  cancelOrderExtensionRequest,
  closePurchaseOrder,
  confirmPreAllocation,
  createPO,
  deleteOrderPayment,
  directPlantAllocation,
  extendPurchaseOrder,
  fetchPurchaseOrder,
  findPendingPOs,
  findPreallocatedPOs,
  listAllPurchaseOrders,
  preallocatePlantPO,
  recordOrderPayment,
  rejectOrderExtension,
  rejectPendingPO,
  rejectPreAllocation,
  requestOrderExtension,
  updateOrderDispatch,
  updateOrderDueDate,
} from './src/services/salesService.js';
import {
  createMaintenancePlan,
  createMaintenanceTask,
  deleteMaintenanceTask,
  getFleetAnalytics,
  getFleetSchedule,
  getOverviewMetrics,
  getYearlyMaintenanceCosts,
  listMaintenancePlans,
} from './src/services/maintenanceService.js';
import {
  listCustomerNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './src/services/notificationService.js';
import { store } from './src/data/store.js';
import {
  ClosePurchaseOrderInput,
  CreatePurchaseOrderInput,
  EquipmentCondition,
  PlantNotFoundException,
  RecordPaymentInput,
  RequestExtensionInput,
  ReviewExtensionInput,
  StoreSnapshot,
  TypeOfWork,
  UpdateDispatchInput,
  ValidationError,
} from './src/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = __dirname.endsWith(`${path.sep}dist`)
  ? path.join(__dirname, '..')
  : __dirname;

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function getBaseUrl(req: Request): string {
  const proto = req.get('x-forwarded-proto') || req.protocol;
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// Overview KPIs
app.get('/api/overview', (req: Request, res: Response) => {
  res.json(getOverviewMetrics(getBaseUrl(req)));
});

// Fleet Utilization & Unit Profitability Analytics
app.get('/api/analytics', (_req: Request, res: Response) => {
  res.json(getFleetAnalytics());
});

// SalesRestController (/api/sales/*)
app.get('/api/sales/plants', (req: Request, res: Response) => {
  const name = typeof req.query.name === 'string' ? req.query.name : '';
  const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
  const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';

  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    res.status(400).json({ error: 'startDate and endDate query parameters must be YYYY-MM-DD' });
    return;
  }

  const plants = findAvailablePlants(name, { startDate, endDate }, getBaseUrl(req));
  res.json(plants);
});

app.get('/api/sales/findapplicableplants', (req: Request, res: Response) => {
  const entryId = Number(req.query.entryId);
  const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
  const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';

  if (Number.isNaN(entryId) || !isIsoDate(startDate) || !isIsoDate(endDate)) {
    res.status(400).json({
      error: 'entryId (number), startDate (YYYY-MM-DD), and endDate (YYYY-MM-DD) are required',
    });
    return;
  }

  const items = findApplicablePlants(entryId, { startDate, endDate }, getBaseUrl(req));
  res.json(items);
});

// Catalog & Fleet CRUD (/api/catalog/*)
app.get('/api/catalog/entries', (req: Request, res: Response) => {
  res.json(listCatalogEntries(getBaseUrl(req)));
});

app.post('/api/catalog/entries', (req: Request, res: Response, next: NextFunction) => {
  try {
    const entry = createCatalogEntry(req.body ?? {}, getBaseUrl(req));
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

app.put('/api/catalog/entries/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const entry = updateCatalogEntry(Number(req.params.id), req.body ?? {}, getBaseUrl(req));
    res.json(entry);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/catalog/entries/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    deleteCatalogEntry(Number(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

app.get('/api/catalog/items', (req: Request, res: Response) => {
  res.json(listInventoryItems(getBaseUrl(req)));
});

app.post('/api/catalog/items', (req: Request, res: Response, next: NextFunction) => {
  try {
    const item = createInventoryItem(
      req.body as {
        plantEntry_Id?: number;
        serialNumber?: string;
        equipmentCondition?: EquipmentCondition;
      },
      getBaseUrl(req)
    );
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

app.put('/api/catalog/items/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const item = updateInventoryItem(
      Number(req.params.id),
      req.body as {
        plantEntry_Id?: number;
        serialNumber?: string;
        equipmentCondition?: EquipmentCondition;
      },
      getBaseUrl(req)
    );
    res.json(item);
  } catch (err) {
    next(err);
  }
});

// Maintenance (/api/maintenance/*)
app.get('/api/maintenance/plans', (_req: Request, res: Response) => {
  res.json(listMaintenancePlans());
});

app.post('/api/maintenance/plans', (req: Request, res: Response, next: NextFunction) => {
  try {
    const plan = createMaintenancePlan(req.body ?? {});
    res.status(201).json(plan);
  } catch (err) {
    next(err);
  }
});

app.post('/api/maintenance/tasks', (req: Request, res: Response, next: NextFunction) => {
  try {
    const task = createMaintenanceTask(
      req.body as {
        planId?: number;
        plantId?: number;
        yearOfAction?: number;
        description?: string;
        typeOfWork?: TypeOfWork;
        startDate?: string;
        endDate?: string;
        price?: number;
      }
    );
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/maintenance/tasks/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    deleteMaintenanceTask(Number(req.params.id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

app.get('/api/maintenance/costs', (_req: Request, res: Response) => {
  res.json(getYearlyMaintenanceCosts());
});

// PurchaseOrderRestController (/api/po/*)
app.get('/api/po/orders', (req: Request, res: Response) => {
  res.json(listAllPurchaseOrders(getBaseUrl(req)));
});

app.get('/api/po/pendingpos', (req: Request, res: Response) => {
  res.json(findPendingPOs(getBaseUrl(req)));
});

app.get('/api/po/findpreallocatedpos', (req: Request, res: Response) => {
  res.json(findPreallocatedPOs(getBaseUrl(req)));
});

app.get('/api/po/orders/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const po = fetchPurchaseOrder(id, getBaseUrl(req));
  if (!po) {
    res.status(404).json({ error: 'Purchase order not found' });
    return;
  }
  res.json(po);
});

app.post('/api/po/orders', (req: Request, res: Response, next: NextFunction) => {
  try {
    const newPO = createPO(req.body as CreatePurchaseOrderInput, getBaseUrl(req));
    res.setHeader('Location', newPO._links.self.href);
    res.status(201).json(newPO);
  } catch (err) {
    next(err);
  }
});

app.post('/api/po/:id/accept', (req: Request, res: Response, next: NextFunction) => {
  try {
    const acceptedPO = acceptPO(Number(req.params.id), getBaseUrl(req));
    res.setHeader('Location', acceptedPO._links.self.href);
    res.status(201).json(acceptedPO);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/po/:id/reject', (req: Request, res: Response, next: NextFunction) => {
  try {
    const rejectedPO = rejectPendingPO(Number(req.params.id), getBaseUrl(req));
    res.setHeader('Location', rejectedPO._links.self.href);
    res.status(409).json(rejectedPO);
  } catch (err) {
    next(err);
  }
});

app.post('/api/po/order/:id/confirmpreallocate', (req: Request, res: Response, next: NextFunction) => {
  try {
    const confirmedPO = confirmPreAllocation(Number(req.params.id), getBaseUrl(req));
    res.setHeader('Location', confirmedPO._links.self.href);
    res.status(201).json(confirmedPO);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/po/order/:id/rejectpreallocate', (req: Request, res: Response, next: NextFunction) => {
  try {
    const rejectedPO = rejectPreAllocation(Number(req.params.id), getBaseUrl(req));
    res.setHeader('Location', rejectedPO._links.self.href);
    res.status(409).json(rejectedPO);
  } catch (err) {
    next(err);
  }
});

app.post('/api/po/order/:id/preallocate', (req: Request, res: Response, next: NextFunction) => {
  try {
    const preallocatedPO = preallocatePlantPO(Number(req.params.id), getBaseUrl(req));
    res.setHeader('Location', preallocatedPO._links.self.href);
    res.status(201).json(preallocatedPO);
  } catch (err) {
    next(err);
  }
});

// Fleet Timeline Schedule (/api/schedule)
app.get('/api/schedule', (_req: Request, res: Response) => {
  res.json(getFleetSchedule());
});

app.post('/api/po/order/:po_id/allocateItem/:item_id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const updatedPO = directPlantAllocation(
      Number(req.params.po_id),
      Number(req.params.item_id),
      getBaseUrl(req)
    );
    res.setHeader('Location', updatedPO._links.self.href);
    res.status(201).json(updatedPO);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/po/order/:id/extend', (req: Request, res: Response, next: NextFunction) => {
  try {
    const updatedPO = extendPurchaseOrder(
      Number(req.params.id),
      (req.body ?? {}) as { startDate?: string; endDate?: string },
      getBaseUrl(req)
    );
    res.json(updatedPO);
  } catch (err) {
    next(err);
  }
});

// Rental extension request & staff review workflow
app.post(
  '/api/po/order/:id/extension-request',
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const updatedPO = requestOrderExtension(
        Number(req.params.id),
        (req.body ?? {}) as RequestExtensionInput,
        getBaseUrl(req)
      );
      res.status(201).json(updatedPO);
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  '/api/po/order/:id/extension-request',
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const updatedPO = cancelOrderExtensionRequest(
        Number(req.params.id),
        getBaseUrl(req)
      );
      res.json(updatedPO);
    } catch (err) {
      next(err);
    }
  }
);

app.post(
  '/api/po/order/:id/extension-request/approve',
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const updatedPO = approveOrderExtension(
        Number(req.params.id),
        (req.body ?? {}) as ReviewExtensionInput,
        getBaseUrl(req)
      );
      res.json(updatedPO);
    } catch (err) {
      next(err);
    }
  }
);

app.post(
  '/api/po/order/:id/extension-request/reject',
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const updatedPO = rejectOrderExtension(
        Number(req.params.id),
        (req.body ?? {}) as ReviewExtensionInput,
        getBaseUrl(req)
      );
      res.json(updatedPO);
    } catch (err) {
      next(err);
    }
  }
);

app.post('/api/po/order/:id/close', (req: Request, res: Response, next: NextFunction) => {
  try {
    const closedPO = closePurchaseOrder(
      Number(req.params.id),
      (req.body ?? {}) as ClosePurchaseOrderInput,
      getBaseUrl(req)
    );
    res.json(closedPO);
  } catch (err) {
    next(err);
  }
});

// Billing & Payments (/api/po/order/:id/payments & /due-date)
app.post('/api/po/order/:id/payments', (req: Request, res: Response, next: NextFunction) => {
  try {
    const updatedPO = recordOrderPayment(
      Number(req.params.id),
      (req.body ?? {}) as RecordPaymentInput,
      getBaseUrl(req)
    );
    res.status(201).json(updatedPO);
  } catch (err) {
    next(err);
  }
});

app.delete(
  '/api/po/order/:id/payments/:paymentId',
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const updatedPO = deleteOrderPayment(
        Number(req.params.id),
        Number(req.params.paymentId),
        getBaseUrl(req)
      );
      res.json(updatedPO);
    } catch (err) {
      next(err);
    }
  }
);

app.patch('/api/po/order/:id/due-date', (req: Request, res: Response, next: NextFunction) => {
  try {
    const dueDate = typeof req.body?.dueDate === 'string' ? req.body.dueDate : '';
    const updatedPO = updateOrderDueDate(Number(req.params.id), dueDate, getBaseUrl(req));
    res.json(updatedPO);
  } catch (err) {
    next(err);
  }
});

app.patch('/api/po/order/:id/dispatch', (req: Request, res: Response, next: NextFunction) => {
  try {
    const updatedPO = updateOrderDispatch(
      Number(req.params.id),
      (req.body ?? {}) as UpdateDispatchInput,
      getBaseUrl(req)
    );
    res.json(updatedPO);
  } catch (err) {
    next(err);
  }
});

// Store Snapshot Persistence & Reset (/api/store/*)
app.get('/api/store/snapshot', (_req: Request, res: Response) => {
  res.json(store.exportSnapshot());
});

app.put('/api/store/snapshot', (req: Request, res: Response, next: NextFunction) => {
  try {
    const payload = req.body as Partial<StoreSnapshot> | undefined;
    if (
      !payload ||
      !Array.isArray(payload.entries) ||
      !Array.isArray(payload.items) ||
      !Array.isArray(payload.reservations) ||
      !Array.isArray(payload.maintenancePlans) ||
      !Array.isArray(payload.maintenanceTasks) ||
      !Array.isArray(payload.purchaseOrders) ||
      !Array.isArray(payload.notifications)
    ) {
      throw new ValidationError('Invalid store snapshot payload', 400);
    }
    store.importSnapshot(payload as StoreSnapshot);
    res.json(store.exportSnapshot());
  } catch (err) {
    next(err);
  }
});

app.post('/api/store/reset', (_req: Request, res: Response) => {
  res.json(store.resetToSeed());
});

// Customer Notification Alerts (/api/notifications)
app.get('/api/notifications', (_req: Request, res: Response) => {
  res.json(listCustomerNotifications());
});

app.patch('/api/notifications/:id/read', (req: Request, res: Response, next: NextFunction) => {
  try {
    const updated = markNotificationRead(Number(req.params.id));
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.post('/api/notifications/read-all', (_req: Request, res: Response) => {
  res.json(markAllNotificationsRead());
});

// JSON API error handler
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof PlantNotFoundException) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (err instanceof ValidationError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({ error: message });
});

async function startServer(): Promise<void> {
  const clientDist = path.join(projectRoot, 'dist', 'client');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(clientDist);

  if (isProd) {
    app.use(express.static(clientDist));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: projectRoot,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Rentit server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
