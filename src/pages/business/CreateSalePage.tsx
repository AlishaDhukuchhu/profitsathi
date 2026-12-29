import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { decAdd, decMul, decSub, roundCurrency } from '../../lib/calculations/engine';
import { formatNPR, safeNum } from '../../lib/format';
import type { PaymentMethod } from '../../types';
import { Button, Card, CardHeader, Input, PageHeader, Select } from '../../components/ui/Primitives';

interface DraftLine {
  productId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
}

export function CreateSalePage() {
  const { products, customers, settings, createSale } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const prodMap = useMemo(() => new Map(activeProducts.map((p) => [p.id, p])), [activeProducts]);

  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoiceNumber, setInvoiceNumber] = useState(
    `${settings.invoicePrefix}${settings.nextInvoiceNumber}`
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [extraDiscount, setExtraDiscount] = useState(0);
  const [notes, setNotes] = useState('');

  const defaultProd = activeProducts.find((p) => p.currentStock > 0) ?? activeProducts[0];
  const [lines, setLines] = useState<DraftLine[]>(
    defaultProd
      ? [
          {
            productId: defaultProd.id,
            quantity: 1,
            unitPrice: defaultProd.sellingPrice,
            discount: 0,
            taxRate: settings.taxEnabled ? settings.defaultTaxRate : 0,
          },
        ]
      : []
  );

  const summary = useMemo(() => {
    let subtotal = 0;
    let lineDisc = 0;
    let taxTotal = 0;
    let totalCogs = 0;
    for (const l of lines) {
      const p = prodMap.get(l.productId);
      const gross = decMul(l.quantity, l.unitPrice);
      const disc = Math.min(gross, Math.max(0, l.discount));
      const base = decSub(gross, disc);
      const tax = l.taxRate > 0 ? roundCurrency(base * (l.taxRate / 100)) : 0;
      subtotal = decAdd(subtotal, gross);
      lineDisc = decAdd(lineDisc, disc);
      taxTotal = decAdd(taxTotal, tax);
      totalCogs = decAdd(totalCogs, decMul(l.quantity, p?.averageCost ?? 0));
    }
    const totalDisc = roundCurrency(decAdd(lineDisc, extraDiscount));
    const netRevenue = roundCurrency(Math.max(0, decSub(subtotal, totalDisc)));
    const grandTotal = roundCurrency(decAdd(netRevenue, taxTotal));
    const grossProfit = roundCurrency(decSub(netRevenue, totalCogs));
    return {
      subtotal: roundCurrency(subtotal),
      totalDisc,
      taxTotal: roundCurrency(taxTotal),
      netRevenue,
      grandTotal,
      totalCogs: roundCurrency(totalCogs),
      grossProfit,
    };
  }, [lines, prodMap, extraDiscount]);

  const [amountPaid, setAmountPaid] = useState<string>('');
  const effectivePaid =
    paymentMethod === 'credit'
      ? safeNum(amountPaid, 0)
      : amountPaid === ''
        ? summary.grandTotal
        : safeNum(amountPaid, 0);

  const addLine = () => {
    const next = activeProducts.find((p) => p.currentStock > 0 && !lines.some((l) => l.productId === p.id)) ?? activeProducts[0];
    if (!next) return;
    setLines((prev) => [
      ...prev,
      {
        productId: next.id,
        quantity: 1,
        unitPrice: next.sellingPrice,
        discount: 0,
        taxRate: settings.taxEnabled ? settings.defaultTaxRate : 0,
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        if (patch.productId && patch.productId !== l.productId) {
          const p = prodMap.get(patch.productId);
          return {
            ...l,
            ...patch,
            unitPrice: p?.sellingPrice ?? l.unitPrice,
          };
        }
        return { ...l, ...patch };
      })
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const customer = customers.find((c) => c.id === customerId);
    const res = createSale({
      customerId: customer?.id,
      customerName: customer?.name ?? 'Walk-in Retail Customer',
      invoiceNumber,
      saleDate,
      items: lines,
      extraDiscount,
      paymentMethod,
      amountPaid: effectivePaid,
      notes: notes.trim() || undefined,
      idempotencyKey: `sale-${invoiceNumber}-${Date.now()}`,
    });
    if (!res.ok || !res.sale) {
      toast.error('Could not save sale', res.error);
      return;
    }
    toast.success(
      'Sale invoice recorded',
      `${res.sale.invoiceNumber} — Gross Profit: ${formatNPR(res.sale.grossProfit)}`
    );
    navigate(`/sales/${res.sale.id}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Sale / Invoice"
        subtitle="Inventory stock updates automatically and current landed product cost is locked as historical COGS"
        actions={
          <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/sales')}>
            Back to Sales
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          <Card>
            <CardHeader title="Invoice Details" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Select label="Customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Input label="Invoice Number" required value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
              <Input label="Sale Date" type="date" required value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Line Items"
              subtitle="Add multiple products to this invoice"
              action={
                <Button size="xs" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={addLine}>
                  Add Product
                </Button>
              }
            />
            <div className="mt-4 space-y-3">
              {lines.map((line, idx) => {
                const prod = prodMap.get(line.productId);
                const lineTotal = roundCurrency(
                  Math.max(0, decSub(decMul(line.quantity, line.unitPrice), line.discount))
                );
                const overStock = prod && !settings.allowBackorder && line.quantity > prod.currentStock;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3 ${
                      overStock
                        ? 'border-red-300 bg-red-50/40 dark:border-red-900'
                        : 'border-[#E4E7EC] dark:border-slate-800'
                    }`}
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
                      <div className="sm:col-span-5">
                        <Select
                          label="Product"
                          value={line.productId}
                          onChange={(e) => updateLine(idx, { productId: e.target.value })}
                        >
                          {activeProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (Stock: {p.currentStock})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          label="Qty"
                          type="number"
                          min="1"
                          value={line.quantity}
                          onChange={(e) =>
                            updateLine(idx, { quantity: Math.max(1, safeNum(e.target.value, 1)) })
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          label="Price (Rs.)"
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitPrice}
                          onChange={(e) =>
                            updateLine(idx, { unitPrice: Math.max(0, safeNum(e.target.value, 0)) })
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          label="Discount"
                          type="number"
                          min="0"
                          value={line.discount}
                          onChange={(e) =>
                            updateLine(idx, { discount: Math.max(0, safeNum(e.target.value, 0)) })
                          }
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          disabled={lines.length <= 1}
                          className="rounded-lg p-2 text-[#667085] hover:bg-red-50 hover:text-[#DC2626] disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between text-[11px] text-[#667085]">
                      <span>
                        Available: <strong>{prod?.currentStock ?? 0} {prod?.unit}</strong> • Locked COGS:{' '}
                        {formatNPR(prod?.averageCost ?? 0)}/u
                        {overStock ? (
                          <span className="ml-2 font-semibold text-[#DC2626]">
                            Exceeds available stock!
                          </span>
                        ) : null}
                      </span>
                      <span className="font-bold text-[#182230] dark:text-white tabular-nums">
                        Line Total: {formatNPR(lineTotal)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <Input
              label="Notes (Optional)"
              placeholder="Delivery note, payment terms, or reference number"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Card>
        </div>

        {/* Summary & Payment Sidebar */}
        <div className="xl:col-span-4">
          <div className="xl:sticky xl:top-20 space-y-4">
            <Card>
              <CardHeader title="Payment & Profit Summary" />
              <div className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#667085]">Subtotal</span>
                  <span className="font-medium tabular-nums">{formatNPR(summary.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#667085]">Extra Bill Discount</span>
                  <input
                    type="number"
                    min="0"
                    value={extraDiscount}
                    onChange={(e) => setExtraDiscount(Math.max(0, safeNum(e.target.value, 0)))}
                    className="w-24 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1 text-right text-xs font-semibold tabular-nums"
                  />
                </div>
                {summary.taxTotal > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-[#667085]">Tax (VAT)</span>
                    <span className="tabular-nums">{formatNPR(summary.taxTotal)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-[#E4E7EC] dark:border-slate-800 pt-2.5 text-base font-bold">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatNPR(summary.grandTotal)}</span>
                </div>

                {/* Live Profitability Preview for this Invoice */}
                <div className="rounded-xl bg-[#E7F5EF]/60 dark:bg-emerald-950/30 p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#065F46] dark:text-emerald-300">Historical COGS (Locked)</span>
                    <span className="font-semibold tabular-nums">{formatNPR(summary.totalCogs)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#065F46] dark:text-emerald-300">Invoice Gross Profit</span>
                    <span className={`font-bold tabular-nums ${summary.grossProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {formatNPR(summary.grossProfit, { showSign: true })}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <Select
                    label="Payment Method"
                    value={paymentMethod}
                    onChange={(e) => {
                      const m = e.target.value as PaymentMethod;
                      setPaymentMethod(m);
                      if (m === 'credit') setAmountPaid('0');
                      else setAmountPaid('');
                    }}
                  >
                    <option value="cash">Cash</option>
                    <option value="esewa">eSewa</option>
                    <option value="khalti">Khalti</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="credit">Credit (Pay Later)</option>
                    <option value="other">Other</option>
                  </Select>

                  <Input
                    label="Amount Paid Now"
                    type="number"
                    min="0"
                    max={summary.grandTotal}
                    prefixText="Rs."
                    placeholder={String(summary.grandTotal)}
                    hint={`Outstanding balance: ${formatNPR(Math.max(0, summary.grandTotal - effectivePaid))}`}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                  />
                </div>

                <Button type="submit" className="mt-4 w-full" leftIcon={<CheckCircle2 className="h-4 w-4" />}>
                  Save Sale Invoice
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </form>
    </div>
  );
}
