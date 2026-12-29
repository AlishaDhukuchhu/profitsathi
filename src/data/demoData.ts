import { format, subDays, subMonths, addDays, startOfMonth } from 'date-fns';
import type {
  AppState,
  Business,
  BusinessSettings,
  Category,
  CostAllocation,
  Expense,
  InventoryMovement,
  OtherIncome,
  Party,
  PaymentMethod,
  PaymentRecord,
  PricingScenario,
  Product,
  Purchase,
  PurchaseReturn,
  Sale,
  SaleItem,
  SalesReturn,
  SavedCalculation,
  WhatIfScenario,
} from '../types';
import { CURRENT_SCHEMA_VERSION } from '../lib/storage';
import {
  calculateProfitCalculator,
  roundCurrency,
  decAdd,
  decMul,
  decSub,
} from '../lib/calculations/engine';

export const DEMO_BUSINESS_ID = 'biz-kathmandu-mart-001';
export const DEMO_USER_ID = 'usr-ramesh-adhikari-001';

// Deterministic PRNG so Kathmandu Mart demo numbers stay completely reproducible
function createRng(seed = 202607) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createDefaultSettings(businessId: string): BusinessSettings {
  return {
    businessId,
    currency: 'NPR',
    language: 'en',
    dateFormat: 'MMM DD, YYYY',
    financialYearStartMonth: 7,
    defaultProfitMargin: 20,
    lowMarginThreshold: 12,
    defaultUnit: 'Piece',
    customUnits: ['Piece', 'Box', 'Packet', 'Bottle', 'Kilogram', 'Gram', 'Litre', 'Dozen', 'Carton', 'Jar'],
    inventoryCostingMethod: 'weighted_average',
    allowBackorder: false,
    taxEnabled: false,
    defaultTaxRate: 13,
    taxInclusivePricing: false,
    taxRecoverableByDefault: true,
    defaultAllocationMethod: 'revenue_contribution',
    invoicePrefix: 'KM-INV-',
    nextInvoiceNumber: 1201,
    purchasePrefix: 'KM-PUR-',
    nextPurchaseNumber: 601,
    enabledPaymentMethods: ['cash', 'esewa', 'khalti', 'bank_transfer', 'credit', 'other'],
    theme: 'light',
    notificationPrefs: {
      lowStock: true,
      outOfStock: true,
      productExpiry: true,
      lossMakingProduct: true,
      lowProfitMargin: true,
      unpaidInvoice: true,
      supplierDue: true,
      upcomingExpense: true,
    },
  };
}

export function createDemoState(referenceDate: Date = new Date()): AppState {
  const rng = createRng(98412026);
  const todayStr = format(referenceDate, 'yyyy-MM-dd');
  const sixMonthsAgo = subMonths(referenceDate, 6);
  const createdStr = format(sixMonthsAgo, 'yyyy-MM-dd');

  const business: Business = {
    id: DEMO_BUSINESS_ID,
    ownerId: DEMO_USER_ID,
    name: 'Kathmandu Mart',
    ownerName: 'Ramesh Adhikari',
    businessType: 'Retail Shop',
    phone: '+977-9841234567',
    email: 'owner@kathmandumart.com.np',
    address: 'New Baneshwor Chowk, Kathmandu, Nepal',
    panVatNumber: '608492317',
    currency: 'NPR',
    createdAt: createdStr,
    updatedAt: todayStr,
  };

  const settings = createDefaultSettings(DEMO_BUSINESS_ID);

  // Categories
  const categories: Category[] = [
    { id: 'cat-personal', businessId: DEMO_BUSINESS_ID, name: 'Personal Care', description: 'Shampoos, soaps, skin care and hygiene items', color: '#087F5B', createdAt: createdStr },
    { id: 'cat-grocery', businessId: DEMO_BUSINESS_ID, name: 'Groceries & Staples', description: 'Rice, cooking oils, sugar, pulses and essentials', color: '#2563EB', createdAt: createdStr },
    { id: 'cat-beverages', businessId: DEMO_BUSINESS_ID, name: 'Beverages & Snacks', description: 'Tea, juices, biscuits, noodles, chocolates', color: '#D97706', createdAt: createdStr },
    { id: 'cat-household', businessId: DEMO_BUSINESS_ID, name: 'Household & Cleaning', description: 'Detergents, cleaners, home utility supplies', color: '#7C3AED', createdAt: createdStr },
    { id: 'cat-dairy', businessId: DEMO_BUSINESS_ID, name: 'Dairy & Fresh', description: 'Milk, packaged dairy and short-shelf items', color: '#0284C7', createdAt: createdStr },
    { id: 'cat-stationery', businessId: DEMO_BUSINESS_ID, name: 'Stationery & General', description: 'Notebooks, pens, everyday general supplies', color: '#DB2777', createdAt: createdStr },
  ];

  // Parties (Suppliers & Customers)
  const parties: Party[] = [
    // Suppliers
    { id: 'sup-kalimati', businessId: DEMO_BUSINESS_ID, type: 'supplier', name: 'Kalimati Wholesale Traders', phone: '9851022110', email: 'sales@kalimatitraders.com.np', address: 'Kalimati, Kathmandu', panNumber: '301984211', openingBalance: 0, notes: 'Primary rice, oil, and sugar distributor', createdAt: createdStr, updatedAt: todayStr },
    { id: 'sup-cg', businessId: DEMO_BUSINESS_ID, type: 'supplier', name: 'Chaudhari Distribution Pvt. Ltd.', phone: '9851188220', email: 'orders@cgdist.com.np', address: 'Sanepa, Lalitpur', panNumber: '302441890', openingBalance: 0, notes: 'FMCG, noodles, and beverages', createdAt: createdStr, updatedAt: todayStr },
    { id: 'sup-patan', businessId: DEMO_BUSINESS_ID, type: 'supplier', name: 'Patan Personal Care Distributors', phone: '9841559012', email: 'dispatch@patancare.com.np', address: 'Lagankhel, Lalitpur', panNumber: '304556129', openingBalance: 0, notes: 'Shampoos, soaps, face wash, creams', createdAt: createdStr, updatedAt: todayStr },
    { id: 'sup-birgunj', businessId: DEMO_BUSINESS_ID, type: 'supplier', name: 'Birgunj Agro & Tea Supply', phone: '9855011298', email: 'billing@birgunjagro.com.np', address: 'Balkhu Depot, Kathmandu', panNumber: '305112008', openingBalance: 0, notes: 'Tea, honey, biscuits, household supplies', createdAt: createdStr, updatedAt: todayStr },
    { id: 'sup-ddc', businessId: DEMO_BUSINESS_ID, type: 'supplier', name: 'Kathmandu Dairy & Beverage Depot', phone: '9841903344', email: 'supply@ktmdairy.com.np', address: 'Lainchaur, Kathmandu', panNumber: '301122990', openingBalance: 0, notes: 'Daily milk, water bottles, juices', createdAt: createdStr, updatedAt: todayStr },
    { id: 'sup-bhaktapur', businessId: DEMO_BUSINESS_ID, type: 'supplier', name: 'Bhaktapur Stationery Mart', phone: '9841762199', email: 'bktstationery@gmail.com', address: 'Suryabinayak, Bhaktapur', panNumber: '308871234', openingBalance: 0, notes: 'Notebooks and office stationery', createdAt: createdStr, updatedAt: todayStr },
    // Customers
    { id: 'cus-walkin', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Walk-in Retail Customer', phone: '9800000000', address: 'New Baneshwor, Kathmandu', openingBalance: 0, notes: 'Cash / eSewa / Khalti counter customers', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-himalayan-cafe', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Himalayan Brew Cafe', phone: '9841223344', email: 'accounts@himalayanbrew.np', address: 'Mid-Baneshwor, Kathmandu', openingBalance: 0, notes: 'Regular buyer of milk, tea, sugar, tissues', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-shrestha', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Shrestha Mini Mart', phone: '9851098765', email: 'shresthamini@gmail.com', address: 'Koteshwor, Kathmandu', openingBalance: 0, notes: 'Semi-wholesale credit customer (15-day terms)', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-everest-hostel', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Everest Boys Hostel', phone: '9849112233', email: 'warden@everesthostel.np', address: 'Tinkune, Kathmandu', openingBalance: 0, notes: 'Monthly bulk buyer of rice, oil, noodles', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-sita', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Sita Paudel', phone: '9841667788', address: 'Shantinagar, Kathmandu', openingBalance: 0, notes: 'Loyal neighborhood shopper', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-rajesh', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Rajesh Maharjan', phone: '9841334455', address: 'Buddhanagar, Kathmandu', openingBalance: 0, notes: 'Prefers Khalti digital payments', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-gurung-homestay', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Gurung Family Homestay', phone: '9851245678', address: 'Sankhamul, Kathmandu', openingBalance: 0, notes: 'Buys soaps, shampoo, honey, tea', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-bhattarai', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Bhattarai Provision Store', phone: '9841889900', address: 'Pepsicola, Kathmandu', openingBalance: 0, notes: 'Occasional wholesale & supplier exchange', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-anita', businessId: DEMO_BUSINESS_ID, type: 'customer', name: 'Anita Tamang', phone: '9860112244', address: 'Old Baneshwor, Kathmandu', openingBalance: 0, notes: 'Regular cosmetics & personal care customer', createdAt: createdStr, updatedAt: todayStr },
    { id: 'cus-karki-catering', businessId: DEMO_BUSINESS_ID, type: 'both', name: 'Karki Catering & Supplies', phone: '9851177889', address: 'Sinamangal, Kathmandu', openingBalance: 0, notes: 'Buys staples and occasionally supplies packaged spices', createdAt: createdStr, updatedAt: todayStr },
  ];

  // 24 Realistic Nepali Retail Products
  // Note: Product 1 (Shampoo) matches the exact spec example:
  // Purchase Rs. 500 + Transport Rs. 30 + Packaging Rs. 15 = Landed Rs. 545 + Overhead Rs. 40 = Actual Rs. 585, Selling Rs. 650 => Profit Rs. 65 (10% margin)
  interface ProductSeed {
    id: string;
    name: string;
    sku: string;
    barcode: string;
    categoryId: string;
    supplierId: string;
    unit: string;
    purchasePrice: number;
    transportPerUnit: number;
    packagingPerUnit: number;
    loadingPerUnit: number;
    otherDirectPerUnit: number;
    allocatedOverhead: number;
    sellingPrice: number;
    wholesalePrice: number;
    targetMargin: number;
    currentStock: number;
    lowStockThreshold: number;
    expiryDaysFromNow?: number;
    salesVelocity: number; // relative sales frequency
  }

  const productSeeds: ProductSeed[] = [
    { id: 'prd-shampoo', name: 'Sunsilk Black Shine Shampoo 340ml', sku: 'PC-SHP-340', barcode: '8901030865411', categoryId: 'cat-personal', supplierId: 'sup-patan', unit: 'Bottle', purchasePrice: 500, transportPerUnit: 30, packagingPerUnit: 15, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 40, sellingPrice: 650, wholesalePrice: 625, targetMargin: 20, currentStock: 42, lowStockThreshold: 15, expiryDaysFromNow: 310, salesVelocity: 1.1 },
    { id: 'prd-rice', name: 'Hulas Long Grain Basmati Rice 5kg', sku: 'GR-RIC-5KG', barcode: '8906001245012', categoryId: 'cat-grocery', supplierId: 'sup-kalimati', unit: 'Packet', purchasePrice: 1020, transportPerUnit: 25, packagingPerUnit: 10, loadingPerUnit: 15, otherDirectPerUnit: 0, allocatedOverhead: 35, sellingPrice: 1290, wholesalePrice: 1240, targetMargin: 18, currentStock: 38, lowStockThreshold: 12, salesVelocity: 1.3 },
    { id: 'prd-oil', name: 'Dhara Mustard Cooking Oil 1L', sku: 'GR-OIL-1L', barcode: '8901512900112', categoryId: 'cat-grocery', supplierId: 'sup-kalimati', unit: 'Bottle', purchasePrice: 242, transportPerUnit: 8, packagingPerUnit: 4, loadingPerUnit: 3, otherDirectPerUnit: 0, allocatedOverhead: 12, sellingPrice: 295, wholesalePrice: 285, targetMargin: 15, currentStock: 56, lowStockThreshold: 20, expiryDaysFromNow: 190, salesVelocity: 1.4 },
    { id: 'prd-sugar', name: 'Refined White Sugar 1kg', sku: 'GR-SUG-1KG', barcode: '8904002110099', categoryId: 'cat-grocery', supplierId: 'sup-kalimati', unit: 'Kilogram', purchasePrice: 102, transportPerUnit: 4, packagingPerUnit: 3, loadingPerUnit: 2, otherDirectPerUnit: 0, allocatedOverhead: 6, sellingPrice: 108, wholesalePrice: 105, targetMargin: 12, currentStock: 64, lowStockThreshold: 25, salesVelocity: 1.5 }, // LOSS-MAKING (Actual 117 vs Sell 108 = -9/unit!)
    { id: 'prd-soap', name: 'Dettol Original Bath Soap (Pack of 3)', sku: 'PC-SOP-003', barcode: '8901396312017', categoryId: 'cat-personal', supplierId: 'sup-patan', unit: 'Packet', purchasePrice: 155, transportPerUnit: 6, packagingPerUnit: 4, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 10, sellingPrice: 235, wholesalePrice: 220, targetMargin: 22, currentStock: 48, lowStockThreshold: 15, salesVelocity: 1.2 },
    { id: 'prd-toothpaste', name: 'Colgate Strong Teeth Toothpaste 200g', sku: 'PC-TP-200', barcode: '8901314010520', categoryId: 'cat-personal', supplierId: 'sup-patan', unit: 'Piece', purchasePrice: 148, transportPerUnit: 5, packagingPerUnit: 3, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 9, sellingPrice: 215, wholesalePrice: 200, targetMargin: 22, currentStock: 52, lowStockThreshold: 18, salesVelocity: 1.1 },
    { id: 'prd-biscuits', name: 'Nebico Thin Arrowroot Biscuits 200g', sku: 'BV-BIS-200', barcode: '8904101100234', categoryId: 'cat-beverages', supplierId: 'sup-birgunj', unit: 'Packet', purchasePrice: 48, transportPerUnit: 2, packagingPerUnit: 1, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 4, sellingPrice: 70, wholesalePrice: 65, targetMargin: 20, currentStock: 95, lowStockThreshold: 30, expiryDaysFromNow: 120, salesVelocity: 1.7 },
    { id: 'prd-tea', name: 'Tokla Gold CTC Tea 500g', sku: 'BV-TEA-500', barcode: '8904221100881', categoryId: 'cat-beverages', supplierId: 'sup-birgunj', unit: 'Packet', purchasePrice: 280, transportPerUnit: 8, packagingPerUnit: 4, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 16, sellingPrice: 395, wholesalePrice: 375, targetMargin: 22, currentStock: 34, lowStockThreshold: 12, salesVelocity: 1.15 },
    { id: 'prd-facewash', name: 'Himalaya Purifying Neem Face Wash 150ml', sku: 'PC-FW-150', barcode: '8901138512453', categoryId: 'cat-personal', supplierId: 'sup-patan', unit: 'Bottle', purchasePrice: 245, transportPerUnit: 8, packagingPerUnit: 5, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 14, sellingPrice: 375, wholesalePrice: 350, targetMargin: 25, currentStock: 26, lowStockThreshold: 10, expiryDaysFromNow: 290, salesVelocity: 0.95 },
    { id: 'prd-handwash', name: 'Lifebuoy Total 10 Handwash 200ml', sku: 'PC-HW-200', barcode: '8901030711923', categoryId: 'cat-personal', supplierId: 'sup-patan', unit: 'Bottle', purchasePrice: 128, transportPerUnit: 4, packagingPerUnit: 3, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 8, sellingPrice: 185, wholesalePrice: 175, targetMargin: 20, currentStock: 31, lowStockThreshold: 12, salesVelocity: 0.9 },
    { id: 'prd-waiwai', name: 'Wai Wai Quick Chicken Noodles (Carton 30)', sku: 'BV-NDL-030', barcode: '8906002310016', categoryId: 'cat-beverages', supplierId: 'sup-cg', unit: 'Carton', purchasePrice: 515, transportPerUnit: 15, packagingPerUnit: 5, loadingPerUnit: 5, otherDirectPerUnit: 0, allocatedOverhead: 22, sellingPrice: 615, wholesalePrice: 595, targetMargin: 15, currentStock: 22, lowStockThreshold: 10, salesVelocity: 1.05 }, // LOW MARGIN (~8.6%)
    { id: 'prd-milk', name: 'DDC Standard Fresh Milk 500ml', sku: 'DR-MLK-500', barcode: '8904551000501', categoryId: 'cat-dairy', supplierId: 'sup-ddc', unit: 'Packet', purchasePrice: 45, transportPerUnit: 2, packagingPerUnit: 1, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 3, sellingPrice: 55, wholesalePrice: 53, targetMargin: 12, currentStock: 18, lowStockThreshold: 20, expiryDaysFromNow: 4, salesVelocity: 2.0 }, // Low stock + expiring soon + low margin (7.3%)
    { id: 'prd-water', name: 'Kinley Mineral Water 1L (Case of 12)', sku: 'BV-WTR-012', barcode: '8901764012013', categoryId: 'cat-beverages', supplierId: 'sup-ddc', unit: 'Box', purchasePrice: 175, transportPerUnit: 12, packagingPerUnit: 3, loadingPerUnit: 5, otherDirectPerUnit: 0, allocatedOverhead: 10, sellingPrice: 260, wholesalePrice: 245, targetMargin: 20, currentStock: 6, lowStockThreshold: 12, salesVelocity: 1.2 }, // LOW STOCK
    { id: 'prd-chocolate', name: 'Cadbury Dairy Milk Silk 60g', sku: 'BV-CHC-060', barcode: '7622201425111', categoryId: 'cat-beverages', supplierId: 'sup-cg', unit: 'Piece', purchasePrice: 120, transportPerUnit: 4, packagingPerUnit: 2, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 7, sellingPrice: 180, wholesalePrice: 170, targetMargin: 25, currentStock: 44, lowStockThreshold: 15, expiryDaysFromNow: 150, salesVelocity: 1.1 },
    { id: 'prd-detergent', name: 'Surf Excel Easy Wash Detergent 1kg', sku: 'HH-DET-1KG', barcode: '8901030843211', categoryId: 'cat-household', supplierId: 'sup-birgunj', unit: 'Packet', purchasePrice: 248, transportPerUnit: 8, packagingPerUnit: 4, loadingPerUnit: 2, otherDirectPerUnit: 0, allocatedOverhead: 14, sellingPrice: 345, wholesalePrice: 330, targetMargin: 20, currentStock: 29, lowStockThreshold: 10, salesVelocity: 1.0 },
    { id: 'prd-cream', name: 'Nivea Soft Moisturizing Cream 200ml', sku: 'PC-CRM-200', barcode: '4005808220892', categoryId: 'cat-personal', supplierId: 'sup-patan', unit: 'Jar', purchasePrice: 375, transportPerUnit: 12, packagingPerUnit: 6, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 20, sellingPrice: 560, wholesalePrice: 530, targetMargin: 25, currentStock: 5, lowStockThreshold: 10, expiryDaysFromNow: 240, salesVelocity: 0.85 }, // HIGH MARGIN + LOW STOCK
    { id: 'prd-current', name: 'Current Hot & Spicy Noodles (5-Pack)', sku: 'BV-CUR-005', barcode: '8906099110054', categoryId: 'cat-beverages', supplierId: 'sup-cg', unit: 'Packet', purchasePrice: 185, transportPerUnit: 6, packagingPerUnit: 3, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 10, sellingPrice: 260, wholesalePrice: 248, targetMargin: 20, currentStock: 41, lowStockThreshold: 15, salesVelocity: 1.25 },
    { id: 'prd-juice', name: 'Real Mixed Fruit Juice 1L', sku: 'BV-JUC-1L', barcode: '8901207015212', categoryId: 'cat-beverages', supplierId: 'sup-ddc', unit: 'Litre', purchasePrice: 192, transportPerUnit: 9, packagingPerUnit: 4, loadingPerUnit: 2, otherDirectPerUnit: 0, allocatedOverhead: 14, sellingPrice: 210, wholesalePrice: 202, targetMargin: 15, currentStock: 27, lowStockThreshold: 10, expiryDaysFromNow: 22, salesVelocity: 0.8 }, // LOSS-MAKING (Actual 221 vs Sell 210 = -11/unit) + Expiring soon!
    { id: 'prd-aloe', name: 'Patanjali Aloe Vera Gel 150ml', sku: 'PC-ALO-150', barcode: '8904109451120', categoryId: 'cat-personal', supplierId: 'sup-patan', unit: 'Piece', purchasePrice: 140, transportPerUnit: 5, packagingPerUnit: 3, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 9, sellingPrice: 215, wholesalePrice: 200, targetMargin: 25, currentStock: 0, lowStockThreshold: 10, salesVelocity: 0.9 }, // OUT OF STOCK!
    { id: 'prd-notebook', name: 'Classmate Spiral Notebook A4 (200p)', sku: 'ST-NB-200', barcode: '8902519002410', categoryId: 'cat-stationery', supplierId: 'sup-bhaktapur', unit: 'Piece', purchasePrice: 105, transportPerUnit: 4, packagingPerUnit: 2, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 7, sellingPrice: 170, wholesalePrice: 155, targetMargin: 28, currentStock: 62, lowStockThreshold: 20, salesVelocity: 1.0 },
    { id: 'prd-honey', name: 'Dabur Pure Honey 500g', sku: 'GR-HNY-500', barcode: '8901207002151', categoryId: 'cat-grocery', supplierId: 'sup-birgunj', unit: 'Jar', purchasePrice: 395, transportPerUnit: 12, packagingPerUnit: 6, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 22, sellingPrice: 575, wholesalePrice: 545, targetMargin: 24, currentStock: 19, lowStockThreshold: 8, salesVelocity: 0.75 },
    { id: 'prd-harpic', name: 'Harpic Powerplus Cleaner 500ml', sku: 'HH-HRP-500', barcode: '8901396114208', categoryId: 'cat-household', supplierId: 'sup-birgunj', unit: 'Bottle', purchasePrice: 136, transportPerUnit: 5, packagingPerUnit: 3, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 8, sellingPrice: 200, wholesalePrice: 188, targetMargin: 22, currentStock: 7, lowStockThreshold: 12, salesVelocity: 0.85 }, // LOW STOCK
    { id: 'prd-chocofun', name: 'Sujal Chocofun Jar (60 pcs)', sku: 'BV-CHF-060', barcode: '8906008810060', categoryId: 'cat-beverages', supplierId: 'sup-cg', unit: 'Jar', purchasePrice: 260, transportPerUnit: 9, packagingPerUnit: 4, loadingPerUnit: 0, otherDirectPerUnit: 0, allocatedOverhead: 15, sellingPrice: 365, wholesalePrice: 345, targetMargin: 20, currentStock: 24, lowStockThreshold: 10, salesVelocity: 0.9 },
    { id: 'prd-sunflower', name: 'Fortune Refined Sunflower Oil 1L', sku: 'GR-SUN-1L', barcode: '8906007280141', categoryId: 'cat-grocery', supplierId: 'sup-kalimati', unit: 'Litre', purchasePrice: 234, transportPerUnit: 8, packagingPerUnit: 4, loadingPerUnit: 3, otherDirectPerUnit: 0, allocatedOverhead: 13, sellingPrice: 248, wholesalePrice: 242, targetMargin: 15, currentStock: 33, lowStockThreshold: 15, salesVelocity: 0.95 }, // LOSS-MAKING (Actual 262 vs Sell 248 = -14/unit)
  ];

  const products: Product[] = productSeeds.map((seed) => {
    const landed = roundCurrency(
      decAdd(
        seed.purchasePrice,
        seed.transportPerUnit,
        seed.packagingPerUnit,
        seed.loadingPerUnit,
        seed.otherDirectPerUnit
      )
    );
    const expiryDate = seed.expiryDaysFromNow
      ? format(addDays(referenceDate, seed.expiryDaysFromNow), 'yyyy-MM-dd')
      : undefined;

    return {
      id: seed.id,
      businessId: DEMO_BUSINESS_ID,
      name: seed.name,
      sku: seed.sku,
      barcode: seed.barcode,
      categoryId: seed.categoryId,
      supplierId: seed.supplierId,
      description: `Quality ${seed.name} stocked at Kathmandu Mart.`,
      unit: seed.unit,
      purchasePrice: seed.purchasePrice,
      averageCost: landed,
      lastSupplierDiscountPerUnit: 0,
      nonRecoverableTaxPerUnit: 0,
      transportCostPerUnit: seed.transportPerUnit,
      packagingCostPerUnit: seed.packagingPerUnit,
      loadingCostPerUnit: seed.loadingPerUnit,
      otherDirectCostPerUnit: seed.otherDirectPerUnit,
      sellingPrice: seed.sellingPrice,
      wholesalePrice: seed.wholesalePrice,
      defaultDiscount: 0,
      targetMargin: seed.targetMargin,
      openingStock: seed.currentStock + 20,
      currentStock: seed.currentStock,
      lowStockThreshold: seed.lowStockThreshold,
      batchNumber: `B-${seed.sku.slice(0, 6)}-26`,
      expiryDate,
      allocatedOverheadPerUnit: seed.allocatedOverhead,
      archived: false,
      priceHistory: [
        {
          date: format(subMonths(referenceDate, 5), 'yyyy-MM-dd'),
          sellingPrice: roundCurrency(seed.sellingPrice * 0.96),
          averageCost: roundCurrency(landed * 0.95),
          note: 'Initial opening catalog rate',
        },
        {
          date: format(subMonths(referenceDate, 2), 'yyyy-MM-dd'),
          sellingPrice: seed.sellingPrice,
          averageCost: landed,
          note: 'Supplier price & seasonal shelf update',
        },
      ],
      createdAt: createdStr,
      updatedAt: todayStr,
    };
  });

  const productById = new Map(products.map((p) => [p.id, p]));
  const partyById = new Map(parties.map((p) => [p.id, p]));
  const customerList = parties.filter((p) => p.type === 'customer' || p.type === 'both');
  const supplierList = parties.filter((p) => p.type === 'supplier');

  // Generate 6 full months of Purchases, Sales, Returns, Expenses, Other Income, Payments, and Inventory Movements
  const purchases: Purchase[] = [];
  const purchaseReturns: PurchaseReturn[] = [];
  const sales: Sale[] = [];
  const salesReturns: SalesReturn[] = [];
  const expenses: Expense[] = [];
  const otherIncomes: OtherIncome[] = [];
  const payments: PaymentRecord[] = [];
  const inventoryMovements: InventoryMovement[] = [];

  let invoiceCounter = 1001;
  let purchaseCounter = 501;
  const payMethods: PaymentMethod[] = ['cash', 'esewa', 'khalti', 'bank_transfer', 'cash', 'esewa'];

  for (let mOffset = 5; mOffset >= 0; mOffset--) {
    const monthStart = startOfMonth(subMonths(referenceDate, mOffset));
    const maxDay = mOffset === 0 ? Math.max(2, referenceDate.getDate()) : 27;

    // 1. Monthly Recurring Operating Expenses (Indirect — NEVER double counted!)
    const monthDate5 = format(addDays(monthStart, Math.min(4, maxDay - 1)), 'yyyy-MM-dd');
    const monthDate10 = format(addDays(monthStart, Math.min(9, maxDay - 1)), 'yyyy-MM-dd');
    const monthDate18 = format(addDays(monthStart, Math.min(17, maxDay - 1)), 'yyyy-MM-dd');
    const nextMonthRent = format(addDays(startOfMonth(subMonths(referenceDate, mOffset - 1)), 4), 'yyyy-MM-dd');
    const nextMonthElec = format(addDays(startOfMonth(subMonths(referenceDate, mOffset - 1)), 9), 'yyyy-MM-dd');

    const electricityAmt = 3100 + Math.round(rng() * 650);
    const transportOpexAmt = 2600 + Math.round(rng() * 1400);
    const packagingOpexAmt = 1200 + Math.round(rng() * 700);
    const marketingAmt = mOffset <= 1 ? 2200 + Math.round(rng() * 800) : 1200 + Math.round(rng() * 600);

    expenses.push(
      {
        id: `exp-rent-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: 'Shop Rent — New Baneshwor',
        category: 'Rent',
        amount: 20000,
        date: monthDate5,
        paymentMethod: 'bank_transfer',
        vendor: 'Baneshwor Commercial Complex',
        description: 'Monthly retail storefront lease',
        isRecurring: true,
        recurringFrequency: 'monthly',
        nextDueDate: mOffset === 0 ? format(addDays(referenceDate, 5), 'yyyy-MM-dd') : nextMonthRent,
        expenseType: 'indirect',
        costBehavior: 'fixed',
        includedInInventoryCost: false,
        createdAt: monthDate5,
      },
      {
        id: `exp-salary-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: 'Shop Assistant Salary (Bikash)',
        category: 'Salary',
        amount: 18000,
        date: monthDate5,
        paymentMethod: 'bank_transfer',
        vendor: 'Bikash Gurung',
        description: 'Full-time counter & inventory assistant',
        isRecurring: true,
        recurringFrequency: 'monthly',
        nextDueDate: mOffset === 0 ? format(addDays(referenceDate, 6), 'yyyy-MM-dd') : nextMonthRent,
        expenseType: 'indirect',
        costBehavior: 'fixed',
        includedInInventoryCost: false,
        createdAt: monthDate5,
      },
      {
        id: `exp-elec-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: 'NEA Electricity & Cooler Bill',
        category: 'Electricity',
        amount: electricityAmt,
        date: monthDate10,
        paymentMethod: 'esewa',
        vendor: 'Nepal Electricity Authority',
        description: 'Shop lighting, billing PC & beverage chiller',
        isRecurring: true,
        recurringFrequency: 'monthly',
        nextDueDate: mOffset === 0 ? format(addDays(referenceDate, 8), 'yyyy-MM-dd') : nextMonthElec,
        expenseType: 'indirect',
        costBehavior: 'fixed',
        includedInInventoryCost: false,
        createdAt: monthDate10,
      },
      {
        id: `exp-net-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: 'WorldLink Fiber Internet',
        category: 'Internet',
        amount: 1500,
        date: monthDate10,
        paymentMethod: 'khalti',
        vendor: 'WorldLink Communications',
        description: 'Shop Wi-Fi & digital POS connectivity',
        isRecurring: true,
        recurringFrequency: 'monthly',
        nextDueDate: mOffset === 0 ? format(addDays(referenceDate, 9), 'yyyy-MM-dd') : nextMonthElec,
        expenseType: 'indirect',
        costBehavior: 'fixed',
        includedInInventoryCost: false,
        createdAt: monthDate10,
      },
      {
        id: `exp-trans-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: 'Local Delivery & Pathao Dispatch',
        category: 'Transportation',
        amount: transportOpexAmt,
        date: monthDate18,
        paymentMethod: 'cash',
        vendor: 'Local Tempo & Riders',
        description: 'Customer deliveries & local errands (separate from inbound stock freight)',
        isRecurring: false,
        expenseType: 'indirect',
        costBehavior: 'variable',
        includedInInventoryCost: false,
        createdAt: monthDate18,
      },
      {
        id: `exp-pack-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: 'Carry Bags & Counter Packaging',
        category: 'Packaging',
        amount: packagingOpexAmt,
        date: monthDate18,
        paymentMethod: 'cash',
        vendor: 'Ason Packaging House',
        description: 'Eco shopping bags, tape & billing rolls',
        isRecurring: false,
        expenseType: 'indirect',
        costBehavior: 'variable',
        includedInInventoryCost: false,
        createdAt: monthDate18,
      },
      {
        id: `exp-mkt-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: 'Facebook & Local Pamphlet Promotion',
        category: 'Marketing',
        amount: marketingAmt,
        date: monthDate18,
        paymentMethod: 'esewa',
        vendor: 'Local Print & Social',
        description: 'Monthly festive & discount promotions',
        isRecurring: false,
        expenseType: 'indirect',
        costBehavior: 'one_time',
        includedInInventoryCost: false,
        createdAt: monthDate18,
      }
    );

    if (mOffset === 2 || mOffset === 0) {
      expenses.push({
        id: `exp-maint-${mOffset}`,
        businessId: DEMO_BUSINESS_ID,
        name: mOffset === 0 ? 'Cooler Thermostat Servicing' : 'Shelf Rack Repair & Lighting',
        category: 'Maintenance',
        amount: mOffset === 0 ? 1850 : 2400,
        date: monthDate18,
        paymentMethod: 'cash',
        vendor: 'Baneshwor Electricals',
        description: 'Routine shop upkeep',
        isRecurring: false,
        expenseType: 'indirect',
        costBehavior: 'one_time',
        includedInInventoryCost: false,
        createdAt: monthDate18,
      });
    }

    // 2. Other Income (monthly rebates / shelf displays)
    otherIncomes.push({
      id: `inc-${mOffset}`,
      businessId: DEMO_BUSINESS_ID,
      title: mOffset % 2 === 0 ? 'Supplier Volume Cashback Rebate' : 'Beverage Cooler Display Commission',
      category: mOffset % 2 === 0 ? 'Supplier Rebate' : 'Display Commission',
      amount: mOffset % 2 === 0 ? 3200 : 2500,
      date: monthDate18,
      paymentMethod: 'esewa',
      notes: 'Monthly distributor incentive credited to Kathmandu Mart',
      createdAt: monthDate18,
    });

    // 3. Monthly Purchases (3 to 4 supplier invoices per month)
    for (let pIdx = 0; pIdx < 4; pIdx++) {
      const sup = supplierList[(mOffset * 2 + pIdx) % supplierList.length];
      const purDay = Math.min(maxDay, 2 + pIdx * 6);
      const purDate = format(addDays(monthStart, purDay - 1), 'yyyy-MM-dd');
      const supProducts = products.filter((pr) => pr.supplierId === sup.id);
      const chosen = supProducts.slice(0, Math.min(3, supProducts.length));
      if (chosen.length === 0) continue;

      const transport = 1200 + Math.round(rng() * 900);
      const packaging = 400 + Math.round(rng() * 400);
      const loading = 300;
      const supplierDiscount = Math.round(rng() * 500);
      const directPool = transport + packaging + loading;

      const rawLines = chosen.map((pr) => {
        const qty = 15 + Math.floor(rng() * 25);
        return { pr, qty, subtotal: decMul(qty, pr.purchasePrice) };
      });
      const totalQty = rawLines.reduce((acc, r) => acc + r.qty, 0);
      const subtotal = roundCurrency(rawLines.reduce((acc, r) => decAdd(acc, r.subtotal), 0));

      const purItems = rawLines.map((r, idx) => {
        const directShare = roundCurrency(decMul(directPool, r.qty / Math.max(1, totalQty)));
        const discShare = roundCurrency(decMul(supplierDiscount, r.qty / Math.max(1, totalQty)));
        const lineLandedTotal = decAdd(decSub(r.subtotal, discShare), directShare);
        const landedUnit = roundCurrency(lineLandedTotal / r.qty);
        return {
          id: `pi-${purchaseCounter}-${idx}`,
          productId: r.pr.id,
          productName: r.pr.name,
          quantity: r.qty,
          unitCost: r.pr.purchasePrice,
          supplierDiscount: discShare,
          nonRecoverableTax: 0,
          recoverableTax: 0,
          directCostShare: directShare,
          landedUnitCost: landedUnit,
          lineTotal: roundCurrency(lineLandedTotal),
        };
      });

      const totalAmount = roundCurrency(decAdd(decSub(subtotal, supplierDiscount), directPool));
      // Leave 2 recent purchases partially unpaid to demonstrate real supplier payables!
      const isPartialDue = mOffset === 0 && pIdx >= 2;
      const amountPaid = isPartialDue ? roundCurrency(totalAmount * 0.55) : totalAmount;
      const purInv = `${settings.purchasePrefix}${purchaseCounter++}`;
      const purId = `pur-${purInv}`;

      purchases.push({
        id: purId,
        businessId: DEMO_BUSINESS_ID,
        invoiceNumber: purInv,
        supplierId: sup.id,
        supplierName: sup.name,
        purchaseDate: purDate,
        items: purItems,
        subtotal,
        supplierDiscount,
        transportCost: transport,
        packagingCost: packaging,
        loadingCost: loading,
        additionalCharges: 0,
        recoverableTax: 0,
        nonRecoverableTax: 0,
        totalAmount,
        amountPaid,
        paymentMethod: isPartialDue ? 'credit' : 'bank_transfer',
        paymentStatus: isPartialDue ? 'partial' : 'paid',
        notes: 'Stock replenishment with freight capitalized into landed unit cost.',
        createdAt: purDate,
      });

      // Record inbound freight memo flagged as includedInInventoryCost = true so UI shows anti-double-counting transparency!
      if (mOffset === 0 && pIdx === 0) {
        expenses.push({
          id: `exp-cap-freight-${purId}`,
          businessId: DEMO_BUSINESS_ID,
          name: `Inbound Freight (${purInv} — Included in Inventory Cost)`,
          category: 'Transportation',
          amount: transport,
          date: purDate,
          paymentMethod: 'cash',
          vendor: sup.name,
          description: 'Already capitalized into purchase landed cost; automatically excluded from P&L Operating Expenses to prevent double-counting.',
          isRecurring: false,
          expenseType: 'direct',
          costBehavior: 'variable',
          includedInInventoryCost: true,
          createdAt: purDate,
        });
      }

      for (const item of purItems) {
        inventoryMovements.push({
          id: `mov-${purId}-${item.productId}`,
          businessId: DEMO_BUSINESS_ID,
          productId: item.productId,
          productName: item.productName,
          type: 'purchase',
          quantityChange: item.quantity,
          previousStock: 20,
          newStock: 20 + item.quantity,
          unitCost: item.landedUnitCost,
          referenceId: purId,
          referenceNumber: purInv,
          reason: `Purchased from ${sup.name}`,
          date: purDate,
          createdAt: purDate,
        });
      }
    }

    // 4. Monthly Sales (15–18 realistic invoices per month -> ~95 total invoices over 6 months)
    const numSales = mOffset === 0 ? Math.max(12, Math.min(18, Math.floor(maxDay * 0.68))) : 16;
    // Slight realistic growth trend over the 6 months
    const growthMultiplier = 0.86 + (5 - mOffset) * 0.045;

    for (let sIdx = 0; sIdx < numSales; sIdx++) {
      const day = Math.max(1, Math.min(maxDay, Math.round(((sIdx + 0.5) / numSales) * maxDay)));
      const saleDate = format(addDays(monthStart, day - 1), 'yyyy-MM-dd');
      const customer = customerList[Math.floor(rng() * customerList.length)];
      const itemCount = 2 + Math.floor(rng() * 4);

      const usedIds = new Set<string>();
      const saleItems: SaleItem[] = [];

      for (let k = 0; k < itemCount; k++) {
        // Weighted pick across all 24 products
        const p = products[Math.floor(rng() * products.length)];
        if (usedIds.has(p.id)) continue;
        usedIds.add(p.id);

        const baseQty =
          customer.id === 'cus-shrestha' || customer.id === 'cus-everest-hostel'
            ? Math.max(2, Math.round((3 + rng() * 6) * growthMultiplier))
            : Math.max(1, Math.round((1 + rng() * 4) * growthMultiplier));

        // Lock historical cost slightly varying by month to demonstrate true historical COGS!
        const histCostFactor = 0.97 + (5 - mOffset) * 0.006;
        const historicalUnitCost = roundCurrency(p.averageCost * histCostFactor);
        const unitPrice = p.sellingPrice;
        const lineSub = decMul(baseQty, unitPrice);
        const lineDisc = rng() > 0.72 ? roundCurrency(lineSub * 0.02) : 0;
        const lineNet = roundCurrency(decSub(lineSub, lineDisc));
        const lineCogs = roundCurrency(decMul(baseQty, historicalUnitCost));

        saleItems.push({
          id: `si-${invoiceCounter}-${k}`,
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          quantity: baseQty,
          unitPrice,
          discount: lineDisc,
          taxRate: 0,
          taxAmount: 0,
          lineNetRevenue: lineNet,
          lineTotal: lineNet,
          historicalUnitCost,
          lineCogs,
          lineGrossProfit: roundCurrency(decSub(lineNet, lineCogs)),
        });
      }

      if (saleItems.length === 0) continue;

      const subtotal = roundCurrency(
        saleItems.reduce((acc, i) => decAdd(acc, decMul(i.quantity, i.unitPrice)), 0)
      );
      const discount = roundCurrency(saleItems.reduce((acc, i) => decAdd(acc, i.discount), 0));
      const netSalesRevenue = roundCurrency(saleItems.reduce((acc, i) => decAdd(acc, i.lineNetRevenue), 0));
      const totalCogs = roundCurrency(saleItems.reduce((acc, i) => decAdd(acc, i.lineCogs), 0));
      const grossProfit = roundCurrency(decSub(netSalesRevenue, totalCogs));

      // Leave 3 recent credit sales unpaid/partial for realistic receivables & notifications!
      const isCreditCustomer =
        customer.id === 'cus-shrestha' ||
        customer.id === 'cus-everest-hostel' ||
        customer.id === 'cus-himalayan-cafe';
      const leaveUnpaid = mOffset === 0 && isCreditCustomer && sIdx >= numSales - 5;
      const payMethod: PaymentMethod = leaveUnpaid
        ? 'credit'
        : payMethods[Math.floor(rng() * payMethods.length)];
      const amountPaid = leaveUnpaid
        ? sIdx % 2 === 0
          ? 0
          : roundCurrency(netSalesRevenue * 0.4)
        : netSalesRevenue;

      const invNo = `${settings.invoicePrefix}${invoiceCounter++}`;
      const saleId = `sale-${invNo}`;

      sales.push({
        id: saleId,
        businessId: DEMO_BUSINESS_ID,
        invoiceNumber: invNo,
        customerId: customer.id,
        customerName: customer.name,
        saleDate,
        items: saleItems,
        subtotal,
        discount,
        taxAmount: 0,
        taxRecoverable: true,
        totalAmount: netSalesRevenue,
        netSalesRevenue,
        totalCogs,
        grossProfit,
        amountPaid,
        paymentMethod: payMethod,
        paymentStatus:
          amountPaid >= netSalesRevenue ? 'paid' : amountPaid > 0 ? 'partial' : 'unpaid',
        notes: leaveUnpaid ? '15-day credit terms approved' : undefined,
        createdAt: saleDate,
      });

      if (mOffset === 0) {
        for (const item of saleItems) {
          const prod = productById.get(item.productId);
          inventoryMovements.push({
            id: `mov-${saleId}-${item.productId}`,
            businessId: DEMO_BUSINESS_ID,
            productId: item.productId,
            productName: item.productName,
            type: 'sale',
            quantityChange: -item.quantity,
            previousStock: (prod?.currentStock ?? 20) + item.quantity,
            newStock: prod?.currentStock ?? 20,
            unitCost: item.historicalUnitCost,
            referenceId: saleId,
            referenceNumber: invNo,
            reason: `Sold to ${customer.name}`,
            date: saleDate,
            createdAt: saleDate,
          });
        }
      }
    }
  }

  // Add 2 realistic Sales Returns and 1 Purchase Return + 2 damaged/expired stock adjustments
  const recentSaleForReturn = sales[sales.length - 4];
  if (recentSaleForReturn && recentSaleForReturn.items[0]) {
    const it = recentSaleForReturn.items[0];
    const retQty = 1;
    const retDate = format(subDays(referenceDate, 3), 'yyyy-MM-dd');
    salesReturns.push({
      id: 'sret-001',
      businessId: DEMO_BUSINESS_ID,
      saleId: recentSaleForReturn.id,
      invoiceNumber: recentSaleForReturn.invoiceNumber,
      customerId: recentSaleForReturn.customerId,
      customerName: recentSaleForReturn.customerName,
      returnDate: retDate,
      items: [
        {
          productId: it.productId,
          productName: it.productName,
          quantity: retQty,
          unitPrice: it.unitPrice,
          historicalUnitCost: it.historicalUnitCost,
          netRefundAmount: it.unitPrice,
          cogsReversed: it.historicalUnitCost,
        },
      ],
      totalRefundAmount: it.unitPrice,
      totalCogsReversed: it.historicalUnitCost,
      restockItems: true,
      reason: 'Customer exchanged for larger pack size',
      createdAt: retDate,
    });
  }

  const recentPurchase = purchases[purchases.length - 2];
  if (recentPurchase && recentPurchase.items[0]) {
    const pit = recentPurchase.items[0];
    const retDate = format(subDays(referenceDate, 6), 'yyyy-MM-dd');
    purchaseReturns.push({
      id: 'pret-001',
      businessId: DEMO_BUSINESS_ID,
      purchaseId: recentPurchase.id,
      invoiceNumber: recentPurchase.invoiceNumber,
      supplierId: recentPurchase.supplierId,
      supplierName: recentPurchase.supplierName,
      returnDate: retDate,
      items: [
        {
          productId: pit.productId,
          productName: pit.productName,
          quantity: 2,
          unitCost: pit.landedUnitCost,
          total: roundCurrency(pit.landedUnitCost * 2),
        },
      ],
      totalReturnAmount: roundCurrency(pit.landedUnitCost * 2),
      reason: 'Damaged outer carton on delivery',
      createdAt: retDate,
    });
  }

  // Record a damaged & an expired stock adjustment movement
  inventoryMovements.push(
    {
      id: 'mov-dmg-001',
      businessId: DEMO_BUSINESS_ID,
      productId: 'prd-milk',
      productName: 'DDC Standard Fresh Milk 500ml',
      type: 'expired',
      quantityChange: -4,
      previousStock: 22,
      newStock: 18,
      unitCost: 48,
      reason: 'Unsold morning pouches passed expiry date',
      date: format(subDays(referenceDate, 4), 'yyyy-MM-dd'),
      createdAt: format(subDays(referenceDate, 4), 'yyyy-MM-dd'),
    },
    {
      id: 'mov-dmg-002',
      businessId: DEMO_BUSINESS_ID,
      productId: 'prd-juice',
      productName: 'Real Mixed Fruit Juice 1L',
      type: 'damaged',
      quantityChange: -2,
      previousStock: 29,
      newStock: 27,
      unitCost: 207,
      reason: 'Leaking tetra pack during shelf stacking',
      date: format(subDays(referenceDate, 9), 'yyyy-MM-dd'),
      createdAt: format(subDays(referenceDate, 9), 'yyyy-MM-dd'),
    }
  );

  // Sample Payment Collection & Supplier Payment records
  payments.push(
    {
      id: 'pmt-001',
      businessId: DEMO_BUSINESS_ID,
      partyId: 'cus-shrestha',
      partyName: partyById.get('cus-shrestha')!.name,
      direction: 'received',
      amount: 4500,
      paymentDate: format(subDays(referenceDate, 5), 'yyyy-MM-dd'),
      paymentMethod: 'esewa',
      notes: 'Partial settlement of previous credit balance',
      createdAt: format(subDays(referenceDate, 5), 'yyyy-MM-dd'),
    },
    {
      id: 'pmt-002',
      businessId: DEMO_BUSINESS_ID,
      partyId: 'sup-kalimati',
      partyName: partyById.get('sup-kalimati')!.name,
      direction: 'paid',
      amount: 12000,
      paymentDate: format(subDays(referenceDate, 7), 'yyyy-MM-dd'),
      paymentMethod: 'bank_transfer',
      notes: 'ConnectIPS payment to Kalimati Wholesale',
      createdAt: format(subDays(referenceDate, 7), 'yyyy-MM-dd'),
    }
  );

  // Pre-saved Shampoo Profit Calculation matching the prompt's benchmark example
  const shampooInput = {
    productName: 'Sunsilk Black Shine Shampoo 340ml',
    quantityPurchased: 100,
    expectedUnitsSold: 100,
    purchasePricePerUnit: 500,
    sellingPricePerUnit: 650,
    transportation: 3000,
    packaging: 1500,
    loadingUnloading: 0,
    supplierCharges: 0,
    nonRecoverableTaxes: 0,
    otherDirectCosts: 0,
    shopRent: 4000,
    electricity: 0,
    internet: 0,
    employeeSalary: 0,
    marketing: 0,
    delivery: 0,
    otherOverhead: 0,
    supplierDiscount: 0,
    customerDiscountPerUnit: 0,
    targetMarginPercent: 20,
    targetMarkupPercent: 25,
  };
  const shampooCalc = calculateProfitCalculator(shampooInput);

  const savedCalculations: SavedCalculation[] = [
    {
      id: 'calc-shampoo-demo',
      businessId: DEMO_BUSINESS_ID,
      name: 'Shampoo 100-unit Batch Check',
      createdAt: format(subDays(referenceDate, 8), 'yyyy-MM-dd'),
      input: shampooInput,
      summary: {
        landedCostPerUnit: shampooCalc.landedCostPerUnit,
        actualCostPerUnit: shampooCalc.actualCostPerUnit,
        netSellingPrice: shampooCalc.netSellingPrice,
        actualProfitPerUnit: shampooCalc.actualProfitPerUnit,
        totalExpectedProfit: shampooCalc.totalExpectedProfit,
        profitMargin: shampooCalc.profitMarginPercent,
        breakEvenPrice: shampooCalc.breakEvenSellingPrice,
      },
    },
  ];

  // Pre-saved Cost Allocation Batch (Monthly Rent + Electricity + Internet = Rs. 24,500)
  const costAllocations: CostAllocation[] = [
    {
      id: 'alloc-monthly-001',
      businessId: DEMO_BUSINESS_ID,
      name: 'Core Monthly Shop Overheads (Rent, Electricity, Internet)',
      periodLabel: format(referenceDate, 'MMMM yyyy'),
      expenseIds: ['exp-rent-0', 'exp-elec-0', 'exp-net-0'],
      totalExpense: 24500,
      method: 'revenue_contribution',
      items: products.slice(0, 6).map((p) => ({
        productId: p.id,
        productName: p.name,
        basisValue: roundCurrency(p.sellingPrice * 30),
        sharePercent: 16.67,
        allocatedAmount: roundCurrency(24500 / 6),
        expectedUnits: 80,
        allocatedPerUnit: p.allocatedOverheadPerUnit,
      })),
      allocatedTotal: 24500,
      unallocatedRemaining: 0,
      appliedToProducts: true,
      notes: 'Estimated product-level managerial allocation. Kept separate from reconciled accounting P&L.',
      createdAt: format(subDays(referenceDate, 10), 'yyyy-MM-dd'),
    },
  ];

  const pricingScenarios: PricingScenario[] = [
    {
      id: 'pscen-shampoo-20',
      businessId: DEMO_BUSINESS_ID,
      productId: 'prd-shampoo',
      name: 'Shampoo — Target 20% Margin (Rounded Rs. 730)',
      currentPrice: 650,
      simulatedPrice: 730,
      actualCost: 585,
      expectedQuantity: 100,
      expectedProfit: 14500,
      marginPercent: 19.86,
      notes: 'Rounded to nearest Rs. 10 from Rs. 731.25',
      createdAt: format(subDays(referenceDate, 5), 'yyyy-MM-dd'),
    },
    {
      id: 'pscen-sugar-fix',
      businessId: DEMO_BUSINESS_ID,
      productId: 'prd-sugar',
      name: 'Sugar 1kg — Recover Full Cost + 10% Margin',
      currentPrice: 108,
      simulatedPrice: 130,
      actualCost: 117,
      expectedQuantity: 120,
      expectedProfit: 1560,
      marginPercent: 10.0,
      notes: 'Stops losing Rs. 9 per kg after transport and overhead',
      createdAt: format(subDays(referenceDate, 3), 'yyyy-MM-dd'),
    },
  ];

  const whatIfScenarios: WhatIfScenario[] = [
    {
      id: 'wif-001',
      businessId: DEMO_BUSINESS_ID,
      name: 'Trim Overheads by 10% + Lift Prices 3%',
      sellingPriceChangePct: 3,
      purchaseCostChangePct: 0,
      transportChangePct: -10,
      packagingChangePct: -10,
      salesQtyChangePct: 0,
      discountPct: 0,
      monthlyExpenseChangePct: -10,
      baselineNetProfit: 24800,
      simulatedNetProfit: 34250,
      createdAt: format(subDays(referenceDate, 4), 'yyyy-MM-dd'),
    },
  ];

  // Sort sales, purchases, expenses newest first
  sales.sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  purchases.sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
  expenses.sort((a, b) => b.date.localeCompare(a.date));
  inventoryMovements.sort((a, b) => b.date.localeCompare(a.date));

  settings.nextInvoiceNumber = invoiceCounter;
  settings.nextPurchaseNumber = purchaseCounter;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    isAuthenticated: true,
    isDemoMode: true,
    onboardingCompleted: true,
    user: {
      id: DEMO_USER_ID,
      email: 'owner@kathmandumart.com.np',
      fullName: 'Ramesh Adhikari',
      phone: '+977-9841234567',
      createdAt: createdStr,
    },
    businesses: [business],
    activeBusinessId: DEMO_BUSINESS_ID,
    settingsByBusiness: {
      [DEMO_BUSINESS_ID]: settings,
    },
    categories,
    parties,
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
    readNotificationIds: [],
    auditLogs: [
      {
        id: 'audit-init-001',
        businessId: DEMO_BUSINESS_ID,
        action: 'DEMO_INITIALIZED',
        entityType: 'business',
        entityId: DEMO_BUSINESS_ID,
        summary: 'Loaded Kathmandu Mart 6-month retail dataset',
        timestamp: todayStr,
      },
    ],
  };
}
