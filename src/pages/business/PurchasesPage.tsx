import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Download, Banknote, RotateCcw, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { decAdd, decMul, decSub, roundCurrency } from '../../lib/calculations/engine';
import { formatDateStr, formatNPR, safeNum } from '../../lib/format';
import { exportToExcel } from '../../lib/export';
import type { PaymentMethod, Purchase } from '../../types';
import { Badge, Button, Card, Input, PageHeader, Select } from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';

interface DraftPurchaseLine {
  productId: string;
  quantity: number;
  unitCost: number;
  supplierDiscount: number;
  nonRecoverableTax: number;
  recoverableTax: number;
}

export function PurchasesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    purchases,
    purchaseReturns,
    suppliers,
    products,
    settings,
    createPurchase,
    recordPurchasePayment,
    createPurchaseReturn,
  } = useApp();
  const toast = useToast();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const [tab, setTab] = useState<'purchases' | 'returns'>('purchases');
  const [createOpen, setCreateOpen] = useState(false);

  // Create purchase form state
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoiceNumber, setInvoiceNumber] = useState(`${settings.purchasePrefix}${settings.nextPurchaseNumber}`);
  const [transportCost, setTransportCost] = useState(0);
  const [packagingCost, setPackagingCost] = useState(0);
  const [loadingCost, setLoadingCost] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer');
  const [amountPaidStr, setAmountPaidStr] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftPurchaseLine[]>(
    activeProducts[0]
      ? [
          {
            productId: activeProducts[0].id,
            quantity: 20,
            unitCost: activeProducts[0].purchasePrice,
            supplierDiscount: 0,
            nonRecoverableTax: 0,
            recoverableTax: 0,
          },
        ]
      : []
  );

  // Payment & Return modals
  const [payPurchase, setPayPurchase] = useState<Purchase | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');

  const [retPurchase, setRetPurchase] = useState<Purchase | null>(null);
  const [retQtys, setRetQtys] = useState<Record<string, number>>({});
  const [retReason, setRetReason] = useState('');

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const draftTotals = useMemo(() => {
    let sub = 0;
    let disc = 0;
    let nonRec = 0;
    let rec = 0;
    let qty = 0;
    for (const l of lines) {
      sub = decAdd(sub, decMul(l.quantity, l.unitCost));
      disc = decAdd(disc, l.supplierDiscount);
      nonRec = decAdd(nonRec, l.nonRecoverableTax);
      rec = decAdd(rec, l.recoverableTax);
      qty += l.quantity;
    }
    const direct = decAdd(transportCost, packagingCost, loadingCost, additionalCharges);
    const total = roundCurrency(decAdd(decSub(sub, disc), direct, nonRec, rec));
    return { sub: roundCurrency(sub), direct: roundCurrency(direct), total, qty };
  }, [lines, transportCost, packagingCost, loadingCost, additionalCharges]);

  const totals = useMemo(() => {
    return purchases.reduce(
      (acc, p) => ({
        totalPurchased: acc.totalPurchased + p.totalAmount,
        payable: acc.payable + Math.max(0, p.totalAmount - p.amountPaid),
      }),
      { totalPurchased: 0, payable: 0 }
    );
  }, [purchases]);

  const handleCreatePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    const paid =
      paymentMethod === 'credit'
        ? safeNum(amountPaidStr, 0)
        : amountPaidStr === ''
          ? draftTotals.total
          : safeNum(amountPaidStr, 0);

    const res = createPurchase({
      supplierId,
      invoiceNumber,
      purchaseDate,
      items: lines,
      transportCost,
      packagingCost,
      loadingCost,
      additionalCharges,
      paymentMethod,
      amountPaid: paid,
      notes: notes.trim() || undefined,
      idempotencyKey: `pur-${invoiceNumber}-${Date.now()}`,
    });
    if (!res.ok) {
      toast.error('Could not record purchase', res.error);
      return;
    }
    toast.success(
      'Purchase recorded & stock updated',
      `Inventory and weighted average landed costs updated for ${lines.length} product(s).`
    );
    setCreateOpen(false);
    setInvoiceNumber(`${settings.purchasePrefix}${settings.nextPurchaseNumber + 1}`);
    setAmountPaidStr('');
    setTransportCost(0);
    setPackagingCost(0);
    setLoadingCost(0);
    setAdditionalCharges(0);
  };

  const handlePaySupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payPurchase) return;
    const amt = safeNum(payAmt, 0);
    if (amt <= 0) return;
    recordPurchasePayment(payPurchase.id, amt, payMethod, new Date().toISOString().slice(0, 10));
    toast.success('Supplier payment recorded', `Paid ${formatNPR(amt)} to ${payPurchase.supplierName}`);
    setPayPurchase(null);
  };

  const handlePurchaseReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!retPurchase) return;
    const items = Object.entries(retQtys)
      .filter(([, q]) => q > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    const res = createPurchaseReturn({
      purchaseId: retPurchase.id,
      returnDate: new Date().toISOString().slice(0, 10),
      items,
      reason: retReason.trim() || 'Supplier return',
    });
    if (!res.ok) {
      toast.error('Return failed', res.error);
      return;
    }
    toast.success('Purchase return recorded', 'Stock and average cost adjusted cleanly.');
    setRetPurchase(null);
    setRetQtys({});
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases & Stock Replenishment"
        subtitle="Record supplier bills with transport and packaging costs — automatically recalculates weighted average landed cost"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => {
                exportToExcel(
                  purchases.map((p) => ({
                    Bill: p.invoiceNumber,
                    Date: p.purchaseDate,
                    Supplier: p.supplierName,
                    Subtotal: p.subtotal,
                    Transport: p.transportCost,
                    Packaging: p.packagingCost,
                    Total: p.totalAmount,
                    Paid: p.amountPaid,
                    Payable: Math.max(0, p.totalAmount - p.amountPaid),
                    Status: p.paymentStatus,
                  })),
                  'ProfitSathi-Purchases',
                  'Purchases'
                );
                toast.success('Purchases exported to Excel');
              }}
            >
              Export Excel
            </Button>
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
              Record Purchase
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Total Purchases ({purchases.length} bills)</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{formatNPR(totals.totalPurchased)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Supplier Payables Due</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#DC2626]">{formatNPR(totals.payable)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Purchase Returns</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{purchaseReturns.length} returns</p>
        </Card>
      </div>

      <div className="inline-flex rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-0.5 text-xs">
        <button
          type="button"
          onClick={() => setTab('purchases')}
          className={`rounded-lg px-3 py-1.5 font-medium ${tab === 'purchases' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
        >
          Purchase History ({purchases.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('returns')}
          className={`rounded-lg px-3 py-1.5 font-medium ${tab === 'returns' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
        >
          Purchase Returns ({purchaseReturns.length})
        </button>
      </div>

      {tab === 'purchases' ? (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-3">Bill # / Date</th>
                  <th className="px-3 py-3">Supplier</th>
                  <th className="px-3 py-3">Items</th>
                  <th className="px-3 py-3 text-right">Direct Costs</th>
                  <th className="px-3 py-3 text-right">Total Bill</th>
                  <th className="px-3 py-3 text-right">Balance Due</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {purchases.map((p) => {
                  const due = Math.max(0, p.totalAmount - p.amountPaid);
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{p.invoiceNumber}</p>
                        <p className="text-[11px] text-[#667085]">{formatDateStr(p.purchaseDate, settings.dateFormat)}</p>
                      </td>
                      <td className="px-3 py-3 font-medium">{p.supplierName}</td>
                      <td className="px-3 py-3 text-[#667085] max-w-[220px] truncate">
                        {p.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatNPR(p.transportCost + p.packagingCost + p.loadingCost + p.additionalCharges)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatNPR(p.totalAmount)}</td>
                      <td className={`px-3 py-3 text-right font-semibold tabular-nums ${due > 0 ? 'text-[#DC2626]' : 'text-[#667085]'}`}>
                        {due > 0 ? formatNPR(due) : '—'}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={p.paymentStatus === 'paid' ? 'success' : p.paymentStatus === 'partial' ? 'warning' : 'danger'}>
                          {p.paymentStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {due > 0 ? (
                            <Button
                              size="xs"
                              variant="secondary"
                              leftIcon={<Banknote className="h-3 w-3" />}
                              onClick={() => {
                                setPayPurchase(p);
                                setPayAmt(String(due));
                              }}
                            >
                              Pay
                            </Button>
                          ) : null}
                          <Button
                            size="xs"
                            variant="outline"
                            leftIcon={<RotateCcw className="h-3 w-3" />}
                            onClick={() => setRetPurchase(p)}
                          >
                            Return
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-3 py-3">Bill #</th>
                  <th className="px-3 py-3">Supplier</th>
                  <th className="px-3 py-3">Returned Items</th>
                  <th className="px-3 py-3 text-right">Return Value</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {purchaseReturns.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">{formatDateStr(r.returnDate, settings.dateFormat)}</td>
                    <td className="px-3 py-3 font-semibold">{r.invoiceNumber}</td>
                    <td className="px-3 py-3">{r.supplierName}</td>
                    <td className="px-3 py-3">{r.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatNPR(r.totalReturnAmount)}</td>
                    <td className="px-4 py-3 text-[#667085]">{r.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Record Purchase Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Supplier Purchase"
        subtitle="Automatically increases inventory and updates weighted average landed unit cost"
        size="lg"
      >
        <form onSubmit={handleCreatePurchase} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select label="Supplier" required value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
            <Input label="Supplier Bill #" required value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
            <Input label="Purchase Date" type="date" required value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold">Purchased Products</p>
              <Button
                size="xs"
                variant="secondary"
                leftIcon={<Plus className="h-3 w-3" />}
                onClick={() => {
                  const p = activeProducts[lines.length % activeProducts.length];
                  if (!p) return;
                  setLines((prev) => [
                    ...prev,
                    { productId: p.id, quantity: 10, unitCost: p.purchasePrice, supplierDiscount: 0, nonRecoverableTax: 0, recoverableTax: 0 },
                  ]);
                }}
              >
                Add Item
              </Button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-2 items-end rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3 sm:p-2.5">
                <div className="col-span-2 sm:col-span-5">
                  <Select
                    label="Product"
                    value={line.productId}
                    onChange={(e) => {
                      const prod = activeProducts.find((p) => p.id === e.target.value);
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, productId: e.target.value, unitCost: prod?.purchasePrice ?? l.unitCost } : l
                        )
                      );
                    }}
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <Input
                    label="Qty"
                    type="number"
                    min="1"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: Math.max(1, safeNum(e.target.value, 1)) } : l)))
                    }
                  />
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <Input
                    label="Unit Cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.unitCost}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, unitCost: Math.max(0, safeNum(e.target.value, 0)) } : l)))
                    }
                  />
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <Input
                    label="Discount"
                    type="number"
                    min="0"
                    value={line.supplierDiscount}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, supplierDiscount: Math.max(0, safeNum(e.target.value, 0)) } : l)))
                    }
                  />
                </div>
                <div className="col-span-1 sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={lines.length <= 1}
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-[#667085] hover:text-[#DC2626] disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 sm:grid-cols-4">
            <Input label="Transportation" type="number" min="0" prefixText="Rs." value={transportCost} onChange={(e) => setTransportCost(Math.max(0, safeNum(e.target.value, 0)))} />
            <Input label="Packaging" type="number" min="0" prefixText="Rs." value={packagingCost} onChange={(e) => setPackagingCost(Math.max(0, safeNum(e.target.value, 0)))} />
            <Input label="Loading/Unloading" type="number" min="0" prefixText="Rs." value={loadingCost} onChange={(e) => setLoadingCost(Math.max(0, safeNum(e.target.value, 0)))} />
            <Input label="Additional Charges" type="number" min="0" prefixText="Rs." value={additionalCharges} onChange={(e) => setAdditionalCharges(Math.max(0, safeNum(e.target.value, 0)))} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3">
            <Select label="Payment Method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="cash">Cash</option>
              <option value="esewa">eSewa</option>
              <option value="khalti">Khalti</option>
              <option value="credit">Credit (Supplier Payable)</option>
            </Select>
            <Input
              label="Amount Paid Now"
              type="number"
              min="0"
              prefixText="Rs."
              placeholder={String(draftTotals.total)}
              value={amountPaidStr}
              onChange={(e) => setAmountPaidStr(e.target.value)}
            />
            <div className="flex flex-col justify-center text-left sm:text-right">
              <span className="text-[11px] text-[#667085]">Total Landed Purchase</span>
              <span className="text-lg font-bold tabular-nums text-[#087F5B]">{formatNPR(draftTotals.total)}</span>
              <span className="text-[11px] text-[#667085]">Direct costs: {formatNPR(draftTotals.direct)}</span>
            </div>
          </div>

          <Input label="Notes" placeholder="Optional bill reference" value={notes} onChange={(e) => setNotes(e.target.value)} />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Purchase &amp; Update Stock</Button>
          </div>
        </form>
      </Modal>

      {/* Supplier Payment Modal */}
      <Modal
        open={Boolean(payPurchase)}
        onClose={() => setPayPurchase(null)}
        title={`Pay Supplier — ${payPurchase?.supplierName ?? ''}`}
        size="sm"
      >
        <form onSubmit={handlePaySupplier} className="space-y-4">
          <Input label="Amount Paid" type="number" min="1" step="0.01" prefixText="Rs." required value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
          <Select label="Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="cash">Cash</option>
            <option value="esewa">eSewa</option>
            <option value="khalti">Khalti</option>
          </Select>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayPurchase(null)}>Cancel</Button>
            <Button type="submit">Record Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Purchase Return Modal */}
      <Modal
        open={Boolean(retPurchase)}
        onClose={() => setRetPurchase(null)}
        title={`Purchase Return — ${retPurchase?.invoiceNumber ?? ''}`}
      >
        <form onSubmit={handlePurchaseReturn} className="space-y-4">
          <div className="space-y-2 text-xs">
            {retPurchase?.items.map((it) => (
              <div key={it.id} className="flex items-center justify-between rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3">
                <div>
                  <p className="font-semibold">{it.productName}</p>
                  <p className="text-[#667085]">Purchased: {it.quantity} @ {formatNPR(it.landedUnitCost)}</p>
                </div>
                <input
                  type="number"
                  min="0"
                  max={it.quantity}
                  value={retQtys[it.productId] ?? 0}
                  onChange={(e) =>
                    setRetQtys((prev) => ({
                      ...prev,
                      [it.productId]: Math.min(it.quantity, Math.max(0, safeNum(e.target.value, 0))),
                    }))
                  }
                  className="w-20 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-2 py-1 text-right font-semibold"
                />
              </div>
            ))}
          </div>
          <Input label="Reason" placeholder="e.g., Damaged carton received" value={retReason} onChange={(e) => setRetReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRetPurchase(null)}>Cancel</Button>
            <Button type="submit">Confirm Return</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
