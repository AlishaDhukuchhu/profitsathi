export type CurrencyCode = 'NPR';
export type Language = 'en' | 'ne';
export type ThemeMode = 'light' | 'dark' | 'system';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'esewa' | 'khalti' | 'credit' | 'other';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export type ProfitabilityStatus =
  | 'profitable'
  | 'low_margin'
  | 'break_even'
  | 'loss_making'
  | 'insufficient_data';

export type DateRangePreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'this_year'
  | 'financial_year'
  | 'all_time'
  | 'custom';

export interface DateRangeFilter {
  preset: DateRangePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  createdAt: string;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  ownerName: string;
  businessType: string;
  phone: string;
  email: string;
  address: string;
  panVatNumber?: string;
  logoUrl?: string;
  currency: CurrencyCode;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessSettings {
  businessId: string;
  currency: CurrencyCode;
  language: Language;
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MMM DD, YYYY';
  financialYearStartMonth: number; // e.g., 7 for Shrawan / July
  defaultProfitMargin: number; // % e.g., 20
  lowMarginThreshold: number; // % e.g., 12
  defaultUnit: string;
  customUnits: string[];
  inventoryCostingMethod: 'weighted_average';
  allowBackorder: boolean;
  taxEnabled: boolean;
  defaultTaxRate: number; // 13% VAT in Nepal
  taxInclusivePricing: boolean;
  taxRecoverableByDefault: boolean;
  defaultAllocationMethod: AllocationMethod;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  purchasePrefix: string;
  nextPurchaseNumber: number;
  enabledPaymentMethods: PaymentMethod[];
  theme: ThemeMode;
  notificationPrefs: {
    lowStock: boolean;
    outOfStock: boolean;
    productExpiry: boolean;
    lossMakingProduct: boolean;
    lowProfitMargin: boolean;
    unpaidInvoice: boolean;
    supplierDue: boolean;
    upcomingExpense: boolean;
  };
}

export interface Category {
  id: string;
  businessId: string;
  name: string;
  description?: string;
  color: string;
  createdAt: string;
}

export type PartyType = 'customer' | 'supplier' | 'both';

export interface Party {
  id: string;
  businessId: string;
  type: PartyType;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  panNumber?: string;
  openingBalance: number; // positive = customer owes us / receivable; negative = we owe supplier / payable
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PriceHistoryEntry {
  date: string;
  sellingPrice: number;
  averageCost: number;
  note?: string;
}

export interface Product {
  id: string;
  businessId: string;
  name: string;
  sku: string;
  barcode?: string;
  imageUrl?: string;
  categoryId: string;
  supplierId?: string;
  description?: string;
  unit: string;
  // Purchase / cost profile (weighted average maintained by purchases)
  purchasePrice: number; // base purchase price per unit
  averageCost: number;   // weighted average landed cost per unit
  lastSupplierDiscountPerUnit: number;
  nonRecoverableTaxPerUnit: number;
  transportCostPerUnit: number;
  packagingCostPerUnit: number;
  loadingCostPerUnit: number;
  otherDirectCostPerUnit: number;
  // Selling profile
  sellingPrice: number;
  wholesalePrice?: number;
  defaultDiscount: number; // per unit customer discount
  targetMargin: number;    // %
  // Inventory profile
  openingStock: number;
  currentStock: number;
  lowStockThreshold: number;
  batchNumber?: string;
  expiryDate?: string; // YYYY-MM-DD
  // Overhead estimate per unit (populated from cost allocation or manual estimate)
  allocatedOverheadPerUnit: number;
  // Lifecycle
  archived: boolean;
  priceHistory: PriceHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  supplierDiscount: number;
  nonRecoverableTax: number;
  recoverableTax: number;
  directCostShare: number; // transportation + packaging + loading + additional allocated to this line
  landedUnitCost: number;
  lineTotal: number;
}

export interface Purchase {
  id: string;
  businessId: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string; // YYYY-MM-DD
  items: PurchaseItem[];
  subtotal: number;
  supplierDiscount: number;
  transportCost: number;
  packagingCost: number;
  loadingCost: number;
  additionalCharges: number;
  recoverableTax: number;
  nonRecoverableTax: number;
  totalAmount: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  notes?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface PurchaseReturn {
  id: string;
  businessId: string;
  purchaseId: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  returnDate: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitCost: number;
    total: number;
  }[];
  totalReturnAmount: number;
  reason?: string;
  createdAt: string;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  discount: number; // total discount on this line
  taxRate: number;
  taxAmount: number;
  lineNetRevenue: number; // net revenue excluding recoverable tax
  lineTotal: number;      // customer payable line total
  historicalUnitCost: number; // LOCKED weighted average landed cost at time of sale!
  lineCogs: number;           // historicalUnitCost * quantity
  lineGrossProfit: number;    // lineNetRevenue - lineCogs
}

export interface Sale {
  id: string;
  businessId: string;
  invoiceNumber: string;
  customerId?: string;
  customerName: string;
  saleDate: string; // YYYY-MM-DD
  items: SaleItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  taxRecoverable: boolean;
  totalAmount: number;
  netSalesRevenue: number; // revenue excluding recoverable tax
  totalCogs: number;
  grossProfit: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  notes?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface SalesReturn {
  id: string;
  businessId: string;
  saleId: string;
  invoiceNumber: string;
  customerId?: string;
  customerName: string;
  returnDate: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    historicalUnitCost: number;
    netRefundAmount: number;
    cogsReversed: number;
  }[];
  totalRefundAmount: number;
  totalCogsReversed: number;
  restockItems: boolean;
  reason?: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  businessId: string;
  partyId: string;
  partyName: string;
  direction: 'received' | 'paid'; // received from customer, paid to supplier
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceInvoiceId?: string;
  referenceInvoiceNumber?: string;
  notes?: string;
  createdAt: string;
}

export type ExpenseCategoryName =
  | 'Rent'
  | 'Transportation'
  | 'Packaging'
  | 'Electricity'
  | 'Internet'
  | 'Salary'
  | 'Marketing'
  | 'Delivery'
  | 'Maintenance'
  | 'Storage'
  | 'Payment Fees'
  | 'Wastage & Damage'
  | 'Marketplace Commission'
  | 'Other';

export interface Expense {
  id: string;
  businessId: string;
  name: string;
  category: ExpenseCategoryName;
  amount: number;
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  vendor?: string;
  receiptName?: string;
  description?: string;
  isRecurring: boolean;
  recurringFrequency?: 'monthly' | 'quarterly' | 'yearly';
  nextDueDate?: string;
  expenseType: 'direct' | 'indirect';
  costBehavior: 'fixed' | 'variable' | 'one_time';
  associatedProductId?: string;
  /**
   * CRITICAL ANTI-DOUBLE-COUNTING FLAG:
   * If true, this expense was already capitalized into product purchase landed cost / COGS,
   * so the P&L report will NOT deduct it a second time under Operating Expenses.
   */
  includedInInventoryCost: boolean;
  createdAt: string;
}

export interface OtherIncome {
  id: string;
  businessId: string;
  title: string;
  category: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  createdAt: string;
}

export type InventoryMovementType =
  | 'opening'
  | 'purchase'
  | 'sale'
  | 'sale_return'
  | 'purchase_return'
  | 'adjustment_add'
  | 'adjustment_remove'
  | 'damaged'
  | 'expired';

export interface InventoryMovement {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  type: InventoryMovementType;
  quantityChange: number; // positive or negative
  previousStock: number;
  newStock: number;
  unitCost: number;
  referenceId?: string;
  referenceNumber?: string;
  reason?: string;
  date: string;
  createdAt: string;
}

export type AllocationMethod =
  | 'equal_per_unit'
  | 'expected_units'
  | 'actual_units'
  | 'purchase_value'
  | 'revenue_contribution'
  | 'category'
  | 'custom_percentage'
  | 'custom_amount';

export interface AllocationItem {
  productId: string;
  productName: string;
  basisValue: number;
  sharePercent: number;
  allocatedAmount: number;
  expectedUnits: number;
  allocatedPerUnit: number;
}

export interface CostAllocation {
  id: string;
  businessId: string;
  name: string;
  periodLabel: string;
  expenseIds: string[]; // Prevents allocating the same expense twice inside a batch
  totalExpense: number;
  method: AllocationMethod;
  items: AllocationItem[];
  allocatedTotal: number;
  unallocatedRemaining: number;
  appliedToProducts: boolean;
  notes?: string;
  createdAt: string;
}

export interface SavedCalculation {
  id: string;
  businessId: string;
  name: string;
  createdAt: string;
  input: ProfitCalculatorInput;
  summary: {
    landedCostPerUnit: number;
    actualCostPerUnit: number;
    netSellingPrice: number;
    actualProfitPerUnit: number;
    totalExpectedProfit: number;
    profitMargin: number;
    breakEvenPrice: number;
  };
}

export interface PricingScenario {
  id: string;
  businessId: string;
  productId?: string;
  name: string;
  notes?: string;
  currentPrice: number;
  simulatedPrice: number;
  actualCost: number;
  expectedQuantity: number;
  expectedProfit: number;
  marginPercent: number;
  createdAt: string;
}

export interface WhatIfScenario {
  id: string;
  businessId: string;
  name: string;
  sellingPriceChangePct: number;
  purchaseCostChangePct: number;
  transportChangePct: number;
  packagingChangePct: number;
  salesQtyChangePct: number;
  discountPct: number;
  monthlyExpenseChangePct: number;
  baselineNetProfit: number;
  simulatedNetProfit: number;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type:
    | 'low_stock'
    | 'out_of_stock'
    | 'product_expiry'
    | 'loss_making'
    | 'low_margin'
    | 'unpaid_invoice'
    | 'supplier_due'
    | 'upcoming_expense';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger';
  linkTo: string;
  entityId?: string;
  createdAt: string;
  read: boolean;
}

export interface AuditLog {
  id: string;
  businessId: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  timestamp: string;
}

// Calculator input/output interfaces
export interface ProfitCalculatorInput {
  productName: string;
  quantityPurchased: number;
  expectedUnitsSold?: number;
  purchasePricePerUnit: number;
  sellingPricePerUnit: number;
  // Direct costs (total for batch)
  transportation: number;
  packaging: number;
  loadingUnloading: number;
  supplierCharges: number;
  nonRecoverableTaxes: number;
  otherDirectCosts: number;
  // Indirect overhead (allocated total for batch)
  shopRent: number;
  electricity: number;
  internet: number;
  employeeSalary: number;
  marketing: number;
  delivery: number;
  otherOverhead: number;
  // Discounts
  supplierDiscount: number;       // total discount on purchase batch
  customerDiscountPerUnit: number; // per unit discount given to buyer
  // Targets
  targetMarginPercent: number;
  targetMarkupPercent: number;
}

export interface ProfitCalculatorResult {
  isValid: boolean;
  validationErrors: string[];
  quantity: number;
  expectedUnitsSold: number;
  grossPurchaseCost: number;
  netPurchaseCost: number;
  totalDirectCosts: number;
  totalLandedCost: number;
  landedCostPerUnit: number;
  totalIndirectOverhead: number;
  allocatedOverheadPerUnit: number;
  actualCostPerUnit: number;
  netSellingPrice: number;
  basicProfitPerUnit: number;
  actualProfitPerUnit: number;
  profitDifferencePerUnit: number; // actual - basic (negative means hidden costs reduced profit)
  totalExpectedRevenue: number;
  totalExpectedCost: number;
  totalExpectedProfit: number;
  profitMarginPercent: number;
  markupPercent: number;
  breakEvenSellingPrice: number;
  recommendedPriceForTargetMargin: number | null;
  recommendedPriceForTargetMarkup: number;
  status: ProfitabilityStatus;
  perUnitBreakdown: {
    purchaseCost: number;
    transportation: number;
    packaging: number;
    loadingUnloading: number;
    supplierCharges: number;
    nonRecoverableTaxes: number;
    otherDirectCosts: number;
    allocatedOverhead: number;
  };
}

export interface AppState {
  schemaVersion: number;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  onboardingCompleted: boolean;
  user: UserProfile | null;
  businesses: Business[];
  activeBusinessId: string;
  settingsByBusiness: Record<string, BusinessSettings>;
  categories: Category[];
  parties: Party[];
  products: Product[];
  purchases: Purchase[];
  purchaseReturns: PurchaseReturn[];
  sales: Sale[];
  salesReturns: SalesReturn[];
  payments: PaymentRecord[];
  expenses: Expense[];
  otherIncomes: OtherIncome[];
  inventoryMovements: InventoryMovement[];
  costAllocations: CostAllocation[];
  savedCalculations: SavedCalculation[];
  pricingScenarios: PricingScenario[];
  whatIfScenarios: WhatIfScenario[];
  readNotificationIds: string[];
  auditLogs: AuditLog[];
}
