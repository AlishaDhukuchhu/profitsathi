import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AppNotification,
  AppState,
  Business,
  BusinessSettings,
  Category,
  CostAllocation,
  DateRangeFilter,
  DateRangePreset,
  Expense,
  InventoryMovementType,
  Language,
  OtherIncome,
  Party,
  PaymentMethod,
  PaymentRecord,
  PricingScenario,
  Product,
  Purchase,
  PurchaseReturn,
  Sale,
  SalesReturn,
  SavedCalculation,
  ThemeMode,
  WhatIfScenario,
} from '../types';
import { createDefaultSettings, createDemoState } from '../data/demoData';
import { storageRepository, CURRENT_SCHEMA_VERSION } from '../lib/storage';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { generateId, getDateRangeForPreset, roundDecimal } from '../lib/format';
import { t } from '../lib/i18n';
import {
  calculateCostAfterPurchaseReturn,
  calculateProductProfitabilityList,
  calculateWeightedAverageCost,
  decAdd,
  decMul,
  decSub,
  roundCurrency,
} from '../lib/calculations/engine';
import { buildAppNotifications } from '../lib/calculations/insights';

export interface CreateSalePayload {
  customerId?: string;
  customerName: string;
  invoiceNumber?: string;
  saleDate: string;
  items: {
    productId: string;
    quantity: number;
    unitPrice: number;
    discount: number;
    taxRate: number;
  }[];
  extraDiscount?: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  notes?: string;
  idempotencyKey?: string;
}

export interface CreatePurchasePayload {
  supplierId: string;
  invoiceNumber?: string;
  purchaseDate: string;
  items: {
    productId: string;
    quantity: number;
    unitCost: number;
    supplierDiscount: number;
    nonRecoverableTax: number;
    recoverableTax: number;
  }[];
  transportCost: number;
  packagingCost: number;
  loadingCost: number;
  additionalCharges: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  notes?: string;
  idempotencyKey?: string;
}

interface AppContextValue {
  state: AppState;
  activeBusiness: Business;
  settings: BusinessSettings;
  dateRange: DateRangeFilter;
  setDateRangePreset: (preset: DateRangePreset) => void;
  setCustomDateRange: (startDate: string, endDate: string) => void;
  // Scoped active business entities
  categories: Category[];
  parties: Party[];
  customers: Party[];
  suppliers: Party[];
  products: Product[];
  purchases: Purchase[];
  purchaseReturns: PurchaseReturn[];
  sales: Sale[];
  salesReturns: SalesReturn[];
  payments: PaymentRecord[];
  expenses: Expense[];
  otherIncomes: OtherIncome[];
  inventoryMovements: AppState['inventoryMovements'];
  costAllocations: CostAllocation[];
  savedCalculations: SavedCalculation[];
  pricingScenarios: PricingScenario[];
  whatIfScenarios: WhatIfScenario[];
  notifications: AppNotification[];
  unreadNotificationCount: number;
  // Translations & UI settings
  tr: (key: string, fallback?: string) => string;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: ThemeMode) => void;
  // Auth & Business
  login: (email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  signup: (fullName: string, email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  logout: () => void;
  exploreDemoBusiness: () => void;
  completeOnboarding: (payload: {
    business: Partial<Business>;
    monthlyExpenses: { name: string; category: Expense['category']; amount: number }[];
    settingsPatch: Partial<BusinessSettings>;
    firstProduct?: {
      name: string;
      sku: string;
      purchasePrice: number;
      sellingPrice: number;
      openingStock: number;
      unit: string;
    };
  }) => void;
  switchBusiness: (businessId: string) => void;
  createBusiness: (biz: { name: string; ownerName: string; businessType: string; phone: string; email: string; address: string }) => void;
  updateBusinessProfile: (patch: Partial<Business>) => void;
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  // Product & Category CRUD
  addProduct: (product: Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt' | 'priceHistory' | 'archived'>) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  duplicateProduct: (id: string) => Product | null;
  archiveProduct: (id: string, archived?: boolean) => void;
  deleteProduct: (id: string) => { ok: boolean; message?: string };
  addCategory: (cat: { name: string; description?: string; color: string }) => Category;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  deleteCategory: (id: string) => { ok: boolean; message?: string };
  // Parties
  addParty: (party: Omit<Party, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>) => Party;
  updateParty: (id: string, patch: Partial<Party>) => void;
  deleteParty: (id: string) => { ok: boolean; message?: string };
  // Transactions
  createSale: (payload: CreateSalePayload) => { ok: boolean; sale?: Sale; error?: string };
  recordSalePayment: (saleId: string, amount: number, method: PaymentMethod, date: string, notes?: string) => void;
  createSalesReturn: (payload: {
    saleId: string;
    returnDate: string;
    items: { productId: string; quantity: number }[];
    restockItems: boolean;
    reason?: string;
  }) => { ok: boolean; error?: string };
  createPurchase: (payload: CreatePurchasePayload) => { ok: boolean; purchase?: Purchase; error?: string };
  recordPurchasePayment: (purchaseId: string, amount: number, method: PaymentMethod, date: string, notes?: string) => void;
  createPurchaseReturn: (payload: {
    purchaseId: string;
    returnDate: string;
    items: { productId: string; quantity: number }[];
    reason?: string;
  }) => { ok: boolean; error?: string };
  recordStockAdjustment: (payload: {
    productId: string;
    type: Extract<InventoryMovementType, 'adjustment_add' | 'adjustment_remove' | 'damaged' | 'expired'>;
    quantity: number;
    date: string;
    reason?: string;
  }) => { ok: boolean; error?: string };
  // Expenses & Other Income & Payments
  addExpense: (exp: Omit<Expense, 'id' | 'businessId' | 'createdAt'>) => Expense;
  updateExpense: (id: string, patch: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  addOtherIncome: (inc: Omit<OtherIncome, 'id' | 'businessId' | 'createdAt'>) => OtherIncome;
  deleteOtherIncome: (id: string) => void;
  recordPartyPayment: (pmt: Omit<PaymentRecord, 'id' | 'businessId' | 'createdAt'>) => void;
  // Profitability Tools Persistence
  saveCostAllocation: (alloc: Omit<CostAllocation, 'id' | 'businessId' | 'createdAt'>, applyToProducts: boolean) => void;
  deleteCostAllocation: (id: string) => void;
  saveProfitCalculation: (calc: Omit<SavedCalculation, 'id' | 'businessId' | 'createdAt'>) => void;
  deleteProfitCalculation: (id: string) => void;
  savePricingScenario: (scen: Omit<PricingScenario, 'id' | 'businessId' | 'createdAt'>) => void;
  deletePricingScenario: (id: string) => void;
  saveWhatIfScenario: (scen: Omit<WhatIfScenario, 'id' | 'businessId' | 'createdAt'>) => void;
  deleteWhatIfScenario: (id: string) => void;
  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  // Data Management & Import
  bulkImportProducts: (rows: Omit<Product, 'id' | 'businessId' | 'createdAt' | 'updatedAt' | 'priceHistory' | 'archived'>[]) => number;
  bulkImportParties: (rows: Omit<Party, 'id' | 'businessId' | 'createdAt' | 'updatedAt'>[]) => number;
  bulkImportExpenses: (rows: Omit<Expense, 'id' | 'businessId' | 'createdAt'>[]) => number;
  restoreBackupJson: (jsonStr: string) => { ok: boolean; message: string };
  resetDemoData: () => void;
  isSupabaseReady: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadInitialState(): AppState {
  const existing = storageRepository.loadState();
  if (existing && existing.businesses && existing.businesses.length > 0) {
    return existing;
  }
  const demo = createDemoState();
  storageRepository.saveState(demo);
  return demo;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [dateRange, setDateRange] = useState<DateRangeFilter>(() =>
    getDateRangeForPreset('this_month')
  );

  // Persist to localStorage automatically whenever state updates
  useEffect(() => {
    storageRepository.saveState(state);
  }, [state]);

  const activeBusiness = useMemo(() => {
    return (
      state.businesses.find((b) => b.id === state.activeBusinessId) ?? state.businesses[0]
    );
  }, [state.businesses, state.activeBusinessId]);

  const settings = useMemo(() => {
    return (
      state.settingsByBusiness[activeBusiness.id] ?? createDefaultSettings(activeBusiness.id)
    );
  }, [state.settingsByBusiness, activeBusiness.id]);

  // Apply light/dark theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark =
        settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
      root.classList.toggle('dark', shouldDark);
    };
    applyTheme();
    if (settings.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
  }, [settings.theme]);

  const bizId = activeBusiness.id;

  // Business-scoped slices
  const categories = useMemo(
    () => state.categories.filter((c) => c.businessId === bizId),
    [state.categories, bizId]
  );
  const parties = useMemo(
    () => state.parties.filter((p) => p.businessId === bizId),
    [state.parties, bizId]
  );
  const customers = useMemo(
    () => parties.filter((p) => p.type === 'customer' || p.type === 'both'),
    [parties]
  );
  const suppliers = useMemo(
    () => parties.filter((p) => p.type === 'supplier' || p.type === 'both'),
    [parties]
  );
  const products = useMemo(
    () => state.products.filter((p) => p.businessId === bizId),
    [state.products, bizId]
  );
  const purchases = useMemo(
    () => state.purchases.filter((p) => p.businessId === bizId),
    [state.purchases, bizId]
  );
  const purchaseReturns = useMemo(
    () => state.purchaseReturns.filter((p) => p.businessId === bizId),
    [state.purchaseReturns, bizId]
  );
  const sales = useMemo(
    () => state.sales.filter((s) => s.businessId === bizId),
    [state.sales, bizId]
  );
  const salesReturns = useMemo(
    () => state.salesReturns.filter((r) => r.businessId === bizId),
    [state.salesReturns, bizId]
  );
  const payments = useMemo(
    () => state.payments.filter((p) => p.businessId === bizId),
    [state.payments, bizId]
  );
  const expenses = useMemo(
    () => state.expenses.filter((e) => e.businessId === bizId),
    [state.expenses, bizId]
  );
  const otherIncomes = useMemo(
    () => state.otherIncomes.filter((i) => i.businessId === bizId),
    [state.otherIncomes, bizId]
  );
  const inventoryMovements = useMemo(
    () => state.inventoryMovements.filter((m) => m.businessId === bizId),
    [state.inventoryMovements, bizId]
  );
  const costAllocations = useMemo(
    () => state.costAllocations.filter((a) => a.businessId === bizId),
    [state.costAllocations, bizId]
  );
  const savedCalculations = useMemo(
    () => state.savedCalculations.filter((c) => c.businessId === bizId),
    [state.savedCalculations, bizId]
  );
  const pricingScenarios = useMemo(
    () => state.pricingScenarios.filter((s) => s.businessId === bizId),
    [state.pricingScenarios, bizId]
  );
  const whatIfScenarios = useMemo(
    () => state.whatIfScenarios.filter((w) => w.businessId === bizId),
    [state.whatIfScenarios, bizId]
  );

  const notifications = useMemo(() => {
    const profRows = calculateProductProfitabilityList(products, sales, salesReturns, settings);
    return buildAppNotifications(
      products,
      profRows,
      sales,
      purchases,
      expenses,
      settings,
      state.readNotificationIds
    );
  }, [products, sales, salesReturns, purchases, expenses, settings, state.readNotificationIds]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const tr = useCallback(
    (key: string, fallback?: string) => t(key, settings.language, fallback),
    [settings.language]
  );

  const setDateRangePreset = useCallback(
    (preset: DateRangePreset) => {
      setDateRange(getDateRangeForPreset(preset, new Date(), settings.financialYearStartMonth));
    },
    [settings.financialYearStartMonth]
  );

  const setCustomDateRange = useCallback((startDate: string, endDate: string) => {
    setDateRange({ preset: 'custom', startDate, endDate });
  }, []);

  const updateSettings = useCallback((patch: Partial<BusinessSettings>) => {
    setState((prev) => {
      const current =
        prev.settingsByBusiness[prev.activeBusinessId] ??
        createDefaultSettings(prev.activeBusinessId);
      return {
        ...prev,
        settingsByBusiness: {
          ...prev.settingsByBusiness,
          [prev.activeBusinessId]: { ...current, ...patch },
        },
      };
    });
  }, []);

  const setLanguage = useCallback(
    (language: Language) => updateSettings({ language }),
    [updateSettings]
  );
  const setTheme = useCallback((theme: ThemeMode) => updateSettings({ theme }), [updateSettings]);

  // Auth actions
  const login = useCallback(async (email: string, password: string) => {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, message: error.message };
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        isDemoMode: false,
        user: {
          id: data.user.id,
          email: data.user.email ?? email,
          fullName: (data.user.user_metadata?.full_name as string) || email.split('@')[0],
          createdAt: data.user.created_at,
        },
      }));
      return { ok: true };
    }
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      user: prev.user ?? {
        id: generateId('usr'),
        email,
        fullName: email.split('@')[0],
        createdAt: new Date().toISOString().slice(0, 10),
      },
    }));
    return { ok: true };
  }, []);

  const signup = useCallback(async (fullName: string, email: string, password: string) => {
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) return { ok: false, message: error.message };
      const uid = data.user?.id ?? generateId('usr');
      const newBizId = generateId('biz');
      const now = new Date().toISOString().slice(0, 10);
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        isDemoMode: false,
        onboardingCompleted: false,
        user: { id: uid, email, fullName, createdAt: now },
        businesses: [
          ...prev.businesses,
          {
            id: newBizId,
            ownerId: uid,
            name: `${fullName}'s Shop`,
            ownerName: fullName,
            businessType: 'Retail Shop',
            phone: '',
            email,
            address: 'Kathmandu, Nepal',
            currency: 'NPR',
            createdAt: now,
            updatedAt: now,
          },
        ],
        activeBusinessId: newBizId,
        settingsByBusiness: {
          ...prev.settingsByBusiness,
          [newBizId]: createDefaultSettings(newBizId),
        },
      }));
      return { ok: true };
    }

    const uid = generateId('usr');
    const newBizId = generateId('biz');
    const now = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      isDemoMode: false,
      onboardingCompleted: false,
      user: { id: uid, email, fullName, createdAt: now },
      businesses: [
        ...prev.businesses,
        {
          id: newBizId,
          ownerId: uid,
          name: `${fullName}'s Shop`,
          ownerName: fullName,
          businessType: 'Retail Shop',
          phone: '',
          email,
          address: 'Kathmandu, Nepal',
          currency: 'NPR',
          createdAt: now,
          updatedAt: now,
        },
      ],
      activeBusinessId: newBizId,
      settingsByBusiness: {
        ...prev.settingsByBusiness,
        [newBizId]: createDefaultSettings(newBizId),
      },
      categories: [
        ...prev.categories,
        {
          id: generateId('cat'),
          businessId: newBizId,
          name: 'General Retail',
          description: 'Default product category',
          color: '#087F5B',
          createdAt: now,
        },
      ],
    }));
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    if (supabase) {
      void supabase.auth.signOut();
    }
    setState((prev) => ({ ...prev, isAuthenticated: false }));
  }, []);

  const exploreDemoBusiness = useCallback(() => {
    const demo = createDemoState();
    setState(demo);
  }, []);

  const completeOnboarding: AppContextValue['completeOnboarding'] = useCallback(
    ({ business: bizPatch, monthlyExpenses, settingsPatch, firstProduct }) => {
      const now = new Date().toISOString().slice(0, 10);
      setState((prev) => {
        const id = prev.activeBusinessId;
        const updatedBusinesses = prev.businesses.map((b) =>
          b.id === id ? { ...b, ...bizPatch, updatedAt: now } : b
        );
        const curSettings = prev.settingsByBusiness[id] ?? createDefaultSettings(id);
        const newExpenses: Expense[] = monthlyExpenses
          .filter((e) => e.amount > 0)
          .map((e) => ({
            id: generateId('exp'),
            businessId: id,
            name: e.name,
            category: e.category,
            amount: roundCurrency(e.amount),
            date: now,
            paymentMethod: 'cash',
            isRecurring: true,
            recurringFrequency: 'monthly',
            expenseType: 'indirect',
            costBehavior: 'fixed',
            includedInInventoryCost: false,
            createdAt: now,
          }));

        let defaultCatId = prev.categories.find((c) => c.businessId === id)?.id;
        const extraCategories: Category[] = [];
        if (!defaultCatId) {
          defaultCatId = generateId('cat');
          extraCategories.push({
            id: defaultCatId,
            businessId: id,
            name: 'General Retail',
            description: 'Default store category',
            color: '#087F5B',
            createdAt: now,
          });
        }

        const extraProducts: Product[] = [];
        const extraMovements: AppState['inventoryMovements'] = [];
        if (firstProduct && firstProduct.name.trim()) {
          const prodId = generateId('prd');
          extraProducts.push({
            id: prodId,
            businessId: id,
            name: firstProduct.name.trim(),
            sku: firstProduct.sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
            categoryId: defaultCatId,
            unit: firstProduct.unit || 'Piece',
            purchasePrice: firstProduct.purchasePrice,
            averageCost: firstProduct.purchasePrice,
            lastSupplierDiscountPerUnit: 0,
            nonRecoverableTaxPerUnit: 0,
            transportCostPerUnit: 0,
            packagingCostPerUnit: 0,
            loadingCostPerUnit: 0,
            otherDirectCostPerUnit: 0,
            sellingPrice: firstProduct.sellingPrice,
            defaultDiscount: 0,
            targetMargin: settingsPatch.defaultProfitMargin ?? curSettings.defaultProfitMargin,
            openingStock: firstProduct.openingStock,
            currentStock: firstProduct.openingStock,
            lowStockThreshold: Math.max(5, Math.round(firstProduct.openingStock * 0.2)),
            allocatedOverheadPerUnit: 0,
            archived: false,
            priceHistory: [
              {
                date: now,
                sellingPrice: firstProduct.sellingPrice,
                averageCost: firstProduct.purchasePrice,
                note: 'Initial onboarding product',
              },
            ],
            createdAt: now,
            updatedAt: now,
          });
          if (firstProduct.openingStock > 0) {
            extraMovements.push({
              id: generateId('mov'),
              businessId: id,
              productId: prodId,
              productName: firstProduct.name.trim(),
              type: 'opening',
              quantityChange: firstProduct.openingStock,
              previousStock: 0,
              newStock: firstProduct.openingStock,
              unitCost: firstProduct.purchasePrice,
              reason: 'Opening stock',
              date: now,
              createdAt: now,
            });
          }
        }

        return {
          ...prev,
          onboardingCompleted: true,
          businesses: updatedBusinesses,
          settingsByBusiness: {
            ...prev.settingsByBusiness,
            [id]: { ...curSettings, ...settingsPatch },
          },
          categories: [...prev.categories, ...extraCategories],
          expenses: [...newExpenses, ...prev.expenses],
          products: [...extraProducts, ...prev.products],
          inventoryMovements: [...extraMovements, ...prev.inventoryMovements],
        };
      });
    },
    []
  );

  const switchBusiness = useCallback((businessId: string) => {
    setState((prev) => ({ ...prev, activeBusinessId: businessId }));
  }, []);

  const createBusiness: AppContextValue['createBusiness'] = useCallback((biz) => {
    const id = generateId('biz');
    const now = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      businesses: [
        ...prev.businesses,
        {
          id,
          ownerId: prev.user?.id ?? 'local-owner',
          name: biz.name,
          ownerName: biz.ownerName,
          businessType: biz.businessType,
          phone: biz.phone,
          email: biz.email,
          address: biz.address,
          currency: 'NPR',
          createdAt: now,
          updatedAt: now,
        },
      ],
      activeBusinessId: id,
      settingsByBusiness: {
        ...prev.settingsByBusiness,
        [id]: createDefaultSettings(id),
      },
      categories: [
        ...prev.categories,
        {
          id: generateId('cat'),
          businessId: id,
          name: 'General Retail',
          color: '#087F5B',
          createdAt: now,
        },
      ],
    }));
  }, []);

  const updateBusinessProfile = useCallback((patch: Partial<Business>) => {
    const now = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      businesses: prev.businesses.map((b) =>
        b.id === prev.activeBusinessId ? { ...b, ...patch, updatedAt: now } : b
      ),
    }));
  }, []);

  // Products
  const addProduct: AppContextValue['addProduct'] = useCallback(
    (input) => {
      const now = new Date().toISOString().slice(0, 10);
      const id = generateId('prd');
      const created: Product = {
        ...input,
        id,
        businessId: bizId,
        archived: false,
        priceHistory: [
          {
            date: now,
            sellingPrice: input.sellingPrice,
            averageCost: input.averageCost,
            note: 'Initial product setup',
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        products: [created, ...prev.products],
        inventoryMovements:
          created.currentStock > 0
            ? [
                {
                  id: generateId('mov'),
                  businessId: prev.activeBusinessId,
                  productId: created.id,
                  productName: created.name,
                  type: 'opening',
                  quantityChange: created.currentStock,
                  previousStock: 0,
                  newStock: created.currentStock,
                  unitCost: created.averageCost,
                  reason: 'Opening inventory',
                  date: now,
                  createdAt: now,
                },
                ...prev.inventoryMovements,
              ]
            : prev.inventoryMovements,
      }));
      return created;
    },
    [bizId]
  );

  const updateProduct = useCallback((id: string, patch: Partial<Product>) => {
    const now = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== id) return p;
        const priceChanged =
          (patch.sellingPrice !== undefined && patch.sellingPrice !== p.sellingPrice) ||
          (patch.averageCost !== undefined && patch.averageCost !== p.averageCost);
        const nextHistory = priceChanged
          ? [
              ...p.priceHistory,
              {
                date: now,
                sellingPrice: patch.sellingPrice ?? p.sellingPrice,
                averageCost: patch.averageCost ?? p.averageCost,
                note: 'Updated product pricing / cost',
              },
            ]
          : p.priceHistory;
        return { ...p, ...patch, priceHistory: nextHistory, updatedAt: now };
      }),
    }));
  }, []);

  const duplicateProduct = useCallback(
    (id: string) => {
      const orig = products.find((p) => p.id === id);
      if (!orig) return null;
      const now = new Date().toISOString().slice(0, 10);
      const copy: Product = {
        ...orig,
        id: generateId('prd'),
        name: `${orig.name} (Copy)`,
        sku: `${orig.sku}-${Math.floor(10 + Math.random() * 89)}`,
        currentStock: 0,
        openingStock: 0,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, products: [copy, ...prev.products] }));
      return copy;
    },
    [products]
  );

  const archiveProduct = useCallback((id: string, archived = true) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, archived } : p)),
    }));
  }, []);

  const deleteProduct = useCallback(
    (id: string) => {
      const usedInSales = sales.some((s) => s.items.some((i) => i.productId === id));
      const usedInPurchases = purchases.some((p) => p.items.some((i) => i.productId === id));
      if (usedInSales || usedInPurchases) {
        return {
          ok: false,
          message:
            'This product has historical sales or purchases. Archive it instead so historical profit reports stay accurate.',
        };
      }
      setState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== id),
      }));
      return { ok: true };
    },
    [sales, purchases]
  );

  // Categories
  const addCategory: AppContextValue['addCategory'] = useCallback(
    (cat) => {
      const created: Category = {
        id: generateId('cat'),
        businessId: bizId,
        name: cat.name.trim(),
        description: cat.description,
        color: cat.color || '#087F5B',
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({ ...prev, categories: [...prev.categories, created] }));
      return created;
    },
    [bizId]
  );

  const updateCategory = useCallback((id: string, patch: Partial<Category>) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }, []);

  const deleteCategory = useCallback(
    (id: string) => {
      const inUse = products.some((p) => p.categoryId === id);
      if (inUse) {
        return {
          ok: false,
          message: 'Reassign products in this category before deleting it.',
        };
      }
      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      return { ok: true };
    },
    [products]
  );

  // Parties
  const addParty: AppContextValue['addParty'] = useCallback(
    (party) => {
      const now = new Date().toISOString().slice(0, 10);
      const created: Party = {
        ...party,
        id: generateId('pty'),
        businessId: bizId,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, parties: [created, ...prev.parties] }));
      return created;
    },
    [bizId]
  );

  const updateParty = useCallback((id: string, patch: Partial<Party>) => {
    const now = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      parties: prev.parties.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now } : p)),
    }));
  }, []);

  const deleteParty = useCallback(
    (id: string) => {
      const hasTx =
        sales.some((s) => s.customerId === id) || purchases.some((p) => p.supplierId === id);
      if (hasTx) {
        return {
          ok: false,
          message: 'Cannot delete a party with existing sales or purchase history.',
        };
      }
      setState((prev) => ({
        ...prev,
        parties: prev.parties.filter((p) => p.id !== id),
      }));
      return { ok: true };
    },
    [sales, purchases]
  );

  // Create Sale (Atomic inventory deduction + Locked historicalUnitCost!)
  const createSale: AppContextValue['createSale'] = useCallback(
    (payload) => {
      if (payload.items.length === 0) {
        return { ok: false, error: 'Add at least one product to record a sale.' };
      }

      // Duplicate idempotency guard
      if (payload.idempotencyKey) {
        const dup = sales.find((s) => s.idempotencyKey === payload.idempotencyKey);
        if (dup) return { ok: true, sale: dup };
      }

      const prodMap = new Map(products.map((p) => [p.id, p]));
      // Validate stock unless backorders explicitly allowed
      for (const line of payload.items) {
        const prod = prodMap.get(line.productId);
        if (!prod) return { ok: false, error: 'Selected product was not found.' };
        if (line.quantity <= 0) return { ok: false, error: `Invalid quantity for ${prod.name}.` };
        if (!settings.allowBackorder && prod.currentStock < line.quantity) {
          return {
            ok: false,
            error: `Insufficient stock for ${prod.name}. Available: ${prod.currentStock} ${prod.unit}.`,
          };
        }
      }

      const invoiceNumber =
        payload.invoiceNumber?.trim() ||
        `${settings.invoicePrefix}${settings.nextInvoiceNumber}`;
      const saleId = generateId('sale');
      const now = new Date().toISOString().slice(0, 10);

      let subtotal = 0;
      let lineDiscounts = 0;
      let taxAmount = 0;
      let netSalesRevenue = 0;
      let totalCogs = 0;

      const builtItems = payload.items.map((line) => {
        const prod = prodMap.get(line.productId)!;
        const grossLine = decMul(line.quantity, line.unitPrice);
        const disc = Math.min(grossLine, Math.max(0, line.discount));
        const taxableBase = decSub(grossLine, disc);
        const lineTax =
          line.taxRate > 0
            ? settings.taxInclusivePricing
              ? roundCurrency(taxableBase - taxableBase / (1 + line.taxRate / 100))
              : roundCurrency(decMul(taxableBase, line.taxRate / 100))
            : 0;
        const lineNet = settings.taxInclusivePricing
          ? settings.taxRecoverableByDefault
            ? roundCurrency(decSub(taxableBase, lineTax))
            : roundCurrency(taxableBase)
          : roundCurrency(taxableBase);
        const lineTotal = settings.taxInclusivePricing
          ? roundCurrency(taxableBase)
          : roundCurrency(decAdd(taxableBase, lineTax));

        // LOCK historical landed cost at the moment of sale!
        const historicalUnitCost = roundCurrency(prod.averageCost);
        const lineCogs = roundCurrency(decMul(line.quantity, historicalUnitCost));

        subtotal = decAdd(subtotal, grossLine);
        lineDiscounts = decAdd(lineDiscounts, disc);
        taxAmount = decAdd(taxAmount, lineTax);
        netSalesRevenue = decAdd(netSalesRevenue, lineNet);
        totalCogs = decAdd(totalCogs, lineCogs);

        return {
          id: generateId('si'),
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: roundCurrency(disc),
          taxRate: line.taxRate,
          taxAmount: lineTax,
          lineNetRevenue: lineNet,
          lineTotal,
          historicalUnitCost,
          lineCogs,
          lineGrossProfit: roundCurrency(decSub(lineNet, lineCogs)),
        };
      });

      const extraDisc = Math.min(netSalesRevenue, Math.max(0, payload.extraDiscount ?? 0));
      const totalDiscount = roundCurrency(decAdd(lineDiscounts, extraDisc));
      const finalNetRevenue = roundCurrency(decSub(netSalesRevenue, extraDisc));
      const finalTotal = roundCurrency(
        settings.taxInclusivePricing
          ? decSub(
              builtItems.reduce((a, b) => decAdd(a, b.lineTotal), 0),
              extraDisc
            )
          : decAdd(finalNetRevenue, taxAmount)
      );
      const safePaid = Math.min(finalTotal, Math.max(0, roundCurrency(payload.amountPaid)));

      const sale: Sale = {
        id: saleId,
        businessId: bizId,
        invoiceNumber,
        customerId: payload.customerId,
        customerName: payload.customerName || 'Walk-in Retail Customer',
        saleDate: payload.saleDate,
        items: builtItems,
        subtotal: roundCurrency(subtotal),
        discount: totalDiscount,
        taxAmount: roundCurrency(taxAmount),
        taxRecoverable: settings.taxRecoverableByDefault,
        totalAmount: finalTotal,
        netSalesRevenue: finalNetRevenue,
        totalCogs: roundCurrency(totalCogs),
        grossProfit: roundCurrency(decSub(finalNetRevenue, totalCogs)),
        amountPaid: safePaid,
        paymentMethod: payload.paymentMethod,
        paymentStatus:
          safePaid >= finalTotal - 0.01 ? 'paid' : safePaid > 0 ? 'partial' : 'unpaid',
        notes: payload.notes,
        idempotencyKey: payload.idempotencyKey,
        createdAt: now,
      };

      const qtyByProd = new Map<string, number>();
      for (const it of builtItems) {
        qtyByProd.set(it.productId, (qtyByProd.get(it.productId) ?? 0) + it.quantity);
      }

      setState((prev) => {
        const curSettings =
          prev.settingsByBusiness[prev.activeBusinessId] ??
          createDefaultSettings(prev.activeBusinessId);
        const movements: AppState['inventoryMovements'] = [];
        const updatedProducts = prev.products.map((p) => {
          const soldQty = qtyByProd.get(p.id);
          if (!soldQty) return p;
          const nextStock = roundDecimal(p.currentStock - soldQty, 3);
          movements.push({
            id: generateId('mov'),
            businessId: prev.activeBusinessId,
            productId: p.id,
            productName: p.name,
            type: 'sale',
            quantityChange: -soldQty,
            previousStock: p.currentStock,
            newStock: nextStock,
            unitCost: p.averageCost,
            referenceId: sale.id,
            referenceNumber: sale.invoiceNumber,
            reason: `Sold to ${sale.customerName}`,
            date: sale.saleDate,
            createdAt: now,
          });
          return { ...p, currentStock: nextStock, updatedAt: now };
        });

        return {
          ...prev,
          sales: [sale, ...prev.sales],
          products: updatedProducts,
          inventoryMovements: [...movements, ...prev.inventoryMovements],
          settingsByBusiness: {
            ...prev.settingsByBusiness,
            [prev.activeBusinessId]: {
              ...curSettings,
              nextInvoiceNumber: curSettings.nextInvoiceNumber + 1,
            },
          },
        };
      });

      return { ok: true, sale };
    },
    [bizId, products, sales, settings]
  );

  const recordSalePayment = useCallback(
    (saleId: string, amount: number, method: PaymentMethod, date: string, notes?: string) => {
      if (amount <= 0) return;
      const now = new Date().toISOString().slice(0, 10);
      setState((prev) => {
        const target = prev.sales.find((s) => s.id === saleId);
        if (!target) return prev;
        const newPaid = Math.min(target.totalAmount, roundCurrency(decAdd(target.amountPaid, amount)));
        const nextSales = prev.sales.map((s) =>
          s.id === saleId
            ? {
                ...s,
                amountPaid: newPaid,
                paymentStatus:
                  newPaid >= s.totalAmount - 0.01 ? ('paid' as const) : ('partial' as const),
              }
            : s
        );
        const newPayment: PaymentRecord | null = target.customerId
          ? {
              id: generateId('pmt'),
              businessId: prev.activeBusinessId,
              partyId: target.customerId,
              partyName: target.customerName,
              direction: 'received',
              amount: roundCurrency(amount),
              paymentDate: date,
              paymentMethod: method,
              referenceInvoiceId: target.id,
              referenceInvoiceNumber: target.invoiceNumber,
              notes: notes || `Payment for ${target.invoiceNumber}`,
              createdAt: now,
            }
          : null;
        return {
          ...prev,
          sales: nextSales,
          payments: newPayment ? [newPayment, ...prev.payments] : prev.payments,
        };
      });
    },
    []
  );

  const createSalesReturn: AppContextValue['createSalesReturn'] = useCallback(
    ({ saleId, returnDate, items, restockItems, reason }) => {
      const sale = sales.find((s) => s.id === saleId);
      if (!sale) return { ok: false, error: 'Original invoice not found.' };
      if (items.length === 0) return { ok: false, error: 'Select at least one item to return.' };

      const built: SalesReturn['items'] = [];
      let totalRefund = 0;
      let totalCogsRev = 0;

      for (const req of items) {
        if (req.quantity <= 0) continue;
        const orig = sale.items.find((i) => i.productId === req.productId);
        if (!orig) continue;
        const qty = Math.min(orig.quantity, req.quantity);
        const netUnitRev = orig.lineNetRevenue / Math.max(1, orig.quantity);
        const refund = roundCurrency(decMul(qty, netUnitRev));
        const cogsRev = roundCurrency(decMul(qty, orig.historicalUnitCost));
        totalRefund = decAdd(totalRefund, refund);
        totalCogsRev = decAdd(totalCogsRev, cogsRev);
        built.push({
          productId: orig.productId,
          productName: orig.productName,
          quantity: qty,
          unitPrice: orig.unitPrice,
          historicalUnitCost: orig.historicalUnitCost,
          netRefundAmount: refund,
          cogsReversed: cogsRev,
        });
      }

      if (built.length === 0) return { ok: false, error: 'No valid return quantities entered.' };

      const now = new Date().toISOString().slice(0, 10);
      const sr: SalesReturn = {
        id: generateId('sret'),
        businessId: bizId,
        saleId: sale.id,
        invoiceNumber: sale.invoiceNumber,
        customerId: sale.customerId,
        customerName: sale.customerName,
        returnDate,
        items: built,
        totalRefundAmount: roundCurrency(totalRefund),
        totalCogsReversed: roundCurrency(totalCogsRev),
        restockItems,
        reason,
        createdAt: now,
      };

      setState((prev) => {
        const movements: AppState['inventoryMovements'] = [];
        const updatedProducts = restockItems
          ? prev.products.map((p) => {
              const retLine = built.find((b) => b.productId === p.id);
              if (!retLine) return p;
              const nextStock = roundDecimal(p.currentStock + retLine.quantity, 3);
              movements.push({
                id: generateId('mov'),
                businessId: prev.activeBusinessId,
                productId: p.id,
                productName: p.name,
                type: 'sale_return',
                quantityChange: retLine.quantity,
                previousStock: p.currentStock,
                newStock: nextStock,
                unitCost: retLine.historicalUnitCost,
                referenceId: sr.id,
                referenceNumber: sale.invoiceNumber,
                reason: reason || 'Customer sales return restocked',
                date: returnDate,
                createdAt: now,
              });
              return { ...p, currentStock: nextStock, updatedAt: now };
            })
          : prev.products;

        return {
          ...prev,
          salesReturns: [sr, ...prev.salesReturns],
          products: updatedProducts,
          inventoryMovements: [...movements, ...prev.inventoryMovements],
        };
      });

      return { ok: true };
    },
    [bizId, sales]
  );

  // Create Purchase (Increases stock + Recalculates weighted average landed cost!)
  const createPurchase: AppContextValue['createPurchase'] = useCallback(
    (payload) => {
      if (payload.items.length === 0) {
        return { ok: false, error: 'Add at least one item to record a purchase.' };
      }
      const supplier = parties.find((p) => p.id === payload.supplierId);
      if (!supplier) return { ok: false, error: 'Please select a valid supplier.' };

      const prodMap = new Map(products.map((p) => [p.id, p]));
      const invoiceNumber =
        payload.invoiceNumber?.trim() ||
        `${settings.purchasePrefix}${settings.nextPurchaseNumber}`;
      const purchaseId = generateId('pur');
      const now = new Date().toISOString().slice(0, 10);

      const totalQty = payload.items.reduce((acc, i) => acc + Math.max(0, i.quantity), 0);
      const directPool = decAdd(
        Math.max(0, payload.transportCost),
        Math.max(0, payload.packagingCost),
        Math.max(0, payload.loadingCost),
        Math.max(0, payload.additionalCharges)
      );

      let subtotal = 0;
      let supplierDiscountTotal = 0;
      let nonRecoverableTaxTotal = 0;
      let recoverableTaxTotal = 0;

      const builtItems = payload.items.map((line) => {
        const prod = prodMap.get(line.productId)!;
        const gross = decMul(line.quantity, line.unitCost);
        const disc = Math.max(0, line.supplierDiscount);
        const nonRecTax = Math.max(0, line.nonRecoverableTax);
        const recTax = Math.max(0, line.recoverableTax);
        const directShare =
          totalQty > 0 ? roundCurrency(decMul(directPool, line.quantity / totalQty)) : 0;
        // Landed cost includes net purchase + direct acquisition + non-recoverable tax (NEVER recoverable VAT!)
        const landedTotal = decAdd(decSub(gross, disc), directShare, nonRecTax);
        const landedUnitCost = line.quantity > 0 ? roundCurrency(landedTotal / line.quantity) : 0;

        subtotal = decAdd(subtotal, gross);
        supplierDiscountTotal = decAdd(supplierDiscountTotal, disc);
        nonRecoverableTaxTotal = decAdd(nonRecoverableTaxTotal, nonRecTax);
        recoverableTaxTotal = decAdd(recoverableTaxTotal, recTax);

        return {
          id: generateId('pi'),
          productId: prod.id,
          productName: prod.name,
          quantity: line.quantity,
          unitCost: line.unitCost,
          supplierDiscount: roundCurrency(disc),
          nonRecoverableTax: roundCurrency(nonRecTax),
          recoverableTax: roundCurrency(recTax),
          directCostShare: directShare,
          landedUnitCost,
          lineTotal: roundCurrency(decAdd(landedTotal, recTax)),
        };
      });

      const totalAmount = roundCurrency(
        decAdd(
          decSub(subtotal, supplierDiscountTotal),
          directPool,
          nonRecoverableTaxTotal,
          recoverableTaxTotal
        )
      );
      const safePaid = Math.min(totalAmount, Math.max(0, roundCurrency(payload.amountPaid)));

      const purchase: Purchase = {
        id: purchaseId,
        businessId: bizId,
        invoiceNumber,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseDate: payload.purchaseDate,
        items: builtItems,
        subtotal: roundCurrency(subtotal),
        supplierDiscount: roundCurrency(supplierDiscountTotal),
        transportCost: roundCurrency(payload.transportCost),
        packagingCost: roundCurrency(payload.packagingCost),
        loadingCost: roundCurrency(payload.loadingCost),
        additionalCharges: roundCurrency(payload.additionalCharges),
        recoverableTax: roundCurrency(recoverableTaxTotal),
        nonRecoverableTax: roundCurrency(nonRecoverableTaxTotal),
        totalAmount,
        amountPaid: safePaid,
        paymentMethod: payload.paymentMethod,
        paymentStatus:
          safePaid >= totalAmount - 0.01 ? 'paid' : safePaid > 0 ? 'partial' : 'unpaid',
        notes: payload.notes,
        idempotencyKey: payload.idempotencyKey,
        createdAt: now,
      };

      setState((prev) => {
        const curSettings =
          prev.settingsByBusiness[prev.activeBusinessId] ??
          createDefaultSettings(prev.activeBusinessId);
        const movements: AppState['inventoryMovements'] = [];
        const updatedProducts = prev.products.map((p) => {
          const purLine = builtItems.find((i) => i.productId === p.id);
          if (!purLine) return p;
          const nextAvg = calculateWeightedAverageCost(
            p.currentStock,
            p.averageCost,
            purLine.quantity,
            purLine.landedUnitCost
          );
          const nextStock = roundDecimal(p.currentStock + purLine.quantity, 3);
          movements.push({
            id: generateId('mov'),
            businessId: prev.activeBusinessId,
            productId: p.id,
            productName: p.name,
            type: 'purchase',
            quantityChange: purLine.quantity,
            previousStock: p.currentStock,
            newStock: nextStock,
            unitCost: purLine.landedUnitCost,
            referenceId: purchase.id,
            referenceNumber: purchase.invoiceNumber,
            reason: `Purchased from ${supplier.name}`,
            date: purchase.purchaseDate,
            createdAt: now,
          });
          return {
            ...p,
            purchasePrice: purLine.unitCost,
            averageCost: nextAvg,
            currentStock: nextStock,
            transportCostPerUnit:
              totalQty > 0 ? roundCurrency(payload.transportCost / totalQty) : p.transportCostPerUnit,
            packagingCostPerUnit:
              totalQty > 0 ? roundCurrency(payload.packagingCost / totalQty) : p.packagingCostPerUnit,
            loadingCostPerUnit:
              totalQty > 0 ? roundCurrency(payload.loadingCost / totalQty) : p.loadingCostPerUnit,
            updatedAt: now,
          };
        });

        return {
          ...prev,
          purchases: [purchase, ...prev.purchases],
          products: updatedProducts,
          inventoryMovements: [...movements, ...prev.inventoryMovements],
          settingsByBusiness: {
            ...prev.settingsByBusiness,
            [prev.activeBusinessId]: {
              ...curSettings,
              nextPurchaseNumber: curSettings.nextPurchaseNumber + 1,
            },
          },
        };
      });

      return { ok: true, purchase };
    },
    [bizId, parties, products, settings]
  );

  const recordPurchasePayment = useCallback(
    (purchaseId: string, amount: number, method: PaymentMethod, date: string, notes?: string) => {
      if (amount <= 0) return;
      const now = new Date().toISOString().slice(0, 10);
      setState((prev) => {
        const target = prev.purchases.find((p) => p.id === purchaseId);
        if (!target) return prev;
        const newPaid = Math.min(target.totalAmount, roundCurrency(decAdd(target.amountPaid, amount)));
        const nextPurchases = prev.purchases.map((p) =>
          p.id === purchaseId
            ? {
                ...p,
                amountPaid: newPaid,
                paymentStatus:
                  newPaid >= p.totalAmount - 0.01 ? ('paid' as const) : ('partial' as const),
              }
            : p
        );
        const newPayment: PaymentRecord = {
          id: generateId('pmt'),
          businessId: prev.activeBusinessId,
          partyId: target.supplierId,
          partyName: target.supplierName,
          direction: 'paid',
          amount: roundCurrency(amount),
          paymentDate: date,
          paymentMethod: method,
          referenceInvoiceId: target.id,
          referenceInvoiceNumber: target.invoiceNumber,
          notes: notes || `Supplier payment for ${target.invoiceNumber}`,
          createdAt: now,
        };
        return {
          ...prev,
          purchases: nextPurchases,
          payments: [newPayment, ...prev.payments],
        };
      });
    },
    []
  );

  const createPurchaseReturn: AppContextValue['createPurchaseReturn'] = useCallback(
    ({ purchaseId, returnDate, items, reason }) => {
      const pur = purchases.find((p) => p.id === purchaseId);
      if (!pur) return { ok: false, error: 'Original purchase not found.' };
      const built: PurchaseReturn['items'] = [];
      let totalRet = 0;

      for (const req of items) {
        if (req.quantity <= 0) continue;
        const orig = pur.items.find((i) => i.productId === req.productId);
        if (!orig) continue;
        const qty = Math.min(orig.quantity, req.quantity);
        const lineTotal = roundCurrency(decMul(qty, orig.landedUnitCost));
        totalRet = decAdd(totalRet, lineTotal);
        built.push({
          productId: orig.productId,
          productName: orig.productName,
          quantity: qty,
          unitCost: orig.landedUnitCost,
          total: lineTotal,
        });
      }

      if (built.length === 0) return { ok: false, error: 'Select valid quantities to return.' };

      const now = new Date().toISOString().slice(0, 10);
      const pr: PurchaseReturn = {
        id: generateId('pret'),
        businessId: bizId,
        purchaseId: pur.id,
        invoiceNumber: pur.invoiceNumber,
        supplierId: pur.supplierId,
        supplierName: pur.supplierName,
        returnDate,
        items: built,
        totalReturnAmount: roundCurrency(totalRet),
        reason,
        createdAt: now,
      };

      setState((prev) => {
        const movements: AppState['inventoryMovements'] = [];
        const updatedProducts = prev.products.map((p) => {
          const line = built.find((b) => b.productId === p.id);
          if (!line) return p;
          const adj = calculateCostAfterPurchaseReturn(
            p.currentStock,
            p.averageCost,
            line.quantity,
            line.unitCost
          );
          movements.push({
            id: generateId('mov'),
            businessId: prev.activeBusinessId,
            productId: p.id,
            productName: p.name,
            type: 'purchase_return',
            quantityChange: -(p.currentStock - adj.newStock),
            previousStock: p.currentStock,
            newStock: adj.newStock,
            unitCost: line.unitCost,
            referenceId: pr.id,
            referenceNumber: pur.invoiceNumber,
            reason: reason || 'Returned to supplier',
            date: returnDate,
            createdAt: now,
          });
          return { ...p, currentStock: adj.newStock, averageCost: adj.newAverageCost, updatedAt: now };
        });

        return {
          ...prev,
          purchaseReturns: [pr, ...prev.purchaseReturns],
          products: updatedProducts,
          inventoryMovements: [...movements, ...prev.inventoryMovements],
        };
      });
      return { ok: true };
    },
    [bizId, purchases]
  );

  const recordStockAdjustment: AppContextValue['recordStockAdjustment'] = useCallback(
    ({ productId, type, quantity, date, reason }) => {
      if (quantity <= 0) return { ok: false, error: 'Quantity must be greater than zero.' };
      const target = products.find((p) => p.id === productId);
      if (!target) return { ok: false, error: 'Product not found.' };
      const delta = type === 'adjustment_add' ? quantity : -quantity;
      if (delta < 0 && target.currentStock + delta < 0) {
        return {
          ok: false,
          error: `Cannot deduct ${quantity} ${target.unit}; only ${target.currentStock} available.`,
        };
      }
      const now = new Date().toISOString().slice(0, 10);
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId
            ? { ...p, currentStock: roundDecimal(p.currentStock + delta, 3), updatedAt: now }
            : p
        ),
        inventoryMovements: [
          {
            id: generateId('mov'),
            businessId: prev.activeBusinessId,
            productId: target.id,
            productName: target.name,
            type,
            quantityChange: delta,
            previousStock: target.currentStock,
            newStock: roundDecimal(target.currentStock + delta, 3),
            unitCost: target.averageCost,
            reason: reason || type.replace('_', ' '),
            date,
            createdAt: now,
          },
          ...prev.inventoryMovements,
        ],
      }));
      return { ok: true };
    },
    [products]
  );

  // Expenses, Other Income, Party Payments
  const addExpense: AppContextValue['addExpense'] = useCallback(
    (exp) => {
      const created: Expense = {
        ...exp,
        id: generateId('exp'),
        businessId: bizId,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({ ...prev, expenses: [created, ...prev.expenses] }));
      return created;
    },
    [bizId]
  );

  const updateExpense = useCallback((id: string, patch: Partial<Expense>) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setState((prev) => ({ ...prev, expenses: prev.expenses.filter((e) => e.id !== id) }));
  }, []);

  const addOtherIncome: AppContextValue['addOtherIncome'] = useCallback(
    (inc) => {
      const created: OtherIncome = {
        ...inc,
        id: generateId('inc'),
        businessId: bizId,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({ ...prev, otherIncomes: [created, ...prev.otherIncomes] }));
      return created;
    },
    [bizId]
  );

  const deleteOtherIncome = useCallback((id: string) => {
    setState((prev) => ({ ...prev, otherIncomes: prev.otherIncomes.filter((i) => i.id !== id) }));
  }, []);

  const recordPartyPayment: AppContextValue['recordPartyPayment'] = useCallback((pmt) => {
    const created: PaymentRecord = {
      ...pmt,
      id: generateId('pmt'),
      businessId: bizId,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, payments: [created, ...prev.payments] }));
  }, [bizId]);

  // Cost Allocations, Saved Calcs, Pricing & What-If Scenarios
  const saveCostAllocation: AppContextValue['saveCostAllocation'] = useCallback(
    (alloc, applyToProducts) => {
      const now = new Date().toISOString().slice(0, 10);
      const created: CostAllocation = {
        ...alloc,
        id: generateId('alloc'),
        businessId: bizId,
        appliedToProducts: applyToProducts,
        createdAt: now,
      };
      setState((prev) => {
        const updatedProducts = applyToProducts
          ? prev.products.map((p) => {
              const item = created.items.find((i) => i.productId === p.id);
              if (!item) return p;
              return { ...p, allocatedOverheadPerUnit: item.allocatedPerUnit, updatedAt: now };
            })
          : prev.products;
        return {
          ...prev,
          costAllocations: [created, ...prev.costAllocations],
          products: updatedProducts,
        };
      });
    },
    [bizId]
  );

  const deleteCostAllocation = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      costAllocations: prev.costAllocations.filter((a) => a.id !== id),
    }));
  }, []);

  const saveProfitCalculation: AppContextValue['saveProfitCalculation'] = useCallback(
    (calc) => {
      const created: SavedCalculation = {
        ...calc,
        id: generateId('calc'),
        businessId: bizId,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({
        ...prev,
        savedCalculations: [created, ...prev.savedCalculations],
      }));
    },
    [bizId]
  );

  const deleteProfitCalculation = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      savedCalculations: prev.savedCalculations.filter((c) => c.id !== id),
    }));
  }, []);

  const savePricingScenario: AppContextValue['savePricingScenario'] = useCallback(
    (scen) => {
      const created: PricingScenario = {
        ...scen,
        id: generateId('pscen'),
        businessId: bizId,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({
        ...prev,
        pricingScenarios: [created, ...prev.pricingScenarios],
      }));
    },
    [bizId]
  );

  const deletePricingScenario = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      pricingScenarios: prev.pricingScenarios.filter((s) => s.id !== id),
    }));
  }, []);

  const saveWhatIfScenario: AppContextValue['saveWhatIfScenario'] = useCallback(
    (scen) => {
      const created: WhatIfScenario = {
        ...scen,
        id: generateId('wif'),
        businessId: bizId,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({
        ...prev,
        whatIfScenarios: [created, ...prev.whatIfScenarios],
      }));
    },
    [bizId]
  );

  const deleteWhatIfScenario = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      whatIfScenarios: prev.whatIfScenarios.filter((w) => w.id !== id),
    }));
  }, []);

  // Notifications
  const markNotificationRead = useCallback((id: string) => {
    setState((prev) =>
      prev.readNotificationIds.includes(id)
        ? prev
        : { ...prev, readNotificationIds: [...prev.readNotificationIds, id] }
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      readNotificationIds: Array.from(
        new Set([...prev.readNotificationIds, ...notifications.map((n) => n.id)])
      ),
    }));
  }, [notifications]);

  // Bulk Imports (never silently overwrites existing SKUs/names)
  const bulkImportProducts: AppContextValue['bulkImportProducts'] = useCallback(
    (rows) => {
      const now = new Date().toISOString().slice(0, 10);
      const existingSkus = new Set(products.map((p) => p.sku.toLowerCase()));
      const created: Product[] = [];
      for (const r of rows) {
        if (existingSkus.has(r.sku.toLowerCase())) continue;
        existingSkus.add(r.sku.toLowerCase());
        created.push({
          ...r,
          id: generateId('prd'),
          businessId: bizId,
          archived: false,
          priceHistory: [
            { date: now, sellingPrice: r.sellingPrice, averageCost: r.averageCost, note: 'Imported' },
          ],
          createdAt: now,
          updatedAt: now,
        });
      }
      if (created.length > 0) {
        setState((prev) => ({ ...prev, products: [...created, ...prev.products] }));
      }
      return created.length;
    },
    [bizId, products]
  );

  const bulkImportParties: AppContextValue['bulkImportParties'] = useCallback(
    (rows) => {
      const now = new Date().toISOString().slice(0, 10);
      const existingNames = new Set(parties.map((p) => `${p.type}:${p.name.toLowerCase()}`));
      const created: Party[] = [];
      for (const r of rows) {
        const key = `${r.type}:${r.name.toLowerCase()}`;
        if (existingNames.has(key)) continue;
        existingNames.add(key);
        created.push({ ...r, id: generateId('pty'), businessId: bizId, createdAt: now, updatedAt: now });
      }
      if (created.length > 0) {
        setState((prev) => ({ ...prev, parties: [...created, ...prev.parties] }));
      }
      return created.length;
    },
    [bizId, parties]
  );

  const bulkImportExpenses: AppContextValue['bulkImportExpenses'] = useCallback(
    (rows) => {
      const now = new Date().toISOString().slice(0, 10);
      const created: Expense[] = rows.map((r) => ({
        ...r,
        id: generateId('exp'),
        businessId: bizId,
        createdAt: now,
      }));
      if (created.length > 0) {
        setState((prev) => ({ ...prev, expenses: [...created, ...prev.expenses] }));
      }
      return created.length;
    },
    [bizId]
  );

  const restoreBackupJson = useCallback((jsonStr: string) => {
    try {
      const parsed = JSON.parse(jsonStr) as AppState;
      if (!parsed || !Array.isArray(parsed.businesses) || parsed.businesses.length === 0) {
        return { ok: false, message: 'Invalid ProfitSathi backup file format.' };
      }
      setState({ ...parsed, schemaVersion: CURRENT_SCHEMA_VERSION });
      return { ok: true, message: 'Business backup restored successfully.' };
    } catch {
      return { ok: false, message: 'Could not parse JSON backup file.' };
    }
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createDemoState();
    setState(fresh);
  }, []);

  const value: AppContextValue = {
    state,
    activeBusiness,
    settings,
    dateRange,
    setDateRangePreset,
    setCustomDateRange,
    categories,
    parties,
    customers,
    suppliers,
    products,
    purchases,
    purchaseReturns,
    sales,
    salesReturns,
    payments,
    expenses,
    otherIncomes,
    inventoryMovements,
    costAllocations,
    savedCalculations,
    pricingScenarios,
    whatIfScenarios,
    notifications,
    unreadNotificationCount,
    tr,
    setLanguage,
    setTheme,
    login,
    signup,
    logout,
    exploreDemoBusiness,
    completeOnboarding,
    switchBusiness,
    createBusiness,
    updateBusinessProfile,
    updateSettings,
    addProduct,
    updateProduct,
    duplicateProduct,
    archiveProduct,
    deleteProduct,
    addCategory,
    updateCategory,
    deleteCategory,
    addParty,
    updateParty,
    deleteParty,
    createSale,
    recordSalePayment,
    createSalesReturn,
    createPurchase,
    recordPurchasePayment,
    createPurchaseReturn,
    recordStockAdjustment,
    addExpense,
    updateExpense,
    deleteExpense,
    addOtherIncome,
    deleteOtherIncome,
    recordPartyPayment,
    saveCostAllocation,
    deleteCostAllocation,
    saveProfitCalculation,
    deleteProfitCalculation,
    savePricingScenario,
    deletePricingScenario,
    saveWhatIfScenario,
    deleteWhatIfScenario,
    markNotificationRead,
    markAllNotificationsRead,
    bulkImportProducts,
    bulkImportParties,
    bulkImportExpenses,
    restoreBackupJson,
    resetDemoData,
    isSupabaseReady: isSupabaseConfigured,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
