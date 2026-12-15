import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AuthService } from '../../../../core/services/auth.service';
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
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './instructor-assignments.component.html',
})
export class InstructorAssignmentsComponent implements OnInit {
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
  readonly aTitle = signal('');
  readonly aDescription = signal('');
  readonly aMaxPoints = signal(20);
  readonly aWeight = signal(15);
  readonly aDueDate = signal('');
  readonly aStatus = signal<AssignmentStatus>('published');
  readonly aLatePolicy = signal('10% deduction per 24h past deadline');
  readonly aRubricText = signal('');

  // Assessment (Quiz / Exam) Modal
  readonly assessModalOpen = signal(false);
  readonly editingAssessId = signal<string | null>(null);
  readonly qTitle = signal('');
  readonly qType = signal<AssessmentType>('quiz');
  readonly qDuration = signal(30);
  readonly qMaxPoints = signal(20);
  readonly qDueDate = signal('');
  readonly qStatus = signal<AssignmentStatus>('published');
  readonly qDescription = signal('');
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
    this.aTitle.set('');
    this.aDescription.set('');
    this.aMaxPoints.set(20);
    this.aWeight.set(15);
    this.aDueDate.set(this.defaultFutureIso(7));
    this.aStatus.set('published');
    this.aLatePolicy.set('10% deduction per 24h past deadline');
    this.aRubricText.set('Clarity & Completeness (50%)\nTechnical Accuracy (50%)');
    this.assignModalOpen.set(true);
  }

  openEditAssignment(item: InstructorAssignment): void {
    this.editingAssignId.set(item.id);
    this.aTitle.set(item.title);
    this.aDescription.set(item.description);
    this.aMaxPoints.set(item.maxPoints);
    this.aWeight.set(item.weightPercent);
    this.aDueDate.set(item.dueAt ? this.toDatetimeLocal(item.dueAt.toDate()) : this.defaultFutureIso(7));
    this.aStatus.set(item.status);
    this.aLatePolicy.set(item.latePolicy);
    this.aRubricText.set(item.rubric.join('\n'));
    this.assignModalOpen.set(true);
  }

  async saveAssignment(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    const courseId = this.selectedCourseId();
    if (!uid || !courseId) return;

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);

    try {
      await this.workspace.saveAssignment(
        uid,
        courseId,
        {
          title: this.aTitle(),
          description: this.aDescription(),
          maxPoints: Number(this.aMaxPoints()),
          dueDateIso: this.aDueDate(),
          status: this.aStatus(),
          assessmentType: 'assignment',
          weightPercent: Number(this.aWeight()),
          latePolicy: this.aLatePolicy(),
          rubric: this.aRubricText().split('\n').map((r) => r.trim()).filter(Boolean),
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
    this.qTitle.set('');
    this.qType.set('quiz');
    this.qDuration.set(30);
    this.qMaxPoints.set(20);
    this.qDueDate.set(this.defaultFutureIso(7));
    this.qStatus.set('published');
    this.qDescription.set('');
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
    this.qTitle.set(item.title);
    this.qType.set(item.assessmentType);
    this.qDuration.set(item.durationMinutes);
    this.qMaxPoints.set(item.maxPoints);
    this.qDueDate.set(item.dueAt ? this.toDatetimeLocal(item.dueAt.toDate()) : this.defaultFutureIso(7));
    this.qStatus.set(item.status);
    this.qDescription.set(item.description);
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

  async saveAssessment(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    const courseId = this.selectedCourseId();
    if (!uid || !courseId) return;

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);

    try {
      await this.workspace.saveAssessment(
        uid,
        courseId,
        {
          title: this.qTitle(),
          description: this.qDescription(),
          assessmentType: this.qType(),
          durationMinutes: Number(this.qDuration()),
          maxPoints: Number(this.qMaxPoints()),
          dueDateIso: this.qDueDate(),
          status: this.qStatus(),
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
