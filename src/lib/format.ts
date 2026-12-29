import {
  format,
  parseISO,
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfQuarter,
  endOfQuarter,
  startOfYear,
  endOfYear,
  differenceInCalendarDays,
  subDays,
  isWithinInterval,
} from 'date-fns';
import type { DateRangeFilter, DateRangePreset } from '../types';

/**
 * Decimal-safe rounding helper to prevent floating point drift.
 */
export function roundDecimal(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Format Nepali Rupees (NPR / Rs.) with South Asian comma grouping (e.g., Rs. 1,25,450.00).
 */
export function formatNPR(
  amount: number,
  options?: {
    showDecimals?: boolean;
    compact?: boolean;
    showSign?: boolean;
  }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const showDecimals = options?.showDecimals ?? false;
  const compact = options?.compact ?? false;
  const showSign = options?.showSign ?? false;

  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const signPrefix = isNeg ? '-' : showSign && safe > 0 ? '+' : '';

  if (compact) {
    if (abs >= 10000000) {
      return `${signPrefix}Rs. ${roundDecimal(abs / 10000000, 2)}Cr`;
    }
    if (abs >= 100000) {
      return `${signPrefix}Rs. ${roundDecimal(abs / 100000, 2)}L`;
    }
    if (abs >= 1000) {
      return `${signPrefix}Rs. ${roundDecimal(abs / 1000, 1)}k`;
    }
  }

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : abs % 1 !== 0 && abs < 1000 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(roundDecimal(abs, 2));

  return `${signPrefix}Rs. ${formatted}`;
}

export function formatNumber(value: number, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(roundDecimal(safe, decimals));
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${roundDecimal(value, decimals).toFixed(decimals)}%`;
}

export function formatDateStr(
  isoDate: string | undefined,
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MMM DD, YYYY' = 'MMM DD, YYYY'
): string {
  if (!isoDate) return '—';
  try {
    const parsed = parseISO(isoDate);
    if (dateFormat === 'YYYY-MM-DD') return format(parsed, 'yyyy-MM-dd');
    if (dateFormat === 'DD/MM/YYYY') return format(parsed, 'dd/MM/yyyy');
    return format(parsed, 'MMM dd, yyyy');
  } catch {
    return isoDate;
  }
}

export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function getDateRangeForPreset(
  preset: DateRangePreset,
  referenceDate: Date = new Date(),
  financialYearStartMonth = 7
): DateRangeFilter {
  const today = referenceDate;
  switch (preset) {
    case 'today':
      return {
        preset,
        startDate: toISODate(startOfDay(today)),
        endDate: toISODate(endOfDay(today)),
      };
    case 'this_week':
      return {
        preset,
        startDate: toISODate(startOfWeek(today, { weekStartsOn: 0 })),
        endDate: toISODate(endOfWeek(today, { weekStartsOn: 0 })),
      };
    case 'this_month':
      return {
        preset,
        startDate: toISODate(startOfMonth(today)),
        endDate: toISODate(endOfMonth(today)),
      };
    case 'last_month': {
      const prev = subMonths(today, 1);
      return {
        preset,
        startDate: toISODate(startOfMonth(prev)),
        endDate: toISODate(endOfMonth(prev)),
      };
    }
    case 'this_quarter':
      return {
        preset,
        startDate: toISODate(startOfQuarter(today)),
        endDate: toISODate(endOfQuarter(today)),
      };
    case 'this_year':
      return {
        preset,
        startDate: toISODate(startOfYear(today)),
        endDate: toISODate(endOfYear(today)),
      };
    case 'financial_year': {
      // Nepal FY typically starts mid-July (Shrawan / month 7)
      const currentMonth = today.getMonth() + 1;
      const startYear =
        currentMonth >= financialYearStartMonth ? today.getFullYear() : today.getFullYear() - 1;
      const fyStart = new Date(startYear, financialYearStartMonth - 1, 1);
      const fyEnd = new Date(startYear + 1, financialYearStartMonth - 1, 0);
      return {
        preset,
        startDate: toISODate(fyStart),
        endDate: toISODate(fyEnd),
      };
    }
    case 'all_time':
      return {
        preset,
        startDate: '2020-01-01',
        endDate: toISODate(endOfYear(today)),
      };
    case 'custom':
    default:
      return {
        preset: 'this_month',
        startDate: toISODate(startOfMonth(today)),
        endDate: toISODate(endOfMonth(today)),
      };
  }
}

export function getPreviousDateRange(range: DateRangeFilter): DateRangeFilter {
  const start = parseISO(range.startDate);
  const end = parseISO(range.endDate);
  const spanDays = Math.max(1, differenceInCalendarDays(end, start) + 1);
  const prevEnd = subDays(start, 1);
  const prevStart = subDays(prevEnd, spanDays - 1);
  return {
    preset: 'custom',
    startDate: toISODate(prevStart),
    endDate: toISODate(prevEnd),
  };
}

export function isDateInRange(dateStr: string, range: DateRangeFilter): boolean {
  if (!dateStr) return false;
  try {
    const d = parseISO(dateStr.slice(0, 10));
    return isWithinInterval(d, {
      start: startOfDay(parseISO(range.startDate)),
      end: endOfDay(parseISO(range.endDate)),
    });
  } catch {
    return false;
  }
}

export function safeNum(val: string | number | undefined | null, fallback = 0): number {
  if (val === undefined || val === null || val === '') return fallback;
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
