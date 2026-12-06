import { Routes } from '@angular/router';

import { approvedAccountGuard } from './core/guards/approved-account.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { roleGuard } from './core/guards/role.guard';
import { verifiedEmailGuard } from './core/guards/verified-email.guard';
import { AccountRecoveryComponent } from './features/auth/pages/account-recovery/account-recovery.component';
import { AccountRejectedComponent } from './features/auth/pages/account-rejected/account-rejected.component';
import { AccountSuspendedComponent } from './features/auth/pages/account-suspended/account-suspended.component';
import { LoginComponent } from './features/auth/pages/login/login.component';
import { PendingApprovalComponent } from './features/auth/pages/pending-approval/pending-approval.component';
import { RegisterComponent } from './features/auth/pages/register/register.component';
import { VerifyEmailComponent } from './features/auth/pages/verify-email/verify-email.component';
import { WelcomeComponent } from './features/auth/pages/welcome/welcome.component';
import { RolePortalComponent } from './features/portal/pages/role-portal/role-portal.component';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: WelcomeComponent,
    title: 'Lumora LMS',
  },
  {
    path: 'login',
    component: LoginComponent,
    canActivate: [guestGuard],
    title: 'Sign In | Lumora LMS',
  },
  {
    path: 'register',
    component: RegisterComponent,
    canActivate: [guestGuard],
    title: 'Student Registration | Lumora LMS',
  },
  {
    path: 'verify-email',
    component: VerifyEmailComponent,
    canActivate: [authGuard],
    title: 'Verify Email | Lumora LMS',
  },
  {
    path: 'account-recovery',
    component: AccountRecoveryComponent,
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Account Setup | Lumora LMS',
  },
  {
    path: 'pending-approval',
    component: PendingApprovalComponent,
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Pending Approval | Lumora LMS',
  },
  {
    path: 'account-rejected',
    component: AccountRejectedComponent,
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Access Denied | Lumora LMS',
  },
  {
    path: 'account-suspended',
    component: AccountSuspendedComponent,
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Account Suspended | Lumora LMS',
  },
  {
    path: 'student',
    component: RolePortalComponent,
    data: { expectedRole: 'student' },
    canActivate: [
      authGuard,
      verifiedEmailGuard,
      approvedAccountGuard,
      roleGuard(['student']),
    ],
    title: 'Student Portal | Lumora LMS',
  },
  {
    path: 'instructor',
    component: RolePortalComponent,
    data: { expectedRole: 'instructor' },
    canActivate: [
      authGuard,
      verifiedEmailGuard,
      approvedAccountGuard,
      roleGuard(['instructor']),
    ],
    title: 'Instructor Portal | Lumora LMS',
  },
  {
    path: 'admin',
    component: RolePortalComponent,
    data: { expectedRole: 'admin' },
    canActivate: [
      authGuard,
      verifiedEmailGuard,
      approvedAccountGuard,
      roleGuard(['admin']),
    ],
    title: 'Admin Portal | Lumora LMS',
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
