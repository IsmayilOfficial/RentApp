# Rentit

Heavy plant & equipment rental operations dashboard with a Customer ordering portal and a Staff operations workspace, built with React, Tailwind CSS, Express, and TypeScript.

Originally modeled on the Enterprise System Integration 2019 Group 4 Rentit domain (migrated from Spring Boot to Node.js/TypeScript).

## Features

### Customer Workspace
- **Rent equipment** — Search 14 catalog plant models by date range and keyword, preview inclusive rental-day pricing, and submit purchase orders with company, contact, email, phone, site address, and reference details.
- **My orders** — Search and filter orders by status, inspect assigned fleet serials, payment status (`Paid`, `Partial`, `Unpaid`, `Overdue`), itemized damage/service fees, export CSV, cancel pending requests, and open printable invoices.
- **Alerts** — Automated in-app notifications and formatted email previews generated whenever an order is **accepted** (`OPEN`), **preallocated** (`PREALLOCATED`), or **closed** (`CLOSED`). Includes an unread banner across customer views, event/read filters, invoice shortcut, and read/mark-all-read controls.

### Staff Workspace
- **Overview** — Operational KPIs (fleet readiness, order pipeline, open/closed revenue, maintenance spend), recent orders, equipment needing attention, and a **Monthly rental revenue** trend chart built with Recharts.
- **Purchase orders** — Full order lifecycle (`Pending` → `Preallocated` → `Open` → `Closed` / `Rejected`), direct physical unit assignment, rental date modification/extension with conflict detection, payment status indicator, CSV export, and printable invoices.
- **Guided 3-step return check-in** — Return date, inspector name, fuel level slider (auto-suggests refueling charge below 90%), engine meter hours, equipment condition rating, a 7-point inspection checklist with per-item damage/service fees and custom charge items, and optional automatic follow-up maintenance task scheduling.
- **Billing & invoices** — Dedicated invoice ledger with billed/collected/balance/overdue KPI cards, status filters (`All`, `Unpaid`, `Partial`, `Paid`, `Overdue`), search, CSV export, payment recording modal (with `Full balance`, `50%`, and `25%` presets), payment removal, and editable invoice due dates.
- **Fleet schedule** — Unit-by-date Gantt timeline displaying active/historical rental reservations alongside scheduled maintenance tasks.
- **Catalog & fleet** — Create, edit, and delete catalog plant entries and manage physical fleet units, serial numbers, and serviceability conditions.
- **Maintenance** — Manage annual unit maintenance plans, schedule/remove preventive, corrective, and operative tasks, track yearly maintenance cost totals, and export CSV.

## Data Persistence & Seed Fleet

The server runs an in-memory store seeded with:
- **14** catalog plant models (excavators, dumpers, loader, dump trucks)
- **25** physical fleet units covering all 14 models
- **13** purchase orders (5 current lifecycle orders + 8 historical closed orders for monthly revenue analytics)
- Sample maintenance plans/tasks, customer notifications, and invoice payment records demonstrating `Paid`, `Partial`, `Unpaid`, and `Overdue` states

Changes made in the UI are automatically persisted as a snapshot in browser `localStorage` (`rentit_store_snapshot_v1`) and hydrated back on reload. Use **Reset sample data** in the sidebar footer to restore the default seed dataset at any time.

> **Note:** Customer email alerts are stored and previewed in-app as formatted email copies; no external SMTP server is configured.

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide React, Recharts
- **Backend:** Express 4, TypeScript (ESM, run via `tsx` in dev)
- **Persistence:** In-memory store synchronized with browser `localStorage` snapshots

## Getting Started

```bash
npm install
npm run dev
```

The server listens on `http://0.0.0.0:3000`.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite middleware dev server (`tsx server.ts`) |
| `npm run build` | Build frontend (`dist/client`) and compile server (`dist/server.js`) |
| `npm run lint` | Run TypeScript checks for both client and server |
| `npm start` | Start compiled production server (`node dist/server.js`) |

## REST API Overview

| Group | Method & Path | Description |
| --- | --- | --- |
| **Overview & Schedule** | `GET /api/overview` | KPIs, recent orders, needs-attention units, yearly costs, monthly revenue |
| | `GET /api/schedule` | Unit-by-unit rental and maintenance timeline rows |
| **Sales & Availability** | `GET /api/sales/plants?name=&startDate=&endDate=` | Search available catalog models for a period |
| | `GET /api/sales/findapplicableplants?entryId=&startDate=&endDate=` | List available physical units for a model and period |
| **Purchase Orders** | `GET /api/po/orders` | List all purchase orders with pricing, inspection, and payment summaries |
| | `GET /api/po/orders/:id` | Fetch single purchase order |
| | `GET /api/po/pendingpos` / `GET /api/po/findpreallocatedpos` | List pending or preallocated orders |
| | `POST /api/po/orders` | Create purchase order |
| | `POST /api/po/:id/accept` / `DELETE /api/po/:id/reject` | Accept or reject pending order |
| | `POST /api/po/order/:id/preallocate` | Preallocate pending order |
| | `POST /api/po/order/:id/confirmpreallocate` / `DELETE /api/po/order/:id/rejectpreallocate` | Confirm or reject preallocation |
| | `POST /api/po/order/:po_id/allocateItem/:item_id` | Directly assign physical unit |
| | `PATCH /api/po/order/:id/extend` | Modify/extend rental dates with conflict check |
| | `POST /api/po/order/:id/close` | Close order with inspection checklist, damage fees, and optional maintenance task |
| **Billing & Payments** | `POST /api/po/order/:id/payments` | Record a full or partial payment |
| | `DELETE /api/po/order/:id/payments/:paymentId` | Remove a recorded payment |
| | `PATCH /api/po/order/:id/due-date` | Update invoice due date |
| **Catalog & Fleet** | `GET/POST /api/catalog/entries`, `PUT/DELETE /api/catalog/entries/:id` | Manage catalog plant models |
| | `GET/POST /api/catalog/items`, `PUT /api/catalog/items/:id` | Manage physical fleet units |
| **Maintenance** | `GET/POST /api/maintenance/plans` | List or create maintenance plans |
| | `POST /api/maintenance/tasks`, `DELETE /api/maintenance/tasks/:id` | Create or delete maintenance tasks |
| | `GET /api/maintenance/costs` | Yearly maintenance spend breakdown |
| **Notifications** | `GET /api/notifications` | List customer order status alerts & email copies |
| | `PATCH /api/notifications/:id/read` | Mark single notification as read |
| | `POST /api/notifications/read-all` | Mark all notifications as read |
| **Store Snapshot** | `GET/PUT /api/store/snapshot` | Export or restore serialized store snapshot |
| | `POST /api/store/reset` | Reset in-memory store to factory seed data |

## Project Structure

```text
server.ts                           Express API entry point + Vite dev middleware
src/
  types.ts                          Shared domain enums, models, and DTOs
  data/store.ts                     In-memory store, seed fleet, snapshot/reset helpers
  services/
    inventoryService.ts             Availability queries and catalog/fleet CRUD
    salesService.ts                 PO lifecycle, return inspection, and billing/payments
    maintenanceService.ts           Plans, tasks, schedule grid, overview metrics
    notificationService.ts          Automated in-app alerts and email previews
  client/
    App.tsx                         Workspace shell, navigation, localStorage sync & reset
    api.ts                          Typed API client
    utils.ts                        Formatting, date math, and CSV export helpers
    components/
      CustomerRentView.tsx          Equipment availability search & booking
      CustomerOrdersView.tsx        Customer order table & invoice access
      CustomerNotificationsView.tsx Alerts inbox & formatted email copy viewer
      StaffOverviewView.tsx         Staff KPIs, recent orders & attention list
      FinancialMetricsChart.tsx     Recharts monthly revenue trends visualization
      StaffOrdersView.tsx           Order approval, assignment, extension & return trigger
      ReturnInspectionModal.tsx     Guided 3-step return check-in & damage fee modal
      StaffBillingView.tsx          Billing & invoices ledger + payment recording modal
      StaffScheduleView.tsx         Fleet Gantt timeline grid
      StaffCatalogView.tsx          Catalog models & physical units management
      StaffMaintenanceView.tsx      Maintenance plans, tasks & annual spend
      InvoiceModal.tsx              Printable invoice with damage fees, checklist & payments
```

## Original Project References

Enterprise System Integration 2019 — Group 4:
- [Domain model and notes](https://bitbucket.org/Odeyinka/rentit/raw/master/domain_model_and_notes.pdf)
- [Direct plant allocation](https://bitbucket.org/Odeyinka/rentit/raw/5543e4491be6a38a2d6a9e8205c5119e2f79b1e7/Direct%20plant%20allocation.pdf)
- [Plant preallocation](https://bitbucket.org/Odeyinka/rentit/raw/5543e4491be6a38a2d6a9e8205c5119e2f79b1e7/Plant%20preallocation.pdf)