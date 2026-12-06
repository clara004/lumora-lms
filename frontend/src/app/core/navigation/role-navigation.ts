import { UserRole } from '../models/user.model';

export type NavIcon = 'overview' | 'courses' | 'assignments' | 'grades' | 'users';

export interface NavItem {
  label: string;
  route: string;
  icon: NavIcon;
  exact?: boolean;
}

const ROLE_NAVIGATION_MAP: Record<UserRole, readonly NavItem[]> = {
  student: [
    {
      label: 'Overview',
      route: '/student',
      icon: 'overview',
      exact: true,
    },
    {
      label: 'Courses',
      route: '/student/courses',
      icon: 'courses',
    },
    {
      label: 'Assignments',
      route: '/student/assignments',
      icon: 'assignments',
    },
    {
      label: 'Grades',
      route: '/student/grades',
      icon: 'grades',
    },
  ],
  instructor: [
    {
      label: 'Overview',
      route: '/instructor',
      icon: 'overview',
      exact: true,
    },
    {
      label: 'My Courses',
      route: '/instructor/courses',
      icon: 'courses',
    },
    {
      label: 'Assignments',
      route: '/instructor/assignments',
      icon: 'assignments',
    },
    {
      label: 'Grading',
      route: '/instructor/grading',
      icon: 'grades',
    },
  ],
  admin: [
    {
      label: 'Overview',
      route: '/admin',
      icon: 'overview',
      exact: true,
    },
    {
      label: 'User Approvals',
      route: '/admin/users',
      icon: 'users',
    },
    {
      label: 'Courses',
      route: '/admin/courses',
      icon: 'courses',
    },
  ],
};

export function getNavigationForRole(role: UserRole): readonly NavItem[] {
  return ROLE_NAVIGATION_MAP[role];
}

export function getRoleDisplayLabel(role: UserRole): string {
  switch (role) {
    case 'student':
      return 'Student';
    case 'instructor':
      return 'Instructor';
    case 'admin':
      return 'Administrator';
  }
}
