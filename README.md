# ProfitSathi — Smart Product Profitability & Pricing Assistant

**ProfitSathi** is a full-featured product profitability, smart pricing, inventory, and financial management SaaS application built specifically for small and medium-sized shop owners in Nepal (grocery stores, clothing retailers, cosmetics shops, electronics stores, wholesalers, stationery shops, and online sellers).

It answers the questions shop owners actually care about in plain language:
- How much money do I **actually** keep from each product after transport, packaging, discounts, and shop overheads?
- Which products are quietly **losing money**?
- What **selling price** should I set (rounded to Rs. 5 or Rs. 10) to hit my target profit margin?
- How many units (or rupees of monthly sales) do I need to **break even**?
- What is my real reconciled **Profit & Loss** in NPR (`Rs.`)?

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts, React Router v6
- **Forms & Validation:** React Hook Form, Zod
- **Export & Print Tools:** SheetJS (`xlsx`) for Excel/CSV import & export, `jsPDF` + `jspdf-autotable` for PDF invoices and financial statements, `JsBarcode` for Code 128 shelf labels
- **Backend / Database:** Supabase (PostgreSQL + Authentication + Row-Level Security + Transactional RPCs)
- **Zero-Config Demo Mode:** Full persistent `localStorage` repository with realistic 6-month **Kathmandu Mart** data whenever Supabase environment variables are not set
- **Automated Tests:** Vitest unit test suite covering the centralized financial calculation engine

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional)
ProfitSathi works out-of-the-box in persistent **Demo Mode** without any API keys.

To connect Supabase PostgreSQL & Auth, copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Then fill in your Supabase project credentials:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 3. Run Locally
```bash
npm run dev
```
Open the URL printed by Vite (typically `http://localhost:5173`).

### 4. Run Financial Engine Unit Tests & Production Build
```bash
npm test
npm run build
```

---

## Demo Account & Preloaded Demo Business

ProfitSathi opens directly into **Kathmandu Mart** (Demo Mode) so you can inspect every dashboard chart, calculator, and report immediately:

- **Business Name:** Kathmandu Mart (New Baneshwor, Kathmandu, Nepal)
- **Demo Sign-In Email:** `owner@kathmandumart.com.np` (any password works in Demo Mode, or click **Explore Demo Business**)
- **Currency:** NPR (`Rs.`) with English (`EN`) and Nepali (`नेपाली`) interface toggle
- **Preloaded Data:**
  - **24 realistic Nepali retail products** (Shampoo, Basmati Rice, Mustard Oil, Sugar, Soap, Toothpaste, Biscuits, Tea, Face Wash, Noodles, Milk, Water, Chocolate, Detergent, Honey, Stationery, etc.)
  - Includes profitable stars, low-margin items, **3 loss-making products**, low-stock alerts, out-of-stock items, and expiring stock
  - **6 months** of consistent sales invoices (with locked historical COGS), supplier purchases, sales & purchase returns, operating expenses, other income, customer receivables, supplier payables, and inventory movements

---

## Database Setup (Supabase PostgreSQL)

To deploy with Supabase:
1. Create a new Supabase project.
2. Open **SQL Editor** in the Supabase Dashboard.
3. Run the complete schema file in [`supabase/schema.sql`](supabase/schema.sql).

The schema creates all **26 relational tables** (`users`, `businesses`, `business_members`, `business_settings`, `categories`, `parties`, `suppliers`, `customers`, `products`, `purchases`, `purchase_items`, `purchase_returns`, `sales`, `sale_items`, `sales_returns`, `payments`, `expense_categories`, `expenses`, `other_income`, `inventory_movements`, `cost_allocations`, `allocation_items`, `pricing_scenarios`, `saved_calculations`, `notifications`, `audit_logs`) with:
- UUID primary keys and foreign keys
- Multi-business Row-Level Security (`is_business_member`)
- Performance indexes for reporting queries
- Atomic transactional RPC (`record_sale_transaction`) with idempotency keys

---

## Project Structure

```
Profitsathi/
├── index.html
├── package.json
├── tailwind.config.js
├── vite.config.ts
├── .env.example
├── supabase/
│   └── schema.sql                   # 26-table PostgreSQL schema, RLS, indexes & RPC
└── src/
    ├── App.tsx                      # All 28+ routed screens
    ├── main.tsx
    ├── index.css                    # Design tokens, dark mode & print stylesheet
    ├── types/index.ts               # Core TypeScript domain models
    ├── data/demoData.ts             # Deterministic 6-month Kathmandu Mart dataset
    ├── context/
    │   ├── AppContext.tsx           # Connected business workflows & persistence
    │   └── ToastContext.tsx         # Toast notifications
    ├── lib/
    │   ├── calculations/
    │   │   ├── engine.ts            # Centralized decimal-safe calculation engine
    │   │   ├── insights.ts          # Smart Insights, Business Health & Alerts
    │   │   └── engine.test.ts       # 17 automated unit tests
    │   ├── format.ts                # NPR formatting & date range helpers
    │   ├── i18n.ts                  # English & Nepali translations
    │   ├── export.ts                # Excel (.xlsx), CSV & PDF export helpers
    │   ├── supabase.ts              # Optional Supabase client
    │   └── storage.ts               # Repository abstraction (localStorage / Supabase)
    ├── components/
    │   ├── ui/                      # Primitives, Modals, ConfirmDialog, ErrorBoundary
    │   └── layout/                  # Collapsible Sidebar, Topbar, Global Search, Quick Add
    └── pages/
        ├── auth/                    # Login, Signup, Forgot/Reset Password, 4-Step Onboarding
        ├── DashboardPage.tsx        # KPIs, 4 Charts, Business Health, Quick Profit Check
        ├── products/                # Products, Add/Edit Form, Product Detail Waterfall, Categories
        ├── profitability/           # Profit Calculator, Hidden Costs, Product Profitability,
        │                            # Smart Pricing, Break-even, Cost Allocation, What-If
        ├── business/                # Inventory, Sales, Create Invoice, Sale Detail,
        │                            # Purchases, Expenses, Other Income, Customers & Suppliers
        ├── reports/                 # Reports Center, Profit & Loss, 20+ Dynamic Reports
        ├── insights/                # Smart Business Insights
        ├── tools/                   # 6-Step Import & Export, Code 128 Barcode Generator
        ├── notifications/           # Notification Center & Alert Preferences
        └── settings/                # Business Profile, Preferences, Units, Tax, Theme & Backup
```

---

## Financial Accuracy Safeguards

- **Centralized Calculation Engine:** Every dashboard KPI, calculator, pricing tool, and report calls the exact same pure functions in `src/lib/calculations/engine.ts`.
- **Locked Historical COGS:** Recording a sale snapshots each product's weighted-average landed cost at the moment of sale; future supplier cost changes never distort past profit.
- **No Unsold Stock in COGS:** Unsold inventory is valued as an asset, never expensed as Cost of Goods Sold.
- **No Double-Counting:** Expenses flagged as `includedInInventoryCost` and managerial overhead estimates in `cost_allocations` are never deducted a second time in the reconciled Profit & Loss statement.
- **Margin vs Markup:** Strictly separated (`Profit / Net Sales` vs `Profit / Actual Cost`), rejecting invalid target margins `>= 100%` and guarding all denominators against zero division.
