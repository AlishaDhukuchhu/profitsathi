import { describe, it, expect } from 'vitest';
import {
  calculateProfitCalculator,
  calculateNetPurchaseCost,
  calculateLandedCost,
  calculateLandedCostPerUnit,
  calculateNetSellingPrice,
  calculateProfitMargin,
  calculateMarkup,
  calculateRecommendedPriceForMargin,
  calculateRecommendedPriceForMarkup,
  roundSellingPrice,
  calculateBreakEven,
  calculateBusinessBreakEven,
  calculateWeightedAverageCost,
  calculateCostAfterPurchaseReturn,
  calculateInventoryValuation,
  calculateCostAllocation,
  calculateProfitAndLoss,
} from './engine';
import type { Expense, OtherIncome, Product, Sale, SalesReturn } from '../../types';

describe('Financial Calculation Engine', () => {
  describe('Smart Profit Calculator & Shampoo Benchmark (Positive Profit)', () => {
    it('computes the exact Shampoo specification example accurately', () => {
      const result = calculateProfitCalculator({
        productName: 'Shampoo',
        quantityPurchased: 100,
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
      });

      expect(result.isValid).toBe(true);
      expect(result.netPurchaseCost).toBe(50000);
      expect(result.landedCostPerUnit).toBe(545);
      expect(result.allocatedOverheadPerUnit).toBe(40);
      expect(result.actualCostPerUnit).toBe(585);
      expect(result.netSellingPrice).toBe(650);
      expect(result.basicProfitPerUnit).toBe(150);
      expect(result.actualProfitPerUnit).toBe(65);
      expect(result.profitDifferencePerUnit).toBe(-85);
      expect(result.profitMarginPercent).toBe(10);
      expect(result.markupPercent).toBe(11.11);
      expect(result.totalExpectedProfit).toBe(6500);
      expect(result.breakEvenSellingPrice).toBe(585);
      expect(result.perUnitBreakdown.purchaseCost).toBe(500);
      expect(result.perUnitBreakdown.transportation).toBe(30);
      expect(result.perUnitBreakdown.packaging).toBe(15);
      expect(result.perUnitBreakdown.allocatedOverhead).toBe(40);
    });

    it('handles negative profit (loss-making product) properly', () => {
      const result = calculateProfitCalculator({
        productName: 'Sugar 1kg',
        quantityPurchased: 100,
        purchasePricePerUnit: 102,
        sellingPricePerUnit: 105,
        transportation: 500,
        packaging: 300,
        loadingUnloading: 0,
        supplierCharges: 0,
        nonRecoverableTaxes: 0,
        otherDirectCosts: 0,
        shopRent: 700,
        electricity: 0,
        internet: 0,
        employeeSalary: 0,
        marketing: 0,
        delivery: 0,
        otherOverhead: 0,
        supplierDiscount: 0,
        customerDiscountPerUnit: 0,
        targetMarginPercent: 15,
        targetMarkupPercent: 15,
      });

      expect(result.actualCostPerUnit).toBe(117);
      expect(result.actualProfitPerUnit).toBe(-12);
      expect(result.totalExpectedProfit).toBe(-1200);
      expect(result.profitMarginPercent).toBeLessThan(0);
      expect(result.status).toBe('loss_making');
    });

    it('handles zero profit (exact break-even) correctly', () => {
      const result = calculateProfitCalculator({
        productName: 'Break-even Item',
        quantityPurchased: 50,
        purchasePricePerUnit: 100,
        sellingPricePerUnit: 120,
        transportation: 500,
        packaging: 0,
        loadingUnloading: 0,
        supplierCharges: 0,
        nonRecoverableTaxes: 0,
        otherDirectCosts: 0,
        shopRent: 500,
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
      });

      expect(result.actualCostPerUnit).toBe(120);
      expect(result.actualProfitPerUnit).toBe(0);
      expect(result.totalExpectedProfit).toBe(0);
      expect(result.status).toBe('break_even');
    });

    it('protects against zero quantity and zero revenue (no NaN or Infinity)', () => {
      const result = calculateProfitCalculator({
        productName: 'Zero Test',
        quantityPurchased: 0,
        purchasePricePerUnit: 500,
        sellingPricePerUnit: 0,
        transportation: 100,
        packaging: 0,
        loadingUnloading: 0,
        supplierCharges: 0,
        nonRecoverableTaxes: 0,
        otherDirectCosts: 0,
        shopRent: 100,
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
      });

      expect(result.isValid).toBe(false);
      expect(Number.isFinite(result.landedCostPerUnit)).toBe(true);
      expect(Number.isFinite(result.profitMarginPercent)).toBe(true);
      expect(Number.isFinite(result.markupPercent)).toBe(true);
      expect(result.profitMarginPercent).toBe(0);
      expect(result.status).toBe('insufficient_data');
    });

    it('applies supplier and customer discounts accurately', () => {
      const netPurchase = calculateNetPurchaseCost(200, 10, 200);
      expect(netPurchase).toBe(1800);
      const landed = calculateLandedCost(netPurchase, 100);
      expect(landed).toBe(1900);
      expect(calculateLandedCostPerUnit(landed, 10)).toBe(190);
      expect(calculateNetSellingPrice(250, 25)).toBe(225);
    });
  });

  describe('Margin vs Markup & Smart Pricing Targets', () => {
    it('distinguishes profit margin from markup', () => {
      // Cost 100, Selling 125 => Profit 25 => Margin = 20%, Markup = 25%
      expect(calculateProfitMargin(25, 125)).toBe(20);
      expect(calculateMarkup(25, 100)).toBe(25);
      expect(calculateProfitMargin(25, 0)).toBe(0);
      expect(calculateMarkup(25, 0)).toBe(0);
    });

    it('matches exact Smart Pricing benchmarks for actual cost Rs. 585', () => {
      expect(calculateRecommendedPriceForMargin(585, 10)).toBe(650);
      expect(calculateRecommendedPriceForMargin(585, 15)).toBe(688.24);
      expect(calculateRecommendedPriceForMargin(585, 20)).toBe(731.25);
      expect(calculateRecommendedPriceForMargin(585, 25)).toBe(780);
      expect(calculateRecommendedPriceForMargin(585, 30)).toBe(835.71);
    });

    it('rejects target margins >= 100% or < 0%', () => {
      expect(calculateRecommendedPriceForMargin(585, 100)).toBeNull();
      expect(calculateRecommendedPriceForMargin(585, 120)).toBeNull();
      expect(calculateRecommendedPriceForMargin(585, -5)).toBeNull();
    });

    it('calculates markup target price and applies rounding rules cleanly', () => {
      expect(calculateRecommendedPriceForMarkup(500, 20)).toBe(600);
      expect(roundSellingPrice(731.25, 'nearest_1')).toBe(731);
      expect(roundSellingPrice(731.25, 'nearest_5')).toBe(730);
      expect(roundSellingPrice(731.25, 'nearest_10')).toBe(730);
      expect(roundSellingPrice(736.25, 'nearest_10')).toBe(740);
      expect(roundSellingPrice(731.25, 'custom', 25)).toBe(725);
    });
  });

  describe('Break-even Analysis', () => {
    it('rounds break-even quantity upward and computes margin of safety', () => {
      // Fixed 24500, Price 650, Variable 545 => contribution 105 => 24500/105 = 233.33 -> 234 units
      const res = calculateBreakEven(24500, 650, 545, 300);
      expect(res.hasFiniteBreakEven).toBe(true);
      expect(res.contributionPerUnit).toBe(105);
      expect(res.breakEvenUnits).toBe(234);
      expect(res.breakEvenRevenue).toBe(234 * 650);
      expect(res.marginOfSafetyUnits).toBe(66);
      expect(res.isProfitableAtExpectedVolume).toBe(true);
    });

    it('reports no finite break-even when contribution per unit is <= 0', () => {
      const zeroContrib = calculateBreakEven(20000, 500, 500, 100);
      expect(zeroContrib.hasFiniteBreakEven).toBe(false);
      expect(zeroContrib.breakEvenUnits).toBeNull();

      const negContrib = calculateBreakEven(20000, 480, 500, 100);
      expect(negContrib.hasFiniteBreakEven).toBe(false);
      expect(negContrib.breakEvenUnits).toBeNull();
    });

    it('calculates business-level break-even from weighted contribution margin', () => {
      const res = calculateBusinessBreakEven(45000, 25, 240000);
      expect(res.hasFiniteBreakEven).toBe(true);
      expect(res.breakEvenRevenue).toBe(180000);
      expect(res.expectedMonthlyProfit).toBe(15000);
    });
  });

  describe('Expense Allocation', () => {
    it('allocates overhead across products without losing rupees and computes unit cost', () => {
      const allocation = calculateCostAllocation(
        24500,
        [
          {
            productId: 'p1',
            productName: 'Shampoo',
            categoryId: 'c1',
            expectedUnits: 100,
            actualUnits: 80,
            purchaseValue: 50000,
            revenueContribution: 65000,
          },
          {
            productId: 'p2',
            productName: 'Rice',
            categoryId: 'c2',
            expectedUnits: 100,
            actualUnits: 120,
            purchaseValue: 100000,
            revenueContribution: 135000,
          },
        ],
        'revenue_contribution'
      );

      expect(allocation.allocatedTotal).toBe(24500);
      expect(allocation.unallocatedRemaining).toBe(0);
      expect(allocation.items[0].sharePercent).toBe(32.5);
      expect(allocation.items[1].sharePercent).toBe(67.5);
      expect(allocation.items[0].allocatedAmount + allocation.items[1].allocatedAmount).toBe(24500);
    });

    it('shows unallocated remainder for partial custom percentage allocation', () => {
      const allocation = calculateCostAllocation(
        10000,
        [
          {
            productId: 'p1',
            productName: 'Item A',
            categoryId: 'c1',
            expectedUnits: 50,
            actualUnits: 50,
            purchaseValue: 10000,
            revenueContribution: 15000,
            customPercentage: 40,
          },
        ],
        'custom_percentage'
      );

      expect(allocation.allocatedTotal).toBe(4000);
      expect(allocation.unallocatedRemaining).toBe(6000);
    });
  });

  describe('Weighted Average Costing, Purchase Returns & Inventory Valuation', () => {
    it('updates weighted average cost accurately on restock and purchase return', () => {
      // 10 units @ Rs. 100 + 30 units @ Rs. 140 => (1000 + 4200) / 40 = 130
      const wac = calculateWeightedAverageCost(10, 100, 30, 140);
      expect(wac).toBe(130);

      // Return 10 units @ Rs. 140 => remaining value (40*130 - 10*140) = 3800 / 30 = 126.67
      const afterReturn = calculateCostAfterPurchaseReturn(40, 130, 10, 140);
      expect(afterReturn.newStock).toBe(30);
      expect(afterReturn.newAverageCost).toBe(126.67);
    });

    it('values inventory cleanly using current stock * weighted average cost', () => {
      const products: Product[] = [
        {
          id: 'p1',
          businessId: 'b1',
          name: 'Tea',
          sku: 'TEA-1',
          categoryId: 'c1',
          unit: 'Packet',
          purchasePrice: 290,
          averageCost: 300,
          lastSupplierDiscountPerUnit: 0,
          nonRecoverableTaxPerUnit: 0,
          transportCostPerUnit: 10,
          packagingCostPerUnit: 0,
          loadingCostPerUnit: 0,
          otherDirectCostPerUnit: 0,
          sellingPrice: 375,
          defaultDiscount: 0,
          targetMargin: 20,
          openingStock: 20,
          currentStock: 20,
          lowStockThreshold: 5,
          allocatedOverheadPerUnit: 15,
          archived: false,
          priceHistory: [],
          createdAt: '2026-07-01',
          updatedAt: '2026-07-01',
        },
      ];
      const val = calculateInventoryValuation(products);
      expect(val.totalInventoryValue).toBe(6000);
      expect(val.totalPotentialRevenue).toBe(7500);
      expect(val.totalPotentialGrossProfit).toBe(1500);
    });
  });

  describe('Profit & Loss Reconciliation, Sales Returns & Anti-Double-Counting', () => {
    it('reconciles sales, sales returns, historical COGS, other income, and excludes capitalized inventory costs from OpEx', () => {
      const sales: Sale[] = [
        {
          id: 's1',
          businessId: 'b1',
          invoiceNumber: 'INV-1001',
          customerName: 'Ram',
          saleDate: '2026-12-10',
          items: [
            {
              id: 'si1',
              productId: 'p1',
              productName: 'Shampoo',
              sku: 'SHP-01',
              quantity: 10,
              unitPrice: 650,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              lineNetRevenue: 6500,
              lineTotal: 6500,
              historicalUnitCost: 545, // locked landed cost!
              lineCogs: 5450,
              lineGrossProfit: 1050,
            },
          ],
          subtotal: 6500,
          discount: 0,
          taxAmount: 0,
          taxRecoverable: true,
          totalAmount: 6500,
          netSalesRevenue: 6500,
          totalCogs: 5450,
          grossProfit: 1050,
          amountPaid: 6500,
          paymentMethod: 'cash',
          paymentStatus: 'paid',
          createdAt: '2026-12-10',
        },
      ];

      const salesReturns: SalesReturn[] = [
        {
          id: 'sr1',
          businessId: 'b1',
          saleId: 's1',
          invoiceNumber: 'INV-1001',
          customerName: 'Ram',
          returnDate: '2026-12-12',
          items: [
            {
              productId: 'p1',
              productName: 'Shampoo',
              quantity: 2,
              unitPrice: 650,
              historicalUnitCost: 545,
              netRefundAmount: 1300,
              cogsReversed: 1090,
            },
          ],
          totalRefundAmount: 1300,
          totalCogsReversed: 1090,
          restockItems: true,
          createdAt: '2026-12-12',
        },
      ];

      const expenses: Expense[] = [
        {
          id: 'e1',
          businessId: 'b1',
          name: 'Shop Rent',
          category: 'Rent',
          amount: 500,
          date: '2026-12-05',
          paymentMethod: 'bank_transfer',
          isRecurring: true,
          expenseType: 'indirect',
          costBehavior: 'fixed',
          includedInInventoryCost: false,
          createdAt: '2026-12-05',
        },
        {
          // Already included in purchase landed cost (Rs. 545/unit) -> MUST NOT BE DOUBLE-COUNTED!
          id: 'e2',
          businessId: 'b1',
          name: 'Inbound Shampoo Freight (already in Purchase)',
          category: 'Transportation',
          amount: 3000,
          date: '2026-12-02',
          paymentMethod: 'cash',
          isRecurring: false,
          expenseType: 'direct',
          costBehavior: 'variable',
          includedInInventoryCost: true,
          createdAt: '2026-12-02',
        },
      ];

      const otherIncomes: OtherIncome[] = [
        {
          id: 'oi1',
          businessId: 'b1',
          title: 'Supplier Cashback',
          category: 'Rebate',
          amount: 200,
          date: '2026-12-15',
          paymentMethod: 'esewa',
          createdAt: '2026-12-15',
        },
      ];

      const pnl = calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes);

      // Net Sales = 6500 - 1300 = 5200
      expect(pnl.netSales).toBe(5200);
      // COGS = 5450 - 1090 = 4360 (unsold stock is NEVER counted!)
      expect(pnl.costOfGoodsSold).toBe(4360);
      // Gross Profit = 5200 - 4360 = 840
      expect(pnl.grossProfit).toBe(840);
      // Operating Expenses = 500 (Rs. 3000 freight excluded because includedInInventoryCost = true)
      expect(pnl.operatingExpensesTotal).toBe(500);
      expect(pnl.excludedCapitalizedExpenses).toBe(3000);
      // Net Profit = 840 + 200 - 500 = 540
      expect(pnl.netProfit).toBe(540);
    });
  });
});
