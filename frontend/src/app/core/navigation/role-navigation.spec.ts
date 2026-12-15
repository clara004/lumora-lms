import { getNavigationForRole, getRoleDisplayLabel } from './role-navigation';

describe('role-navigation', () => {
  it('returns expected student navigation items', () => {
    const items = getNavigationForRole('student');
    expect(items.map((item) => item.label)).toEqual([
      'Dashboard',
      'Explore Courses',
      'My Courses',
      'Assignments',
      'Grades & Progress',
      'My Profile',
    ]);
    expect(items.map((item) => item.route)).toEqual([
      '/student',
      '/student/courses',
      '/student/my-courses',
      '/student/assignments',
      '/student/grades',
      '/student/profile',
    ]);
    expect(items[0].exact).toBe(true);
  });

  it('returns expected instructor navigation items', () => {
    const items = getNavigationForRole('instructor');
    expect(items.map((item) => item.label)).toEqual([
      'Overview',
      'My Courses',
      'Course Materials',
      'Assignments',
      'Grading',
    ]);
    expect(items.map((item) => item.route)).toEqual([
      '/instructor',
      '/instructor/courses',
      '/instructor/materials',
      '/instructor/assignments',
      '/instructor/grading',
    ]);
  });

  it('returns expected admin navigation items', () => {
    const items = getNavigationForRole('admin');
    expect(items.map((item) => item.label)).toEqual([
      'Overview',
      'User Approvals',
      'Courses',
    ]);
    expect(items.map((item) => item.route)).toEqual([
      '/admin',
      '/admin/users',
      '/admin/courses',
    ]);
  });

  it('maps roles to readable display labels', () => {
    expect(getRoleDisplayLabel('student')).toBe('Student');
    expect(getRoleDisplayLabel('instructor')).toBe('Instructor');
    expect(getRoleDisplayLabel('admin')).toBe('Administrator');
  });
});
