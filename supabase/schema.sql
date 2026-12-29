-- ============================================================================
-- ProfitSathi — Production PostgreSQL Schema for Supabase
-- Multi-business retail profitability, inventory, pricing & accounting platform
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger for automatic updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. users (application profile mirror synced with auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. businesses
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  business_type TEXT NOT NULL DEFAULT 'Retail Shop',
  phone TEXT,
  email TEXT,
  address TEXT,
  pan_vat_number TEXT,
  logo_url TEXT,
  currency TEXT NOT NULL DEFAULT 'NPR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. business_members (supports multiple businesses per user and team roles)
CREATE TABLE IF NOT EXISTS public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'manager', 'staff', 'accountant')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, user_id)
);

-- 4. business_settings
CREATE TABLE IF NOT EXISTS public.business_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL UNIQUE REFERENCES public.businesses(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'NPR',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ne')),
  date_format TEXT NOT NULL DEFAULT 'MMM DD, YYYY',
  financial_year_start_month SMALLINT NOT NULL DEFAULT 7 CHECK (financial_year_start_month BETWEEN 1 AND 12),
  default_profit_margin NUMERIC(6,2) NOT NULL DEFAULT 20.00 CHECK (default_profit_margin >= 0 AND default_profit_margin < 100),
  low_margin_threshold NUMERIC(6,2) NOT NULL DEFAULT 12.00 CHECK (low_margin_threshold >= 0 AND low_margin_threshold < 100),
  default_unit TEXT NOT NULL DEFAULT 'Piece',
  custom_units JSONB NOT NULL DEFAULT '[]'::jsonb,
  inventory_costing_method TEXT NOT NULL DEFAULT 'weighted_average',
  allow_backorder BOOLEAN NOT NULL DEFAULT FALSE,
  tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_tax_rate NUMERIC(5,2) NOT NULL DEFAULT 13.00 CHECK (default_tax_rate >= 0),
  tax_inclusive_pricing BOOLEAN NOT NULL DEFAULT FALSE,
  tax_recoverable_by_default BOOLEAN NOT NULL DEFAULT TRUE,
  default_allocation_method TEXT NOT NULL DEFAULT 'revenue_contribution',
  invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
  next_invoice_number INTEGER NOT NULL DEFAULT 1001,
  purchase_prefix TEXT NOT NULL DEFAULT 'PUR-',
  next_purchase_number INTEGER NOT NULL DEFAULT 501,
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'system')),
  notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT NOT NULL DEFAULT '#087F5B',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, name)
);

-- 6. parties (unified ledger for customers, suppliers, or both)
CREATE TABLE IF NOT EXISTS public.parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier', 'both')),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  pan_number TEXT,
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. suppliers (specialized link to parties for supplier-specific terms)
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  party_id UUID NOT NULL UNIQUE REFERENCES public.parties(id) ON DELETE CASCADE,
  payment_terms_days INTEGER NOT NULL DEFAULT 15,
  default_discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. customers (specialized link to parties for customer credit limits)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  party_id UUID NOT NULL UNIQUE REFERENCES public.parties(id) ON DELETE CASCADE,
  credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. products
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  barcode TEXT,
  image_url TEXT,
  description TEXT,
  unit TEXT NOT NULL DEFAULT 'Piece',
  purchase_price NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  average_cost NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (average_cost >= 0),
  transport_cost_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (transport_cost_per_unit >= 0),
  packaging_cost_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (packaging_cost_per_unit >= 0),
  loading_cost_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (loading_cost_per_unit >= 0),
  other_direct_cost_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (other_direct_cost_per_unit >= 0),
  non_recoverable_tax_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (non_recoverable_tax_per_unit >= 0),
  selling_price NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  wholesale_price NUMERIC(14,4) CHECK (wholesale_price IS NULL OR wholesale_price >= 0),
  default_discount NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (default_discount >= 0),
  target_margin NUMERIC(6,2) NOT NULL DEFAULT 20 CHECK (target_margin >= 0 AND target_margin < 100),
  opening_stock NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (opening_stock >= 0),
  current_stock NUMERIC(14,3) NOT NULL DEFAULT 0,
  low_stock_threshold NUMERIC(14,3) NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
  batch_number TEXT,
  expiry_date DATE,
  allocated_overhead_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (allocated_overhead_per_unit >= 0),
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, sku)
);

-- 10. purchases
CREATE TABLE IF NOT EXISTS public.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.parties(id) ON DELETE RESTRICT,
  invoice_number TEXT NOT NULL,
  purchase_date DATE NOT NULL,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  supplier_discount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (supplier_discount >= 0),
  transport_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (transport_cost >= 0),
  packaging_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (packaging_cost >= 0),
  loading_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (loading_cost >= 0),
  additional_charges NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (additional_charges >= 0),
  recoverable_tax NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (recoverable_tax >= 0),
  non_recoverable_tax NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (non_recoverable_tax >= 0),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cash',
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
  notes TEXT,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, idempotency_key)
);

-- 11. purchase_items
CREATE TABLE IF NOT EXISTS public.purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(14,4) NOT NULL CHECK (unit_cost >= 0),
  supplier_discount NUMERIC(14,2) NOT NULL DEFAULT 0,
  non_recoverable_tax NUMERIC(14,2) NOT NULL DEFAULT 0,
  recoverable_tax NUMERIC(14,2) NOT NULL DEFAULT 0,
  direct_cost_share NUMERIC(14,2) NOT NULL DEFAULT 0,
  landed_unit_cost NUMERIC(14,4) NOT NULL CHECK (landed_unit_cost >= 0),
  line_total NUMERIC(14,2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. purchase_returns
CREATE TABLE IF NOT EXISTS public.purchase_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE RESTRICT,
  supplier_id UUID NOT NULL REFERENCES public.parties(id) ON DELETE RESTRICT,
  return_date DATE NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_return_amount NUMERIC(14,2) NOT NULL CHECK (total_return_amount >= 0),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. sales
CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
  invoice_number TEXT NOT NULL,
  sale_date DATE NOT NULL,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  tax_recoverable BOOLEAN NOT NULL DEFAULT TRUE,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  net_sales_revenue NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (net_sales_revenue >= 0),
  total_cogs NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_cogs >= 0),
  gross_profit NUMERIC(14,2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cash',
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
  notes TEXT,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, idempotency_key)
);

-- 14. sale_items (locks historical_unit_cost at time of sale!)
CREATE TABLE IF NOT EXISTS public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(14,4) NOT NULL CHECK (unit_price >= 0),
  discount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_net_revenue NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  historical_unit_cost NUMERIC(14,4) NOT NULL CHECK (historical_unit_cost >= 0),
  line_cogs NUMERIC(14,2) NOT NULL CHECK (line_cogs >= 0),
  line_gross_profit NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. sales_returns
CREATE TABLE IF NOT EXISTS public.sales_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE RESTRICT,
  customer_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  return_date DATE NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_refund_amount NUMERIC(14,2) NOT NULL CHECK (total_refund_amount >= 0),
  total_cogs_reversed NUMERIC(14,2) NOT NULL CHECK (total_cogs_reversed >= 0),
  restock_items BOOLEAN NOT NULL DEFAULT TRUE,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. payments
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  party_id UUID NOT NULL REFERENCES public.parties(id) ON DELETE RESTRICT,
  direction TEXT NOT NULL CHECK (direction IN ('received', 'paid')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  reference_invoice_id UUID,
  reference_invoice_number TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. expense_categories
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, name)
);

-- 18. expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  category_name TEXT NOT NULL,
  name TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  expense_date DATE NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  vendor TEXT,
  receipt_url TEXT,
  description TEXT,
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  recurring_frequency TEXT,
  next_due_date DATE,
  expense_type TEXT NOT NULL DEFAULT 'indirect' CHECK (expense_type IN ('direct', 'indirect')),
  cost_behavior TEXT NOT NULL DEFAULT 'fixed' CHECK (cost_behavior IN ('fixed', 'variable', 'one_time')),
  associated_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  included_in_inventory_cost BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. other_income
CREATE TABLE IF NOT EXISTS public.other_income (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  income_date DATE NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. inventory_movements
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN (
    'opening', 'purchase', 'sale', 'sale_return', 'purchase_return',
    'adjustment_add', 'adjustment_remove', 'damaged', 'expired'
  )),
  quantity_change NUMERIC(14,3) NOT NULL,
  previous_stock NUMERIC(14,3) NOT NULL,
  new_stock NUMERIC(14,3) NOT NULL,
  unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
  reference_id UUID,
  reference_number TEXT,
  reason TEXT,
  movement_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. cost_allocations (estimated managerial allocations kept separate from accounting P&L)
CREATE TABLE IF NOT EXISTS public.cost_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  period_label TEXT NOT NULL,
  expense_ids UUID[] NOT NULL DEFAULT '{}',
  total_expense NUMERIC(14,2) NOT NULL CHECK (total_expense >= 0),
  method TEXT NOT NULL,
  allocated_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  unallocated_remaining NUMERIC(14,2) NOT NULL DEFAULT 0,
  applied_to_products BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22. allocation_items
CREATE TABLE IF NOT EXISTS public.allocation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  allocation_id UUID NOT NULL REFERENCES public.cost_allocations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  basis_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  share_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
  allocated_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  expected_units NUMERIC(14,3) NOT NULL DEFAULT 1,
  allocated_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. pricing_scenarios
CREATE TABLE IF NOT EXISTS public.pricing_scenarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  current_price NUMERIC(14,2) NOT NULL,
  simulated_price NUMERIC(14,2) NOT NULL,
  actual_cost NUMERIC(14,2) NOT NULL,
  expected_quantity NUMERIC(14,3) NOT NULL DEFAULT 1,
  expected_profit NUMERIC(14,2) NOT NULL DEFAULT 0,
  margin_percent NUMERIC(6,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. saved_calculations
CREATE TABLE IF NOT EXISTS public.saved_calculations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  input_payload JSONB NOT NULL,
  summary_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link_to TEXT,
  entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES FOR FAST REPORTING & QUERIES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_products_business_sku ON public.products(business_id, sku);
CREATE INDEX IF NOT EXISTS idx_products_business_category ON public.products(business_id, category_id);
CREATE INDEX IF NOT EXISTS idx_sales_business_date ON public.sales(business_id, sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON public.sale_items(business_id, product_id);
CREATE INDEX IF NOT EXISTS idx_purchases_business_date ON public.purchases(business_id, purchase_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON public.purchase_items(purchase_id);
CREATE INDEX IF NOT EXISTS idx_expenses_business_date ON public.expenses(business_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_inv_movements_product_date ON public.inventory_movements(business_id, product_id, movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_party_date ON public.payments(business_id, party_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_business_read ON public.notifications(business_id, is_read);

-- ============================================================================
-- ROW-LEVEL SECURITY (Each business can strictly access only its own rows)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_business_member(target_business_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.business_members bm
    WHERE bm.business_id = target_business_id
      AND bm.user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'business_settings', 'categories', 'parties', 'suppliers', 'customers',
    'products', 'purchases', 'purchase_items', 'purchase_returns',
    'sales', 'sale_items', 'sales_returns', 'payments',
    'expense_categories', 'expenses', 'other_income', 'inventory_movements',
    'cost_allocations', 'allocation_items', 'pricing_scenarios',
    'saved_calculations', 'notifications', 'audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format(
      'CREATE POLICY "business_isolation_policy" ON public.%I
       FOR ALL USING (public.is_business_member(business_id))
       WITH CHECK (public.is_business_member(business_id));',
      tbl
    );
  END LOOP;
END $$;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users_self_access" ON public.users
  FOR ALL USING (id = auth.uid()) WITH CHECK (id = auth.uid());

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "businesses_member_access" ON public.businesses
  FOR ALL USING (owner_id = auth.uid() OR public.is_business_member(id))
  WITH CHECK (owner_id = auth.uid());

ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members_view_own_businesses" ON public.business_members
  FOR ALL USING (user_id = auth.uid() OR public.is_business_member(business_id));

-- ============================================================================
-- ATOMIC TRANSACTIONAL RPC FOR RECORDING A SALE (Prevents duplicate processing)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_sale_transaction(
  p_business_id UUID,
  p_customer_id UUID,
  p_customer_name TEXT,
  p_invoice_number TEXT,
  p_sale_date DATE,
  p_payment_method TEXT,
  p_amount_paid NUMERIC,
  p_items JSONB,
  p_idempotency_key TEXT
) RETURNS UUID AS $$
DECLARE
  v_existing_id UUID;
  v_sale_id UUID;
  v_item JSONB;
  v_prod RECORD;
  v_qty NUMERIC;
  v_price NUMERIC;
  v_disc NUMERIC;
  v_subtotal NUMERIC := 0;
  v_discount_total NUMERIC := 0;
  v_cogs_total NUMERIC := 0;
  v_net_rev NUMERIC := 0;
  v_allow_backorder BOOLEAN := FALSE;
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Unauthorized business access';
  END IF;

  -- Idempotency check
  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing_id FROM public.sales
    WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;
    IF v_existing_id IS NOT NULL THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  SELECT allow_backorder INTO v_allow_backorder
  FROM public.business_settings WHERE business_id = p_business_id;

  INSERT INTO public.sales (
    business_id, customer_id, customer_name, invoice_number, sale_date,
    payment_method, amount_paid, idempotency_key
  ) VALUES (
    p_business_id, p_customer_id, p_customer_name, p_invoice_number, p_sale_date,
    p_payment_method, p_amount_paid, p_idempotency_key
  ) RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::NUMERIC;
    v_price := (v_item->>'unit_price')::NUMERIC;
    v_disc := COALESCE((v_item->>'discount')::NUMERIC, 0);

    SELECT * INTO v_prod FROM public.products
    WHERE id = (v_item->>'product_id')::UUID AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found';
    END IF;

    IF NOT COALESCE(v_allow_backorder, FALSE) AND v_prod.current_stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for %', v_prod.name;
    END IF;

    INSERT INTO public.sale_items (
      business_id, sale_id, product_id, quantity, unit_price, discount,
      line_net_revenue, line_total, historical_unit_cost, line_cogs, line_gross_profit
    ) VALUES (
      p_business_id, v_sale_id, v_prod.id, v_qty, v_price, v_disc,
      (v_qty * v_price - v_disc), (v_qty * v_price - v_disc),
      v_prod.average_cost, (v_qty * v_prod.average_cost),
      (v_qty * v_price - v_disc) - (v_qty * v_prod.average_cost)
    );

    UPDATE public.products
    SET current_stock = current_stock - v_qty, updated_at = NOW()
    WHERE id = v_prod.id;

    INSERT INTO public.inventory_movements (
      business_id, product_id, movement_type, quantity_change,
      previous_stock, new_stock, unit_cost, reference_id, reference_number, movement_date
    ) VALUES (
      p_business_id, v_prod.id, 'sale', -v_qty,
      v_prod.current_stock, v_prod.current_stock - v_qty,
      v_prod.average_cost, v_sale_id, p_invoice_number, p_sale_date
    );

    v_subtotal := v_subtotal + (v_qty * v_price);
    v_discount_total := v_discount_total + v_disc;
    v_net_rev := v_net_rev + (v_qty * v_price - v_disc);
    v_cogs_total := v_cogs_total + (v_qty * v_prod.average_cost);
  END LOOP;

  UPDATE public.sales
  SET subtotal = v_subtotal,
      discount = v_discount_total,
      total_amount = v_net_rev,
      net_sales_revenue = v_net_rev,
      total_cogs = v_cogs_total,
      gross_profit = v_net_rev - v_cogs_total,
      payment_status = CASE
        WHEN p_amount_paid >= v_net_rev THEN 'paid'
        WHEN p_amount_paid > 0 THEN 'partial'
        ELSE 'unpaid'
      END
  WHERE id = v_sale_id;

  RETURN v_sale_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
