import { TestBed } from '@angular/core/testing';
import { Timestamp } from '@angular/fire/firestore';

import { UserProfile } from '../../../../core/models/user.model';
import { AdminUsersService } from '../../../../core/services/admin-users.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AdminUsersComponent } from './admin-users.component';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'student-1',
    email: 'student-1@example.com',
    displayName: 'Jane Student',
    role: 'student',
    status: 'pending',
    studentNumber: null,
    institutionalId: 'STU-2026-0001',
    institutionalIdVerified: false,
    institutionalIdVerifiedAt: null,
    institutionalIdVerifiedBy: null,
    registrationPolicyAcceptedAt: null,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    ...overrides,
  };
}

describe('AdminUsersComponent', () => {
  let adminUsersServiceMock: {
    listUsers: ReturnType<typeof vi.fn>;
    approveStudent: ReturnType<typeof vi.fn>;
    rejectStudent: ReturnType<typeof vi.fn>;
    suspendUser: ReturnType<typeof vi.fn>;
    restoreUser: ReturnType<typeof vi.fn>;
    promoteToInstructor: ReturnType<typeof vi.fn>;
    deleteUser: ReturnType<typeof vi.fn>;
    listApprovedStudents: ReturnType<typeof vi.fn>;
    listAssignableCourses: ReturnType<typeof vi.fn>;
    listPendingEnrollmentRequests: ReturnType<typeof vi.fn>;
    listCourseEnrollments: ReturnType<typeof vi.fn>;
    assignStudentToCourse: ReturnType<typeof vi.fn>;
    approveEnrollmentRequest: ReturnType<typeof vi.fn>;
    rejectEnrollmentRequest: ReturnType<typeof vi.fn>;
    removeStudentFromCourse: ReturnType<typeof vi.fn>;
    mapError: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    adminUsersServiceMock = {
      listUsers: vi.fn().mockResolvedValue([makeUser()]),
      approveStudent: vi.fn().mockResolvedValue({
        ok: true,
        uid: 'student-1',
        role: 'student',
        status: 'approved',
        studentNumber: 'LM-2026-00001',
        auditLogId: 'log-1',
      }),
      rejectStudent: vi.fn().mockResolvedValue({
        ok: true,
        uid: 'student-1',
        role: 'student',
        status: 'rejected',
        studentNumber: null,
        auditLogId: 'log-2',
      }),
      suspendUser: vi.fn().mockResolvedValue({
        ok: true,
        uid: 'student-1',
        role: 'student',
        status: 'suspended',
        studentNumber: 'LM-2026-00001',
        auditLogId: 'log-3',
      }),
      restoreUser: vi.fn().mockResolvedValue({
        ok: true,
        uid: 'student-1',
        role: 'student',
        status: 'approved',
        studentNumber: 'LM-2026-00001',
        auditLogId: 'log-4',
      }),
      promoteToInstructor: vi.fn().mockResolvedValue({
        ok: true,
        uid: 'student-1',
        role: 'instructor',
        status: 'approved',
        studentNumber: 'LM-2026-00001',
        auditLogId: 'log-5',
      }),
      deleteUser: vi.fn().mockResolvedValue(undefined),
      listApprovedStudents: vi.fn().mockResolvedValue([makeUser({ status: 'approved' })]),
      listAssignableCourses: vi.fn().mockResolvedValue([{ id: 'course-1', title: 'HCI', code: 'CS-412', capacity: 60 }]),
      listPendingEnrollmentRequests: vi.fn().mockResolvedValue([]),
      listCourseEnrollments: vi.fn().mockResolvedValue([]),
      assignStudentToCourse: vi.fn().mockResolvedValue(undefined),
      approveEnrollmentRequest: vi.fn().mockResolvedValue(undefined),
      rejectEnrollmentRequest: vi.fn().mockResolvedValue(undefined),
      removeStudentFromCourse: vi.fn().mockResolvedValue(undefined),
      mapError: vi.fn().mockReturnValue('Admin operation failed.'),
    };

    await TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        { provide: AdminUsersService, useValue: adminUsersServiceMock },
        { provide: AuthService, useValue: { currentUser: { uid: 'admin-1' } } },
      ],
    }).compileComponents();
  });

  it('loads pending users on init and displays user details', async () => {
    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(adminUsersServiceMock.listUsers).toHaveBeenCalledWith({
      role: 'all',
      status: 'pending',
    });
    expect(fixture.nativeElement.textContent).toContain('Jane Student');
    expect(fixture.nativeElement.textContent).toContain('student-1@example.com');
  });

  it('loads approved students and published course enrollment roster', async () => {
    adminUsersServiceMock.listCourseEnrollments.mockResolvedValueOnce([{
      studentId: 'student-1',
      courseId: 'course-1',
      status: 'active',
      studentName: 'Jane Student',
      studentEmail: 'student-1@example.com',
      assignedBy: 'admin-1',
    }]);
    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(adminUsersServiceMock.listApprovedStudents).toHaveBeenCalledOnce();
    expect(adminUsersServiceMock.listAssignableCourses).toHaveBeenCalledOnce();
    expect(adminUsersServiceMock.listCourseEnrollments).toHaveBeenCalledWith('course-1');
    expect(fixture.nativeElement.textContent).toContain('Course Assignments');
    expect(fixture.nativeElement.textContent).toContain('Jane Student');
  });

  it('assigns the selected student and reloads the course roster', async () => {
    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.assignmentForm.setValue({ studentId: 'student-1', courseId: 'course-1' });

    await component.assignSelectedStudent();

    expect(adminUsersServiceMock.assignStudentToCourse).toHaveBeenCalledWith('student-1', 'course-1');
    expect(adminUsersServiceMock.listCourseEnrollments).toHaveBeenCalledWith('course-1');
    expect(component.assignmentSuccess()).toContain('Assigned Jane Student to HCI');
  });

  it('requires confirmation and institutional ID review checkbox before approving a student with an institutional ID', async () => {
    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const student = component.selectedUser()!;
    component.openConfirmation('approve', student);
    fixture.detectChanges();

    expect(adminUsersServiceMock.approveStudent).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Approve Student Registration');
    expect(fixture.nativeElement.textContent).toContain('STU-2026-0001');

    // Without confirming the institutional ID review checkbox, approval is blocked.
    await component.confirmAction();
    fixture.detectChanges();
    expect(adminUsersServiceMock.approveStudent).not.toHaveBeenCalled();
    expect(component.idReviewError()).toContain('reviewed the institutional ID');

    component.institutionalIdReviewConfirmed.set(true);
    adminUsersServiceMock.listUsers.mockResolvedValueOnce([
      makeUser({
        status: 'approved',
        studentNumber: 'LM-2026-00001',
        institutionalIdVerified: true,
      }),
    ]);

    await component.confirmAction();
    fixture.detectChanges();

    expect(adminUsersServiceMock.approveStudent).toHaveBeenCalledWith('student-1', true);
    expect(component.successMessage()).toContain('LM-2026-00001');
    expect(adminUsersServiceMock.listUsers).toHaveBeenCalledTimes(2);
  });

  it('approves students without an institutional ID without requiring the review checkbox', async () => {
    adminUsersServiceMock.listUsers.mockResolvedValue([makeUser({ institutionalId: null })]);
    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.openConfirmation('approve', component.selectedUser()!);
    await component.confirmAction();

    expect(adminUsersServiceMock.approveStudent).toHaveBeenCalledWith('student-1', false);
  });

  it('enforces a required reason before confirming suspension', async () => {
    const approvedStudent = makeUser({
      status: 'approved',
      studentNumber: 'LM-2026-00001',
    });
    adminUsersServiceMock.listUsers.mockResolvedValue([approvedStudent]);

    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.openConfirmation('suspend', approvedStudent);
    component.confirmationForm.controls.reason.setValue('  ');

    await component.confirmAction();
    expect(component.reasonError()).toContain('at least 3 characters');
    expect(adminUsersServiceMock.suspendUser).not.toHaveBeenCalled();

    component.confirmationForm.controls.reason.setValue('Academic misconduct review');
    await component.confirmAction();

    expect(adminUsersServiceMock.suspendUser).toHaveBeenCalledWith(
      'student-1',
      'Academic misconduct review'
    );
  });

  it('blocks self-suspension and admin suspension in UI permissions', async () => {
    const selfAdmin = makeUser({
      uid: 'admin-1',
      role: 'admin',
      status: 'approved',
    });
    const otherAdmin = makeUser({
      uid: 'admin-2',
      role: 'admin',
      status: 'approved',
    });
    adminUsersServiceMock.listUsers.mockResolvedValue([selfAdmin, otherAdmin]);

    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();

    const component = fixture.componentInstance;
    expect(component.canSuspend(selfAdmin)).toBe(false);
    expect(component.canPromote(selfAdmin)).toBe(false);
    expect(component.canDelete(selfAdmin)).toBe(false);
    expect(component.canSuspend(otherAdmin)).toBe(false);
    expect(component.canDelete(otherAdmin)).toBe(false);
  });

  it('approves pending enrollment requests and deletes non-admin user profiles', async () => {
    const request = {
      studentId: 'student-1',
      courseId: 'course-1',
      courseTitle: 'HCI',
      courseCode: 'CS-412',
      studentName: 'Jane Student',
      studentEmail: 'student-1@example.com',
      status: 'pending',
      createdAt: null,
    };
    adminUsersServiceMock.listPendingEnrollmentRequests.mockResolvedValue([request]);

    const fixture = TestBed.createComponent(AdminUsersComponent);
    await fixture.whenStable();
    const component = fixture.componentInstance;

    await component.approveEnrollmentRequest(request);
    expect(adminUsersServiceMock.approveEnrollmentRequest).toHaveBeenCalledWith('course-1', 'student-1');

    component.openConfirmation('delete', makeUser());
    await component.confirmAction();
    expect(adminUsersServiceMock.deleteUser).toHaveBeenCalledWith('student-1');
    expect(adminUsersServiceMock.listApprovedStudents).toHaveBeenCalledTimes(3);

    await component.removeEnrollment({
      studentId: 'student-1',
      courseId: 'course-1',
      status: 'active',
      studentName: 'Jane Student',
      studentEmail: 'student-1@example.com',
      assignedBy: 'admin-1',
    });
    expect(adminUsersServiceMock.removeStudentFromCourse).toHaveBeenCalledWith('course-1', 'student-1');
  });
});
