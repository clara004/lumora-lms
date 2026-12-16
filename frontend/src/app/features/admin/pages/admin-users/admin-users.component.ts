import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  USER_ROLES,
  USER_STATUSES,
  UserProfile,
  UserRole,
  UserStatus,
} from '../../../../core/models/user.model';
import { getRoleDisplayLabel } from '../../../../core/navigation/role-navigation';
import {
  AdminUsersService,
  AssignableCourse,
  CourseEnrollment,
  CourseEnrollmentRequest,
} from '../../../../core/services/admin-users.service';
import { AuthService } from '../../../../core/services/auth.service';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { SurfaceCardComponent } from '../../../../shared/components/surface-card/surface-card.component';
import { StatusLabelPipe } from '../../../../shared/pipes/status-label.pipe';

export type PendingAdminActionType =
  | 'approve'
  | 'reject'
  | 'suspend'
  | 'restore'
  | 'promote'
  | 'delete';

export interface PendingAdminConfirmation {
  type: PendingAdminActionType;
  user: UserProfile;
  title: string;
  description: string;
  confirmLabel: string;
  reasonRequired: boolean;
  isDestructive: boolean;
}

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    PageHeaderComponent,
    SurfaceCardComponent,
    EmptyStateComponent,
    StatusLabelPipe,
  ],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.scss',
})
export class AdminUsersComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminUsersService = inject(AdminUsersService);
  private readonly authService = inject(AuthService);

  readonly roleOptions = USER_ROLES;
  readonly statusOptions = USER_STATUSES;

  readonly selectedRoleFilter = signal<UserRole | 'all'>('all');
  readonly selectedStatusFilter = signal<UserStatus | 'all'>('pending');
  readonly searchQuery = signal<string>('');

  readonly users = signal<UserProfile[]>([]);
  readonly selectedUser = signal<UserProfile | null>(null);
  readonly pendingConfirmation = signal<PendingAdminConfirmation | null>(null);
  readonly institutionalIdReviewConfirmed = signal(false);
  readonly idReviewError = signal<string | null>(null);
  readonly reasonError = signal<string | null>(null);

  readonly confirmationForm = this.fb.nonNullable.group({
    reason: ['', [Validators.maxLength(500)]],
  });

  readonly isLoading = signal<boolean>(false);
  readonly isMutating = signal<boolean>(false);
  readonly loadError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly assignableStudents = signal<UserProfile[]>([]);
  readonly assignableCourses = signal<AssignableCourse[]>([]);
  readonly courseEnrollments = signal<CourseEnrollment[]>([]);
  readonly pendingEnrollmentRequests = signal<CourseEnrollmentRequest[]>([]);
  readonly assignmentForm = this.fb.nonNullable.group({
    studentId: ['', [Validators.required]],
    courseId: ['', [Validators.required]],
  });
  readonly assignmentLoading = signal(false);
  readonly assignmentSaving = signal(false);
  readonly assignmentError = signal<string | null>(null);
  readonly assignmentSuccess = signal<string | null>(null);

  readonly selectedAssignmentCourse = computed(() => {
    const id = this.assignmentForm.controls.courseId.value;
    return this.assignableCourses().find((c) => c.id === id) ?? null;
  });

  readonly activeEnrollmentCount = computed(
    () => this.courseEnrollments().filter((e) => e.status === 'active').length
  );

  readonly currentAdminUid = computed(() => this.authService.currentUser?.uid ?? null);

  readonly filteredUsers = computed(() => {
    const term = this.searchQuery().trim().toLowerCase();
    const list = this.users();
    if (!term) {
      return list;
    }

    return list.filter(
      (user) =>
        user.displayName.toLowerCase().includes(term) ||
        user.email.toLowerCase().includes(term) ||
        (user.institutionalId?.toLowerCase().includes(term) ?? false) ||
        (user.studentNumber?.toLowerCase().includes(term) ?? false)
    );
  });

  readonly statusSummary = computed(() => {
    const list = this.users();
    return {
      total: list.length,
      pending: list.filter((u) => u.status === 'pending').length,
      approved: list.filter((u) => u.status === 'approved').length,
      rejected: list.filter((u) => u.status === 'rejected').length,
      suspended: list.filter((u) => u.status === 'suspended').length,
    };
  });

  async ngOnInit(): Promise<void> {
    await Promise.all([this.loadUsers(), this.loadAssignmentOptions()]);
  }

  async loadAssignmentOptions(): Promise<void> {
    this.assignmentLoading.set(true);
    this.assignmentError.set(null);
    try {
      const [students, courses] = await Promise.all([
        this.adminUsersService.listApprovedStudents(),
        this.adminUsersService.listAssignableCourses(),
      ]);
      this.assignableStudents.set(students);
      this.assignableCourses.set(courses);
      const selectedCourseId = this.assignmentForm.controls.courseId.value || courses[0]?.id || '';
      this.assignmentForm.controls.courseId.setValue(selectedCourseId);
      const [requests] = await Promise.all([
        this.adminUsersService.listPendingEnrollmentRequests(courses),
        selectedCourseId ? this.loadCourseEnrollments(selectedCourseId) : Promise.resolve(),
      ]);
      this.pendingEnrollmentRequests.set(requests);
      if (!selectedCourseId) {
        this.courseEnrollments.set([]);
      }
    } catch (error) {
      this.assignmentError.set(this.adminUsersService.mapError(error));
    } finally {
      this.assignmentLoading.set(false);
    }
  }

  async onAssignmentCourseChange(courseId: string): Promise<void> {
    this.assignmentForm.controls.courseId.setValue(courseId);
    this.assignmentSuccess.set(null);
    if (!courseId) {
      this.courseEnrollments.set([]);
      return;
    }
    await this.loadCourseEnrollments(courseId);
  }

  async assignSelectedStudent(): Promise<void> {
    if (this.assignmentForm.invalid) {
      this.assignmentForm.markAllAsTouched();
      return;
    }
    const { studentId, courseId } = this.assignmentForm.getRawValue();
    if (!studentId || !courseId || this.assignmentSaving()) return;

    this.assignmentSaving.set(true);
    this.assignmentError.set(null);
    this.assignmentSuccess.set(null);
    try {
      await this.adminUsersService.assignStudentToCourse(studentId, courseId);
      const student = this.assignableStudents().find((candidate) => candidate.uid === studentId);
      const course = this.assignableCourses().find((candidate) => candidate.id === courseId);
      this.assignmentSuccess.set(
        `Assigned ${student?.displayName || student?.email || studentId} to ${course?.title || courseId}.`,
      );
      await this.loadCourseEnrollments(courseId);
    } catch (error) {
      this.assignmentError.set(this.adminUsersService.mapError(error));
    } finally {
      this.assignmentSaving.set(false);
    }
  }

  async approveEnrollmentRequest(req: CourseEnrollmentRequest): Promise<void> {
    if (this.assignmentSaving()) return;
    this.assignmentSaving.set(true);
    this.assignmentError.set(null);
    this.assignmentSuccess.set(null);
    try {
      await this.adminUsersService.approveEnrollmentRequest(req.courseId, req.studentId);
      this.assignmentSuccess.set(`Approved enrollment request for ${req.studentName} in ${req.courseCode}.`);
      await this.loadAssignmentOptions();
    } catch (error) {
      this.assignmentError.set(this.adminUsersService.mapError(error));
    } finally {
      this.assignmentSaving.set(false);
    }
  }

  async rejectEnrollmentRequest(req: CourseEnrollmentRequest): Promise<void> {
    if (this.assignmentSaving()) return;
    this.assignmentSaving.set(true);
    this.assignmentError.set(null);
    this.assignmentSuccess.set(null);
    try {
      await this.adminUsersService.rejectEnrollmentRequest(req.courseId, req.studentId);
      this.assignmentSuccess.set(`Rejected enrollment request for ${req.studentName} in ${req.courseCode}.`);
      this.pendingEnrollmentRequests.update((list) =>
        list.filter((item) => !(item.courseId === req.courseId && item.studentId === req.studentId))
      );
    } catch (error) {
      this.assignmentError.set(this.adminUsersService.mapError(error));
    } finally {
      this.assignmentSaving.set(false);
    }
  }

  async removeEnrollment(enrollment: CourseEnrollment): Promise<void> {
    if (enrollment.status !== 'active' || this.assignmentSaving()) return;
    this.assignmentSaving.set(true);
    this.assignmentError.set(null);
    this.assignmentSuccess.set(null);
    try {
      await this.adminUsersService.removeStudentFromCourse(enrollment.courseId, enrollment.studentId);
      this.assignmentSuccess.set(`Removed ${enrollment.studentName} from the course roster.`);
      await this.loadCourseEnrollments(enrollment.courseId);
    } catch (error) {
      this.assignmentError.set(this.adminUsersService.mapError(error));
    } finally {
      this.assignmentSaving.set(false);
    }
  }

  private async loadCourseEnrollments(courseId: string): Promise<void> {
    this.assignmentLoading.set(true);
    this.assignmentError.set(null);
    try {
      this.courseEnrollments.set(await this.adminUsersService.listCourseEnrollments(courseId));
    } catch (error) {
      this.assignmentError.set(this.adminUsersService.mapError(error));
    } finally {
      this.assignmentLoading.set(false);
    }
  }

  async loadUsers(): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set(null);

    const previouslySelectedUid = this.selectedUser()?.uid ?? null;

    try {
      const results = await this.adminUsersService.listUsers({
        role: this.selectedRoleFilter(),
        status: this.selectedStatusFilter(),
      });
      this.users.set(results);

      if (previouslySelectedUid) {
        const refreshedSelection =
          results.find((u) => u.uid === previouslySelectedUid) ?? null;
        this.selectedUser.set(refreshedSelection);
      } else if (results.length > 0) {
        this.selectedUser.set(results[0]);
      } else {
        this.selectedUser.set(null);
      }
    } catch (error) {
      this.loadError.set(this.adminUsersService.mapError(error));
    } finally {
      this.isLoading.set(false);
    }
  }

  async onFilterChange(): Promise<void> {
    this.pendingConfirmation.set(null);
    await this.loadUsers();
  }

  async onQuickFilterPending(): Promise<void> {
    this.selectedRoleFilter.set('all');
    this.selectedStatusFilter.set('pending');
    this.searchQuery.set('');
    this.pendingConfirmation.set(null);
    await this.loadUsers();
  }

  async onShowAllUsers(): Promise<void> {
    this.selectedRoleFilter.set('all');
    this.selectedStatusFilter.set('all');
    this.searchQuery.set('');
    this.pendingConfirmation.set(null);
    await this.loadUsers();
  }

  selectUser(user: UserProfile): void {
    this.selectedUser.set(user);
    this.pendingConfirmation.set(null);
    this.actionError.set(null);
    this.reasonError.set(null);
    this.idReviewError.set(null);
    this.institutionalIdReviewConfirmed.set(false);
  }

  getRoleLabel(role: UserRole): string {
    return getRoleDisplayLabel(role);
  }

  isSelf(user: UserProfile): boolean {
    const adminUid = this.currentAdminUid();
    return Boolean(adminUid && user.uid === adminUid);
  }

  canApprove(user: UserProfile): boolean {
    return (user.role === 'student' || user.role === 'instructor') && user.status === 'pending';
  }

  canReject(user: UserProfile): boolean {
    return (user.role === 'student' || user.role === 'instructor') && user.status === 'pending';
  }

  canSuspend(user: UserProfile): boolean {
    return (
      user.status === 'approved' &&
      user.role !== 'admin' &&
      !this.isSelf(user)
    );
  }

  canRestore(user: UserProfile): boolean {
    return user.status === 'suspended';
  }

  canPromote(user: UserProfile): boolean {
    return (
      user.role === 'student' &&
      user.status === 'approved' &&
      !this.isSelf(user)
    );
  }

  canDelete(user: UserProfile): boolean {
    return user.role !== 'admin' && !this.isSelf(user);
  }

  openConfirmation(type: PendingAdminActionType, user: UserProfile): void {
    this.actionError.set(null);
    this.successMessage.set(null);
    this.confirmationForm.reset({ reason: '' });
    this.reasonError.set(null);
    this.idReviewError.set(null);
    this.institutionalIdReviewConfirmed.set(false);

    const isInstructor = user.role === 'instructor';
    switch (type) {
      case 'approve':
        this.pendingConfirmation.set({
          type,
          user,
          title: isInstructor ? 'Approve Instructor Registration' : 'Approve Student Registration',
          description: isInstructor
            ? user.institutionalId
              ? `Review the applicant's faculty ID against university records. Approval will verify that ID and grant Instructor Workspace access.`
              : `Approving ${user.displayName || user.email} will grant Instructor Workspace access.`
            : user.institutionalId
              ? `Review the applicant's student ID against university records. Approval will mark that ID reviewed, allocate a unique student number, and grant student portal access.`
              : `Approving ${user.displayName || user.email} will allocate a unique student number and grant student portal access. No institutional ID was supplied for review.`,
          confirmLabel: 'Confirm Approval',
          reasonRequired: false,
          isDestructive: false,
        });
        break;
      case 'reject':
        this.pendingConfirmation.set({
          type,
          user,
          title: isInstructor ? 'Reject Instructor Registration' : 'Reject Student Registration',
          description: `Rejecting ${user.displayName || user.email} denies access to Lumora. Rejected accounts cannot be restored automatically.`,
          confirmLabel: 'Confirm Rejection',
          reasonRequired: false,
          isDestructive: true,
        });
        break;
      case 'suspend':
        this.pendingConfirmation.set({
          type,
          user,
          title: 'Suspend Account',
          description: `Suspending ${user.displayName || user.email} immediately revokes access to protected Lumora portals and records a suspension reason.`,
          confirmLabel: 'Confirm Suspension',
          reasonRequired: true,
          isDestructive: true,
        });
        break;
      case 'restore':
        this.pendingConfirmation.set({
          type,
          user,
          title: 'Restore Suspended Account',
          description: `Restoring ${user.displayName || user.email} returns their account to approved status while preserving their role and student number.`,
          confirmLabel: 'Confirm Restore',
          reasonRequired: false,
          isDestructive: false,
        });
        break;
      case 'promote':
        this.pendingConfirmation.set({
          type,
          user,
          title: 'Promote Student to Instructor',
          description: `Promoting ${user.displayName || user.email} changes their role to Instructor and preserves their historical student number.`,
          confirmLabel: 'Confirm Promotion',
          reasonRequired: false,
          isDestructive: false,
        });
        break;
      case 'delete':
        this.pendingConfirmation.set({
          type,
          user,
          title: 'Delete User Profile',
          description: `Deleting ${user.displayName || user.email} permanently removes their Lumora profile and immediately revokes all portal access.`,
          confirmLabel: 'Delete User Account',
          reasonRequired: false,
          isDestructive: true,
        });
        break;
    }
  }

  cancelConfirmation(): void {
    if (!this.isMutating()) {
      this.pendingConfirmation.set(null);
      this.confirmationForm.reset({ reason: '' });
      this.reasonError.set(null);
      this.idReviewError.set(null);
      this.institutionalIdReviewConfirmed.set(false);
    }
  }

  async confirmAction(): Promise<void> {
    const pending = this.pendingConfirmation();
    if (!pending || this.isMutating()) {
      return;
    }

    if (
      pending.type === 'approve' &&
      pending.user.institutionalId &&
      !this.institutionalIdReviewConfirmed()
    ) {
      this.idReviewError.set(
        'Confirm that you reviewed the institutional ID against university records.'
      );
      return;
    }

    const trimmedReason = this.confirmationForm.controls.reason.value.trim();
    if (pending.reasonRequired && trimmedReason.length < 3) {
      this.reasonError.set('Please enter a suspension reason (at least 3 characters).');
      return;
    }
    if (trimmedReason.length > 500) {
      this.reasonError.set('Reason must be 500 characters or fewer.');
      return;
    }

    this.reasonError.set(null);
    this.idReviewError.set(null);
    this.actionError.set(null);
    this.successMessage.set(null);
    this.isMutating.set(true);

    try {
      let result;
      switch (pending.type) {
        case 'approve':
          result = await this.adminUsersService.approveStudent(
            pending.user.uid,
            Boolean(pending.user.institutionalId && this.institutionalIdReviewConfirmed())
          );
          if (pending.user.role === 'instructor') {
            this.successMessage.set(
              `Approved instructor ${pending.user.displayName || pending.user.email} and granted Instructor Workspace access.`
            );
          } else {
            this.successMessage.set(
              `Approved ${pending.user.displayName || pending.user.email}${pending.user.institutionalId ? ', reviewed the institutional ID, and' : ' and'} assigned student number ${result.studentNumber}.`
            );
          }
          break;
        case 'reject':
          await this.adminUsersService.rejectStudent(pending.user.uid, trimmedReason, pending.user.role);
          this.successMessage.set(
            `Rejected registration for ${pending.user.displayName || pending.user.email}.`
          );
          break;
        case 'suspend':
          await this.adminUsersService.suspendUser(pending.user.uid, trimmedReason);
          this.successMessage.set(
            `Suspended account for ${pending.user.displayName || pending.user.email}.`
          );
          break;
        case 'restore':
          await this.adminUsersService.restoreUser(pending.user.uid, trimmedReason);
          this.successMessage.set(
            `Restored approved status for ${pending.user.displayName || pending.user.email}.`
          );
          break;
        case 'promote':
          await this.adminUsersService.promoteToInstructor(
            pending.user.uid,
            trimmedReason
          );
          this.successMessage.set(
            `Promoted ${pending.user.displayName || pending.user.email} to Instructor.`
          );
          break;
        case 'delete':
          await this.adminUsersService.deleteUser(pending.user.uid);
          this.successMessage.set(
            `Deleted profile for ${pending.user.displayName || pending.user.email}.`
          );
          this.selectedUser.set(null);
          break;
      }

      this.pendingConfirmation.set(null);
      this.confirmationForm.reset({ reason: '' });
      this.institutionalIdReviewConfirmed.set(false);
      await Promise.all([this.loadUsers(), this.loadAssignmentOptions()]);
    } catch (error) {
      this.actionError.set(this.adminUsersService.mapError(error));
    } finally {
      this.isMutating.set(false);
    }
  }
}
