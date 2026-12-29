import React, { useState } from 'react';
import { HelpCircle, TrendingDown, TrendingUp } from 'lucide-react';
import type { ProfitabilityStatus } from '../../types';

// ============================================================================
// BUTTON
// ============================================================================
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      leftIcon,
      rightIcon,
      className = '',
      children,
      disabled,
      type = 'button',
      ...rest
    },
    ref
  ) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-[#087F5B] text-white hover:bg-[#065F46] focus:ring-[#087F5B]/30 border border-transparent shadow-xs',
      secondary:
        'bg-[#E7F5EF] text-[#065F46] hover:bg-[#D1FAE5] dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 border border-transparent',
      outline:
        'bg-white dark:bg-[#111922] text-[#182230] dark:text-slate-100 border border-[#E4E7EC] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70',
      ghost:
        'bg-transparent text-[#667085] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent',
      danger:
        'bg-[#DC2626] text-white hover:bg-red-700 focus:ring-red-500/30 border border-transparent',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      xs: 'px-2.5 py-1 text-xs rounded-md gap-1',
      sm: 'px-3 py-1.5 text-xs font-medium rounded-lg gap-1.5',
      md: 'px-4 py-2 text-sm font-medium rounded-lg gap-2',
      lg: 'px-5 py-2.5 text-sm font-semibold rounded-xl gap-2',
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        className={`inline-flex items-center justify-center whitespace-nowrap transition-colors focus:outline-none focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
        {...rest}
      >
        {leftIcon ? <span className="shrink-0">{leftIcon}</span> : null}
        {children}
        {rightIcon ? <span className="shrink-0">{rightIcon}</span> : null}
      </button>
    );
  }
);
Button.displayName = 'Button';

// ============================================================================
// CARD
// ============================================================================
export function Card({
  children,
  className = '',
  padding = 'md',
}: {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}) {
  const pad = {
    none: '',
    sm: 'p-3.5 sm:p-4',
    md: 'p-4 sm:p-5',
    lg: 'p-4 sm:p-6',
  }[padding];
  return (
    <div
      className={`rounded-2xl border border-[#E4E7EC] dark:border-slate-800 bg-white dark:bg-[#111922] shadow-card print-card ${pad} ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  helpText,
  action,
  className = '',
}: {
  title: string;
  subtitle?: string;
  helpText?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div>
        <div className="flex items-center gap-1.5">
          <h3 className="text-[15px] font-semibold text-[#182230] dark:text-slate-100">
            {title}
          </h3>
          {helpText ? <HelpTooltip text={helpText} /> : null}
        </div>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-[#667085] dark:text-slate-400">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

// ============================================================================
// BADGES
// ============================================================================
export type BadgeVariant = 'default' | 'success' | 'danger' | 'warning' | 'info' | 'primary';

export function Badge({
  children,
  variant = 'default',
  className = '',
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  const styles: Record<BadgeVariant, string> = {
    default: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    primary: 'bg-[#E7F5EF] text-[#065F46] dark:bg-emerald-950/70 dark:text-emerald-300',
    success: 'bg-emerald-50 text-[#16A34A] ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900',
    danger: 'bg-red-50 text-[#DC2626] ring-1 ring-red-200/80 dark:bg-red-950/60 dark:text-red-400 dark:ring-red-900',
    warning: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900',
    info: 'bg-blue-50 text-[#2563EB] ring-1 ring-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-900',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function ProfitabilityBadge({ status }: { status: ProfitabilityStatus }) {
  const map: Record<ProfitabilityStatus, { label: string; variant: BadgeVariant }> = {
    profitable: { label: 'Profitable', variant: 'success' },
    low_margin: { label: 'Low Margin', variant: 'warning' },
    break_even: { label: 'Break-even', variant: 'info' },
    loss_making: { label: 'Loss-making', variant: 'danger' },
    insufficient_data: { label: 'Insufficient Data', variant: 'default' },
  };
  const cfg = map[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

// ============================================================================
// FORM FIELDS
// ============================================================================
export const FieldLabel = ({
  label,
  htmlFor,
  required,
  helpText,
  description,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  helpText?: string;
  description?: string;
}) => (
  <div className="mb-1.5">
    <div className="flex items-center gap-1">
      <label
        htmlFor={htmlFor}
        className="text-xs font-medium text-[#182230] dark:text-slate-200"
      >
        {label}
        {required ? <span className="ml-0.5 text-[#DC2626]">*</span> : null}
      </label>
      {helpText ? <HelpTooltip text={helpText} /> : null}
    </div>
    {description ? (
      <p className="text-[11px] text-[#667085] dark:text-slate-400">{description}</p>
    ) : null}
  </div>
);

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  helpText?: string;
  prefixText?: string;
  suffixText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, helpText, prefixText, suffixText, className = '', id, ...rest }, ref) => {
    const inputId = id ?? (label ? `inp-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
    return (
      <div className="w-full">
        {label ? (
          <FieldLabel label={label} htmlFor={inputId} required={rest.required} helpText={helpText} />
        ) : null}
        <div className="relative flex items-center">
          {prefixText ? (
            <span className="pointer-events-none absolute left-3 text-xs font-medium text-[#667085] dark:text-slate-400">
              {prefixText}
            </span>
          ) : null}
          <input
            ref={ref}
            id={inputId}
            className={`w-full rounded-lg border bg-white dark:bg-[#0B1117] py-2 text-sm text-[#182230] dark:text-slate-100 placeholder:text-slate-400 transition-colors focus:border-[#087F5B] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/15 disabled:opacity-60 ${
              error
                ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-red-500/20'
                : 'border-[#E4E7EC] dark:border-slate-700'
            } ${prefixText ? 'pl-10' : 'px-3'} ${suffixText ? 'pr-10' : 'pr-3'} ${className}`}
            {...rest}
          />
          {suffixText ? (
            <span className="pointer-events-none absolute right-3 text-xs font-medium text-[#667085] dark:text-slate-400">
              {suffixText}
            </span>
          ) : null}
        </div>
        {error ? (
          <p className="mt-1 text-xs text-[#DC2626]">{error}</p>
        ) : hint ? (
          <p className="mt-1 text-[11px] text-[#667085] dark:text-slate-400">{hint}</p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  helpText?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, hint, helpText, className = '', id, children, ...rest }, ref) => {
    const selectId = id ?? (label ? `sel-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
    return (
      <div className="w-full">
        {label ? (
          <FieldLabel label={label} htmlFor={selectId} required={rest.required} helpText={helpText} />
        ) : null}
        <select
          ref={ref}
          id={selectId}
          className={`w-full rounded-lg border bg-white dark:bg-[#0B1117] px-3 py-2 text-sm text-[#182230] dark:text-slate-100 transition-colors focus:border-[#087F5B] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/15 disabled:opacity-60 ${
            error ? 'border-[#DC2626]' : 'border-[#E4E7EC] dark:border-slate-700'
          } ${className}`}
          {...rest}
        >
          {children}
        </select>
        {error ? (
          <p className="mt-1 text-xs text-[#DC2626]">{error}</p>
        ) : hint ? (
          <p className="mt-1 text-[11px] text-[#667085] dark:text-slate-400">{hint}</p>
        ) : null}
      </div>
    );
  }
);
Select.displayName = 'Select';

// ============================================================================
// HELP TOOLTIP (Plain-language financial definitions)
// ============================================================================
export function HelpTooltip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="text-[#667085] hover:text-[#087F5B] focus:outline-none"
        aria-label="Explanation"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <span className="fixed sm:absolute bottom-20 sm:bottom-full left-4 right-4 sm:left-1/2 sm:right-auto z-50 sm:mb-2 sm:w-60 sm:-translate-x-1/2 rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-[#182230] px-3 py-2 text-[11px] leading-relaxed text-slate-100 shadow-dropdown pointer-events-none">
          {text}
        </span>
      ) : null}
    </span>
  );
}

// ============================================================================
// STAT / KPI CARD
// ============================================================================
export function StatCard({
  label,
  value,
  icon,
  changePct,
  comparisonLabel,
  helpText,
  tone = 'neutral',
  inverseTrend = false,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  changePct?: number | null;
  comparisonLabel?: string;
  helpText?: string;
  tone?: 'neutral' | 'profit' | 'loss' | 'warning' | 'info';
  inverseTrend?: boolean; // e.g., for expenses, a decrease is good!
}) {
  const iconBg = {
    neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    profit: 'bg-[#E7F5EF] text-[#087F5B] dark:bg-emerald-950/70 dark:text-emerald-400',
    loss: 'bg-red-50 text-[#DC2626] dark:bg-red-950/60 dark:text-red-400',
    warning: 'bg-amber-50 text-[#F59E0B] dark:bg-amber-950/60 dark:text-amber-300',
    info: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400',
  }[tone];

  const hasChange = changePct !== undefined && changePct !== null && Number.isFinite(changePct);
  const isPositiveMove = hasChange ? (inverseTrend ? changePct <= 0 : changePct >= 0) : true;

  return (
    <div className="rounded-2xl border border-[#E4E7EC] dark:border-slate-800 bg-white dark:bg-[#111922] p-4 sm:p-5 shadow-card transition-shadow hover:shadow-card-hover">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-[#667085] dark:text-slate-400">{label}</span>
          {helpText ? <HelpTooltip text={helpText} /> : null}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
          {icon}
        </div>
      </div>
      <div className="mt-2.5 sm:mt-3 text-lg sm:text-xl xl:text-2xl font-bold tracking-tight text-[#182230] dark:text-white tabular-nums truncate">
        {value}
      </div>
      {hasChange || comparisonLabel ? (
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          {hasChange ? (
            <span
              className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium tabular-nums ${
                isPositiveMove
                  ? 'bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'bg-red-50 text-[#DC2626] dark:bg-red-950/60 dark:text-red-400'
              }`}
            >
              {changePct >= 0 ? (
                <TrendingUp className="h-3 w-3" />
              ) : (
                <TrendingDown className="h-3 w-3" />
              )}
              {changePct >= 0 ? '+' : ''}
              {changePct.toFixed(1)}%
            </span>
          ) : null}
          {comparisonLabel ? (
            <span className="truncate text-[#667085] dark:text-slate-400">{comparisonLabel}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ============================================================================
// PAGE HEADER & EMPTY STATE & SKELETON
// ============================================================================
export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 sm:mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#182230] dark:text-white">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle ? (
          <p className="mt-1 text-sm text-[#667085] dark:text-slate-400">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E4E7EC] dark:border-slate-700 bg-white/60 dark:bg-[#111922]/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F5EF] dark:bg-emerald-950/60 text-[#087F5B] dark:text-emerald-400">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#182230] dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#667085] dark:text-slate-400">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800/80 ${className}`}
    />
  );
}
