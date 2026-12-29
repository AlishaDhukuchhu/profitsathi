import type {
  AppNotification,
  BusinessSettings,
  Expense,
  Product,
  Purchase,
  Sale,
} from '../../types';
import { formatNPR, formatPercent, roundDecimal } from '../format';
import {
  calculateInventoryValuation,
  calculateRecommendedPriceForMargin,
  type ProductProfitabilityRow,
  type ProfitAndLossReport,
} from './engine';

export type InsightCategory =
  | 'profit_opportunity'
  | 'loss_warning'
  | 'expense_warning'
  | 'pricing_suggestion'
  | 'inventory_warning'
  | 'business_performance';

export interface SmartInsight {
  id: string;
  category: InsightCategory;
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  explanation: string;
  supportingNumbers: { label: string; value: string }[];
  suggestedAction: string;
  actionLabel: string;
  actionLink: string;
}

export interface BusinessHealthAssessment {
  status: 'Healthy' | 'Needs Attention' | 'At Risk' | 'Getting Started';
  statusColor: 'profit' | 'warn' | 'loss' | 'info';
  summaryExplanation: string;
  indicators: {
    label: string;
    value: string;
    status: 'good' | 'warning' | 'danger' | 'neutral';
    explanation: string;
  }[];
}

/**
 * Transparent, explainable Business Health assessment (no opaque arbitrary score).
 */
export function assessBusinessHealth(
  pnl: ProfitAndLossReport,
  productRows: ProductProfitabilityRow[],
  products: Product[],
  settings: BusinessSettings
): BusinessHealthAssessment {
  const inventory = calculateInventoryValuation(products);
  const lossMaking = productRows.filter((r) => r.status === 'loss_making');
  const lowMargin = productRows.filter((r) => r.status === 'low_margin');

  if (pnl.salesCount === 0 && pnl.operatingExpensesTotal === 0) {
    return {
      status: 'Getting Started',
      statusColor: 'info',
      summaryExplanation:
        'Record your first sales and expenses so ProfitSathi can evaluate your real profit margin and cost ratio.',
      indicators: [
        {
          label: 'Overall Net Profit Margin',
          value: '—',
          status: 'neutral',
          explanation: 'No sales recorded in the selected date range yet.',
        },
        {
          label: 'Expense-to-Revenue Ratio',
          value: '—',
          status: 'neutral',
          explanation: 'Requires sales and operating expenses to calculate.',
        },
        {
          label: 'Loss-Making Products',
          value: String(lossMaking.length),
          status: lossMaking.length > 0 ? 'danger' : 'neutral',
          explanation:
            lossMaking.length > 0
              ? `${lossMaking.length} products are priced below their estimated actual unit cost.`
              : 'No products currently priced below actual cost.',
        },
        {
          label: 'Inventory Value',
          value: formatNPR(inventory.totalInventoryValue),
          status: 'neutral',
          explanation: `Total landed cost value of ${inventory.totalUnits} units in stock.`,
        },
      ],
    };
  }

  const marginGood = pnl.netProfitMargin >= settings.lowMarginThreshold;
  const marginDanger = pnl.netProfit < 0;
  const expenseHigh = pnl.expenseToRevenueRatio > 30;
  const expenseModerate = pnl.expenseToRevenueRatio > 20;

  let status: BusinessHealthAssessment['status'] = 'Healthy';
  let statusColor: BusinessHealthAssessment['statusColor'] = 'profit';
  let summaryExplanation = `Your business is profitable with a ${formatPercent(pnl.netProfitMargin)} net profit margin and manageable operating expenses (${formatPercent(pnl.expenseToRevenueRatio)} of revenue).`;

  if (marginDanger || lossMaking.length >= 4) {
    status = 'At Risk';
    statusColor = 'loss';
    summaryExplanation = marginDanger
      ? `Net profit is negative (${formatNPR(pnl.netProfit)}) in this period because operating expenses (${formatNPR(pnl.operatingExpensesTotal)}) exceeded gross profit (${formatNPR(pnl.grossProfit)}).`
      : `Although overall sales are active, ${lossMaking.length} products are selling below their actual cost and eroding your profit.`;
  } else if (!marginGood || lossMaking.length > 0 || expenseHigh) {
    status = 'Needs Attention';
    statusColor = 'warn';
    const reasons: string[] = [];
    if (!marginGood) {
      reasons.push(
        `net margin (${formatPercent(pnl.netProfitMargin)}) is below your ${settings.lowMarginThreshold}% threshold`
      );
    }
    if (lossMaking.length > 0) {
      reasons.push(`${lossMaking.length} product(s) are selling at a loss`);
    }
    if (expenseHigh) {
      reasons.push(`expenses consume ${formatPercent(pnl.expenseToRevenueRatio)} of revenue`);
    }
    summaryExplanation = `Your shop is making money overall, but needs review because ${reasons.join(', ')}.`;
  }

  return {
    status,
    statusColor,
    summaryExplanation,
    indicators: [
      {
        label: 'Overall Net Profit Margin',
        value: formatPercent(pnl.netProfitMargin),
        status: marginDanger ? 'danger' : marginGood ? 'good' : 'warning',
        explanation: marginDanger
          ? 'Expenses exceeded gross profit in this period.'
          : marginGood
            ? `Above your configured ${settings.lowMarginThreshold}% low-margin threshold.`
            : `Positive, but below your ${settings.lowMarginThreshold}% low-margin threshold.`,
      },
      {
        label: 'Expense-to-Revenue Ratio',
        value: formatPercent(pnl.expenseToRevenueRatio),
        status: expenseHigh ? 'danger' : expenseModerate ? 'warning' : 'good',
        explanation: expenseHigh
          ? 'Over 30% of net sales go to operating expenses — review rent, transport, or pricing.'
          : expenseModerate
            ? 'Between 20% and 30% of sales go toward operating expenses.'
            : 'Healthy operating cost control (under 20% of revenue).',
      },
      {
        label: 'Loss-Making Products',
        value: `${lossMaking.length} ${lossMaking.length === 1 ? 'product' : 'products'}`,
        status: lossMaking.length > 0 ? 'danger' : lowMargin.length > 0 ? 'warning' : 'good',
        explanation:
          lossMaking.length > 0
            ? `${lossMaking.length} selling below actual cost; ${lowMargin.length} have thin margins.`
            : lowMargin.length > 0
              ? `No loss-making products, though ${lowMargin.length} items have low margins.`
              : 'All active products cover their landed cost and allocated overhead.',
      },
      {
        label: 'Inventory Value',
        value: formatNPR(inventory.totalInventoryValue),
        status:
          inventory.outOfStockCount > 0
            ? 'warning'
            : inventory.lowStockCount > 3
              ? 'warning'
              : 'good',
        explanation: `${inventory.totalUnits} units in stock across ${inventory.totalProducts} products (${inventory.lowStockCount} low stock, ${inventory.outOfStockCount} out of stock).`,
      },
    ],
  };
}

/**
 * Generates strictly data-backed, transparent business insights.
 * Never fabricates insights when data is missing.
 */
export function generateSmartInsights(
  pnl: ProfitAndLossReport,
  previousPnl: ProfitAndLossReport,
  productRows: ProductProfitabilityRow[],
  products: Product[],
  settings: BusinessSettings
): SmartInsight[] {
  const insights: SmartInsight[] = [];

  // 1. Loss-making products
  const lossRows = productRows
    .filter((r) => r.status === 'loss_making')
    .sort((a, b) => a.unitActualProfit - b.unitActualProfit);

  for (const row of lossRows.slice(0, 3)) {
    const targetPrice = calculateRecommendedPriceForMargin(
      row.actualCostPerUnit,
      row.product.targetMargin || settings.defaultProfitMargin
    );
    insights.push({
      id: `loss-${row.product.id}`,
      category: 'loss_warning',
      severity: 'danger',
      title: `${row.product.name} is selling at a loss after allocated costs`,
      explanation: `At ${formatNPR(row.netSellingPricePerUnit)}, this item falls short of its actual unit cost of ${formatNPR(row.actualCostPerUnit)} (landed cost ${formatNPR(row.landedCostPerUnit)} + overhead ${formatNPR(row.allocatedOverheadPerUnit)}).`,
      supportingNumbers: [
        { label: 'Selling Price', value: formatNPR(row.netSellingPricePerUnit) },
        { label: 'Actual Unit Cost', value: formatNPR(row.actualCostPerUnit) },
        { label: 'Loss / Unit', value: formatNPR(row.unitActualProfit) },
        { label: 'Break-even Price', value: formatNPR(row.breakEvenSellingPrice) },
      ],
      suggestedAction: targetPrice
        ? `Raise selling price above ${formatNPR(row.breakEvenSellingPrice)} to stop losing money, or aim for ${formatNPR(targetPrice)} to reach your ${row.product.targetMargin || settings.defaultProfitMargin}% target margin.`
        : `Review supplier purchase price or increase selling price above ${formatNPR(row.breakEvenSellingPrice)}.`,
      actionLabel: 'Open Smart Pricing',
      actionLink: `/smart-pricing?productId=${row.product.id}`,
    });
  }

  // 2. Low-margin products below target
  const lowMarginRows = productRows
    .filter((r) => r.status === 'low_margin' && r.unitsSold > 0)
    .sort((a, b) => b.revenue - a.revenue);

  for (const row of lowMarginRows.slice(0, 2)) {
    const target = row.product.targetMargin || settings.defaultProfitMargin;
    const recPrice = calculateRecommendedPriceForMargin(row.actualCostPerUnit, target);
    insights.push({
      id: `low-margin-${row.product.id}`,
      category: 'pricing_suggestion',
      severity: 'warning',
      title: `${row.product.name} has a ${formatPercent(row.profitMargin)} actual margin (below ${target}% target)`,
      explanation: `Even though you sold ${row.unitsSold} units generating ${formatNPR(row.revenue)}, direct costs and overhead reduced your real profit to ${formatNPR(row.unitActualProfit)} per unit.`,
      supportingNumbers: [
        { label: 'Actual Margin', value: formatPercent(row.profitMargin) },
        { label: 'Target Margin', value: formatPercent(target) },
        { label: 'Units Sold', value: String(row.unitsSold) },
        { label: 'Recommended Price', value: recPrice ? formatNPR(recPrice) : '—' },
      ],
      suggestedAction: recPrice
        ? `Test increasing price toward ${formatNPR(recPrice)} or negotiate a lower supplier rate to protect margins.`
        : 'Review direct transport and packaging costs for this product.',
      actionLabel: 'Adjust Pricing',
      actionLink: `/smart-pricing?productId=${row.product.id}`,
    });
  }

  // 3. Top Profitable Star Product
  const topPerformer = [...productRows]
    .filter((r) => r.unitsSold > 0 && r.actualProfit > 0)
    .sort((a, b) => b.actualProfit - a.actualProfit)[0];

  if (topPerformer) {
    insights.push({
      id: `top-product-${topPerformer.product.id}`,
      category: 'business_performance',
      severity: 'success',
      title: `${topPerformer.product.name} generated the highest profit in this period`,
      explanation: `With ${topPerformer.unitsSold} units sold and a ${formatPercent(topPerformer.profitMargin)} actual margin, this product is a key profit driver for your store.`,
      supportingNumbers: [
        { label: 'Actual Profit', value: formatNPR(topPerformer.actualProfit) },
        { label: 'Revenue', value: formatNPR(topPerformer.revenue) },
        { label: 'Units Sold', value: String(topPerformer.unitsSold) },
        { label: 'Actual Margin', value: formatPercent(topPerformer.profitMargin) },
      ],
      suggestedAction:
        'Ensure this product never runs out of stock and consider bundling or highlighting it prominently.',
      actionLabel: 'View Product Details',
      actionLink: `/products/${topPerformer.product.id}`,
    });
  }

  // 4. Major Expense Share & Cost Reduction Opportunity
  if (pnl.operatingExpensesTotal > 0 && pnl.expensesByCategory.length > 0) {
    const transportCat = pnl.expensesByCategory.find((c) => c.category === 'Transportation');
    if (transportCat && transportCat.amount > 0) {
      const share = roundDecimal((transportCat.amount / pnl.operatingExpensesTotal) * 100, 1);
      const savings10 = roundDecimal(transportCat.amount * 0.1, 0);
      insights.push({
        id: 'expense-transport-opportunity',
        category: 'profit_opportunity',
        severity: share >= 15 ? 'warning' : 'info',
        title: `Transportation accounts for ${share}% of your operating expenses`,
        explanation: `Reducing transportation expenses by 10% (e.g., consolidating supplier deliveries) would increase your net profit by approximately ${formatNPR(savings10)} in a similar period.`,
        supportingNumbers: [
          { label: 'Transport Expense', value: formatNPR(transportCat.amount) },
          { label: 'Share of OpEx', value: `${share}%` },
          { label: '10% Savings Gain', value: formatNPR(savings10) },
        ],
        suggestedAction:
          'Combine orders from nearby wholesalers or test cost reductions in the What-If Simulator.',
        actionLabel: 'Simulate Savings',
        actionLink: '/what-if',
      });
    }

    // Period-over-period category spike
    if (previousPnl.operatingExpensesTotal > 0) {
      for (const curCat of pnl.expensesByCategory) {
        const prevCat = previousPnl.expensesByCategory.find((c) => c.category === curCat.category);
        if (prevCat && prevCat.amount > 500) {
          const pctIncrease = ((curCat.amount - prevCat.amount) / prevCat.amount) * 100;
          if (pctIncrease >= 15) {
            insights.push({
              id: `expense-spike-${curCat.category}`,
              category: 'expense_warning',
              severity: 'warning',
              title: `${curCat.category} expenses increased by ${roundDecimal(pctIncrease, 1)}% vs previous period`,
              explanation: `Your ${curCat.category.toLowerCase()} spending rose from ${formatNPR(prevCat.amount)} to ${formatNPR(curCat.amount)}.`,
              supportingNumbers: [
                { label: 'Current Period', value: formatNPR(curCat.amount) },
                { label: 'Previous Period', value: formatNPR(prevCat.amount) },
                { label: 'Increase', value: `+${formatNPR(curCat.amount - prevCat.amount)}` },
              ],
              suggestedAction: `Review recent ${curCat.category.toLowerCase()} bills to spot one-time spikes or supplier price hikes.`,
              actionLabel: 'View Expenses',
              actionLink: '/expenses',
            });
            break;
          }
        }
      }
    }
  }

  // 5. Inventory Warnings (Out of stock & Low stock on profitable products)
  const outOfStockProfitable = productRows.filter(
    (r) => r.product.currentStock <= 0 && r.unitActualProfit > 0
  );
  if (outOfStockProfitable.length > 0) {
    insights.push({
      id: 'inventory-out-of-stock',
      category: 'inventory_warning',
      severity: 'danger',
      title: `${outOfStockProfitable.length} profitable product(s) are currently out of stock`,
      explanation: `Products like ${outOfStockProfitable
        .slice(0, 2)
        .map((r) => r.product.name)
        .join(', ')} have zero units available, costing you daily sales.`,
      supportingNumbers: [
        { label: 'Out of Stock Items', value: String(outOfStockProfitable.length) },
        {
          label: 'Example Unit Profit',
          value: formatNPR(outOfStockProfitable[0].unitActualProfit),
        },
      ],
      suggestedAction: 'Record a restock purchase order for out-of-stock items promptly.',
      actionLabel: 'Manage Inventory',
      actionLink: '/inventory',
    });
  }

  const lowStockHighMargin = productRows.filter(
    (r) =>
      r.product.currentStock > 0 &&
      r.product.currentStock <= r.product.lowStockThreshold &&
      r.unitProfitMargin >= settings.lowMarginThreshold
  );
  if (lowStockHighMargin.length > 0) {
    insights.push({
      id: 'inventory-low-stock',
      category: 'inventory_warning',
      severity: 'warning',
      title: `${lowStockHighMargin.length} profitable item(s) are running low on stock`,
      explanation: `${lowStockHighMargin
        .slice(0, 3)
        .map((r) => `${r.product.name} (${r.product.currentStock} left)`)
        .join(', ')} are below their reorder threshold.`,
      supportingNumbers: [
        { label: 'Low Stock Items', value: String(lowStockHighMargin.length) },
        { label: 'Lowest Stock', value: `${lowStockHighMargin[0].product.currentStock} ${lowStockHighMargin[0].product.unit}` },
      ],
      suggestedAction: 'Reorder soon to avoid losing high-margin sales.',
      actionLabel: 'Record Purchase',
      actionLink: '/purchases',
    });
  }

  // 6. Overall Revenue & Net Profit trend vs Previous Period
  if (pnl.salesCount > 0 && previousPnl.salesCount > 0) {
    const profitDiff = pnl.netProfit - previousPnl.netProfit;
    const isUp = profitDiff >= 0;
    insights.push({
      id: 'business-period-trend',
      category: 'business_performance',
      severity: isUp ? 'success' : 'warning',
      title: isUp
        ? `Net profit improved by ${formatNPR(profitDiff)} compared to the previous period`
        : `Net profit declined by ${formatNPR(Math.abs(profitDiff))} compared to the previous period`,
      explanation: `Net sales were ${formatNPR(pnl.netSales)} (previous: ${formatNPR(previousPnl.netSales)}) with a ${formatPercent(pnl.netProfitMargin)} net profit margin.`,
      supportingNumbers: [
        { label: 'Current Net Profit', value: formatNPR(pnl.netProfit) },
        { label: 'Previous Net Profit', value: formatNPR(previousPnl.netProfit) },
        { label: 'Net Margin', value: formatPercent(pnl.netProfitMargin) },
      ],
      suggestedAction: 'Review your full Profit & Loss statement to see which revenue or cost lines moved.',
      actionLabel: 'Open P&L Report',
      actionLink: '/reports/profit-loss',
    });
  }

  // Ensure non-archived product check used cleanly
  void products;
  return insights;
}

/**
 * Dynamically computes live actionable notifications from actual store state.
 */
export function buildAppNotifications(
  products: Product[],
  productRows: ProductProfitabilityRow[],
  sales: Sale[],
  purchases: Purchase[],
  expenses: Expense[],
  settings: BusinessSettings,
  readIds: string[],
  referenceDateIso: string = new Date().toISOString().slice(0, 10)
): AppNotification[] {
  const readSet = new Set(readIds);
  const prefs = settings.notificationPrefs;
  const list: AppNotification[] = [];
  const refMs = new Date(referenceDateIso).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  for (const product of products) {
    if (product.archived) continue;

    if (prefs.outOfStock && product.currentStock <= 0) {
      const id = `notif-oos-${product.id}`;
      list.push({
        id,
        type: 'out_of_stock',
        severity: 'danger',
        title: `Out of Stock: ${product.name}`,
        message: `${product.name} (${product.sku}) has 0 ${product.unit} left. Reorder to prevent lost sales.`,
        linkTo: '/inventory',
        entityId: product.id,
        createdAt: referenceDateIso,
        read: readSet.has(id),
      });
    } else if (prefs.lowStock && product.currentStock <= product.lowStockThreshold) {
      const id = `notif-low-${product.id}`;
      list.push({
        id,
        type: 'low_stock',
        severity: 'warning',
        title: `Low Stock: ${product.name}`,
        message: `Only ${product.currentStock} ${product.unit} remaining (threshold: ${product.lowStockThreshold}).`,
        linkTo: '/inventory',
        entityId: product.id,
        createdAt: referenceDateIso,
        read: readSet.has(id),
      });
    }

    if (prefs.productExpiry && product.expiryDate) {
      const expMs = new Date(product.expiryDate).getTime();
      const daysLeft = Math.ceil((expMs - refMs) / dayMs);
      if (daysLeft <= 30) {
        const id = `notif-exp-${product.id}`;
        list.push({
          id,
          type: 'product_expiry',
          severity: daysLeft <= 7 ? 'danger' : 'warning',
          title:
            daysLeft <= 0
              ? `Expired Stock: ${product.name}`
              : `Expiring Soon: ${product.name}`,
          message:
            daysLeft <= 0
              ? `Batch expired on ${product.expiryDate}. Remove expired stock to keep inventory accurate.`
              : `Expires in ${daysLeft} days (${product.expiryDate}). Consider discounting to clear stock.`,
          linkTo: `/products/${product.id}`,
          entityId: product.id,
          createdAt: referenceDateIso,
          read: readSet.has(id),
        });
      }
    }
  }

  for (const row of productRows) {
    if (prefs.lossMakingProduct && row.status === 'loss_making') {
      const id = `notif-loss-${row.product.id}`;
      list.push({
        id,
        type: 'loss_making',
        severity: 'danger',
        title: `Loss-Making Product: ${row.product.name}`,
        message: `Selling at ${formatNPR(row.netSellingPricePerUnit)} vs actual cost ${formatNPR(row.actualCostPerUnit)} (${formatNPR(row.unitActualProfit)}/unit).`,
        linkTo: `/smart-pricing?productId=${row.product.id}`,
        entityId: row.product.id,
        createdAt: referenceDateIso,
        read: readSet.has(id),
      });
    } else if (prefs.lowProfitMargin && row.status === 'low_margin') {
      const id = `notif-margin-${row.product.id}`;
      list.push({
        id,
        type: 'low_margin',
        severity: 'warning',
        title: `Low Margin: ${row.product.name}`,
        message: `Actual profit margin is ${formatPercent(row.unitProfitMargin)}, below your ${settings.lowMarginThreshold}% alert limit.`,
        linkTo: `/smart-pricing?productId=${row.product.id}`,
        entityId: row.product.id,
        createdAt: referenceDateIso,
        read: readSet.has(id),
      });
    }
  }

  if (prefs.unpaidInvoice) {
    for (const sale of sales) {
      const due = sale.totalAmount - sale.amountPaid;
      if (due > 1) {
        const id = `notif-unpaid-sale-${sale.id}`;
        list.push({
          id,
          type: 'unpaid_invoice',
          severity: 'warning',
          title: `Unpaid Customer Invoice: ${sale.invoiceNumber}`,
          message: `${sale.customerName} owes ${formatNPR(due)} (Invoice dated ${sale.saleDate}).`,
          linkTo: `/sales/${sale.id}`,
          entityId: sale.id,
          createdAt: sale.saleDate,
          read: readSet.has(id),
        });
      }
    }
  }

  if (prefs.supplierDue) {
    for (const pur of purchases) {
      const due = pur.totalAmount - pur.amountPaid;
      if (due > 1) {
        const id = `notif-due-pur-${pur.id}`;
        list.push({
          id,
          type: 'supplier_due',
          severity: 'info',
          title: `Supplier Payment Due: ${pur.supplierName}`,
          message: `Balance of ${formatNPR(due)} pending on purchase ${pur.invoiceNumber}.`,
          linkTo: '/purchases',
          entityId: pur.id,
          createdAt: pur.purchaseDate,
          read: readSet.has(id),
        });
      }
    }
  }

  if (prefs.upcomingExpense) {
    const recurring = expenses.filter((e) => e.isRecurring && e.nextDueDate);
    // Deduplicate by expense name for latest recurring template
    const seen = new Set<string>();
    for (const exp of recurring) {
      if (seen.has(exp.name)) continue;
      seen.add(exp.name);
      const dueMs = new Date(exp.nextDueDate!).getTime();
      const daysUntil = Math.ceil((dueMs - refMs) / dayMs);
      if (daysUntil >= -2 && daysUntil <= 10) {
        const id = `notif-exp-due-${exp.id}`;
        list.push({
          id,
          type: 'upcoming_expense',
          severity: 'info',
          title: `Upcoming Expense: ${exp.name}`,
          message: `${formatNPR(exp.amount)} (${exp.category}) is scheduled for ${exp.nextDueDate}.`,
          linkTo: '/expenses',
          entityId: exp.id,
          createdAt: referenceDateIso,
          read: readSet.has(id),
        });
      }
    }
  }

  return list;
}
