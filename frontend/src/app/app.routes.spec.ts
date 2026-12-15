import { routes } from './app.routes';
import { approvedAccountGuard } from './core/guards/approved-account.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { verifiedEmailGuard } from './core/guards/verified-email.guard';
import { getNavigationForRole } from './core/navigation/role-navigation';
import { DashboardShellComponent } from './shared/components/dashboard-shell/dashboard-shell.component';
import { AdminCoursesComponent } from './features/admin/pages/admin-courses/admin-courses.component';

describe('app.routes', () => {
  it('defines all authentication, status, and role shell routes', () => {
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

  it('protects guest, verification, status, and parent role shell routes with expected guards', async () => {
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
      expect(route?.loadComponent).toBeDefined();
      expect(await route?.loadComponent?.()).toBe(DashboardShellComponent);
      expect(route?.data).toEqual({ expectedRole: rolePath });
      expect(route?.canActivate?.slice(0, 3)).toEqual([
        authGuard,
        verifiedEmailGuard,
        approvedAccountGuard,
      ]);
      expect(route?.canActivate?.length).toBe(4);
      expect(route?.children?.length).toBeGreaterThan(0);
    }

    expect(byPath.get('**')?.redirectTo).toBe('login');
  });

  it('defines a child route for every role navigation link so no sidebar link hits wildcard', () => {
    const byPath = new Map(routes.map((route) => [route.path, route]));

    for (const role of ['student', 'instructor', 'admin'] as const) {
      const parentRoute = byPath.get(role);
      const childPaths = new Set(
        (parentRoute?.children ?? []).map((child) =>
          child.path ? `/${role}/${child.path}` : `/${role}`
        )
      );

      for (const navItem of getNavigationForRole(role)) {
        expect(childPaths.has(navItem.route)).toBe(true);
      }
    }
  });

  it('routes the protected admin courses link to the course lifecycle page', async () => {
    const admin = routes.find((route) => route.path === 'admin');
    const courses = admin?.children?.find((route) => route.path === 'courses');
    expect(courses?.loadComponent).toBeDefined();
    expect(await courses?.loadComponent?.()).toBe(AdminCoursesComponent);
  });
});
