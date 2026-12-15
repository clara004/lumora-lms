import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../../core/services/auth.service';
import {
  CourseAnnouncement,
  CourseInput,
  CourseModuleItem,
  CourseProgressReport,
  CourseStatus,
  InstructorAssessment,
  InstructorAssignment,
  InstructorCourse,
  InstructorMaterial,
  InstructorWorkspaceService,
} from '../../../../core/services/instructor-workspace.service';

type CourseDetailTab = 'overview' | 'materials' | 'assignments' | 'students' | 'announcements';

@Component({
  selector: 'app-instructor-courses',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './instructor-courses.component.html',
})
export class InstructorCoursesComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly workspace = inject(InstructorWorkspaceService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly courses = signal<InstructorCourse[]>([]);
  readonly selectedCourse = signal<InstructorCourse | null>(null);
  readonly activeTab = signal<CourseDetailTab>('overview');
  readonly search = signal('');
  readonly statusFilter = signal<'all' | CourseStatus>('all');

  readonly materials = signal<InstructorMaterial[]>([]);
  readonly assignments = signal<InstructorAssignment[]>([]);
  readonly assessments = signal<InstructorAssessment[]>([]);
  readonly announcements = signal<CourseAnnouncement[]>([]);
  readonly progressReport = signal<CourseProgressReport | null>(null);

  // Course Create / Edit Modal
  readonly modalOpen = signal(false);
  readonly editingCourseId = signal<string | null>(null);
  readonly formTitle = signal('');
  readonly formCode = signal('');
  readonly formCategory = signal('Computer Science');
  readonly formCredits = signal(3);
  readonly formTerm = signal('Fall 2026');
  readonly formCapacity = signal(60);
  readonly formLevel = signal('Undergraduate');
  readonly formDepartment = signal('Computer Science');
  readonly formSchedule = signal('Mon, Wed • 10:00 AM – 11:30 AM');
  readonly formLocation = signal('Hall 3B');
  readonly formStatus = signal<CourseStatus>('draft');
  readonly formDescription = signal('');
  readonly formObjectivesText = signal('');
  readonly formImageUrl = signal('/assets/student/dashboard-hci.png');
  readonly formModules = signal<CourseModuleItem[]>([]);

  // Announcement form inside Course Detail
  readonly announcementTitle = signal('');
  readonly announcementBody = signal('');
  readonly postingAnnouncement = signal(false);

  // Quick Module addition inside Course Detail
  readonly newModuleTitle = signal('');
  readonly newModuleWeeks = signal('Weeks 1–3');
  readonly newModuleSummary = signal('');

  readonly filteredCourses = computed(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.courses().filter((c) => {
      const matchesStatus = status === 'all' || c.status === status;
      const matchesSearch =
        !term || `${c.title} ${c.code} ${c.category} ${c.term}`.toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  });

  readonly publishedCount = computed(() => this.courses().filter((c) => c.status === 'published').length);
  readonly draftCount = computed(() => this.courses().filter((c) => c.status === 'draft').length);
  readonly archivedCount = computed(() => this.courses().filter((c) => c.status === 'archived').length);

  async ngOnInit(): Promise<void> {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('courseId');
      if (id) {
        void this.openCourse(id);
      } else {
        this.selectedCourse.set(null);
      }
    });

    this.route.queryParamMap.subscribe((params) => {
      if (params.get('create') === '1' && !this.selectedCourse()) {
        this.openCreateModal();
      }
    });

    await this.loadCourses();
  }

  async loadCourses(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) {
      this.error.set('Your session has expired. Please sign in again.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await this.workspace.listMyCourses(uid);
      this.courses.set(list);
      const current = this.selectedCourse();
      if (current) {
        const refreshed = list.find((c) => c.id === current.id) ?? null;
        if (refreshed) this.selectedCourse.set(refreshed);
      }
    } catch {
      this.error.set('Unable to load your courses. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }

  async openCourse(courseId: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const course = await this.workspace.getCourse(courseId);
      if (!course) {
        this.error.set('Course not found or you do not have access.');
        this.selectedCourse.set(null);
        return;
      }
      this.selectedCourse.set(course);
      const [mats, assigns, assess, anns, report] = await Promise.all([
        this.workspace.listMaterials(courseId),
        this.workspace.listAssignments(courseId),
        this.workspace.listAssessments(courseId),
        this.workspace.listAnnouncements(courseId),
        this.workspace.getCourseProgressReport(courseId),
      ]);
      this.materials.set(mats);
      this.assignments.set(assigns);
      this.assessments.set(assess);
      this.announcements.set(anns);
      this.progressReport.set(report);
    } catch {
      this.error.set('Course workspace could not be loaded.');
    } finally {
      this.loading.set(false);
    }
  }

  openCreateModal(): void {
    this.editingCourseId.set(null);
    this.formTitle.set('');
    this.formCode.set('');
    this.formCategory.set('Computer Science');
    this.formCredits.set(3);
    this.formTerm.set('Fall 2026');
    this.formCapacity.set(60);
    this.formLevel.set('Undergraduate');
    this.formDepartment.set('Computer Science');
    this.formSchedule.set('Tues & Thurs • 10:00 AM – 11:30 AM');
    this.formLocation.set('Hall 1');
    this.formStatus.set('draft');
    this.formDescription.set('');
    this.formObjectivesText.set('');
    this.formImageUrl.set('/assets/student/dashboard-hci.png');
    this.formModules.set([
      { id: 'mod-1', title: 'Module 1: Foundations & Overview', weeks: 'Weeks 1–3', summary: 'Core principles and introductory concepts.', status: 'active' },
    ]);
    this.error.set(null);
    this.modalOpen.set(true);
  }

  openEditModal(course: InstructorCourse): void {
    if (course.status === 'archived') return;
    this.editingCourseId.set(course.id);
    this.formTitle.set(course.title);
    this.formCode.set(course.code);
    this.formCategory.set(course.category);
    this.formCredits.set(course.credits);
    this.formTerm.set(course.term);
    this.formCapacity.set(course.capacity);
    this.formLevel.set(course.level);
    this.formDepartment.set(course.department);
    this.formSchedule.set(course.schedule);
    this.formLocation.set(course.location);
    this.formStatus.set(course.status);
    this.formDescription.set(course.description);
    this.formObjectivesText.set(course.learningObjectives.join('\n'));
    this.formImageUrl.set(course.imageUrl);
    this.formModules.set(course.modules.map((m) => ({ ...m })));
    this.error.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    if (!this.saving()) {
      this.modalOpen.set(false);
    }
  }

  addModalModule(): void {
    const nextIdx = this.formModules().length + 1;
    this.formModules.update((list) => [
      ...list,
      {
        id: `mod-${Date.now()}-${nextIdx}`,
        title: `Module ${nextIdx}: New Unit`,
        weeks: `Weeks ${nextIdx * 2 - 1}–${nextIdx * 2}`,
        summary: '',
        status: 'upcoming',
      },
    ]);
  }

  removeModalModule(index: number): void {
    this.formModules.update((list) => list.filter((_, i) => i !== index));
  }

  async saveCourseForm(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);

    const payload: CourseInput = {
      title: this.formTitle(),
      code: this.formCode(),
      description: this.formDescription(),
      status: this.formStatus(),
      credits: Number(this.formCredits()),
      category: this.formCategory(),
      term: this.formTerm(),
      schedule: this.formSchedule(),
      location: this.formLocation(),
      capacity: Number(this.formCapacity()),
      level: this.formLevel(),
      department: this.formDepartment(),
      prerequisites: [],
      learningObjectives: this.formObjectivesText()
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      modules: this.formModules().filter((m) => m.title.trim().length > 0),
      imageUrl: this.formImageUrl(),
    };

    try {
      const editId = this.editingCourseId();
      if (editId) {
        await this.workspace.updateCourse(editId, payload);
        this.notice.set(`Updated course ${payload.code.toUpperCase()}.`);
        this.modalOpen.set(false);
        await this.loadCourses();
        if (this.selectedCourse()?.id === editId) {
          await this.openCourse(editId);
        }
      } else {
        const created = await this.workspace.createCourse(
          uid,
          this.auth.currentUser?.displayName || 'Course Faculty',
          payload
        );
        this.notice.set(`Created course ${created.code} — ${created.title}.`);
        this.modalOpen.set(false);
        await this.loadCourses();
        await this.router.navigate(['/instructor/courses', created.id]);
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Unable to save course.');
    } finally {
      this.saving.set(false);
    }
  }

  async setCourseStatus(course: InstructorCourse, status: CourseStatus): Promise<void> {
    if (status === 'archived' || course.status === 'archived') {
      this.error.set('Only an administrator can archive a course.');
      return;
    }
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.workspace.updateCourse(course.id, { status });
      this.notice.set(`Course ${course.code} is now ${status}.`);
      await this.loadCourses();
      if (this.selectedCourse()?.id === course.id) {
        await this.openCourse(course.id);
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Unable to update course status.');
    }
  }

  async addQuickModule(): Promise<void> {
    const course = this.selectedCourse();
    const title = this.newModuleTitle().trim();
    if (!course || !title) return;

    const updatedModules: CourseModuleItem[] = [
      ...course.modules,
      {
        id: `mod-${Date.now()}`,
        title,
        weeks: this.newModuleWeeks().trim() || 'Upcoming',
        summary: this.newModuleSummary().trim(),
        status: 'upcoming',
      },
    ];

    try {
      await this.workspace.updateCourse(course.id, { modules: updatedModules });
      this.newModuleTitle.set('');
      this.newModuleSummary.set('');
      this.notice.set('Added syllabus module.');
      await this.openCourse(course.id);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not add module.');
    }
  }

  async postAnnouncement(): Promise<void> {
    const course = this.selectedCourse();
    const uid = this.auth.currentUser?.uid;
    if (!course || !uid) return;

    this.postingAnnouncement.set(true);
    this.error.set(null);
    try {
      await this.workspace.createAnnouncement(
        uid,
        this.auth.currentUser?.displayName || 'Instructor',
        course.id,
        this.announcementTitle(),
        this.announcementBody()
      );
      this.announcementTitle.set('');
      this.announcementBody.set('');
      this.notice.set('Announcement published to enrolled students.');
      this.announcements.set(await this.workspace.listAnnouncements(course.id));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not publish announcement.');
    } finally {
      this.postingAnnouncement.set(false);
    }
  }
}
