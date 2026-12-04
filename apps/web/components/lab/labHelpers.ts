import type { LabOrderDTO } from '@mcms/contracts';

export function calculateAge(dob?: string | null): number | null {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const m = today.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < parsed.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function formatGender(gender?: string | null): string {
  if (!gender) return 'Not specified';
  const upper = gender.toUpperCase();
  if (upper === 'MALE') return 'Male';
  if (upper === 'FEMALE') return 'Female';
  return gender;
}

export function formatLabDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getOrderPrimaryTest(order: LabOrderDTO): string {
  if (order.requestedTests && order.requestedTests.length > 0) {
    return order.requestedTests.map((t) => t.testName).join(', ');
  }
  if (order.results && order.results.length > 0) {
    return order.results.map((r) => r.testName).join(', ');
  }
  if (order.samples && order.samples.length > 0) {
    return `${order.samples[0]!.sampleType} Panel`;
  }
  return 'Diagnostic Workorder';
}

export function getOrderDepartment(order: LabOrderDTO): string {
  return (
    order.results?.[0]?.testCategory ||
    order.requestedTests?.[0]?.testCategory ||
    order.samples?.[0]?.sampleType ||
    'General Lab'
  );
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

