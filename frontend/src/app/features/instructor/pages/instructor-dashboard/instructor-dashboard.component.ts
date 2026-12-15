import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../../../core/services/auth.service';
import {
  GradingQueueRow,
  InstructorAssessment,
  InstructorAssignment,
  InstructorCourse,
  InstructorWorkspaceService,
} from '../../../../core/services/instructor-workspace.service';

interface PendingGradingSummary {
  course: InstructorCourse;
  assignment: InstructorAssignment | InstructorAssessment;
  pendingCount: number;
  submittedCount: number;
  enrolledCount: number;
}

@Component({
  selector: 'app-instructor-dashboard',
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './instructor-dashboard.component.html',
})
export class InstructorDashboardComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly workspace = inject(InstructorWorkspaceService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly courses = signal<InstructorCourse[]>([]);
  readonly totalEnrolled = signal(0);
  readonly pendingQueue = signal<PendingGradingSummary[]>([]);
  readonly upcomingDeadlines = signal<Array<{ courseCode: string; assignment: InstructorAssignment | InstructorAssessment }>>([]);
  readonly today = new Date();

  readonly firstName = computed(() => {
    const raw = this.auth.currentUser?.displayName?.trim() || 'Instructor';
    return raw.startsWith('Dr.') || raw.startsWith('Prof.') ? raw : raw.split(' ')[0];
  });

  readonly publishedCourses = computed(() =>
    this.courses().filter((c) => c.status === 'published')
  );

  readonly draftCourses = computed(() =>
    this.courses().filter((c) => c.status === 'draft')
  );

  readonly totalPendingSubmissions = computed(() =>
    this.pendingQueue().reduce((sum, item) => sum + item.pendingCount, 0)
  );

  async ngOnInit(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) {
      this.error.set('Your session has expired. Please sign in again.');
      this.loading.set(false);
      return;
    }

    try {
      const myCourses = await this.workspace.listMyCourses(uid);
      this.courses.set(myCourses);

      const perCourse = await Promise.all(
        myCourses.map(async (course) => {
          const [enrollments, assignments, assessments] = await Promise.all([
            this.workspace.listCourseEnrollments(course.id),
            this.workspace.listAssignments(course.id),
            this.workspace.listAssessments(course.id),
          ]);
          const activities = [...assignments, ...assessments].filter((item) => item.status === 'published' || item.status === 'closed');
          const queues = await Promise.all(
            activities.map(async (assignment) => ({
              assignment,
              rows: await this.workspace.listAssignmentGradingQueue(course.id, assignment),
            }))
          );
          return { course, enrollments, assignments, assessments, queues };
        })
      );

      const enrolledTotal = perCourse.reduce((sum, c) => sum + c.enrollments.length, 0);
      this.totalEnrolled.set(enrolledTotal);

      const queueSummaries: PendingGradingSummary[] = [];
      const deadlines: Array<{ courseCode: string; assignment: InstructorAssignment | InstructorAssessment }> = [];

      for (const entry of perCourse) {
        for (const a of [...entry.assignments, ...entry.assessments]) {
          if (a.status === 'published' && a.dueAt && a.dueAt.toDate().getTime() > Date.now()) {
            deadlines.push({ courseCode: entry.course.code, assignment: a });
          }
        }
        for (const q of entry.queues) {
          const pendingCount = q.rows.filter(
            (r: GradingQueueRow) =>
              (r.submissionStatus === 'submitted' || r.submissionStatus === 'late') &&
              r.gradeStatus !== 'published'
          ).length;
          const submittedCount = q.rows.filter(
            (r: GradingQueueRow) =>
              r.submissionStatus === 'submitted' ||
              r.submissionStatus === 'late' ||
              r.submissionStatus === 'graded'
          ).length;
          if (pendingCount > 0 || submittedCount > 0) {
            queueSummaries.push({
              course: entry.course,
              assignment: q.assignment,
              pendingCount,
              submittedCount,
              enrolledCount: entry.enrollments.length,
            });
          }
        }
      }

      queueSummaries.sort((a, b) => b.pendingCount - a.pendingCount);
      deadlines.sort(
        (a, b) =>
          (a.assignment.dueAt?.toDate().getTime() ?? 0) -
          (b.assignment.dueAt?.toDate().getTime() ?? 0)
      );

      this.pendingQueue.set(queueSummaries.slice(0, 6));
      this.upcomingDeadlines.set(deadlines.slice(0, 5));
    } catch {
      this.error.set('Your instructor dashboard could not be loaded. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }
}
