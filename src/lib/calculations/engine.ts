import type {
  AllocationItem,
  AllocationMethod,
  BusinessSettings,
  DateRangeFilter,
  Expense,
  OtherIncome,
  Product,
  ProfitabilityStatus,
  ProfitCalculatorInput,
  ProfitCalculatorResult,
  Purchase,
  Sale,
  SalesReturn,
} from '../../types';
import { isDateInRange, roundDecimal } from '../format';

/**
 * High-precision decimal addition/subtraction/multiplication/division helpers
 * using integer scaling (1e6) internally so financial totals avoid IEEE-754 drift.
 */
const SCALE = 1_000_000;

export function decAdd(...values: number[]): number {
  const sum = values.reduce((acc, v) => acc + Math.round((Number.isFinite(v) ? v : 0) * SCALE), 0);
  return sum / SCALE;
}

export function decSub(a: number, b: number): number {
  const sa = Math.round((Number.isFinite(a) ? a : 0) * SCALE);
  const sb = Math.round((Number.isFinite(b) ? b : 0) * SCALE);
  return (sa - sb) / SCALE;
}

export function decMul(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return roundDecimal(a * b, 6);
}

export function decDiv(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  return roundDecimal(numerator / denominator, 6);
}

export function roundCurrency(value: number): number {
  return roundDecimal(value, 2);
}

// ============================================================================
// CORE UNIT & PRODUCT FORMULAS (Section 9)
// ============================================================================

/**
 * Net purchase cost = (purchasePrice * quantity) - supplierDiscount
 */
export function calculateNetPurchaseCost(
  purchasePrice: number,
  quantity: number,
  supplierDiscount = 0
): number {
  if (purchasePrice < 0 || quantity < 0 || supplierDiscount < 0) return 0;
  const gross = decMul(purchasePrice, quantity);
  return Math.max(0, decSub(gross, supplierDiscount));
}

/**
 * Landed cost = netPurchaseCost + directAcquisitionCosts
 * Note: Recoverable VAT/tax must NEVER be passed into directAcquisitionCosts.
 */
export function calculateLandedCost(
  netPurchaseCost: number,
  directAcquisitionCosts: number
): number {
  return Math.max(0, decAdd(netPurchaseCost, Math.max(0, directAcquisitionCosts)));
}

/**
 * Landed cost per unit = totalLandedCost / purchasedQuantity
 */
export function calculateLandedCostPerUnit(
  totalLandedCost: number,
  purchasedQuantity: number
): number {
  if (purchasedQuantity <= 0) return 0;
  return decDiv(totalLandedCost, purchasedQuantity, 0);
}

/**
 * Net selling price = sellingPrice - applicableCustomerDiscount
 */
export function calculateNetSellingPrice(
  sellingPrice: number,
  customerDiscount = 0
): number {
  if (sellingPrice <= 0) return 0;
  return Math.max(0, decSub(sellingPrice, Math.max(0, customerDiscount)));
}

/**
 * Actual product cost per unit = landedCostPerUnit + allocatedOverheadPerUnit + sellingCostsPerUnit
 */
export function calculateActualCostPerUnit(
  landedCostPerUnit: number,
  allocatedOverheadPerUnit = 0,
  sellingCostsPerUnit = 0
): number {
  return Math.max(0, decAdd(landedCostPerUnit, allocatedOverheadPerUnit, sellingCostsPerUnit));
}

/**
 * Actual profit per unit = netSellingPrice - actualProductCostPerUnit
 */
export function calculateActualProfitPerUnit(
  netSellingPrice: number,
  actualProductCostPerUnit: number
): number {
  return decSub(netSellingPrice, actualProductCostPerUnit);
}

/**
 * Profit margin (%) = (profit / netSalesRevenue) * 100
 * Returns 0 when revenue <= 0 (never NaN or Infinity).
 */
export function calculateProfitMargin(profit: number, netSalesRevenue: number): number {
  if (netSalesRevenue <= 0) return 0;
  return roundDecimal((profit / netSalesRevenue) * 100, 2);
}

/**
 * Markup (%) = (profit / totalCost) * 100
 * Distinct from margin! Returns 0 when totalCost <= 0.
 */
export function calculateMarkup(profit: number, totalCost: number): number {
  if (totalCost <= 0) return 0;
  return roundDecimal((profit / totalCost) * 100, 2);
}

/**
 * Recommended selling price for target margin:
 * actualCost / (1 - targetMargin / 100)
 * Prevents invalid target margins >= 100% or < 0% (returns null).
 */
export function calculateRecommendedPriceForMargin(
  actualCost: number,
  targetMarginPercent: number
): number | null {
  if (actualCost < 0 || !Number.isFinite(targetMarginPercent)) return null;
  if (targetMarginPercent >= 100 || targetMarginPercent < 0) return null;
  if (actualCost === 0) return 0;
  const divisor = decSub(1, targetMarginPercent / 100);
  if (divisor <= 0) return null;
  return roundCurrency(actualCost / divisor);
}

/**
 * Recommended selling price for target markup:
 * actualCost * (1 + markup / 100)
 */
export function calculateRecommendedPriceForMarkup(
  actualCost: number,
  targetMarkupPercent: number
): number {
  if (actualCost <= 0 || !Number.isFinite(targetMarkupPercent) || targetMarkupPercent < 0) {
    return Math.max(0, roundCurrency(actualCost));
  }
  return roundCurrency(actualCost * (1 + targetMarkupPercent / 100));
}

export type PriceRoundingRule = 'none' | 'nearest_1' | 'nearest_5' | 'nearest_10' | 'custom';

export function roundSellingPrice(
  price: number,
  rule: PriceRoundingRule,
  customStep = 5
): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  switch (rule) {
    case 'nearest_1':
      return Math.round(price);
    case 'nearest_5':
      return Math.round(price / 5) * 5;
    case 'nearest_10':
      return Math.round(price / 10) * 10;
    case 'custom': {
      const step = customStep > 0 ? customStep : 1;
      return Math.round(price / step) * step;
    }
    case 'none':
    default:
      return roundCurrency(price);
  }
}

export function classifyProfitabilityStatus(
  profit: number,
  marginPercent: number,
  revenue: number,
  lowMarginThreshold = 12
): ProfitabilityStatus {
  if (revenue <= 0) return 'insufficient_data';
  if (profit < -0.005) return 'loss_making';
  if (Math.abs(profit) <= 0.005 || Math.abs(marginPercent) < 0.25) return 'break_even';
  if (marginPercent < lowMarginThreshold) return 'low_margin';
  return 'profitable';
}

// ============================================================================
// SMART PROFIT CALCULATOR ENGINE (Section 8)
// ============================================================================

export function calculateProfitCalculator(
  input: ProfitCalculatorInput,
  lowMarginThreshold = 12
): ProfitCalculatorResult {
  const errors: string[] = [];

  if (input.quantityPurchased <= 0) {
    errors.push('Purchase quantity must be greater than zero.');
  }
  if (input.purchasePricePerUnit < 0) {
    errors.push('Purchase price cannot be negative.');
  }
  if (input.sellingPricePerUnit < 0) {
    errors.push('Selling price cannot be negative.');
  }
  if (input.targetMarginPercent >= 100) {
    errors.push('Target margin must be strictly below 100%.');
  }
  if (input.targetMarginPercent < 0) {
    errors.push('Target margin cannot be negative.');
  }

  const quantity = Math.max(0, input.quantityPurchased);
  const expectedUnitsSold = Math.max(
    0,
    input.expectedUnitsSold !== undefined ? input.expectedUnitsSold : quantity
  );

  const grossPurchaseCost = decMul(Math.max(0, input.purchasePricePerUnit), quantity);
  const netPurchaseCost = calculateNetPurchaseCost(
    Math.max(0, input.purchasePricePerUnit),
    quantity,
    Math.max(0, input.supplierDiscount)
  );

  const totalDirectCosts = decAdd(
    Math.max(0, input.transportation),
    Math.max(0, input.packaging),
    Math.max(0, input.loadingUnloading),
    Math.max(0, input.supplierCharges),
    Math.max(0, input.nonRecoverableTaxes),
    Math.max(0, input.otherDirectCosts)
  );

  const totalLandedCost = calculateLandedCost(netPurchaseCost, totalDirectCosts);
  const landedCostPerUnit = calculateLandedCostPerUnit(totalLandedCost, quantity);

  const totalIndirectOverhead = decAdd(
    Math.max(0, input.shopRent),
    Math.max(0, input.electricity),
    Math.max(0, input.internet),
    Math.max(0, input.employeeSalary),
    Math.max(0, input.marketing),
    Math.max(0, input.delivery),
    Math.max(0, input.otherOverhead)
  );

  const overheadDenominator = expectedUnitsSold > 0 ? expectedUnitsSold : quantity;
  const allocatedOverheadPerUnit =
    overheadDenominator > 0 ? decDiv(totalIndirectOverhead, overheadDenominator, 0) : 0;

  const actualCostPerUnit = calculateActualCostPerUnit(
    landedCostPerUnit,
    allocatedOverheadPerUnit,
    0
  );

  const netSellingPrice = calculateNetSellingPrice(
    Math.max(0, input.sellingPricePerUnit),
    Math.max(0, input.customerDiscountPerUnit)
  );

  const netUnitPurchasePrice = quantity > 0 ? decDiv(netPurchaseCost, quantity, 0) : input.purchasePricePerUnit;
  const basicProfitPerUnit = decSub(netSellingPrice, netUnitPurchasePrice);
  const actualProfitPerUnit = calculateActualProfitPerUnit(netSellingPrice, actualCostPerUnit);
  const profitDifferencePerUnit = decSub(actualProfitPerUnit, basicProfitPerUnit);

  const totalExpectedRevenue = decMul(netSellingPrice, expectedUnitsSold);
  const totalExpectedCost = decMul(actualCostPerUnit, expectedUnitsSold);
  const totalExpectedProfit = decMul(actualProfitPerUnit, expectedUnitsSold);

  const profitMarginPercent = calculateProfitMargin(actualProfitPerUnit, netSellingPrice);
  const markupPercent = calculateMarkup(actualProfitPerUnit, actualCostPerUnit);
  const breakEvenSellingPrice = actualCostPerUnit;

  const recommendedPriceForTargetMargin = calculateRecommendedPriceForMargin(
    actualCostPerUnit,
    input.targetMarginPercent
  );
  const recommendedPriceForTargetMarkup = calculateRecommendedPriceForMarkup(
    actualCostPerUnit,
    input.targetMarkupPercent
  );

  const status = classifyProfitabilityStatus(
    actualProfitPerUnit,
    profitMarginPercent,
    netSellingPrice,
    lowMarginThreshold
  );

  return {
    isValid: errors.length === 0,
    validationErrors: errors,
    quantity,
    expectedUnitsSold,
    grossPurchaseCost: roundCurrency(grossPurchaseCost),
    netPurchaseCost: roundCurrency(netPurchaseCost),
    totalDirectCosts: roundCurrency(totalDirectCosts),
    totalLandedCost: roundCurrency(totalLandedCost),
    landedCostPerUnit: roundCurrency(landedCostPerUnit),
    totalIndirectOverhead: roundCurrency(totalIndirectOverhead),
    allocatedOverheadPerUnit: roundCurrency(allocatedOverheadPerUnit),
    actualCostPerUnit: roundCurrency(actualCostPerUnit),
    netSellingPrice: roundCurrency(netSellingPrice),
    basicProfitPerUnit: roundCurrency(basicProfitPerUnit),
    actualProfitPerUnit: roundCurrency(actualProfitPerUnit),
    profitDifferencePerUnit: roundCurrency(profitDifferencePerUnit),
    totalExpectedRevenue: roundCurrency(totalExpectedRevenue),
    totalExpectedCost: roundCurrency(totalExpectedCost),
    totalExpectedProfit: roundCurrency(totalExpectedProfit),
    profitMarginPercent,
    markupPercent,
    breakEvenSellingPrice: roundCurrency(breakEvenSellingPrice),
    recommendedPriceForTargetMargin,
    recommendedPriceForTargetMarkup,
    status,
    perUnitBreakdown: {
      purchaseCost: roundCurrency(netUnitPurchasePrice),
      transportation: roundCurrency(quantity > 0 ? decDiv(input.transportation, quantity) : 0),
      packaging: roundCurrency(quantity > 0 ? decDiv(input.packaging, quantity) : 0),
      loadingUnloading: roundCurrency(quantity > 0 ? decDiv(input.loadingUnloading, quantity) : 0),
      supplierCharges: roundCurrency(quantity > 0 ? decDiv(input.supplierCharges, quantity) : 0),
      nonRecoverableTaxes: roundCurrency(quantity > 0 ? decDiv(input.nonRecoverableTaxes, quantity) : 0),
      otherDirectCosts: roundCurrency(quantity > 0 ? decDiv(input.otherDirectCosts, quantity) : 0),
      allocatedOverhead: roundCurrency(allocatedOverheadPerUnit),
    },
  };
}

// ============================================================================
// BREAK-EVEN ANALYSIS ENGINE (Section 13)
// ============================================================================

export interface BreakEvenResult {
  hasFiniteBreakEven: boolean;
  message: string;
  contributionPerUnit: number;
  contributionMarginRatio: number; // %
  breakEvenUnits: number | null;   // Always rounded UPWARD
  breakEvenRevenue: number | null;
  expectedRevenue: number;
  expectedTotalCost: number;
  expectedProfitOrLoss: number;
  isProfitableAtExpectedVolume: boolean;
  marginOfSafetyUnits: number | null;
  marginOfSafetyPercent: number | null;
}

export function calculateBreakEven(
  fixedMonthlyCosts: number,
  sellingPricePerUnit: number,
  variableCostPerUnit: number,
  expectedMonthlyQuantity: number
): BreakEvenResult {
  const fixed = Math.max(0, fixedMonthlyCosts);
  const price = Math.max(0, sellingPricePerUnit);
  const variable = Math.max(0, variableCostPerUnit);
  const expectedQty = Math.max(0, expectedMonthlyQuantity);

  const contributionPerUnit = decSub(price, variable);
  const contributionMarginRatio = price > 0 ? roundDecimal((contributionPerUnit / price) * 100, 2) : 0;

  const expectedRevenue = roundCurrency(decMul(price, expectedQty));
  const expectedTotalCost = roundCurrency(decAdd(fixed, decMul(variable, expectedQty)));
  const expectedProfitOrLoss = roundCurrency(decSub(expectedRevenue, expectedTotalCost));

  if (contributionPerUnit <= 0) {
    return {
      hasFiniteBreakEven: false,
      message:
        'There is no finite break-even point because your selling price does not exceed your variable cost per unit. Increase your selling price or lower variable costs.',
      contributionPerUnit: roundCurrency(contributionPerUnit),
      contributionMarginRatio,
      breakEvenUnits: null,
      breakEvenRevenue: null,
      expectedRevenue,
      expectedTotalCost,
      expectedProfitOrLoss,
      isProfitableAtExpectedVolume: false,
      marginOfSafetyUnits: null,
      marginOfSafetyPercent: null,
    };
  }

  const breakEvenUnits = fixed === 0 ? 0 : Math.ceil(fixed / contributionPerUnit);
  const breakEvenRevenue = roundCurrency(decMul(breakEvenUnits, price));
  const marginOfSafetyUnits = expectedQty - breakEvenUnits;
  const marginOfSafetyPercent =
    expectedQty > 0 ? roundDecimal((marginOfSafetyUnits / expectedQty) * 100, 2) : 0;

  return {
    hasFiniteBreakEven: true,
    message: `You need to sell ${breakEvenUnits} units per month to cover your fixed and variable costs.`,
    contributionPerUnit: roundCurrency(contributionPerUnit),
    contributionMarginRatio,
    breakEvenUnits,
    breakEvenRevenue,
    expectedRevenue,
    expectedTotalCost,
    expectedProfitOrLoss,
    isProfitableAtExpectedVolume: expectedProfitOrLoss >= 0,
    marginOfSafetyUnits,
    marginOfSafetyPercent,
  };
}

export interface BusinessBreakEvenResult {
  hasFiniteBreakEven: boolean;
  weightedContributionMarginRatio: number; // %
  breakEvenRevenue: number | null;
  expectedMonthlyRevenue: number;
  expectedMonthlyProfit: number;
  marginOfSafetyRevenue: number | null;
  marginOfSafetyPercent: number | null;
  message: string;
}

export function calculateBusinessBreakEven(
  fixedMonthlyCosts: number,
  weightedContributionMarginPercent: number,
  expectedMonthlyRevenue: number
): BusinessBreakEvenResult {
  const fixed = Math.max(0, fixedMonthlyCosts);
  const cmRatio = weightedContributionMarginPercent / 100;
  const rev = Math.max(0, expectedMonthlyRevenue);

  if (cmRatio <= 0) {
    return {
      hasFiniteBreakEven: false,
      weightedContributionMarginRatio: roundDecimal(weightedContributionMarginPercent, 2),
      breakEvenRevenue: null,
      expectedMonthlyRevenue: roundCurrency(rev),
      expectedMonthlyProfit: roundCurrency(-fixed),
      marginOfSafetyRevenue: null,
      marginOfSafetyPercent: null,
      message:
        'Your weighted contribution margin is zero or negative. Under current pricing and cost mix, the business cannot reach break-even.',
    };
  }

  const breakEvenRevenue = roundCurrency(Math.ceil(fixed / cmRatio));
  const expectedContribution = decMul(rev, cmRatio);
  const expectedMonthlyProfit = roundCurrency(decSub(expectedContribution, fixed));
  const marginOfSafetyRevenue = roundCurrency(decSub(rev, breakEvenRevenue));
  const marginOfSafetyPercent =
    rev > 0 ? roundDecimal((marginOfSafetyRevenue / rev) * 100, 2) : 0;

  return {
    hasFiniteBreakEven: true,
    weightedContributionMarginRatio: roundDecimal(weightedContributionMarginPercent, 2),
    breakEvenRevenue,
    expectedMonthlyRevenue: roundCurrency(rev),
    expectedMonthlyProfit,
    marginOfSafetyRevenue,
    marginOfSafetyPercent,
    message: `Your shop needs Rs. ${breakEvenRevenue.toLocaleString('en-IN')} in monthly sales to cover fixed operating costs at a ${roundDecimal(weightedContributionMarginPercent, 1)}% blended contribution margin.`,
  };
}

// ============================================================================
// WEIGHTED AVERAGE INVENTORY COSTING & VALUATION (Sections 9, 15, 17)
// ============================================================================

export function calculateWeightedAverageCost(
  currentStock: number,
  currentAverageCost: number,
  addedQuantity: number,
  addedLandedUnitCost: number
): number {
  const safeCurrentStock = Math.max(0, currentStock);
  const safeAddedQty = Math.max(0, addedQuantity);
  const totalQty = safeCurrentStock + safeAddedQty;
  if (totalQty <= 0) return roundCurrency(Math.max(0, currentAverageCost));

  const existingValue = decMul(safeCurrentStock, Math.max(0, currentAverageCost));
  const incomingValue = decMul(safeAddedQty, Math.max(0, addedLandedUnitCost));
  return roundCurrency(decDiv(decAdd(existingValue, incomingValue), totalQty));
}

/**
 * Adjust weighted average cost after a purchase return so remaining inventory reflects true unit cost.
 */
export function calculateCostAfterPurchaseReturn(
  currentStock: number,
  currentAverageCost: number,
  returnedQuantity: number,
  returnedUnitCost: number
): { newStock: number; newAverageCost: number } {
  const safeReturned = Math.min(Math.max(0, currentStock), Math.max(0, returnedQuantity));
  const newStock = Math.max(0, currentStock - safeReturned);
  if (newStock === 0) {
    return { newStock: 0, newAverageCost: roundCurrency(Math.max(0, currentAverageCost)) };
  }
  const currentValue = decMul(currentStock, Math.max(0, currentAverageCost));
  const returnedValue = decMul(safeReturned, Math.max(0, returnedUnitCost));
  const remainingValue = Math.max(0, decSub(currentValue, returnedValue));
  return {
    newStock,
    newAverageCost: roundCurrency(decDiv(remainingValue, newStock, currentAverageCost)),
  };
}

export interface InventoryValuationSummary {
  totalProducts: number;
  totalUnits: number;
  totalInventoryValue: number; // Sum of currentStock * averageCost (NOT counted as COGS!)
  totalPotentialRevenue: number;
  totalPotentialGrossProfit: number;
  lowStockCount: number;
  outOfStockCount: number;
  expiringSoonCount: number;
}

export function calculateInventoryValuation(
  products: Product[],
  referenceDateIso: string = new Date().toISOString().slice(0, 10)
): InventoryValuationSummary {
  const active = products.filter((p) => !p.archived);
  let totalUnits = 0;
  let totalInventoryValue = 0;
  let totalPotentialRevenue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let expiringSoonCount = 0;

  const refTime = new Date(referenceDateIso).getTime();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  for (const p of active) {
    const qty = Math.max(0, p.currentStock);
    totalUnits += qty;
    totalInventoryValue = decAdd(totalInventoryValue, decMul(qty, Math.max(0, p.averageCost)));
    totalPotentialRevenue = decAdd(
      totalPotentialRevenue,
      decMul(qty, calculateNetSellingPrice(p.sellingPrice, p.defaultDiscount))
    );
    if (qty <= 0) {
      outOfStockCount += 1;
    } else if (qty <= p.lowStockThreshold) {
      lowStockCount += 1;
    }
    if (p.expiryDate) {
      const expTime = new Date(p.expiryDate).getTime();
      if (Number.isFinite(expTime) && expTime - refTime <= thirtyDaysMs) {
        expiringSoonCount += 1;
      }
    }
  }

  return {
    totalProducts: active.length,
    totalUnits,
    totalInventoryValue: roundCurrency(totalInventoryValue),
    totalPotentialRevenue: roundCurrency(totalPotentialRevenue),
    totalPotentialGrossProfit: roundCurrency(decSub(totalPotentialRevenue, totalInventoryValue)),
    lowStockCount,
    outOfStockCount,
    expiringSoonCount,
  };
}

// ============================================================================
// COST ALLOCATION ENGINE (Sections 10 & 14)
// ============================================================================

export interface AllocationCandidate {
  productId: string;
  productName: string;
  categoryId: string;
  expectedUnits: number;
  actualUnits: number;
  purchaseValue: number;
  revenueContribution: number;
  customPercentage?: number;
  customAmount?: number;
}

export interface CostAllocationResult {
  items: AllocationItem[];
  allocatedTotal: number;
  unallocatedRemaining: number;
  warning?: string;
}

export function calculateCostAllocation(
  totalExpense: number,
  candidates: AllocationCandidate[],
  method: AllocationMethod
): CostAllocationResult {
  const safeTotal = Math.max(0, totalExpense);
  if (candidates.length === 0 || safeTotal === 0) {
    return {
      items: [],
      allocatedTotal: 0,
      unallocatedRemaining: roundCurrency(safeTotal),
    };
  }

  if (method === 'custom_amount') {
    let allocated = 0;
    const items: AllocationItem[] = candidates.map((c) => {
      const amt = roundCurrency(Math.max(0, c.customAmount ?? 0));
      allocated = decAdd(allocated, amt);
      const units = Math.max(1, c.expectedUnits || c.actualUnits || 1);
      return {
        productId: c.productId,
        productName: c.productName,
        basisValue: amt,
        sharePercent: safeTotal > 0 ? roundDecimal((amt / safeTotal) * 100, 2) : 0,
        allocatedAmount: amt,
        expectedUnits: units,
        allocatedPerUnit: roundCurrency(decDiv(amt, units)),
      };
    });
    const remaining = roundCurrency(decSub(safeTotal, allocated));
    return {
      items,
      allocatedTotal: roundCurrency(allocated),
      unallocatedRemaining: remaining,
      warning:
        remaining < 0
          ? 'Allocated amounts exceed the total expense pool. Reduce custom amounts.'
          : undefined,
    };
  }

  if (method === 'custom_percentage') {
    let totalPct = 0;
    let allocated = 0;
    const items: AllocationItem[] = candidates.map((c) => {
      const pct = Math.max(0, c.customPercentage ?? 0);
      totalPct = decAdd(totalPct, pct);
      const amt = roundCurrency(decMul(safeTotal, pct / 100));
      allocated = decAdd(allocated, amt);
      const units = Math.max(1, c.expectedUnits || c.actualUnits || 1);
      return {
        productId: c.productId,
        productName: c.productName,
        basisValue: pct,
        sharePercent: roundDecimal(pct, 2),
        allocatedAmount: amt,
        expectedUnits: units,
        allocatedPerUnit: roundCurrency(decDiv(amt, units)),
      };
    });
    const remaining = roundCurrency(decSub(safeTotal, allocated));
    return {
      items,
      allocatedTotal: roundCurrency(allocated),
      unallocatedRemaining: remaining,
      warning:
        totalPct > 100.01
          ? `Custom percentages total ${roundDecimal(totalPct, 1)}%, which exceeds 100%.`
          : undefined,
    };
  }

  // Compute weight basis per method
  const weights = candidates.map((c) => {
    switch (method) {
      case 'equal_per_unit':
      case 'expected_units':
        return Math.max(0, c.expectedUnits);
      case 'actual_units':
        return Math.max(0, c.actualUnits);
      case 'purchase_value':
        return Math.max(0, c.purchaseValue);
      case 'revenue_contribution':
        return Math.max(0, c.revenueContribution);
      case 'category':
        // Equal share per product within selected categories
        return 1;
      default:
        return 1;
    }
  });

  const weightSum = weights.reduce((acc, w) => decAdd(acc, w), 0);
  if (weightSum <= 0) {
    return {
      items: candidates.map((c) => ({
        productId: c.productId,
        productName: c.productName,
        basisValue: 0,
        sharePercent: 0,
        allocatedAmount: 0,
        expectedUnits: Math.max(1, c.expectedUnits || c.actualUnits || 1),
        allocatedPerUnit: 0,
      })),
      allocatedTotal: 0,
      unallocatedRemaining: roundCurrency(safeTotal),
      warning: 'No basis data available for the selected allocation method.',
    };
  }

  let runningAllocated = 0;
  const items: AllocationItem[] = candidates.map((c, idx) => {
    const w = weights[idx];
    const ratio = w / weightSum;
    // Assign rounding dust to the last positive-weight item so sums reconcile cleanly
    const isLast = idx === candidates.length - 1;
    const allocatedAmount = isLast
      ? roundCurrency(Math.max(0, decSub(safeTotal, runningAllocated)))
      : roundCurrency(decMul(safeTotal, ratio));
    runningAllocated = decAdd(runningAllocated, allocatedAmount);
    const units = Math.max(1, c.expectedUnits || c.actualUnits || 1);

    return {
      productId: c.productId,
      productName: c.productName,
      basisValue: roundCurrency(w),
      sharePercent: roundDecimal(ratio * 100, 2),
      allocatedAmount,
      expectedUnits: units,
      allocatedPerUnit: roundCurrency(decDiv(allocatedAmount, units)),
    };
  });

  return {
    items,
    allocatedTotal: roundCurrency(runningAllocated),
    unallocatedRemaining: roundCurrency(decSub(safeTotal, runningAllocated)),
  };
}

// ============================================================================
// RECONCILED PROFIT & LOSS ENGINE (Sections 9 & 20)
// ============================================================================

export interface ProductCogsBreakdownRow {
  productId: string;
  productName: string;
  sku: string;
  unitsSold: number;
  unitsReturned: number;
  netUnitsSold: number;
  netSales: number;
  cogs: number;
  grossProfit: number;
  grossMarginPercent: number;
}

export interface ProfitAndLossReport {
  grossSales: number;
  salesDiscounts: number;
  salesReturns: number;
  netSales: number;
  grossCogs: number;
  cogsReversedFromReturns: number;
  costOfGoodsSold: number;
  grossProfit: number;
  grossProfitMargin: number;
  otherIncomeTotal: number;
  otherIncomeByCategory: { category: string; amount: number }[];
  operatingExpensesTotal: number;
  excludedCapitalizedExpenses: number; // Expenses already capitalized into inventory cost (preventing double count!)
  expensesByCategory: { category: string; amount: number; percentOfRevenue: number }[];
  netProfit: number;
  netProfitMargin: number;
  expenseToRevenueRatio: number;
  salesCount: number;
  returnsCount: number;
  productBreakdown: ProductCogsBreakdownRow[];
}

export function calculateProfitAndLoss(
  sales: Sale[],
  salesReturns: SalesReturn[],
  expenses: Expense[],
  otherIncomes: OtherIncome[],
  dateRange?: DateRangeFilter
): ProfitAndLossReport {
  const filteredSales = dateRange
    ? sales.filter((s) => isDateInRange(s.saleDate, dateRange))
    : sales;
  const filteredReturns = dateRange
    ? salesReturns.filter((r) => isDateInRange(r.returnDate, dateRange))
    : salesReturns;
  const filteredExpenses = dateRange
    ? expenses.filter((e) => isDateInRange(e.date, dateRange))
    : expenses;
  const filteredIncome = dateRange
    ? otherIncomes.filter((i) => isDateInRange(i.date, dateRange))
    : otherIncomes;

  let grossSales = 0;
  let salesDiscounts = 0;
  let netSalesBeforeReturns = 0;
  let grossCogs = 0;

  const productMap = new Map<string, ProductCogsBreakdownRow>();

  for (const sale of filteredSales) {
    grossSales = decAdd(grossSales, sale.subtotal);
    salesDiscounts = decAdd(salesDiscounts, sale.discount);
    netSalesBeforeReturns = decAdd(netSalesBeforeReturns, sale.netSalesRevenue);
    grossCogs = decAdd(grossCogs, sale.totalCogs);

    for (const item of sale.items) {
      const existing = productMap.get(item.productId) ?? {
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        unitsSold: 0,
        unitsReturned: 0,
        netUnitsSold: 0,
        netSales: 0,
        cogs: 0,
        grossProfit: 0,
        grossMarginPercent: 0,
      };
      existing.unitsSold += item.quantity;
      existing.netUnitsSold += item.quantity;
      existing.netSales = decAdd(existing.netSales, item.lineNetRevenue);
      existing.cogs = decAdd(existing.cogs, item.lineCogs);
      productMap.set(item.productId, existing);
    }
  }

  let salesReturnsTotal = 0;
  let cogsReversedFromReturns = 0;

  for (const ret of filteredReturns) {
    salesReturnsTotal = decAdd(salesReturnsTotal, ret.totalRefundAmount);
    cogsReversedFromReturns = decAdd(cogsReversedFromReturns, ret.totalCogsReversed);

    for (const item of ret.items) {
      const existing = productMap.get(item.productId);
      if (existing) {
        existing.unitsReturned += item.quantity;
        existing.netUnitsSold = Math.max(0, existing.netUnitsSold - item.quantity);
        existing.netSales = decSub(existing.netSales, item.netRefundAmount);
        existing.cogs = Math.max(0, decSub(existing.cogs, item.cogsReversed));
      }
    }
  }

  const netSales = roundCurrency(decSub(netSalesBeforeReturns, salesReturnsTotal));
  const costOfGoodsSold = roundCurrency(Math.max(0, decSub(grossCogs, cogsReversedFromReturns)));
  const grossProfit = roundCurrency(decSub(netSales, costOfGoodsSold));
  const grossProfitMargin = calculateProfitMargin(grossProfit, netSales);

  // Other income
  let otherIncomeTotal = 0;
  const incomeCategoryMap = new Map<string, number>();
  for (const inc of filteredIncome) {
    otherIncomeTotal = decAdd(otherIncomeTotal, inc.amount);
    incomeCategoryMap.set(
      inc.category,
      decAdd(incomeCategoryMap.get(inc.category) ?? 0, inc.amount)
    );
  }

  // Operating expenses — NEVER double-count expenses already capitalized in inventory/purchase landed cost!
  let operatingExpensesTotal = 0;
  let excludedCapitalizedExpenses = 0;
  const expenseCatMap = new Map<string, number>();

  for (const exp of filteredExpenses) {
    if (exp.includedInInventoryCost) {
      excludedCapitalizedExpenses = decAdd(excludedCapitalizedExpenses, exp.amount);
      continue;
    }
    operatingExpensesTotal = decAdd(operatingExpensesTotal, exp.amount);
    expenseCatMap.set(exp.category, decAdd(expenseCatMap.get(exp.category) ?? 0, exp.amount));
  }

  const netProfit = roundCurrency(
    decSub(decAdd(grossProfit, otherIncomeTotal), operatingExpensesTotal)
  );
  const netProfitMargin = calculateProfitMargin(netProfit, netSales);
  const expenseToRevenueRatio =
    netSales > 0 ? roundDecimal((operatingExpensesTotal / netSales) * 100, 2) : 0;

  const productBreakdown = Array.from(productMap.values())
    .map((row) => {
      const gp = roundCurrency(decSub(row.netSales, row.cogs));
      return {
        ...row,
        netSales: roundCurrency(row.netSales),
        cogs: roundCurrency(row.cogs),
        grossProfit: gp,
        grossMarginPercent: calculateProfitMargin(gp, row.netSales),
      };
    })
    .sort((a, b) => b.grossProfit - a.grossProfit);

  const expensesByCategory = Array.from(expenseCatMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: roundCurrency(amount),
      percentOfRevenue: netSales > 0 ? roundDecimal((amount / netSales) * 100, 2) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const otherIncomeByCategory = Array.from(incomeCategoryMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: roundCurrency(amount),
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    grossSales: roundCurrency(grossSales),
    salesDiscounts: roundCurrency(salesDiscounts),
    salesReturns: roundCurrency(salesReturnsTotal),
    netSales,
    grossCogs: roundCurrency(grossCogs),
    cogsReversedFromReturns: roundCurrency(cogsReversedFromReturns),
    costOfGoodsSold,
    grossProfit,
    grossProfitMargin,
    otherIncomeTotal: roundCurrency(otherIncomeTotal),
    otherIncomeByCategory,
    operatingExpensesTotal: roundCurrency(operatingExpensesTotal),
    excludedCapitalizedExpenses: roundCurrency(excludedCapitalizedExpenses),
    expensesByCategory,
    netProfit,
    netProfitMargin,
    expenseToRevenueRatio,
    salesCount: filteredSales.length,
    returnsCount: filteredReturns.length,
    productBreakdown,
  };
}

// ============================================================================
// PRODUCT PROFITABILITY ENGINE (Section 11)
// ============================================================================

export interface ProductProfitabilityRow {
  product: Product;
  // Unit-level economics (current estimated profitability)
  netSellingPricePerUnit: number;
  landedCostPerUnit: number;
  allocatedOverheadPerUnit: number;
  actualCostPerUnit: number;
  unitGrossProfit: number;
  unitActualProfit: number;
  unitProfitMargin: number;
  unitMarkup: number;
  recommendedSellingPrice: number | null;
  breakEvenSellingPrice: number;
  // Realized period economics (from actual sales & returns in date range)
  unitsSold: number;
  revenue: number;
  historicalCogs: number;
  grossProfit: number;
  allocatedExpensesForPeriod: number;
  actualProfit: number;
  profitMargin: number;
  status: ProfitabilityStatus;
}

export function calculateProductProfitabilityList(
  products: Product[],
  sales: Sale[],
  salesReturns: SalesReturn[],
  settings: BusinessSettings,
  dateRange?: DateRangeFilter
): ProductProfitabilityRow[] {
  const filteredSales = dateRange
    ? sales.filter((s) => isDateInRange(s.saleDate, dateRange))
    : sales;
  const filteredReturns = dateRange
    ? salesReturns.filter((r) => isDateInRange(r.returnDate, dateRange))
    : salesReturns;

  // Aggregate sales per product in O(N)
  const salesAgg = new Map<
    string,
    { unitsSold: number; revenue: number; historicalCogs: number }
  >();

  for (const sale of filteredSales) {
    for (const item of sale.items) {
      const cur = salesAgg.get(item.productId) ?? {
        unitsSold: 0,
        revenue: 0,
        historicalCogs: 0,
      };
      cur.unitsSold += item.quantity;
      cur.revenue = decAdd(cur.revenue, item.lineNetRevenue);
      cur.historicalCogs = decAdd(cur.historicalCogs, item.lineCogs);
      salesAgg.set(item.productId, cur);
    }
  }

  for (const ret of filteredReturns) {
    for (const item of ret.items) {
      const cur = salesAgg.get(item.productId);
      if (cur) {
        cur.unitsSold = Math.max(0, cur.unitsSold - item.quantity);
        cur.revenue = decSub(cur.revenue, item.netRefundAmount);
        cur.historicalCogs = Math.max(0, decSub(cur.historicalCogs, item.cogsReversed));
      }
    }
  }

  return products
    .filter((p) => !p.archived)
    .map((product) => {
      const agg = salesAgg.get(product.id) ?? {
        unitsSold: 0,
        revenue: 0,
        historicalCogs: 0,
      };

      const netSellingPricePerUnit = calculateNetSellingPrice(
        product.sellingPrice,
        product.defaultDiscount
      );
      const landedCostPerUnit = roundCurrency(product.averageCost);
      const allocatedOverheadPerUnit = roundCurrency(product.allocatedOverheadPerUnit);
      const actualCostPerUnit = roundCurrency(
        calculateActualCostPerUnit(landedCostPerUnit, allocatedOverheadPerUnit)
      );
      const unitGrossProfit = roundCurrency(decSub(netSellingPricePerUnit, landedCostPerUnit));
      const unitActualProfit = roundCurrency(decSub(netSellingPricePerUnit, actualCostPerUnit));
      const unitProfitMargin = calculateProfitMargin(unitActualProfit, netSellingPricePerUnit);
      const unitMarkup = calculateMarkup(unitActualProfit, actualCostPerUnit);
      const recommendedSellingPrice = calculateRecommendedPriceForMargin(
        actualCostPerUnit,
        product.targetMargin || settings.defaultProfitMargin
      );

      const revenue = roundCurrency(agg.revenue);
      const historicalCogs = roundCurrency(agg.historicalCogs);
      const grossProfit = roundCurrency(decSub(revenue, historicalCogs));
      const allocatedExpensesForPeriod = roundCurrency(
        decMul(agg.unitsSold, allocatedOverheadPerUnit)
      );
      const actualProfit = roundCurrency(decSub(grossProfit, allocatedExpensesForPeriod));
      const profitMargin =
        agg.unitsSold > 0
          ? calculateProfitMargin(actualProfit, revenue)
          : unitProfitMargin;

      const status =
        agg.unitsSold === 0 && product.sellingPrice <= 0
          ? 'insufficient_data'
          : agg.unitsSold > 0
            ? classifyProfitabilityStatus(
                actualProfit,
                profitMargin,
                revenue,
                settings.lowMarginThreshold
              )
            : classifyProfitabilityStatus(
                unitActualProfit,
                unitProfitMargin,
                netSellingPricePerUnit,
                settings.lowMarginThreshold
              );

      return {
        product,
        netSellingPricePerUnit: roundCurrency(netSellingPricePerUnit),
        landedCostPerUnit,
        allocatedOverheadPerUnit,
        actualCostPerUnit,
        unitGrossProfit,
        unitActualProfit,
        unitProfitMargin,
        unitMarkup,
        recommendedSellingPrice,
        breakEvenSellingPrice: actualCostPerUnit,
        unitsSold: agg.unitsSold,
        revenue,
        historicalCogs,
        grossProfit,
        allocatedExpensesForPeriod,
        actualProfit,
        profitMargin,
        status,
      };
    });
}

// ============================================================================
// WHAT-IF BUSINESS SIMULATOR (Section 23)
// ============================================================================

export interface WhatIfInputs {
  sellingPriceChangePct: number;
  purchaseCostChangePct: number;
  transportChangePct: number;
  packagingChangePct: number;
  salesQtyChangePct: number;
  extraDiscountPct: number;
  monthlyExpenseChangePct: number;
}

export interface WhatIfSimulationResult {
  baseline: {
    revenue: number;
    cogs: number;
    grossProfit: number;
    operatingExpenses: number;
    netProfit: number;
    profitMargin: number;
    breakEvenRevenue: number | null;
  };
  simulated: {
    revenue: number;
    cogs: number;
    grossProfit: number;
    operatingExpenses: number;
    netProfit: number;
    profitMargin: number;
    breakEvenRevenue: number | null;
  };
  delta: {
    revenue: number;
    grossProfit: number;
    netProfit: number;
    marginPoints: number;
  };
}

export function simulateWhatIf(
  pnl: ProfitAndLossReport,
  inputs: WhatIfInputs
): WhatIfSimulationResult {
  const baseRev = pnl.netSales;
  const baseCogs = pnl.costOfGoodsSold;
  const baseGross = pnl.grossProfit;
  const baseOpex = pnl.operatingExpensesTotal;
  const baseNet = pnl.netProfit;
  const baseMargin = pnl.netProfitMargin;
  const baseCmPct = baseRev > 0 ? ((baseRev - baseCogs) / baseRev) * 100 : 0;
  const baseBE = calculateBusinessBreakEven(baseOpex, baseCmPct, baseRev).breakEvenRevenue;

  // Separate transport & packaging within operating expenses so targeted sliders work accurately
  const transportExp =
    pnl.expensesByCategory.find((c) => c.category === 'Transportation')?.amount ?? 0;
  const packagingExp =
    pnl.expensesByCategory.find((c) => c.category === 'Packaging')?.amount ?? 0;
  const otherOpex = Math.max(0, decSub(baseOpex, decAdd(transportExp, packagingExp)));

  const priceFactor = 1 + inputs.sellingPriceChangePct / 100;
  const qtyFactor = Math.max(0, 1 + inputs.salesQtyChangePct / 100);
  const discountFactor = Math.max(0, 1 - inputs.extraDiscountPct / 100);
  const purchaseFactor = Math.max(0, 1 + inputs.purchaseCostChangePct / 100);

  const simRev = roundCurrency(baseRev * priceFactor * qtyFactor * discountFactor);
  const simCogs = roundCurrency(baseCogs * purchaseFactor * qtyFactor);
  const simGross = roundCurrency(decSub(simRev, simCogs));

  const simTransport = roundCurrency(
    transportExp * Math.max(0, 1 + inputs.transportChangePct / 100)
  );
  const simPackaging = roundCurrency(
    packagingExp * Math.max(0, 1 + inputs.packagingChangePct / 100)
  );
  const simOtherOpex = roundCurrency(
    otherOpex * Math.max(0, 1 + inputs.monthlyExpenseChangePct / 100)
  );
  const simOpex = roundCurrency(decAdd(simTransport, simPackaging, simOtherOpex));
  const simNet = roundCurrency(decSub(decAdd(simGross, pnl.otherIncomeTotal), simOpex));
  const simMargin = calculateProfitMargin(simNet, simRev);
  const simCmPct = simRev > 0 ? ((simRev - simCogs) / simRev) * 100 : 0;
  const simBE = calculateBusinessBreakEven(simOpex, simCmPct, simRev).breakEvenRevenue;

  return {
    baseline: {
      revenue: baseRev,
      cogs: baseCogs,
      grossProfit: baseGross,
      operatingExpenses: baseOpex,
      netProfit: baseNet,
      profitMargin: baseMargin,
      breakEvenRevenue: baseBE,
    },
    simulated: {
      revenue: simRev,
      cogs: simCogs,
      grossProfit: simGross,
      operatingExpenses: simOpex,
      netProfit: simNet,
      profitMargin: simMargin,
      breakEvenRevenue: simBE,
    },
    delta: {
      revenue: roundCurrency(decSub(simRev, baseRev)),
      grossProfit: roundCurrency(decSub(simGross, baseGross)),
      netProfit: roundCurrency(decSub(simNet, baseNet)),
      marginPoints: roundDecimal(simMargin - baseMargin, 2),
    },
  };
}

// ============================================================================
// PARTY BALANCE CALCULATION (Section 19)
// ============================================================================

export interface PartyBalance {
  partyId: string;
  receivable: number; // Customer owes business
  payable: number;    // Business owes supplier
  netBalance: number; // positive = receivable, negative = payable
  totalSales: number;
  totalPurchases: number;
}

export function calculatePartyBalances(
  partyIds: string[],
  openingBalances: Map<string, number>,
  sales: Sale[],
  salesReturns: SalesReturn[],
  purchases: Purchase[],
  payments: { partyId: string; direction: 'received' | 'paid'; amount: number }[]
): Map<string, PartyBalance> {
  const result = new Map<string, PartyBalance>();

  for (const id of partyIds) {
    const opening = openingBalances.get(id) ?? 0;
    result.set(id, {
      partyId: id,
      receivable: opening > 0 ? opening : 0,
      payable: opening < 0 ? Math.abs(opening) : 0,
      netBalance: opening,
      totalSales: 0,
      totalPurchases: 0,
    });
  }

  for (const sale of sales) {
    if (!sale.customerId) continue;
    const rec = result.get(sale.customerId);
    if (!rec) continue;
    rec.totalSales = decAdd(rec.totalSales, sale.totalAmount);
    const unpaid = Math.max(0, decSub(sale.totalAmount, sale.amountPaid));
    rec.netBalance = decAdd(rec.netBalance, unpaid);
  }

  for (const ret of salesReturns) {
    if (!ret.customerId) continue;
    const rec = result.get(ret.customerId);
    if (!rec) continue;
    rec.netBalance = decSub(rec.netBalance, ret.totalRefundAmount);
  }

  for (const pur of purchases) {
    const rec = result.get(pur.supplierId);
    if (!rec) continue;
    rec.totalPurchases = decAdd(rec.totalPurchases, pur.totalAmount);
    const unpaid = Math.max(0, decSub(pur.totalAmount, pur.amountPaid));
    rec.netBalance = decSub(rec.netBalance, unpaid);
  }

  for (const pmt of payments) {
    const rec = result.get(pmt.partyId);
    if (!rec) continue;
    if (pmt.direction === 'received') {
      rec.netBalance = decSub(rec.netBalance, pmt.amount);
    } else {
      rec.netBalance = decAdd(rec.netBalance, pmt.amount);
    }
  }

  for (const [, rec] of result) {
    rec.netBalance = roundCurrency(rec.netBalance);
    rec.receivable = rec.netBalance > 0 ? rec.netBalance : 0;
    rec.payable = rec.netBalance < 0 ? Math.abs(rec.netBalance) : 0;
    rec.totalSales = roundCurrency(rec.totalSales);
    rec.totalPurchases = roundCurrency(rec.totalPurchases);
  }

  return result;
}
