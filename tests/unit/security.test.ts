import { describe, it, expect } from 'vitest';
import { sanitizeCsvCell, buildCsv, sanitizePlainText } from '@/lib/security/sanitize';
import { hasPermission, canAccessClientResource, type SessionUser } from '@/lib/auth/rbac';
import { checkRateLimit, resetRateLimitsForTesting } from '@/lib/security/rate-limit';

describe('OWASP Security Controls', () => {
  it('neutralizes CSV formula injection payloads', () => {
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe(`"'=CMD|""/C calc""!A0"`);
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe(`"'+SUM(A1:A2)"`);
    expect(sanitizeCsvCell('-1+1')).toBe(`"'-1+1"`);
    expect(sanitizeCsvCell('@HYPERLINK("http://evil")')).toBe(`"'@HYPERLINK(""http://evil"")"`);
    expect(sanitizeCsvCell('Normal Client')).toBe(`"Normal Client"`);

    const csv = buildCsv(['Name', 'Formula'], [['Acme', '=1+1']]);
    expect(csv).toContain(`"'=1+1"`);
  });

  it('strips control characters in plain text', () => {
    expect(sanitizePlainText('Hello\u0000World\u0007!')).toBe('HelloWorld!');
  });

  it('enforces RBAC and anti-IDOR client isolation', () => {
    expect(hasPermission('accountant', 'reports:export')).toBe(true);
    expect(hasPermission('accountant', 'invoices:issue')).toBe(false);
    expect(hasPermission('client', 'invoices:write')).toBe(false);

    const clientUser: SessionUser = {
      id: 10,
      email: 'c@test.com',
      name: 'Client',
      role: 'client',
      clientId: 42,
    };
    expect(canAccessClientResource(clientUser, 42)).toBe(true);
    expect(canAccessClientResource(clientUser, 99)).toBe(false);
  });

  it('enforces rate limiting per key', () => {
    resetRateLimitsForTesting();
    const key = 'test:ip';
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(false);
  });
});
