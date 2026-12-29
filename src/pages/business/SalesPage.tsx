import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Download, Eye, Banknote, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { formatDateStr, formatNPR, safeNum } from '../../lib/format';
import { exportToExcel } from '../../lib/export';
import type { PaymentMethod, PaymentStatus } from '../../types';
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
} from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';

export function SalesPage() {
  const { sales, salesReturns, settings, recordSalePayment } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const [tab, setTab] = useState<'sales' | 'returns'>('sales');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');

  const [collectSaleId, setCollectSaleId] = useState<string | null>(null);
  const [collectAmt, setCollectAmt] = useState('');
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('esewa');
  const [collectDate, setCollectDate] = useState(new Date().toISOString().slice(0, 10));

  const collectSale = sales.find((s) => s.id === collectSaleId);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (q && !s.invoiceNumber.toLowerCase().includes(q) && !s.customerName.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      if (methodFilter !== 'all' && s.paymentMethod !== methodFilter) return false;
      return true;
    });
  }, [sales, search, statusFilter, methodFilter]);

  const totals = useMemo(() => {
    return filteredSales.reduce(
      (acc, s) => ({
        revenue: acc.revenue + s.totalAmount,
        profit: acc.profit + s.grossProfit,
        outstanding: acc.outstanding + Math.max(0, s.totalAmount - s.amountPaid),
      }),
      { revenue: 0, profit: 0, outstanding: 0 }
    );
  }, [filteredSales]);

  const handleCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectSale) return;
    const amt = safeNum(collectAmt, 0);
    if (amt <= 0) {
      toast.error('Enter a positive payment amount');
      return;
    }
    recordSalePayment(collectSale.id, amt, collectMethod, collectDate);
    toast.success('Payment recorded', `Collected ${formatNPR(amt)} for ${collectSale.invoiceNumber}`);
    setCollectSaleId(null);
  };

  const handleExport = () => {
    exportToExcel(
      filteredSales.map((s) => ({
        Invoice: s.invoiceNumber,
        Date: s.saleDate,
        Customer: s.customerName,
        'Items Count': s.items.length,
        'Net Sales (Rs.)': s.netSalesRevenue,
        'COGS (Rs.)': s.totalCogs,
        'Gross Profit (Rs.)': s.grossProfit,
        'Total Billed (Rs.)': s.totalAmount,
        'Paid (Rs.)': s.amountPaid,
        'Balance Due (Rs.)': Math.max(0, s.totalAmount - s.amountPaid),
        Method: s.paymentMethod,
        Status: s.paymentStatus,
      })),
      'ProfitSathi-Sales',
      'Sales'
    );
    toast.success('Sales exported to Excel');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & Invoices"
        subtitle="Record sales with locked historical product cost, track customer payments, and manage returns"
        actions={
          <>
            <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport}>
              Export Excel
            </Button>
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => navigate('/sales/new')}>
              Create Sale / Invoice
            </Button>
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Filtered Sales Total ({filteredSales.length} invoices)</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{formatNPR(totals.revenue)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Realized Gross Profit (Locked COGS)</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#16A34A]">{formatNPR(totals.profit)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Outstanding Customer Receivables</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#F59E0B]">{formatNPR(totals.outstanding)}</p>
        </Card>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('sales')}
            className={`rounded-lg px-3 py-1.5 font-medium ${tab === 'sales' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
          >
            Sales Invoices ({sales.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('returns')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium ${tab === 'returns' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Sales Returns ({salesReturns.length})
          </button>
        </div>

        {tab === 'sales' ? (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667085]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice or customer..."
                className="w-full sm:w-52 rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Status</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="unpaid">Unpaid</option>
            </select>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
              className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Methods</option>
              <option value="cash">Cash</option>
              <option value="esewa">eSewa</option>
              <option value="khalti">Khalti</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="credit">Credit</option>
            </select>
          </div>
        ) : null}
      </div>

      {tab === 'sales' ? (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Gross Profit</th>
                  <th className="px-3 py-3 text-right">Due</th>
                  <th className="px-3 py-3">Method / Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {filteredSales.slice(0, 40).map((s) => {
                  const due = Math.max(0, s.totalAmount - s.amountPaid);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-semibold">
                        <Link to={`/sales/${s.id}`} className="text-[#087F5B] hover:underline">
                          {s.invoiceNumber}
                        </Link>
                      </td>
                      <td className="px-3 py-3 text-[#667085]">{formatDateStr(s.saleDate, settings.dateFormat)}</td>
                      <td className="px-3 py-3 font-medium">{s.customerName}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatNPR(s.totalAmount)}</td>
                      <td className={`px-3 py-3 text-right font-semibold tabular-nums ${s.grossProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                        {formatNPR(s.grossProfit)}
                      </td>
                      <td className={`px-3 py-3 text-right font-semibold tabular-nums ${due > 0 ? 'text-[#DC2626]' : 'text-[#667085]'}`}>
                        {due > 0 ? formatNPR(due) : '—'}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              s.paymentStatus === 'paid'
                                ? 'success'
                                : s.paymentStatus === 'partial'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {s.paymentStatus}
                          </Badge>
                          <span className="text-[11px] uppercase text-[#667085]">
                            {s.paymentMethod.replace('_', ' ')}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {due > 0 ? (
                            <Button
                              size="xs"
                              variant="secondary"
                              leftIcon={<Banknote className="h-3 w-3" />}
                              onClick={() => {
                                setCollectSaleId(s.id);
                                setCollectAmt(String(due));
                              }}
                            >
                              Collect
                            </Button>
                          ) : null}
                          <Button
                            size="xs"
                            variant="outline"
                            leftIcon={<Eye className="h-3 w-3" />}
                            onClick={() => navigate(`/sales/${s.id}`)}
                          >
                            View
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
                  <th className="px-3 py-3">Invoice</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Items Returned</th>
                  <th className="px-3 py-3 text-right">Refund Amount</th>
                  <th className="px-3 py-3 text-right">COGS Reversed</th>
                  <th className="px-4 py-3">Restocked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {salesReturns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#667085]">
                      No sales returns recorded. Open any invoice to initiate a return.
                    </td>
                  </tr>
                ) : (
                  salesReturns.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">{formatDateStr(r.returnDate, settings.dateFormat)}</td>
                      <td className="px-3 py-3 font-semibold">{r.invoiceNumber}</td>
                      <td className="px-3 py-3">{r.customerName}</td>
                      <td className="px-3 py-3">
                        {r.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-[#DC2626] tabular-nums">
                        {formatNPR(r.totalRefundAmount)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatNPR(r.totalCogsReversed)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={r.restockItems ? 'success' : 'default'}>
                          {r.restockItems ? 'Yes' : 'No'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Payment Collection Modal */}
      <Modal
        open={Boolean(collectSale)}
        onClose={() => setCollectSaleId(null)}
        title={`Collect Payment — ${collectSale?.invoiceNumber ?? ''}`}
        subtitle={`Customer: ${collectSale?.customerName ?? ''} | Balance due: ${formatNPR(Math.max(0, (collectSale?.totalAmount ?? 0) - (collectSale?.amountPaid ?? 0)))}`}
        size="sm"
      >
        <form onSubmit={handleCollect} className="space-y-4">
          <Input
            label="Amount Received"
            type="number"
            min="1"
            step="0.01"
            prefixText="Rs."
            required
            value={collectAmt}
            onChange={(e) => setCollectAmt(e.target.value)}
          />
          <Select
            label="Payment Method"
            value={collectMethod}
            onChange={(e) => setCollectMethod(e.target.value as PaymentMethod)}
          >
            <option value="cash">Cash</option>
            <option value="esewa">eSewa</option>
            <option value="khalti">Khalti</option>
            <option value="bank_transfer">Bank Transfer / ConnectIPS</option>
            <option value="other">Other</option>
          </Select>
          <Input label="Collection Date" type="date" required value={collectDate} onChange={(e) => setCollectDate(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCollectSaleId(null)}>Cancel</Button>
            <Button type="submit">Record Collection</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
