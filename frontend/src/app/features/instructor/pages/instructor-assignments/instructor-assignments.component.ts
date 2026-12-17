import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AuthService } from '../../../../core/services/auth.service';
import { DeadlineHighlightDirective } from '../../../../shared/directives/deadline-highlight.directive';
import { StatusLabelPipe } from '../../../../shared/pipes/status-label.pipe';
import {
  AssessmentQuestion,
  AssessmentType,
  AssignmentStatus,
  InstructorAssessment,
  InstructorAssignment,
  InstructorCourse,
  InstructorWorkspaceService,
} from '../../../../core/services/instructor-workspace.service';

@Component({
  selector: 'app-instructor-assignments',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, RouterLink, DeadlineHighlightDirective, StatusLabelPipe],
  templateUrl: './instructor-assignments.component.html',
})
export class InstructorAssignmentsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly workspace = inject(InstructorWorkspaceService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly activeMode = signal<'assignments' | 'assessments'>('assignments');
  readonly courses = signal<InstructorCourse[]>([]);
  readonly selectedCourseId = signal<string>('');
  readonly assignments = signal<InstructorAssignment[]>([]);
  readonly assessments = signal<InstructorAssessment[]>([]);
  readonly statusFilter = signal<'all' | AssignmentStatus>('all');
  readonly search = signal('');

  // Assignment Modal
  readonly assignModalOpen = signal(false);
  readonly editingAssignId = signal<string | null>(null);
  readonly assignmentForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(150)]],
    description: ['', [Validators.maxLength(5000)]],
    maxPoints: [20, [Validators.required, Validators.min(1), Validators.max(1000)]],
    weightPercent: [15, [Validators.required, Validators.min(0), Validators.max(100)]],
    dueDateIso: ['', [Validators.required]],
    status: ['published' as AssignmentStatus, [Validators.required]],
    latePolicy: ['10% deduction per 24h past deadline', [Validators.maxLength(500)]],
    rubricText: ['', [Validators.maxLength(3000)]],
  });

  // Assessment (Quiz / Exam) Modal
  readonly assessModalOpen = signal(false);
  readonly editingAssessId = signal<string | null>(null);
  readonly assessmentForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(150)]],
    assessmentType: ['quiz' as AssessmentType, [Validators.required]],
    durationMinutes: [30, [Validators.required, Validators.min(1), Validators.max(300)]],
    maxPoints: [20, [Validators.required, Validators.min(1), Validators.max(1000)]],
    dueDateIso: ['', [Validators.required]],
    status: ['published' as AssignmentStatus, [Validators.required]],
    description: ['', [Validators.maxLength(5000)]],
  });
  readonly qQuestions = signal<AssessmentQuestion[]>([]);

  readonly filteredAssignments = computed(() => {
    const q = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.assignments().filter((a) => {
      const okStatus = status === 'all' || a.status === status;
      const okSearch = !q || `${a.title} ${a.description}`.toLowerCase().includes(q);
      return okStatus && okSearch;
    });
  });

  readonly filteredAssessments = computed(() => {
    const q = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.assessments().filter((a) => {
      const okStatus = status === 'all' || a.status === status;
      const okSearch = !q || `${a.title} ${a.description}`.toLowerCase().includes(q);
      return okStatus && okSearch;
    });
  });

  readonly publishedCount = computed(
    () =>
      this.assignments().filter((a) => a.status === 'published').length +
      this.assessments().filter((a) => a.status === 'published').length
  );

  readonly draftCount = computed(
    () =>
      this.assignments().filter((a) => a.status === 'draft').length +
      this.assessments().filter((a) => a.status === 'draft').length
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
      const qCourse = this.route.snapshot.queryParamMap.get('courseId');
      const initialCourse = myCourses.find((c) => c.id === qCourse)?.id ?? myCourses[0]?.id ?? '';
      this.selectedCourseId.set(initialCourse);

      if (initialCourse) {
        await this.loadItems(initialCourse);
      }
      if (this.route.snapshot.queryParamMap.get('create') === '1' && initialCourse) {
        this.openCreateAssignment();
      }
    } catch {
      this.error.set('Could not load assignments and assessments.');
    } finally {
      this.loading.set(false);
    }
  }

  async onCourseChange(courseId: string): Promise<void> {
    this.selectedCourseId.set(courseId);
    if (courseId) {
      await this.loadItems(courseId);
    } else {
      this.assignments.set([]);
      this.assessments.set([]);
    }
  }

  async loadItems(courseId: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [assigns, assess] = await Promise.all([
        this.workspace.listAssignments(courseId),
        this.workspace.listAssessments(courseId),
      ]);
      this.assignments.set(assigns);
      this.assessments.set(assess);
    } catch {
      this.error.set('Assignments and assessments could not be loaded.');
    } finally {
      this.loading.set(false);
    }
  }

  openCreateAssignment(): void {
    this.editingAssignId.set(null);
    this.error.set(null);
    this.assignmentForm.controls.maxPoints.enable();
    this.assignmentForm.reset({
      title: '',
      description: '',
      maxPoints: 20,
      weightPercent: 15,
      dueDateIso: this.defaultFutureIso(7),
      status: 'published',
      latePolicy: '10% deduction per 24h past deadline',
      rubricText: 'Clarity & Completeness (50%)\nTechnical Accuracy (50%)',
    });
    this.assignModalOpen.set(true);
  }

  openEditAssignment(item: InstructorAssignment): void {
    this.editingAssignId.set(item.id);
    this.error.set(null);
    this.assignmentForm.controls.maxPoints.disable();
    this.assignmentForm.reset({
      title: item.title,
      description: item.description,
      maxPoints: item.maxPoints,
      weightPercent: item.weightPercent,
      dueDateIso: item.dueAt ? this.toDatetimeLocal(item.dueAt.toDate()) : this.defaultFutureIso(7),
      status: item.status,
      latePolicy: item.latePolicy,
      rubricText: item.rubric.join('\n'),
    });
    this.assignModalOpen.set(true);
  }

  async saveAssignment(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    const courseId = this.selectedCourseId();
    if (!uid || !courseId) return;
    if (this.assignmentForm.invalid || !this.assignmentForm.controls.title.value.trim()) {
      this.assignmentForm.markAllAsTouched();
      this.error.set('Please complete all required assignment fields (*) before saving.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    const val = this.assignmentForm.getRawValue();

    try {
      await this.workspace.saveAssignment(
        uid,
        courseId,
        {
          title: val.title,
          description: val.description,
          maxPoints: Number(val.maxPoints),
          dueDateIso: val.dueDateIso,
          status: val.status,
          assessmentType: 'assignment',
          weightPercent: Number(val.weightPercent),
          latePolicy: val.latePolicy,
          rubric: val.rubricText.split('\n').map((r) => r.trim()).filter(Boolean),
        },
        this.editingAssignId() ?? undefined
      );
      this.notice.set(this.editingAssignId() ? 'Assignment updated.' : 'Assignment created.');
      this.assignModalOpen.set(false);
      await this.loadItems(courseId);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Unable to save assignment.');
    } finally {
      this.saving.set(false);
    }
  }

  async closeAssignment(item: InstructorAssignment): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    try {
      await this.workspace.saveAssignment(
        uid,
        item.courseId,
        {
          title: item.title,
          description: item.description,
          maxPoints: item.maxPoints,
          dueDateIso: item.dueAt ? this.toDatetimeLocal(item.dueAt.toDate()) : this.defaultFutureIso(1),
          status: 'closed',
          assessmentType: item.assessmentType,
          weightPercent: item.weightPercent,
          latePolicy: item.latePolicy,
          rubric: item.rubric,
        },
        item.id
      );
      this.notice.set(`Closed "${item.title}".`);
      await this.loadItems(item.courseId);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Unable to close assignment.');
    }
  }

  openCreateAssessment(): void {
    this.editingAssessId.set(null);
    this.error.set(null);
    this.assessmentForm.controls.maxPoints.enable();
    this.assessmentForm.reset({
      title: '',
      assessmentType: 'quiz',
      durationMinutes: 30,
      maxPoints: 10,
      dueDateIso: this.defaultFutureIso(7),
      status: 'published',
      description: '',
    });
    this.qQuestions.set([
      {
        id: `q-${Date.now()}`,
        prompt: 'Sample question 1',
        questionType: 'mcq',
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: 'Option A',
        points: 10,
      },
    ]);
    this.assessModalOpen.set(true);
  }

  openEditAssessment(item: InstructorAssessment): void {
    this.editingAssessId.set(item.id);
    this.error.set(null);
    this.assessmentForm.controls.maxPoints.disable();
    this.assessmentForm.reset({
      title: item.title,
      assessmentType: item.assessmentType,
      durationMinutes: item.durationMinutes,
      maxPoints: item.maxPoints,
      dueDateIso: item.dueAt ? this.toDatetimeLocal(item.dueAt.toDate()) : this.defaultFutureIso(7),
      status: item.status,
      description: item.description,
    });
    this.qQuestions.set(item.questions.map((q) => ({ ...q, options: [...q.options] })));
    this.assessModalOpen.set(true);
  }

  addQuestion(): void {
    if (this.qQuestions().length >= 3) {
      this.error.set('Assessments support up to 3 questions.');
      return;
    }
    const idx = this.qQuestions().length + 1;
    this.qQuestions.update((list) => [
      ...list,
      {
        id: `q-${Date.now()}-${idx}`,
        prompt: `Question ${idx}`,
        questionType: 'mcq',
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: 'Option A',
        points: 5,
      },
    ]);
  }

  removeQuestion(index: number): void {
    this.qQuestions.update((list) => list.filter((_, i) => i !== index));
  }

  questionPointsSum(): number {
    return this.qQuestions().reduce((sum, q) => sum + (Number(q.points) || 0), 0);
  }

  async saveAssessment(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    const courseId = this.selectedCourseId();
    if (!uid || !courseId) return;
    if (this.assessmentForm.invalid || !this.assessmentForm.controls.title.value.trim()) {
      this.assessmentForm.markAllAsTouched();
      this.error.set('Please complete all required assessment fields (*) before saving.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    const val = this.assessmentForm.getRawValue();

    try {
      await this.workspace.saveAssessment(
        uid,
        courseId,
        {
          title: val.title,
          description: val.description,
          assessmentType: val.assessmentType,
          durationMinutes: Number(val.durationMinutes),
          maxPoints: Number(val.maxPoints),
          dueDateIso: val.dueDateIso,
          status: val.status,
          questions: this.qQuestions().filter((q) => q.prompt.trim().length > 0),
        },
        this.editingAssessId() ?? undefined
      );
      this.notice.set(this.editingAssessId() ? 'Assessment updated.' : 'Assessment created.');
      this.assessModalOpen.set(false);
      this.activeMode.set('assessments');
      await this.loadItems(courseId);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Unable to save assessment.');
    } finally {
      this.saving.set(false);
    }
  }

  private defaultFutureIso(daysAhead: number): string {
    const d = new Date(Date.now() + daysAhead * 86400000);
    return this.toDatetimeLocal(d);
  }

  private toDatetimeLocal(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}
