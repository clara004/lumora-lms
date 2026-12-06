import { Routes } from '@angular/router';

import { approvedAccountGuard } from './core/guards/approved-account.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { roleGuard } from './core/guards/role.guard';
import { verifiedEmailGuard } from './core/guards/verified-email.guard';
import { AdminUsersComponent } from './features/admin/pages/admin-users/admin-users.component';
import { AccountRecoveryComponent } from './features/auth/pages/account-recovery/account-recovery.component';
import { AccountRejectedComponent } from './features/auth/pages/account-rejected/account-rejected.component';
import { AccountSuspendedComponent } from './features/auth/pages/account-suspended/account-suspended.component';
import { LoginComponent } from './features/auth/pages/login/login.component';
import { PendingApprovalComponent } from './features/auth/pages/pending-approval/pending-approval.component';
import { RegisterComponent } from './features/auth/pages/register/register.component';
import { VerifyEmailComponent } from './features/auth/pages/verify-email/verify-email.component';
import { WelcomeComponent } from './features/auth/pages/welcome/welcome.component';
import { RolePortalComponent } from './features/portal/pages/role-portal/role-portal.component';
import { SectionPlaceholderComponent } from './features/portal/pages/section-placeholder/section-placeholder.component';
import { DashboardShellComponent } from './shared/components/dashboard-shell/dashboard-shell.component';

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
    component: DashboardShellComponent,
    data: { expectedRole: 'student' },
    canActivate: [
      authGuard,
      verifiedEmailGuard,
      approvedAccountGuard,
      roleGuard(['student']),
    ],
    children: [
      {
        path: '',
        pathMatch: 'full',
        component: RolePortalComponent,
        data: { pageTitle: 'Overview' },
        title: 'Student Overview | Lumora LMS',
      },
      {
        path: 'courses',
        component: SectionPlaceholderComponent,
        data: {
          pageTitle: 'Courses',
          eyebrow: 'Student Workspace',
          description:
            'Published course catalog and enrolled course materials will appear here in a later phase.',
        },
        title: 'Student Courses | Lumora LMS',
      },
      {
        path: 'assignments',
        component: SectionPlaceholderComponent,
        data: {
          pageTitle: 'Assignments',
          eyebrow: 'Student Workspace',
          description:
            'Course assignments and submission status will appear here in a later phase.',
        },
        title: 'Student Assignments | Lumora LMS',
      },
      {
        path: 'grades',
        component: SectionPlaceholderComponent,
        data: {
          pageTitle: 'Grades',
          eyebrow: 'Student Workspace',
          description:
            'Published assignment grades and instructor feedback will appear here in a later phase.',
        },
        title: 'Student Grades | Lumora LMS',
      },
    ],
  },
  {
    path: 'instructor',
    component: DashboardShellComponent,
    data: { expectedRole: 'instructor' },
    canActivate: [
      authGuard,
      verifiedEmailGuard,
      approvedAccountGuard,
      roleGuard(['instructor']),
    ],
    children: [
      {
        path: '',
        pathMatch: 'full',
        component: RolePortalComponent,
        data: { pageTitle: 'Overview' },
        title: 'Instructor Overview | Lumora LMS',
      },
      {
        path: 'courses',
        component: SectionPlaceholderComponent,
        data: {
          pageTitle: 'My Courses',
          eyebrow: 'Instructor Workspace',
          description:
            'Assigned courses and course materials management will appear here in a later phase.',
        },
        title: 'Instructor Courses | Lumora LMS',
      },
      {
        path: 'assignments',
        component: SectionPlaceholderComponent,
        data: {
          pageTitle: 'Assignments',
          eyebrow: 'Instructor Workspace',
          description:
            'Assignment creation, deadlines, and attachments will appear here in a later phase.',
        },
        title: 'Instructor Assignments | Lumora LMS',
      },
      {
        path: 'grading',
        component: SectionPlaceholderComponent,
        data: {
          pageTitle: 'Grading',
          eyebrow: 'Instructor Workspace',
          description:
            'Student submissions review and grade publishing will appear here in a later phase.',
        },
        title: 'Instructor Grading | Lumora LMS',
      },
    ],
  },
  {
    path: 'admin',
    component: DashboardShellComponent,
    data: { expectedRole: 'admin' },
    canActivate: [
      authGuard,
      verifiedEmailGuard,
      approvedAccountGuard,
      roleGuard(['admin']),
    ],
    children: [
      {
        path: '',
        pathMatch: 'full',
        component: RolePortalComponent,
        data: { pageTitle: 'Overview' },
        title: 'Admin Overview | Lumora LMS',
      },
      {
        path: 'users',
        component: AdminUsersComponent,
        data: {
          pageTitle: 'User Approvals',
        },
        title: 'Admin User Approvals | Lumora LMS',
      },
      {
        path: 'courses',
        component: SectionPlaceholderComponent,
        data: {
          pageTitle: 'Courses',
          eyebrow: 'Admin Workspace',
          description:
            'Course provisioning and instructor assignments will appear here in a later phase.',
        },
        title: 'Admin Courses | Lumora LMS',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
