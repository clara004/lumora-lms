import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../../../core/services/auth.service';
import { STUDENT_STORAGE } from '../../../../core/services/student-storage.service';
import { FileSizePipe } from '../../../../shared/pipes/file-size.pipe';
import { StatusLabelPipe } from '../../../../shared/pipes/status-label.pipe';
import {
  GradingQueueRow,
  InstructorAssessment,
  InstructorAssignment,
  InstructorCourse,
  InstructorWorkspaceService,
} from '../../../../core/services/instructor-workspace.service';

type QueueFilter = 'all' | 'awaiting' | 'graded' | 'late' | 'missing';

@Component({
  selector: 'app-instructor-grading',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, FileSizePipe, StatusLabelPipe],
  templateUrl: './instructor-grading.component.html',
})
export class InstructorGradingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly workspace = inject(InstructorWorkspaceService);
  private readonly storage = inject(STUDENT_STORAGE);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly courses = signal<InstructorCourse[]>([]);
  readonly selectedCourseId = signal<string>('');
  readonly assignments = signal<Array<InstructorAssignment | InstructorAssessment>>([]);
  readonly selectedAssignmentId = signal<string>('');
  readonly queue = signal<GradingQueueRow[]>([]);

  readonly filter = signal<QueueFilter>('all');
  readonly search = signal('');
  readonly selectedRow = signal<GradingQueueRow | null>(null);
  readonly scorePreview = signal<number>(0);

  readonly gradeForm = this.fb.nonNullable.group({
    score: [0, [Validators.required, Validators.min(0)]],
    feedback: ['', [Validators.maxLength(5000)]],
  });

  readonly selectedAssignment = computed(
    () => this.assignments().find((a) => a.id === this.selectedAssignmentId()) ?? null
  );

  readonly stats = computed(() => {
    const rows = this.queue();
    const submitted = rows.filter(
      (r) => r.submissionStatus === 'submitted' || r.submissionStatus === 'late' || r.submissionStatus === 'graded'
    ).length;
    const awaiting = rows.filter(
      (r) => (r.submissionStatus === 'submitted' || r.submissionStatus === 'late') && r.gradeStatus !== 'published'
    ).length;
    const graded = rows.filter((r) => r.gradeStatus === 'published').length;
    return { enrolled: rows.length, submitted, awaiting, graded };
  });

  readonly filteredRows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.queue().filter((r) => {
      const okFilter =
        f === 'all' ||
        (f === 'awaiting' && (r.submissionStatus === 'submitted' || r.submissionStatus === 'late') && r.gradeStatus !== 'published') ||
        (f === 'graded' && r.gradeStatus === 'published') ||
        (f === 'late' && r.submissionStatus === 'late') ||
        (f === 'missing' && r.submissionStatus === 'missing');
      const okSearch =
        !q || `${r.displayName} ${r.email} ${r.studentNumber ?? ''}`.toLowerCase().includes(q);
      return okFilter && okSearch;
    });
  });

  readonly livePercent = computed(() => {
    const max = this.selectedAssignment()?.maxPoints ?? this.selectedRow()?.maxPoints ?? 0;
    if (!max) return 0;
    return Math.round((Number(this.scorePreview()) / max) * 100);
  });

  readonly liveLetter = computed(() => {
    const pct = this.livePercent();
    if (pct >= 93) return 'A';
    if (pct >= 90) return 'A-';
    if (pct >= 87) return 'B+';
    if (pct >= 83) return 'B';
    if (pct >= 80) return 'B-';
    if (pct >= 75) return 'C+';
    if (pct >= 70) return 'C';
    if (pct >= 60) return 'D';
    return 'F';
  });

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
      const qCourse = this.route.snapshot.queryParamMap.get('courseId');
      const initialCourseId = myCourses.find((c) => c.id === qCourse)?.id ?? myCourses[0]?.id ?? '';
      this.selectedCourseId.set(initialCourseId);

      if (initialCourseId) {
        const qAssign = this.route.snapshot.queryParamMap.get('assignmentId');
        await this.loadAssignmentsForCourse(initialCourseId, qAssign);
      }
    } catch {
      this.error.set('Grading console could not be loaded.');
    } finally {
      this.loading.set(false);
    }
  }

  async onCourseChange(courseId: string): Promise<void> {
    this.selectedCourseId.set(courseId);
    this.selectedRow.set(null);
    await this.loadAssignmentsForCourse(courseId, null);
  }

  async loadAssignmentsForCourse(courseId: string, preferredAssignmentId: string | null): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [assignments, assessments] = await Promise.all([
        this.workspace.listAssignments(courseId), this.workspace.listAssessments(courseId),
      ]);
      const list = [...assignments, ...assessments];
      this.assignments.set(list);
      const targetId =
        (preferredAssignmentId && list.find((a) => a.id === preferredAssignmentId)?.id) ??
        list[0]?.id ??
        '';
      this.selectedAssignmentId.set(targetId);
      if (targetId) {
        await this.loadQueue(courseId, list.find((a) => a.id === targetId)!);
      } else {
        this.queue.set([]);
        this.selectedRow.set(null);
      }
    } catch {
      this.error.set('Could not load course assignments.');
    } finally {
      this.loading.set(false);
    }
  }

  async onAssignmentChange(assignmentId: string): Promise<void> {
    this.selectedAssignmentId.set(assignmentId);
    const assignment = this.assignments().find((a) => a.id === assignmentId);
    if (assignment) {
      this.loading.set(true);
      try {
        await this.loadQueue(this.selectedCourseId(), assignment);
      } finally {
        this.loading.set(false);
      }
    }
  }

  private async loadQueue(courseId: string, assignment: InstructorAssignment | InstructorAssessment): Promise<void> {
    const prevStudent = this.selectedRow()?.studentId ?? null;
    const rows = await this.workspace.listAssignmentGradingQueue(courseId, assignment);
    this.queue.set(rows);
    const match = (prevStudent ? rows.find((r) => r.studentId === prevStudent) : undefined) ?? rows[0] ?? null;
    this.selectStudent(match);
  }

  selectStudent(row: GradingQueueRow | null): void {
    this.selectedRow.set(row);
    this.notice.set(null);
    this.error.set(null);
    const maxPoints = this.selectedAssignment()?.maxPoints ?? row?.maxPoints ?? 1000;
    this.gradeForm.controls.score.setValidators([Validators.required, Validators.min(0), Validators.max(maxPoints)]);
    this.gradeForm.controls.score.updateValueAndValidity();
    if (row) {
      const score = row.score ?? 0;
      this.scorePreview.set(score);
      this.gradeForm.reset({ score, feedback: row.feedback });
    }
  }

  onScoreChange(): void {
    this.scorePreview.set(Number(this.gradeForm.controls.score.value) || 0);
  }

  formatAssessmentAnswers(value: string): string {
    try {
      const answers = JSON.parse(value) as unknown;
      if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return value;
      return Object.entries(answers).map(([questionId, answer]) => `${questionId}: ${String(answer)}`).join('\n');
    } catch {
      return value;
    }
  }

  insertSnippet(text: string): void {
    const current = this.gradeForm.controls.feedback.value.trim();
    this.gradeForm.controls.feedback.setValue(current ? `${current}\n${text}` : text);
  }

  async downloadAttachment(file: { storagePath: string; fileName: string }): Promise<void> {
    try { await this.storage.downloadFile(file.storagePath, file.fileName); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Attachment download failed.'); }
  }

  async saveEvaluation(publish: boolean): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    const assignment = this.selectedAssignment();
    const row = this.selectedRow();
    if (!uid || !assignment || !row) return;
    if (this.gradeForm.invalid) {
      this.gradeForm.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    const { score, feedback } = this.gradeForm.getRawValue();

    try {
      await this.workspace.saveGrade(
        uid,
        assignment.courseId,
        assignment.id,
        row.studentId,
        assignment.maxPoints,
        Number(score),
        feedback,
        publish,
        row.gradeCreatedAt,
        assignment.activityType
      );
      this.notice.set(
        publish
          ? `Published grade (${score}/${assignment.maxPoints}) for ${row.displayName}.`
          : `Saved draft evaluation for ${row.displayName}.`
      );
      await this.loadQueue(assignment.courseId, assignment);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Unable to save grade.');
    } finally {
      this.saving.set(false);
    }
  }

  exportCsv(): void {
    const assignment = this.selectedAssignment();
    if (!assignment) return;
    const headers = ['Student Name', 'Email', 'Student Number', 'Submission Status', 'Score', 'Max Points', 'Grade Status'];
    const lines = this.queue().map((r) => [
      `"${r.displayName.replace(/"/g, '""')}"`,
      `"${r.email.replace(/"/g, '""')}"`,
      `"${r.studentNumber ?? ''}"`,
      r.submissionStatus,
      r.score ?? '',
      r.maxPoints,
      r.gradeStatus,
    ].join(','));
    const csv = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${assignment.title.toLowerCase().replace(/\s+/g, '-')}-grades.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
