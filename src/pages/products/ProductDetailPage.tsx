import React, { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import {
  ArrowLeft,
  Pencil,
  Tag,
  Scale,
  Calculator,
  Barcode,
  Info,
  Package,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  calculateProductProfitabilityList,
  decAdd,
  roundCurrency,
} from '../../lib/calculations/engine';
import { formatDateStr, formatNPR, formatPercent } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  ProfitabilityBadge,
} from '../../components/ui/Primitives';

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    products,
    categories,
    suppliers,
    sales,
    salesReturns,
    purchases,
    settings,
    dateRange,
  } = useApp();

  const product = useMemo(() => products.find((p) => p.id === id), [products, id]);

  const profRow = useMemo(() => {
    if (!product) return null;
    const rows = calculateProductProfitabilityList(
      [product],
      sales,
      salesReturns,
      settings,
      dateRange
    );
    return rows[0] ?? null;
  }, [product, sales, salesReturns, settings, dateRange]);

  const allTimeProfRow = useMemo(() => {
    if (!product) return null;
    const rows = calculateProductProfitabilityList([product], sales, salesReturns, settings);
    return rows[0] ?? null;
  }, [product, sales, salesReturns, settings]);

  const productSalesHistory = useMemo(() => {
    if (!product) return [];
    const list: {
      saleId: string;
      invoiceNumber: string;
      date: string;
      customerName: string;
      qty: number;
      unitPrice: number;
      historicalUnitCost: number;
      revenue: number;
      grossProfit: number;
    }[] = [];
    for (const s of sales) {
      for (const it of s.items) {
        if (it.productId === product.id) {
          list.push({
            saleId: s.id,
            invoiceNumber: s.invoiceNumber,
            date: s.saleDate,
            customerName: s.customerName,
            qty: it.quantity,
            unitPrice: it.unitPrice,
            historicalUnitCost: it.historicalUnitCost,
            revenue: it.lineNetRevenue,
            grossProfit: it.lineGrossProfit,
          });
        }
      }
    }
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [product, sales]);

  const productPurchaseHistory = useMemo(() => {
    if (!product) return [];
    const list: {
      purchaseId: string;
      invoiceNumber: string;
      date: string;
      supplierName: string;
      qty: number;
      unitCost: number;
      landedUnitCost: number;
      lineTotal: number;
    }[] = [];
    for (const p of purchases) {
      for (const it of p.items) {
        if (it.productId === product.id) {
          list.push({
            purchaseId: p.id,
            invoiceNumber: p.invoiceNumber,
            date: p.purchaseDate,
            supplierName: p.supplierName,
            qty: it.quantity,
            unitCost: it.unitCost,
            landedUnitCost: it.landedUnitCost,
            lineTotal: it.lineTotal,
          });
        }
      }
    }
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [product, purchases]);

  if (!product || !profRow || !allTimeProfRow) {
    return (
      <EmptyState
        icon={<Package className="h-6 w-6" />}
        title="Product not found"
        description="This product may have been removed or belongs to another business."
        action={<Button onClick={() => navigate('/products')}>Back to Products</Button>}
      />
    );
  }

  const category = categories.find((c) => c.id === product.categoryId);
  const supplier = suppliers.find((s) => s.id === product.supplierId);

  // Visual Waterfall-style per-unit cost breakdown (Section 11)
  const otherDirect = roundCurrency(
    decAdd(
      product.loadingCostPerUnit,
      product.otherDirectCostPerUnit,
      product.nonRecoverableTaxPerUnit
    )
  );
  const waterfallSteps = [
    { label: 'Selling Price', value: profRow.netSellingPricePerUnit, type: 'revenue' as const },
    { label: '- Purchase Cost', value: -product.purchasePrice, type: 'cost' as const },
    { label: '- Transport', value: -product.transportCostPerUnit, type: 'cost' as const },
    { label: '- Packaging', value: -product.packagingCostPerUnit, type: 'cost' as const },
    ...(otherDirect > 0
      ? [{ label: '- Other Direct', value: -otherDirect, type: 'cost' as const }]
      : []),
    {
      label: '- Allocated Overhead',
      value: -profRow.allocatedOverheadPerUnit,
      type: 'overhead' as const,
    },
    {
      label: '= Actual Profit',
      value: profRow.unitActualProfit,
      type: profRow.unitActualProfit >= 0 ? ('profit' as const) : ('loss' as const),
    },
  ];

  const priceHistoryData = product.priceHistory.map((h) => ({
    date: formatDateStr(h.date, 'MMM DD, YYYY'),
    sellingPrice: h.sellingPrice,
    averageCost: h.averageCost,
    margin:
      h.sellingPrice > 0
        ? Number((((h.sellingPrice - h.averageCost) / h.sellingPrice) * 100).toFixed(1))
        : 0,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        subtitle={`SKU: ${product.sku} • ${category?.name ?? 'General'} • Unit: ${product.unit}${supplier ? ` • Supplier: ${supplier.name}` : ''}`}
        badge={<ProfitabilityBadge status={profRow.status} />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => navigate('/products')}
            >
              Products
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Tag className="h-4 w-4" />}
              onClick={() => navigate(`/smart-pricing?productId=${product.id}`)}
            >
              Smart Pricing
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Scale className="h-4 w-4" />}
              onClick={() => navigate(`/break-even?productId=${product.id}`)}
            >
              Break-even
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Barcode className="h-4 w-4" />}
              onClick={() => navigate(`/tools/barcode-generator?productId=${product.id}`)}
            >
              Barcode
            </Button>
            <Button
              size="sm"
              leftIcon={<Pencil className="h-4 w-4" />}
              onClick={() => navigate(`/products/${product.id}/edit`)}
            >
              Edit
            </Button>
          </>
        }
      />

      {/* Transparency Banner distinguishing Product-level estimate vs Business P&L */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
        <p>
          <strong>Estimated Product-Level Profit vs Reconciled Business P&amp;L:</strong> Gross profit
          uses exact historical landed cost locked on each sales invoice. Allocated overhead (
          {formatNPR(profRow.allocatedOverheadPerUnit)}/unit) is a managerial estimate to guide your
          pricing and is <strong>never</strong> deducted a second time in your official Profit &amp; Loss
          statement.
        </p>
      </div>

      {/* Top Unit & Period Metric Strip */}
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-6">
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[#667085]">Selling Price</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{formatNPR(profRow.netSellingPricePerUnit, { showDecimals: true })}</p>
          <p className="text-[11px] text-[#667085]">
            Rec ({product.targetMargin}%): {profRow.recommendedSellingPrice ? formatNPR(profRow.recommendedSellingPrice) : '—'}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[#667085]">Actual Cost / Unit</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{formatNPR(profRow.actualCostPerUnit, { showDecimals: true })}</p>
          <p className="text-[11px] text-[#667085]">
            Break-even: {formatNPR(profRow.breakEvenSellingPrice)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[#667085]">Actual Profit / Unit</p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums ${
              profRow.unitActualProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {formatNPR(profRow.unitActualProfit, { showDecimals: true, showSign: true })}
          </p>
          <p className="text-[11px] text-[#667085]">
            Margin {formatPercent(profRow.unitProfitMargin)} • Markup {formatPercent(profRow.unitMarkup)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[#667085]">Current Stock</p>
          <p className="mt-1 text-lg font-bold tabular-nums">
            {product.currentStock} <span className="text-xs font-normal text-[#667085]">{product.unit}</span>
          </p>
          <p className="text-[11px] text-[#667085]">
            Value: {formatNPR(product.currentStock * product.averageCost)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[#667085]">Realized Revenue (6M)</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{formatNPR(allTimeProfRow.revenue)}</p>
          <p className="text-[11px] text-[#667085]">{allTimeProfRow.unitsSold} units sold</p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-[#667085]">Est. Actual Profit (6M)</p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums ${
              allTimeProfRow.actualProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {formatNPR(allTimeProfRow.actualProfit, { showSign: true })}
          </p>
          <p className="text-[11px] text-[#667085]">
            Gross: {formatNPR(allTimeProfRow.grossProfit)}
          </p>
        </Card>
      </div>

      {/* Waterfall Cost Breakdown + Price & Margin History */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Per-Unit Cost Waterfall Breakdown"
            subtitle="How every rupee of your selling price is consumed before becoming actual profit"
            action={
              <Link
                to={`/profit-calculator?productId=${product.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:underline"
              >
                <Calculator className="h-3.5 w-3.5" />
                Open in Profit Calculator
              </Link>
            }
          />
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallSteps} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#475467' }} />
                <YAxis tick={{ fontSize: 11, fill: '#667085' }} tickFormatter={(v) => `Rs.${v}`} />
                <RechartsTooltip
                  formatter={(v: number) => [formatNPR(v, { showDecimals: true, showSign: true }), 'Per Unit']}
                  contentStyle={{ borderRadius: 12, border: '1px solid #E4E7EC', fontSize: 12 }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {waterfallSteps.map((step, i) => (
                    <Cell
                      key={i}
                      fill={
                        step.type === 'revenue'
                          ? '#2563EB'
                          : step.type === 'cost'
                            ? '#64748B'
                            : step.type === 'overhead'
                              ? '#F59E0B'
                              : step.type === 'profit'
                                ? '#16A34A'
                                : '#DC2626'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 border-t border-[#E4E7EC] dark:border-slate-800 pt-3 text-xs">
            <div>
              <p className="text-[#667085]">Base Purchase</p>
              <p className="font-semibold tabular-nums">{formatNPR(product.purchasePrice, { showDecimals: true })}</p>
            </div>
            <div>
              <p className="text-[#667085]">Direct Costs</p>
              <p className="font-semibold tabular-nums">
                {formatNPR(profRow.landedCostPerUnit - product.purchasePrice, { showDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Allocated Overhead</p>
              <p className="font-semibold tabular-nums">
                {formatNPR(profRow.allocatedOverheadPerUnit, { showDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Actual Net Profit</p>
              <p className={`font-bold tabular-nums ${profRow.unitActualProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                {formatNPR(profRow.unitActualProfit, { showDecimals: true, showSign: true })}
              </p>
            </div>
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader
            title="Selling Price & Landed Cost History"
            subtitle="Tracks how supplier cost changes affect your margin over time"
          />
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={priceHistoryData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#667085' }} />
                <YAxis tick={{ fontSize: 11, fill: '#667085' }} />
                <RechartsTooltip formatter={(v: number) => formatNPR(v, { showDecimals: true })} />
                <Line type="monotone" dataKey="sellingPrice" name="Selling Price" stroke="#087F5B" strokeWidth={2.5} />
                <Line type="monotone" dataKey="averageCost" name="Landed Cost" stroke="#F59E0B" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#667085] border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
            {product.batchNumber ? <Badge>Batch: {product.batchNumber}</Badge> : null}
            {product.expiryDate ? <Badge variant="warning">Expires: {product.expiryDate}</Badge> : null}
            {product.barcode ? <Badge variant="info">Barcode: {product.barcode}</Badge> : null}
          </div>
        </Card>
      </div>

      {/* Purchase History & Sales History */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card padding="none" className="overflow-hidden">
          <div className="p-5 pb-3">
            <CardHeader title="Sales History" subtitle={`${productSalesHistory.length} recorded invoice lines (using locked historical COGS)`} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-y border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-2.5">Date / Invoice</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Hist. Cost</th>
                  <th className="px-4 py-2.5 text-right">Gross Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {productSalesHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#667085]">
                      No sales recorded for this product yet.
                    </td>
                  </tr>
                ) : (
                  productSalesHistory.slice(0, 8).map((s, idx) => (
                    <tr key={`${s.saleId}-${idx}`}>
                      <td className="px-4 py-2.5">
                        <Link to={`/sales/${s.saleId}`} className="font-semibold text-[#087F5B] hover:underline">
                          {s.invoiceNumber}
                        </Link>
                        <p className="text-[11px] text-[#667085]">{formatDateStr(s.date, settings.dateFormat)}</p>
                      </td>
                      <td className="px-3 py-2.5">{s.customerName}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{s.qty}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatNPR(s.historicalUnitCost)}</td>
                      <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${s.grossProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                        {formatNPR(s.grossProfit, { showSign: true })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card padding="none" className="overflow-hidden">
          <div className="p-5 pb-3">
            <CardHeader title="Purchase History" subtitle={`${productPurchaseHistory.length} supplier replenishment records`} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-y border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-2.5">Date / Bill</th>
                  <th className="px-3 py-2.5">Supplier</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Landed / u</th>
                  <th className="px-4 py-2.5 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {productPurchaseHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#667085]">
                      No purchases recorded for this product yet.
                    </td>
                  </tr>
                ) : (
                  productPurchaseHistory.slice(0, 8).map((p, idx) => (
                    <tr key={`${p.purchaseId}-${idx}`}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold">{p.invoiceNumber}</p>
                        <p className="text-[11px] text-[#667085]">{formatDateStr(p.date, settings.dateFormat)}</p>
                      </td>
                      <td className="px-3 py-2.5">{p.supplierName}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{p.qty}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatNPR(p.landedUnitCost)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatNPR(p.lineTotal)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
