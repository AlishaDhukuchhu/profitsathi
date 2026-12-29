import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';
import { Sliders, RotateCcw, Save, Trash2, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateProfitAndLoss,
  simulateWhatIf,
  type WhatIfInputs,
} from '../../lib/calculations/engine';
import { formatNPR, formatPercent, safeNum } from '../../lib/format';
import { Badge, Button, Card, CardHeader, Input, PageHeader } from '../../components/ui/Primitives';

const DEFAULT_SIM: WhatIfInputs = {
  sellingPriceChangePct: 0,
  purchaseCostChangePct: 0,
  transportChangePct: 0,
  packagingChangePct: 0,
  salesQtyChangePct: 0,
  extraDiscountPct: 0,
  monthlyExpenseChangePct: -10,
};

export function WhatIfSimulatorPage() {
  const {
    sales,
    salesReturns,
    expenses,
    otherIncomes,
    dateRange,
    whatIfScenarios,
    saveWhatIfScenario,
    deleteWhatIfScenario,
  } = useApp();
  const toast = useToast();

  const [inputs, setInputs] = useState<WhatIfInputs>(DEFAULT_SIM);
  const [scenarioName, setScenarioName] = useState('');

  const baselinePnl = useMemo(
    () => calculateProfitAndLoss(sales, salesReturns, expenses, otherIncomes, dateRange),
    [sales, salesReturns, expenses, otherIncomes, dateRange]
  );

  const sim = useMemo(() => simulateWhatIf(baselinePnl, inputs), [baselinePnl, inputs]);

  const setField = (key: keyof WhatIfInputs, val: number) => {
    setInputs((prev) => ({ ...prev, [key]: val }));
  };

  const chartData = [
    { metric: 'Net Revenue', Current: sim.baseline.revenue, Simulated: sim.simulated.revenue },
    { metric: 'Gross Profit', Current: sim.baseline.grossProfit, Simulated: sim.simulated.grossProfit },
    { metric: 'Operating Exp.', Current: sim.baseline.operatingExpenses, Simulated: sim.simulated.operatingExpenses },
    { metric: 'Net Profit', Current: sim.baseline.netProfit, Simulated: sim.simulated.netProfit },
  ];

  const handleSave = () => {
    const label =
      scenarioName.trim() ||
      `Sim: Price ${inputs.sellingPriceChangePct >= 0 ? '+' : ''}${inputs.sellingPriceChangePct}%, OpEx ${inputs.monthlyExpenseChangePct}%`;
    saveWhatIfScenario({
      name: label,
      sellingPriceChangePct: inputs.sellingPriceChangePct,
      purchaseCostChangePct: inputs.purchaseCostChangePct,
      transportChangePct: inputs.transportChangePct,
      packagingChangePct: inputs.packagingChangePct,
      salesQtyChangePct: inputs.salesQtyChangePct,
      discountPct: inputs.extraDiscountPct,
      monthlyExpenseChangePct: inputs.monthlyExpenseChangePct,
      baselineNetProfit: sim.baseline.netProfit,
      simulatedNetProfit: sim.simulated.netProfit,
    });
    setScenarioName('');
    toast.success('Simulation scenario saved', label);
  };

  const sliderConfigs: {
    key: keyof WhatIfInputs;
    label: string;
    min: number;
    max: number;
    helper: string;
  }[] = [
    { key: 'sellingPriceChangePct', label: 'Selling Price Adjustment', min: -25, max: 35, helper: 'Test lifting or lowering retail prices across your store' },
    { key: 'purchaseCostChangePct', label: 'Supplier Purchase Cost Change', min: -25, max: 25, helper: 'What if you negotiate lower wholesale purchase rates?' },
    { key: 'salesQtyChangePct', label: 'Sales Quantity Volume Change', min: -40, max: 60, helper: 'Simulate higher footfall or seasonal slowdown' },
    { key: 'extraDiscountPct', label: 'Additional Promotional Discount', min: 0, max: 25, helper: 'See how festive discounts impact bottom-line net profit' },
    { key: 'transportChangePct', label: 'Transportation Expense Change', min: -50, max: 50, helper: 'Consolidating trips reduces delivery & transport spend' },
    { key: 'packagingChangePct', label: 'Packaging Expense Change', min: -50, max: 50, helper: 'Bulk bag & box purchases cut packaging expenses' },
    { key: 'monthlyExpenseChangePct', label: 'Monthly Overhead Expenses Change', min: -40, max: 40, helper: 'Rent, electricity, internet, staff & other operating costs' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="What-If Business Simulator"
        subtitle="Safely test pricing, cost-cutting, and sales growth scenarios using your real store baseline"
        badge={
          <Badge variant="info">
            <ShieldCheck className="h-3 w-3" /> Read-only Sandbox
          </Badge>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() =>
              setInputs({
                sellingPriceChangePct: 0,
                purchaseCostChangePct: 0,
                transportChangePct: 0,
                packagingChangePct: 0,
                salesQtyChangePct: 0,
                extraDiscountPct: 0,
                monthlyExpenseChangePct: 0,
              })
            }
          >
            Reset Sliders
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Sliders Panel */}
        <Card className="xl:col-span-5 space-y-4">
          <CardHeader
            title="Simulation Controls"
            subtitle="Adjust sliders or type exact percentages — your real business records are never modified"
          />
          <div className="space-y-4">
            {sliderConfigs.map((cfg) => {
              const val = inputs[cfg.key];
              return (
                <div key={cfg.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#182230] dark:text-slate-200">{cfg.label}</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={cfg.min}
                        max={cfg.max}
                        value={val}
                        onChange={(e) => setField(cfg.key, safeNum(e.target.value, 0))}
                        className="w-16 rounded-md border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-1.5 py-0.5 text-right font-bold tabular-nums"
                      />
                      <span className="text-[#667085]">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={cfg.min}
                    max={cfg.max}
                    step={1}
                    value={val}
                    onChange={(e) => setField(cfg.key, Number(e.target.value))}
                    className="ps-slider mt-1.5 w-full"
                  />
                  <p className="mt-0.5 text-[11px] text-[#667085]">{cfg.helper}</p>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#E4E7EC] dark:border-slate-800 pt-4 space-y-2.5">
            <Input
              label="Save Scenario As"
              placeholder="e.g., Dashain 5% discount + 20% volume boost"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
            />
            <Button className="w-full" size="sm" leftIcon={<Save className="h-4 w-4" />} onClick={handleSave}>
              Save Scenario for Comparison
            </Button>
          </div>
        </Card>

        {/* Live Before vs After Impact */}
        <div className="space-y-5 xl:col-span-7">
          {/* Headline Delta Card */}
          <Card
            className={
              sim.delta.netProfit >= 0
                ? 'border-emerald-200 dark:border-emerald-900/70'
                : 'border-red-200 dark:border-red-900/70'
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-center">
              <div>
                <p className="text-xs font-medium text-[#667085]">Current Period Net Profit</p>
                <p className="mt-0.5 text-xl sm:text-2xl font-bold tabular-nums">
                  {formatNPR(sim.baseline.netProfit)}
                </p>
              </div>
              <div className="sm:text-center border-y sm:border-y-0 border-[#E4E7EC] dark:border-slate-800 py-2 sm:py-0">
                <span className="text-xs text-[#667085]">Net Impact</span>
                <p
                  className={`mt-0.5 text-lg sm:text-xl font-bold tabular-nums ${
                    sim.delta.netProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {formatNPR(sim.delta.netProfit, { showSign: true })}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-medium text-[#667085]">Simulated Net Profit</p>
                <p
                  className={`mt-0.5 text-xl sm:text-2xl font-bold tabular-nums ${
                    sim.simulated.netProfit >= 0 ? 'text-[#087F5B]' : 'text-[#DC2626]'
                  }`}
                >
                  {formatNPR(sim.simulated.netProfit)}
                </p>
              </div>
            </div>
          </Card>

          {/* Before vs After Table */}
          <Card padding="none" className="overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-3">Financial Metric</th>
                  <th className="px-3 py-3 text-right">Current Baseline</th>
                  <th className="px-3 py-3 text-right">Simulated Result</th>
                  <th className="px-4 py-3 text-right">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {[
                  {
                    label: 'Net Sales Revenue',
                    cur: formatNPR(sim.baseline.revenue),
                    aft: formatNPR(sim.simulated.revenue),
                    diff: formatNPR(sim.delta.revenue, { showSign: true }),
                    good: sim.delta.revenue >= 0,
                  },
                  {
                    label: 'Gross Profit',
                    cur: formatNPR(sim.baseline.grossProfit),
                    aft: formatNPR(sim.simulated.grossProfit),
                    diff: formatNPR(sim.delta.grossProfit, { showSign: true }),
                    good: sim.delta.grossProfit >= 0,
                  },
                  {
                    label: 'Operating Expenses',
                    cur: formatNPR(sim.baseline.operatingExpenses),
                    aft: formatNPR(sim.simulated.operatingExpenses),
                    diff: formatNPR(sim.simulated.operatingExpenses - sim.baseline.operatingExpenses, { showSign: true }),
                    good: sim.simulated.operatingExpenses <= sim.baseline.operatingExpenses,
                  },
                  {
                    label: 'Net Profit',
                    cur: formatNPR(sim.baseline.netProfit),
                    aft: formatNPR(sim.simulated.netProfit),
                    diff: formatNPR(sim.delta.netProfit, { showSign: true }),
                    good: sim.delta.netProfit >= 0,
                  },
                  {
                    label: 'Net Profit Margin',
                    cur: formatPercent(sim.baseline.profitMargin),
                    aft: formatPercent(sim.simulated.profitMargin),
                    diff: `${sim.delta.marginPoints >= 0 ? '+' : ''}${sim.delta.marginPoints.toFixed(1)} pts`,
                    good: sim.delta.marginPoints >= 0,
                  },
                  {
                    label: 'Break-even Sales Revenue',
                    cur: sim.baseline.breakEvenRevenue ? formatNPR(sim.baseline.breakEvenRevenue) : '—',
                    aft: sim.simulated.breakEvenRevenue ? formatNPR(sim.simulated.breakEvenRevenue) : '—',
                    diff:
                      sim.baseline.breakEvenRevenue && sim.simulated.breakEvenRevenue
                        ? formatNPR(sim.simulated.breakEvenRevenue - sim.baseline.breakEvenRevenue, { showSign: true })
                        : '—',
                    good:
                      (sim.simulated.breakEvenRevenue ?? 0) <= (sim.baseline.breakEvenRevenue ?? 0),
                  },
                ].map((r) => (
                  <tr key={r.label}>
                    <td className="px-4 py-3 font-semibold">{r.label}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-[#667085]">{r.cur}</td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums">{r.aft}</td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums ${
                        r.good ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {r.diff}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </Card>

          {/* Bar Chart */}
          <Card>
            <CardHeader title="Current vs Simulated Financial Comparison" />
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#667085' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#667085' }} tickFormatter={(v) => formatNPR(v, { compact: true })} />
                  <RechartsTooltip formatter={(v: number) => formatNPR(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Current" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Simulated" fill="#087F5B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Saved Scenarios */}
          {whatIfScenarios.length > 0 ? (
            <Card>
              <CardHeader title="Saved What-If Scenarios" subtitle="Click any scenario to load its slider positions" />
              <div className="mt-3 divide-y divide-[#E4E7EC] dark:divide-slate-800 text-xs">
                {whatIfScenarios.map((sc) => (
                  <div key={sc.id} className="flex items-center justify-between gap-3 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setInputs({
                          sellingPriceChangePct: sc.sellingPriceChangePct,
                          purchaseCostChangePct: sc.purchaseCostChangePct,
                          transportChangePct: sc.transportChangePct,
                          packagingChangePct: sc.packagingChangePct,
                          salesQtyChangePct: sc.salesQtyChangePct,
                          extraDiscountPct: sc.discountPct,
                          monthlyExpenseChangePct: sc.monthlyExpenseChangePct,
                        })
                      }
                      className="text-left hover:text-[#087F5B]"
                    >
                      <p className="font-semibold flex items-center gap-1.5">
                        <Sliders className="h-3.5 w-3.5 text-[#087F5B]" />
                        {sc.name}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        Baseline {formatNPR(sc.baselineNetProfit)} → Simulated{' '}
                        <strong className="text-[#16A34A]">{formatNPR(sc.simulatedNetProfit)}</strong>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteWhatIfScenario(sc.id)}
                      className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
