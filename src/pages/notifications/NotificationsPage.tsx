import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, AlertCircle, AlertTriangle, Info, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader } from '../../components/ui/Primitives';

export function NotificationsPage() {
  const {
    notifications,
    unreadNotificationCount,
    settings,
    markNotificationRead,
    markAllNotificationsRead,
    updateSettings,
  } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const list = filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const togglePref = (key: keyof typeof settings.notificationPrefs) => {
    updateSettings({
      notificationPrefs: {
        ...settings.notificationPrefs,
        [key]: !settings.notificationPrefs[key],
      },
    });
    toast.info('Notification preference saved');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        subtitle="Real-time alerts for low stock, expiring batches, loss-making products, unpaid credit invoices, and upcoming bills"
        badge={<Badge variant={unreadNotificationCount > 0 ? 'danger' : 'success'}>{unreadNotificationCount} unread</Badge>}
        actions={
          <Button
            size="sm"
            variant="outline"
            leftIcon={<CheckCheck className="h-4 w-4" />}
            disabled={unreadNotificationCount === 0}
            onClick={() => {
              markAllNotificationsRead();
              toast.success('All notifications marked as read');
            }}
          >
            Mark All as Read
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <div className="inline-flex rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-lg px-3 py-1.5 font-medium ${filter === 'all' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`rounded-lg px-3 py-1.5 font-medium ${filter === 'unread' ? 'bg-[#087F5B] text-white' : 'text-[#667085]'}`}
            >
              Unread ({unreadNotificationCount})
            </button>
          </div>

          {list.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="No alerts to show"
              description="You’re all caught up on inventory, pricing, receivables, and expenses."
            />
          ) : (
            <Card padding="none" className="divide-y divide-[#E4E7EC] dark:divide-slate-800 overflow-hidden">
              {list.map((n) => {
                const Icon =
                  n.severity === 'danger'
                    ? AlertCircle
                    : n.severity === 'warning'
                      ? AlertTriangle
                      : Info;
                const color =
                  n.severity === 'danger'
                    ? 'text-[#DC2626]'
                    : n.severity === 'warning'
                      ? 'text-[#F59E0B]'
                      : 'text-[#2563EB]';
                return (
                  <div
                    key={n.id}
                    className={`flex items-start justify-between gap-4 p-4 ${
                      !n.read ? 'bg-[#E7F5EF]/30 dark:bg-emerald-950/15' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${color}`} />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">{n.title}</p>
                          <Badge>{n.type.replace('_', ' ')}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-[#667085] dark:text-slate-400">{n.message}</p>
                        <div className="mt-2 flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id);
                              navigate(n.linkTo);
                            }}
                            className="font-semibold text-[#087F5B] hover:underline"
                          >
                            Inspect →
                          </button>
                          {!n.read ? (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n.id)}
                              className="text-[#667085] hover:underline"
                            >
                              Mark read
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>

        {/* Alert Preferences */}
        <Card className="xl:col-span-4 h-fit">
          <div className="flex items-center gap-2 mb-3">
            <SlidersHorizontal className="h-4 w-4 text-[#087F5B]" />
            <CardHeader title="Notification Settings" subtitle="Choose which alerts appear in ProfitSathi" />
          </div>
          <div className="space-y-3 text-xs">
            {(
              [
                ['lowStock', 'Low stock threshold alerts'],
                ['outOfStock', 'Out of stock alerts'],
                ['productExpiry', 'Product expiry warnings (≤30 days)'],
                ['lossMakingProduct', 'Loss-making product alerts'],
                ['lowProfitMargin', 'Low profit margin warnings'],
                ['unpaidInvoice', 'Unpaid customer credit invoices'],
                ['supplierDue', 'Supplier payables due'],
                ['upcomingExpense', 'Upcoming recurring expenses'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-2 cursor-pointer py-1">
                <span className="font-medium text-[#182230] dark:text-slate-200">{label}</span>
                <input
                  type="checkbox"
                  checked={settings.notificationPrefs[key]}
                  onChange={() => togglePref(key)}
                  className="h-4 w-4 rounded border-slate-300 text-[#087F5B]"
                />
              </label>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
