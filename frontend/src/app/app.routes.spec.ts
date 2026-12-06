import { routes } from './app.routes';
import { approvedAccountGuard } from './core/guards/approved-account.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { verifiedEmailGuard } from './core/guards/verified-email.guard';

describe('app.routes', () => {
  it('defines all authentication, status, and role landing routes', () => {
    const paths = routes.map((route) => route.path);

    expect(paths).toEqual([
      '',
      'login',
      'register',
      'verify-email',
      'account-recovery',
      'pending-approval',
      'account-rejected',
      'account-suspended',
      'student',
      'instructor',
      'admin',
      '**',
    ]);
  });

  it('protects guest, verification, status, and role routes with expected guards', () => {
    const byPath = new Map(routes.map((route) => [route.path, route]));

    expect(byPath.get('login')?.canActivate).toEqual([guestGuard]);
    expect(byPath.get('register')?.canActivate).toEqual([guestGuard]);
    expect(byPath.get('verify-email')?.canActivate).toEqual([authGuard]);

    for (const statusPath of [
      'account-recovery',
      'pending-approval',
      'account-rejected',
      'account-suspended',
    ]) {
      expect(byPath.get(statusPath)?.canActivate).toEqual([
        authGuard,
        verifiedEmailGuard,
      ]);
    }

    for (const rolePath of ['student', 'instructor', 'admin'] as const) {
      const route = byPath.get(rolePath);
      expect(route?.data).toEqual({ expectedRole: rolePath });
      expect(route?.canActivate?.slice(0, 3)).toEqual([
        authGuard,
        verifiedEmailGuard,
        approvedAccountGuard,
      ]);
      expect(route?.canActivate?.length).toBe(4);
    }

    expect(byPath.get('**')?.redirectTo).toBe('login');
  });
});
