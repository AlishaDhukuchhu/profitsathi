import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Printer, Banknote, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { formatDateStr, formatNPR, safeNum } from '../../lib/format';
import { exportSaleInvoicePDF } from '../../lib/export';
import type { PaymentMethod } from '../../types';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select } from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';

export function SaleDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { activeBusiness, sales, settings, recordSalePayment, createSalesReturn } = useApp();

  const sale = useMemo(() => sales.find((s) => s.id === id), [sales, id]);

  const [payOpen, setPayOpen] = useState(false);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('esewa');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));

  const [retOpen, setRetOpen] = useState(false);
  const [retQtys, setRetQtys] = useState<Record<string, number>>({});
  const [restock, setRestock] = useState(true);
  const [retReason, setRetReason] = useState('');

  if (!sale) {
    return (
      <EmptyState
        icon={<Printer className="h-6 w-6" />}
        title="Invoice not found"
        description="This invoice may belong to another business."
        action={<Button onClick={() => navigate('/sales')}>Back to Sales</Button>}
      />
    );
  }

  const due = Math.max(0, sale.totalAmount - sale.amountPaid);

  const handleRecordPay = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = safeNum(payAmt, 0);
    if (amt <= 0) return;
    recordSalePayment(sale.id, amt, payMethod, payDate);
    toast.success('Payment collected', `Recorded ${formatNPR(amt)}`);
    setPayOpen(false);
  };

  const handleReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const items = Object.entries(retQtys)
      .filter(([, q]) => q > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    const res = createSalesReturn({
      saleId: sale.id,
      returnDate: new Date().toISOString().slice(0, 10),
      items,
      restockItems: restock,
      reason: retReason.trim() || 'Customer return',
    });
    if (!res.ok) {
      toast.error('Could not process return', res.error);
      return;
    }
    toast.success('Sales return processed', 'Revenue, COGS, and inventory updated accurately.');
    setRetOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title={`Invoice ${sale.invoiceNumber}`}
          subtitle={`${sale.customerName} • ${formatDateStr(sale.saleDate, settings.dateFormat)}`}
          badge={
            <Badge
              variant={
                sale.paymentStatus === 'paid'
                  ? 'success'
                  : sale.paymentStatus === 'partial'
                    ? 'warning'
                    : 'danger'
              }
            >
              {sale.paymentStatus.toUpperCase()}
            </Badge>
          }
          actions={
            <>
              <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/sales')}>
                Sales List
              </Button>
              {due > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Banknote className="h-4 w-4" />}
                  onClick={() => {
                    setPayAmt(String(due));
                    setPayOpen(true);
                  }}
                >
                  Collect Payment
                </Button>
              ) : null}
              <Button variant="outline" size="sm" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => setRetOpen(true)}>
                Sales Return
              </Button>
              <Button variant="outline" size="sm" leftIcon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
                Print
              </Button>
              <Button
                size="sm"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={() => {
                  exportSaleInvoicePDF(sale, activeBusiness);
                  toast.success('PDF invoice downloaded');
                }}
              >
                Download PDF
              </Button>
            </>
          }
        />
      </div>

      {/* Printable Invoice Card */}
      <Card padding="lg" className="max-w-4xl mx-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E7EC] dark:border-slate-800 pb-5">
          <div>
            <h2 className="text-xl font-bold text-[#087F5B]">{activeBusiness.name}</h2>
            <p className="text-xs text-[#667085] mt-1">{activeBusiness.address}</p>
            <p className="text-xs text-[#667085]">
              {activeBusiness.phone} • {activeBusiness.email}
              {activeBusiness.panVatNumber ? ` • PAN: ${activeBusiness.panVatNumber}` : ''}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#667085]">Sales Invoice</p>
            <p className="text-lg font-bold">{sale.invoiceNumber}</p>
            <p className="text-xs text-[#667085]">Date: {formatDateStr(sale.saleDate, settings.dateFormat)}</p>
          </div>
        </div>

        <div className="my-5 flex flex-col sm:flex-row sm:justify-between gap-3 text-xs">
          <div>
            <p className="font-semibold text-[#667085] uppercase text-[10px]">Bill To</p>
            <p className="mt-1 text-sm font-bold">{sale.customerName}</p>
          </div>
          <div className="text-right">
            <p className="text-[#667085]">
              Payment Method:{' '}
              <strong className="uppercase text-[#182230] dark:text-white">
                {sale.paymentMethod.replace('_', ' ')}
              </strong>
            </p>
            <p className="mt-0.5 text-[#667085]">
              Status: <strong className="uppercase text-[#182230] dark:text-white">{sale.paymentStatus}</strong>
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E4E7EC] dark:border-slate-800">
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                <th className="px-4 py-2.5">Product</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Unit Price</th>
                <th className="px-3 py-2.5 text-right">Discount</th>
                <th className="px-4 py-2.5 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
              {sale.items.map((it) => (
                <tr key={it.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold">{it.productName}</p>
                    <p className="text-[11px] text-[#667085]">{it.sku}</p>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{it.quantity}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatNPR(it.unitPrice, { showDecimals: true })}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatNPR(it.discount)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatNPR(it.lineTotal, { showDecimals: true })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:justify-between">
          {/* Internal Profitability Audit Box (Hidden when printing customer receipt!) */}
          <div className="no-print rounded-xl border border-[#E7F5EF] bg-[#E7F5EF]/50 dark:bg-emerald-950/30 dark:border-emerald-900 p-4 text-xs sm:w-72">
            <p className="font-semibold text-[#065F46] dark:text-emerald-300">
              Owner-Only Profit Summary (Hidden on Print)
            </p>
            <div className="mt-2 space-y-1">
              <div className="flex justify-between">
                <span className="text-[#667085]">Net Sales Revenue</span>
                <span className="font-semibold tabular-nums">{formatNPR(sale.netSalesRevenue)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Historical COGS (Locked)</span>
                <span className="font-semibold tabular-nums">{formatNPR(sale.totalCogs)}</span>
              </div>
              <div className="flex justify-between border-t border-emerald-200/70 pt-1">
                <span className="font-bold">Gross Profit</span>
                <span className={`font-bold tabular-nums ${sale.grossProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {formatNPR(sale.grossProfit, { showSign: true })}
                </span>
              </div>
            </div>
          </div>

          <div className="w-full sm:w-64 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#667085]">Subtotal</span>
              <span className="tabular-nums">{formatNPR(sale.subtotal, { showDecimals: true })}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#667085]">Discount</span>
              <span className="tabular-nums">- {formatNPR(sale.discount, { showDecimals: true })}</span>
            </div>
            {sale.taxAmount > 0 ? (
              <div className="flex justify-between">
                <span className="text-[#667085]">VAT</span>
                <span className="tabular-nums">{formatNPR(sale.taxAmount, { showDecimals: true })}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-[#E4E7EC] dark:border-slate-800 pt-2 text-sm font-bold">
              <span>Total Amount</span>
              <span className="tabular-nums">{formatNPR(sale.totalAmount, { showDecimals: true })}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#667085]">Amount Paid</span>
              <span className="tabular-nums text-[#16A34A]">{formatNPR(sale.amountPaid, { showDecimals: true })}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Balance Due</span>
              <span className={`tabular-nums ${due > 0 ? 'text-[#DC2626]' : ''}`}>
                {formatNPR(due, { showDecimals: true })}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Collect Payment Modal */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Collect Balance Payment" size="sm">
        <form onSubmit={handleRecordPay} className="space-y-4">
          <Input label="Amount" type="number" min="1" max={due} step="0.01" prefixText="Rs." required value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
          <Select label="Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
            <option value="cash">Cash</option>
            <option value="esewa">eSewa</option>
            <option value="khalti">Khalti</option>
            <option value="bank_transfer">Bank Transfer</option>
          </Select>
          <Input label="Date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button type="submit">Save Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Sales Return Modal */}
      <Modal
        open={retOpen}
        onClose={() => setRetOpen(false)}
        title={`Process Sales Return — ${sale.invoiceNumber}`}
        subtitle="Specify quantities returned by the customer"
      >
        <form onSubmit={handleReturn} className="space-y-4">
          <div className="space-y-2 text-xs">
            {sale.items.map((it) => (
              <div key={it.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E7EC] dark:border-slate-800 p-3">
                <div>
                  <p className="font-semibold">{it.productName}</p>
                  <p className="text-[#667085]">Sold: {it.quantity} @ {formatNPR(it.unitPrice)}</p>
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
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
            Add returned items back into available inventory
          </label>
          <Input label="Return Reason" placeholder="e.g., Exchanged or damaged item" value={retReason} onChange={(e) => setRetReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRetOpen(false)}>Cancel</Button>
            <Button type="submit">Confirm Return</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
