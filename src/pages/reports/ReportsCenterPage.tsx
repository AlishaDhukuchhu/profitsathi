import React from 'react';
import { Link } from 'react-router-dom';
import {
  FileSpreadsheet,
  ShoppingCart,
  Receipt,
  RotateCcw,
  BookOpen,
  List,
  TrendingUp,
  LineChart,
  Layers,
  AlertCircle,
  FolderKanban,
  History,
  Boxes,
  DollarSign,
  AlertTriangle,
  Archive,
  Wallet,
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
  Activity,
  Scale,
  Users,
  Truck,
  ArrowRight,
} from 'lucide-react';
import { Card, PageHeader } from '../../components/ui/Primitives';

interface ReportCardDef {
  title: string;
  description: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const REPORT_GROUPS: { category: string; subtitle: string; items: ReportCardDef[] }[] = [
  {
    category: 'Transaction Reports',
    subtitle: 'Sales, purchases, returns, day book, and official P&L',
    items: [
      { title: 'Profit & Loss Statement', description: 'Reconciled revenue, COGS, expenses & net profit', to: '/reports/profit-loss', icon: FileSpreadsheet },
      { title: 'Sales Report', description: 'Invoice-by-invoice revenue, COGS & gross profit', to: '/reports/sales', icon: ShoppingCart },
      { title: 'Purchase Report', description: 'Supplier bills, landed direct costs & payables', to: '/reports/purchases', icon: Receipt },
      { title: 'Sales Return Report', description: 'Customer refunds and reversed COGS entries', to: '/reports/sales-returns', icon: RotateCcw },
      { title: 'Purchase Return Report', description: 'Goods returned to suppliers and credit notes', to: '/reports/purchase-returns', icon: RotateCcw },
      { title: 'Day Book', description: 'Chronological daily log of cash & digital inflows/outflows', to: '/reports/day-book', icon: BookOpen },
      { title: 'All Transactions', description: 'Unified ledger of sales, purchases, expenses & income', to: '/reports/all-transactions', icon: List },
    ],
  },
  {
    category: 'Product Reports',
    subtitle: 'Margins, cost breakdowns, category returns & pricing history',
    items: [
      { title: 'Product Profitability', description: 'Real profit per product after allocated overhead', to: '/product-profitability', icon: TrendingUp },
      { title: 'Product Performance', description: 'Units sold, revenue rank & margin contribution', to: '/reports/product-performance', icon: LineChart },
      { title: 'Product Cost Breakdown', description: 'Purchase, transport, packaging & overhead per SKU', to: '/reports/product-cost-breakdown', icon: Layers },
      { title: 'Loss-Making Products', description: 'Items currently selling below actual cost', to: '/reports/loss-making-products', icon: AlertCircle },
      { title: 'Category Profitability', description: 'Revenue, profit & margin aggregated by category', to: '/reports/category-profitability', icon: FolderKanban },
      { title: 'Pricing History', description: 'Historical cost and selling price changes across SKUs', to: '/reports/pricing-history', icon: History },
    ],
  },
  {
    category: 'Inventory Reports',
    subtitle: 'Stock valuation, reorder alerts, movements & wastage',
    items: [
      { title: 'Inventory Stock Summary', description: 'Available units, cost value & potential profit', to: '/reports/inventory', icon: Boxes },
      { title: 'Stock Valuation Report', description: 'Weighted-average asset valuation by product', to: '/reports/stock-valuation', icon: DollarSign },
      { title: 'Low-Stock & Out-of-Stock', description: 'Products below minimum threshold needing reorder', to: '/reports/low-stock', icon: AlertTriangle },
      { title: 'Stock Movement Ledger', description: 'Every addition, sale, return & stock adjustment', to: '/reports/stock-movement', icon: History },
      { title: 'Damaged & Expired Stock', description: 'Write-offs from damaged or expired units', to: '/reports/damaged-expired', icon: Archive },
    ],
  },
  {
    category: 'Financial Reports',
    subtitle: 'Operating costs, receivables, payables, cash flow & break-even',
    items: [
      { title: 'Expense Report', description: 'Operating expenses by category, vendor & payment method', to: '/reports/expenses', icon: Wallet },
      { title: 'Other Income Report', description: 'Rebates, shelf commissions & non-sales income', to: '/reports/other-income', icon: Coins },
      { title: 'Receivables Aging', description: 'Unpaid customer invoices and outstanding credit', to: '/reports/receivables', icon: ArrowDownLeft },
      { title: 'Payables Report', description: 'Outstanding supplier bills and dues to settle', to: '/reports/payables', icon: ArrowUpRight },
      { title: 'Cash Flow Summary', description: 'Actual cash, eSewa, Khalti & bank inflows vs outflows', to: '/reports/cash-flow', icon: Activity },
      { title: 'Break-even Report', description: 'Interactive unit & store-level break-even model', to: '/break-even', icon: Scale },
    ],
  },
  {
    category: 'Party Reports',
    subtitle: 'Customer and supplier account summaries & balances',
    items: [
      { title: 'Customer Balances & Statements', description: 'All customers, sales volume & dues to collect', to: '/reports/customer-balances', icon: Users },
      { title: 'Supplier Balances & Statements', description: 'All suppliers, purchase volume & dues payable', to: '/reports/supplier-balances', icon: Truck },
      { title: 'All Party Balances', description: 'Consolidated receivables & payables across all parties', to: '/reports/all-party-balances', icon: List },
    ],
  },
];

export function ReportsCenterPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Reports Center"
        subtitle="Every report calculates directly from your stored transactions and supports filtering, sorting, Excel export, and PDF printing"
      />

      {REPORT_GROUPS.map((group) => (
        <div key={group.category}>
          <div className="mb-3">
            <h2 className="text-base font-bold text-[#182230] dark:text-white">{group.category}</h2>
            <p className="text-xs text-[#667085]">{group.subtitle}</p>
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.to} to={item.to} className="group">
                  <Card className="h-full transition-all hover:border-[#087F5B]/50 hover:shadow-card-hover">
                    <div className="flex items-start justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E7F5EF] dark:bg-emerald-950/60 text-[#087F5B] dark:text-emerald-400">
                        <Icon className="h-4 w-4" />
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#667085] transition-transform group-hover:translate-x-0.5 group-hover:text-[#087F5B]" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-[#182230] dark:text-white group-hover:text-[#087F5B]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#667085] dark:text-slate-400">
                      {item.description}
                    </p>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
