import { Routes } from '@angular/router';

import { approvedAccountGuard } from './core/guards/approved-account.guard';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { roleGuard } from './core/guards/role.guard';
import { verifiedEmailGuard } from './core/guards/verified-email.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./features/auth/pages/welcome/welcome.component').then(m => m.WelcomeComponent),
    title: 'Lumora LMS',
  },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/pages/login/login.component').then(m => m.LoginComponent),
    canActivate: [guestGuard],
    title: 'Sign In | Lumora LMS',
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/pages/register/register.component').then(m => m.RegisterComponent),
    canActivate: [guestGuard],
    title: 'Student Registration | Lumora LMS',
  },
  {
    path: 'verify-email',
    loadComponent: () => import('./features/auth/pages/verify-email/verify-email.component').then(m => m.VerifyEmailComponent),
    canActivate: [authGuard],
    title: 'Verify Email | Lumora LMS',
  },
  {
    path: 'account-recovery',
    loadComponent: () => import('./features/auth/pages/account-recovery/account-recovery.component').then(m => m.AccountRecoveryComponent),
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Account Setup | Lumora LMS',
  },
  {
    path: 'pending-approval',
    loadComponent: () => import('./features/auth/pages/pending-approval/pending-approval.component').then(m => m.PendingApprovalComponent),
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Pending Approval | Lumora LMS',
  },
  {
    path: 'account-rejected',
    loadComponent: () => import('./features/auth/pages/account-rejected/account-rejected.component').then(m => m.AccountRejectedComponent),
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Access Denied | Lumora LMS',
  },
  {
    path: 'account-suspended',
    loadComponent: () => import('./features/auth/pages/account-suspended/account-suspended.component').then(m => m.AccountSuspendedComponent),
    canActivate: [authGuard, verifiedEmailGuard],
    title: 'Account Suspended | Lumora LMS',
  },
  {
    path: 'student',
    loadComponent: () => import('./shared/components/dashboard-shell/dashboard-shell.component').then(m => m.DashboardShellComponent),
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
        loadComponent: () => import('./features/student/pages/student-dashboard/student-dashboard.component').then(m => m.StudentDashboardComponent),
        data: { pageTitle: 'Dashboard' },
        title: 'Student Overview | Lumora LMS',
      },
      {
        path: 'courses',
        loadComponent: () => import('./features/student/pages/student-courses/student-courses.component').then(m => m.StudentCoursesComponent),
        data: { pageTitle: 'Explore Courses', studentCourseMode: 'catalog' },
        title: 'Student Courses | Lumora LMS',
      },
      { path: 'courses/:courseId', loadComponent: () => import('./features/student/pages/student-courses/student-courses.component').then(m => m.StudentCoursesComponent), data: { pageTitle: 'Course Details', studentCourseMode: 'catalog' }, title: 'Course Details | Lumora LMS' },
      { path: 'my-courses', loadComponent: () => import('./features/student/pages/student-courses/student-courses.component').then(m => m.StudentCoursesComponent), data: { pageTitle: 'My Courses', studentCourseMode: 'mine' }, title: 'My Courses | Lumora LMS' },
      { path: 'my-courses/:courseId', loadComponent: () => import('./features/student/pages/student-courses/student-courses.component').then(m => m.StudentCoursesComponent), data: { pageTitle: 'Course Workspace', studentCourseMode: 'mine' }, title: 'Course Workspace | Lumora LMS' },
      {
        path: 'assignments',
        loadComponent: () => import('./features/student/pages/student-assignments/student-assignments.component').then(m => m.StudentAssignmentsComponent),
        data: { pageTitle: 'Assignments' },
        title: 'Student Assignments | Lumora LMS',
      },
      {
        path: 'grades',
        loadComponent: () => import('./features/student/pages/student-grades/student-grades.component').then(m => m.StudentGradesComponent),
        data: { pageTitle: 'Grades & Progress' },
        title: 'Student Grades | Lumora LMS',
      },
      { path: 'profile', loadComponent: () => import('./features/student/pages/student-profile/student-profile.component').then(m => m.StudentProfileComponent), data: { pageTitle: 'My Profile' }, title: 'My Profile | Lumora LMS' },
    ],
  },
  {
    path: 'instructor',
    loadComponent: () => import('./shared/components/dashboard-shell/dashboard-shell.component').then(m => m.DashboardShellComponent),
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
        loadComponent: () => import('./features/portal/pages/role-portal/role-portal.component').then(m => m.RolePortalComponent),
        data: { pageTitle: 'Overview' },
        title: 'Instructor Overview | Lumora LMS',
      },
      {
        path: 'courses',
        loadComponent: () => import('./features/portal/pages/section-placeholder/section-placeholder.component').then(m => m.SectionPlaceholderComponent),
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
        loadComponent: () => import('./features/portal/pages/section-placeholder/section-placeholder.component').then(m => m.SectionPlaceholderComponent),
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
        loadComponent: () => import('./features/portal/pages/section-placeholder/section-placeholder.component').then(m => m.SectionPlaceholderComponent),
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
    loadComponent: () => import('./shared/components/dashboard-shell/dashboard-shell.component').then(m => m.DashboardShellComponent),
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
        loadComponent: () => import('./features/portal/pages/role-portal/role-portal.component').then(m => m.RolePortalComponent),
        data: { pageTitle: 'Overview' },
        title: 'Admin Overview | Lumora LMS',
      },
      {
        path: 'users',
        loadComponent: () => import('./features/admin/pages/admin-users/admin-users.component').then(m => m.AdminUsersComponent),
        data: {
          pageTitle: 'User Approvals',
        },
        title: 'Admin User Approvals | Lumora LMS',
      },
      {
        path: 'courses',
        loadComponent: () => import('./features/portal/pages/section-placeholder/section-placeholder.component').then(m => m.SectionPlaceholderComponent),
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
