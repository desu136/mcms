import type { LabOrderDTO } from '@mcms/contracts';

export function calculateAge(dob?: string | null): number | null {
  if (!dob) return null;
  const date = new Date(dob);
  if (Number.isNaN(date.getTime())) return null;
  const diff = Date.now() - date.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

export function formatGender(gender?: string | null): string {
  if (!gender) return 'Not recorded';
  const g = gender.trim().toUpperCase();
  if (g === 'M' || g === 'MALE') return 'Male';
  if (g === 'F' || g === 'FEMALE') return 'Female';
  if (g === 'O' || g === 'OTHER') return 'Other';
  return gender;
}

export function formatLabDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getOrderPrimaryTest(order: LabOrderDTO): string {
  if (order.requestedTests && order.requestedTests.length > 0) {
    if (order.requestedTests.length === 1) {
      return order.requestedTests[0]!.testName;
    }
    return `${order.requestedTests[0]!.testName} (+${order.requestedTests.length - 1})`;
  }
  if (order.results && order.results.length > 0) {
    if (order.results.length === 1) return order.results[0]!.testName;
    return `${order.results[0]!.testName} (+${order.results.length - 1})`;
  }
  if (order.samples && order.samples.length > 0) {
    return `${order.samples[0]!.sampleType} Panel`;
  }
  return 'Lab Order';
}

export function getOrderDepartment(order: LabOrderDTO): string {
  return (
    order.requestedTests?.[0]?.testCategory ||
    order.results?.[0]?.testCategory ||
    order.samples?.[0]?.sampleType ||
    'General Lab'
  );
}

export function getErrorMessage(err: unknown, fallback = 'Operation failed'): string {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as any).message === 'string') {
    return (err as any).message;
  }
  if (typeof err === 'string') return err;
  return fallback;
}

export function getInitials(name?: string | null): string {
  const parts = (name || 'Lab Staff').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LS';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

