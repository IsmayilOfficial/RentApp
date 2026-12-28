import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response, NextFunction } from 'express';
import {
  findApplicablePlants,
  findAvailablePlants,
} from './src/services/inventoryService.js';
import {
  acceptPO,
  confirmPreAllocation,
  createPO,
  directPlantAllocation,
  fetchPurchaseOrder,
  findPendingPOs,
  findPreallocatedPOs,
  preallocatePlantPO,
  rejectPendingPO,
  rejectPreAllocation,
} from './src/services/salesService.js';
import {
  CreatePurchaseOrderInput,
  PlantNotFoundException,
  ValidationError,
} from './src/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const viewsDir = __dirname.endsWith(`${path.sep}dist`)
  ? path.join(__dirname, '..', 'views')
  : path.join(__dirname, 'views');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.set('view engine', 'ejs');
app.set('views', viewsDir);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function getBaseUrl(req: Request): string {
  const proto = req.get('x-forwarded-proto') || req.protocol;
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readNestedField(body: Record<string, unknown>, dottedKey: string, root: string, prop: string): string {
  if (typeof body[dottedKey] === 'string') return body[dottedKey] as string;
  const nested = body[root];
  if (nested && typeof nested === 'object' && prop in nested) {
    const val = (nested as Record<string, unknown>)[prop];
    return typeof val === 'string' ? val : String(val ?? '');
  }
  return '';
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// Root route -> redirect to the dashboard catalog query form
app.get('/', (_req: Request, res: Response) => {
  res.redirect('/dashboard/catalog/form');
});

// DashboardController (/dashboard/*)
app.get('/dashboard/catalog/form', (_req: Request, res: Response) => {
  const today = getTodayIso();
  res.render('dashboard/catalog/query-form', {
    catalogQuery: {
      name: '',
      rentalPeriod: {
        startDate: today,
        endDate: today,
      },
    },
    error: null,
  });
});

app.post('/dashboard/catalog/query', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name : '';
  const startDate = readNestedField(body, 'rentalPeriod.startDate', 'rentalPeriod', 'startDate');
  const endDate = readNestedField(body, 'rentalPeriod.endDate', 'rentalPeriod', 'endDate');

  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    res.status(400).render('dashboard/catalog/query-form', {
      catalogQuery: { name, rentalPeriod: { startDate, endDate } },
      error: 'Please provide valid start and end dates (YYYY-MM-DD).',
    });
    return;
  }

  const plants = findAvailablePlants(name, { startDate, endDate }, getBaseUrl(req));
  res.render('dashboard/catalog/query-result', {
    plants,
    po: { rentalPeriod: { startDate, endDate } },
    message: null,
    error: null,
  });
});

app.post('/dashboard/orders', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const plantIdRaw = readNestedField(body, 'plant.id', 'plant', 'id');
  const startDate = readNestedField(body, 'rentalPeriod.startDate', 'rentalPeriod', 'startDate');
  const endDate = readNestedField(body, 'rentalPeriod.endDate', 'rentalPeriod', 'endDate');
  const plantId = Number(plantIdRaw);
  const baseUrl = getBaseUrl(req);

  const plants = isIsoDate(startDate) && isIsoDate(endDate)
    ? findAvailablePlants('', { startDate, endDate }, baseUrl)
    : [];

  try {
    const po = createPO(
      {
        plant: { _id: plantId },
        rentalPeriod: { startDate, endDate },
      },
      baseUrl
    );
    res.status(201).render('dashboard/catalog/query-result', {
      plants,
      po: { rentalPeriod: { startDate, endDate } },
      message: `Purchase order #${po._id} created (${po.status}) for ${po.plant.name} (${startDate} to ${endDate}).`,
      error: null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create purchase order';
    const status = err instanceof ValidationError ? err.statusCode : 400;
    res.status(status).render('dashboard/catalog/query-result', {
      plants,
      po: { rentalPeriod: { startDate, endDate } },
      message: null,
      error: message,
    });
  }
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

// PurchaseOrderRestController (/api/po/*)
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

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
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

app.listen(PORT, HOST, () => {
  console.log(`Rentit server listening on http://${HOST}:${PORT}`);
});
