import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  calculateProductProfitabilityList,
  calculateProfitAndLoss,
} from '../../lib/calculations/engine';
import { generateSmartInsights, type InsightCategory } from '../../lib/calculations/insights';
import { getPreviousDateRange } from '../../lib/format';
import { Badge, Button, Card, EmptyState, PageHeader } from '../../components/ui/Primitives';

const CATEGORY_TABS: { value: 'all' | InsightCategory; label: string }[] = [
  { value: 'all', label: 'All Insights' },
  { value: 'loss_warning', label: 'Loss Warnings' },
  { value: 'pricing_suggestion', label: 'Pricing Suggestions' },
  { value: 'profit_opportunity', label: 'Profit Opportunities' },
  { value: 'expense_warning', label: 'Expense Warnings' },
  { value: 'inventory_warning', label: 'Inventory Warnings' },
  { value: 'business_performance', label: 'Performance' },
];

export function SmartInsightsPage() {
  const { products, sales, salesReturns, expenses, otherIncomes, settings, dateRange } = useApp();
  const [filter, setFilter] = useState<'all' | InsightCategory>('all');

  const prevRange = useMemo(() => getPreviousDateRange(dateRange), [dateRange]);

  const currentPnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, dateRange),
    [sales, salesReturns, expenses, otherIncomes, dateRange]
  );

  const previousPnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, prevRange),
    [sales, salesReturns, expenses, otherIncomes, prevRange]
  );

  const productRows = useMemo(
    () => calculateProductProfitabilityList(products, sales, salesReturns, settings, dateRange),
    [products, sales, salesReturns, settings, dateRange]
  );

  const insights = useMemo(
    () => generateSmartInsights(currentPnl, previousPnl, productRows, products, settings),
    [currentPnl, previousPnl, productRows, products, settings]
  );

  const filtered = useMemo(
    () => (filter === 'all' ? insights : insights.filter((i) => i.category === filter)),
    [insights, filter]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Business Insights"
        subtitle="Actionable, transparent recommendations calculated directly from your real sales, costs, and inventory — never guessed"
        badge={<Badge variant="primary">{insights.length} live insights</Badge>}
      />

      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_TABS.map((tab) => {
          const count =
            tab.value === 'all'
              ? insights.length
              : insights.filter((i) => i.category === tab.value).length;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === tab.value
                  ? 'bg-[#087F5B] text-white'
                  : 'bg-white dark:bg-[#111922] border border-[#E4E7EC] dark:border-slate-800 text-[#475467] dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No insights for this filter right now"
          description="ProfitSathi only generates insights when your stored business transactions support them."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((ins) => {
            const Icon =
              ins.severity === 'danger'
                ? AlertCircle
                : ins.severity === 'warning'
                  ? AlertTriangle
                  : ins.severity === 'success'
                    ? CheckCircle2
                    : Info;
            const iconBg =
              ins.severity === 'danger'
                ? 'bg-red-50 text-[#DC2626] dark:bg-red-950/60'
                : ins.severity === 'warning'
                  ? 'bg-amber-50 text-[#F59E0B] dark:bg-amber-950/60'
                  : ins.severity === 'success'
                    ? 'bg-[#E7F5EF] text-[#16A34A] dark:bg-emerald-950/60'
                    : 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60';

            return (
              <Card key={ins.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <Badge
                          variant={
                            ins.severity === 'danger'
                              ? 'danger'
                              : ins.severity === 'warning'
                                ? 'warning'
                                : ins.severity === 'success'
                                  ? 'success'
                                  : 'info'
                          }
                        >
                          {ins.category.replace('_', ' ')}
                        </Badge>
                        <h3 className="mt-1.5 text-sm font-bold text-[#182230] dark:text-white">
                          {ins.title}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#475467] dark:text-slate-300">
                    {ins.explanation}
                  </p>

                  {/* Supporting Numbers */}
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ins.supportingNumbers.map((sn) => (
                      <div
                        key={sn.label}
                        className="rounded-xl bg-[#F6F8FA] dark:bg-slate-900/70 px-2.5 py-2"
                      >
                        <p className="text-[10px] text-[#667085]">{sn.label}</p>
                        <p className="mt-0.5 text-xs font-bold tabular-nums">{sn.value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Suggested Action */}
                  <div className="mt-3 rounded-xl border border-[#E4E7EC] dark:border-slate-800 px-3 py-2 text-xs">
                    <span className="font-semibold text-[#087F5B]">Suggested Action: </span>
                    <span className="text-[#475467] dark:text-slate-300">{ins.suggestedAction}</span>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <Link to={ins.actionLink}>
                    <Button size="xs" variant="secondary" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                      {ins.actionLabel}
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
