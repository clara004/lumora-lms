import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';

import { AdminCourse, AdminCourseInput, AdminCourseStatus, AdminCoursesService, InstructorAssignmentOption } from '../../../../core/services/admin-courses.service';
import { AuthService } from '../../../../core/services/auth.service';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { SurfaceCardComponent } from '../../../../shared/components/surface-card/surface-card.component';

@Component({
  selector: 'app-admin-courses',
  standalone: true,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, PageHeaderComponent, SurfaceCardComponent],
  templateUrl: './admin-courses.component.html',
  styleUrl: './admin-courses.component.scss',
})
export class AdminCoursesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(AdminCoursesService);
  private readonly auth = inject(AuthService);

  readonly courses = signal<AdminCourse[]>([]);
  readonly instructors = signal<InstructorAssignmentOption[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly editorOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly search = signal('');
  readonly statusFilter = signal<'all' | AdminCourseStatus>('all');

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(150)]],
    code: ['', [Validators.required, Validators.maxLength(32)]],
    description: ['', [Validators.required, Validators.maxLength(5000)]],
    status: ['draft' as 'draft' | 'published', Validators.required],
    credits: [3, [Validators.required, Validators.min(0), Validators.max(30), Validators.pattern(/^\d+$/)]],
    category: ['Computer Science', [Validators.maxLength(80)]],
    term: ['', [Validators.maxLength(80)]],
    department: ['', [Validators.maxLength(120)]],
    level: ['Undergraduate', [Validators.maxLength(80)]],
    capacity: [60, [Validators.required, Validators.min(1), Validators.max(2000), Validators.pattern(/^\d+$/)]],
    schedule: ['', [Validators.maxLength(150)]],
    location: ['', [Validators.maxLength(150)]],
    imageUrl: ['', [Validators.maxLength(500)]],
    instructorName: ['', [Validators.maxLength(120)]],
    instructorIds: this.fb.control<string[]>([], { nonNullable: true }),
  });

  readonly visibleCourses = computed(() => {
    const query = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.courses().filter((course) =>
      (status === 'all' || course.status === status)
      && (!query || `${course.title} ${course.code} ${course.category} ${course.term}`.toLowerCase().includes(query)),
    );
  });
  readonly counts = computed(() => ({
    total: this.courses().length,
    published: this.courses().filter((course) => course.status === 'published').length,
    draft: this.courses().filter((course) => course.status === 'draft').length,
    archived: this.courses().filter((course) => course.status === 'archived').length,
  }));

  async ngOnInit(): Promise<void> { await this.loadCourses(); }

  async loadCourses(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [courses, instructors] = await Promise.all([this.service.listCourses(), this.service.listInstructors()]);
      this.courses.set(courses);
      this.instructors.set(instructors);
    }
    catch (error) { this.error.set(this.service.mapError(error)); }
    finally { this.loading.set(false); }
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset({
      title: '', code: '', description: '', status: 'draft', credits: 3, category: 'Computer Science', instructorIds: [],
      term: '', department: '', level: 'Undergraduate', capacity: 60, schedule: '', location: '', imageUrl: '', instructorName: '',
    });
    this.notice.set(null);
    this.error.set(null);
    this.editorOpen.set(true);
  }

  openEdit(course: AdminCourse): void {
    if (course.status === 'archived') return;
    this.editingId.set(course.id);
    this.form.reset({
      title: course.title, code: course.code, description: course.description, status: course.status,
      credits: course.credits, category: course.category, term: course.term, department: course.department,
      level: course.level, capacity: course.capacity || 1, schedule: course.schedule, location: course.location,
      imageUrl: course.imageUrl, instructorName: course.instructorName,
      instructorIds: course.instructorIds,
    });
    this.notice.set(null);
    this.error.set(null);
    this.editorOpen.set(true);
  }

  closeEditor(): void { if (!this.saving()) this.editorOpen.set(false); }

  toggleInstructor(uid: string, checked: boolean): void {
    const current = this.form.controls.instructorIds.value;
    if (checked && !current.includes(uid) && current.length >= 1) {
      this.error.set('Assign one instructor per course.');
      return;
    }
    const next = checked ? [...new Set([...current, uid])] : current.filter((value) => value !== uid);
    this.form.controls.instructorIds.setValue(next);
    this.error.set(null);
  }

  async saveCourse(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.saving()) return;
    if (this.form.invalid) {
      this.error.set('Please fill in all required fields (*) and fix any invalid values before saving.');
      return;
    }
    const adminUid = this.auth.currentUser?.uid;
    if (!adminUid) { this.error.set('Your administrator session has expired. Sign in again.'); return; }
    this.saving.set(true);
    this.error.set(null);
    try {
      const input = this.form.getRawValue() as AdminCourseInput;
      const id = this.editingId();
      if (id) await this.service.updateCourse(id, input);
      else await this.service.createCourse(adminUid, input);
      this.notice.set(id ? 'Course details saved.' : 'Course created.');
      this.editorOpen.set(false);
      await this.loadCourses();
    } catch (error) { this.error.set(this.service.mapError(error)); }
    finally { this.saving.set(false); }
  }

  async archiveCourse(course: AdminCourse): Promise<void> {
    if (course.status === 'archived' || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.service.archiveCourse(course.id);
      this.notice.set(`${course.code} was archived. Existing records were preserved.`);
      await this.loadCourses();
    } catch (error) { this.error.set(this.service.mapError(error)); }
    finally { this.saving.set(false); }
  }

  statusLabel(status: AdminCourseStatus): string { return status[0].toUpperCase() + status.slice(1); }
}
