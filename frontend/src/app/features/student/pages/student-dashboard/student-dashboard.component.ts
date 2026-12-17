import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, UpperCasePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { StudentAssignment, StudentCourse, StudentCourseProgress, StudentLearningService } from '../../../../core/services/student-learning.service';

@Component({
  selector: 'app-student-dashboard', standalone: true,
  imports: [DatePipe, UpperCasePipe, RouterLink],
  templateUrl: './student-dashboard.component.html', styleUrl: './student-dashboard.component.scss',
})
export class StudentDashboardComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly learning = inject(StudentLearningService);
  readonly courses = signal<StudentCourse[]>([]);
  readonly assignments = signal<StudentAssignment[]>([]);
  readonly grades = signal<Record<string, unknown>[]>([]);
  readonly courseProgress = signal<StudentCourseProgress[]>([]);
  readonly today = new Date();
  readonly completedCredits = computed(() => this.courses().reduce((sum, course) =>
    sum + (this.progressFor(course.id)?.completionStatus === 'Completed' ? course.credits : 0), 0));
  progressFor(courseId: string): StudentCourseProgress | null {
    return this.courseProgress().find((progress) => progress.courseId === courseId) ?? null;
  }
  courseImage(course: StudentCourse): string {
    if (course.imageUrl) return course.imageUrl;
    if (course.code === 'CS-412') return '/assets/student/dashboard-hci.png';
    if (course.code === 'CS-301') return '/assets/student/dashboard-algorithms.png';
    if (course.code === 'CS-340') return '/assets/student/dashboard-database.png';
    return '/assets/student/dashboard-hci.png';
  }
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly name = computed(() => this.auth.currentUser?.displayName?.split(' ')[0] || 'Student');
  readonly upcoming = computed(() => this.assignments().filter((a) => a.status === 'published' && !a.submission?.['submittedAt']).slice(0, 3));
  readonly average = computed(() => {
    const grades = this.grades().filter((g) => typeof g['score'] === 'number' && typeof g['maxPoints'] === 'number');
    if (!grades.length) return null;
    return Math.round(grades.reduce((sum, g) => sum + Number(g['score']) / Number(g['maxPoints']) * 100, 0) / grades.length);
  });

  async ngOnInit(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) { this.error.set('Your session has expired. Please sign in again.'); this.loading.set(false); return; }
    try {
      const courses = await this.learning.listMyCourses(uid);
      const [assignments, assessments, grades, progress] = await Promise.all([
        this.learning.listAssignments(uid, courses), this.learning.listAssessments(uid, courses),
        this.learning.listPublishedGrades(uid), this.learning.getStudentProgress(uid, courses),
      ]);
      this.courses.set(courses); this.assignments.set([...assignments, ...assessments]);
      this.grades.set(grades); this.courseProgress.set(progress);
    } catch (error) {
      console.error('Student dashboard load failed:', error);
      const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
      this.error.set(`Your dashboard could not be loaded. Check your connection and try again.${detail}`);
    }
    finally { this.loading.set(false); }
  }
}
