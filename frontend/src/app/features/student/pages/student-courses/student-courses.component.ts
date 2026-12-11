import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { StudentCourse, StudentLearningService, StudentMaterial } from '../../../../core/services/student-learning.service';
import { STUDENT_STORAGE } from '../../../../core/services/student-storage.service';

@Component({
  selector: 'app-student-courses', standalone: true, imports: [RouterLink],
  templateUrl: './student-courses.component.html', styleUrl: './student-courses.component.scss',
})
export class StudentCoursesComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly learning = inject(StudentLearningService);
  private readonly storage = inject(STUDENT_STORAGE);
  readonly mode = signal<'catalog' | 'mine'>('catalog');
  readonly courses = signal<StudentCourse[]>([]);
  readonly pendingRequests = signal<StudentCourse[]>([]);
  readonly materials = signal<StudentMaterial[]>([]);
  readonly selected = signal<StudentCourse | null>(null);
  readonly loading = signal(true);
  readonly detailLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionMessage = signal<string | null>(null);
  readonly materialError = signal<string | null>(null);
  readonly search = signal('');
  readonly category = signal('All Courses');
  readonly sortBy = signal<'popular' | 'rating' | 'name'>('popular');
  readonly viewMode = signal<'grid' | 'list'>('grid');
  readonly page = signal(1);
  readonly pageSize = 5;
  readonly categories = ['All Courses', 'Computer Science', 'Design & HCI', 'Data & Cloud', 'Software Engineering', 'Artificial Intelligence'];
  readonly filtered = computed(() => this.courses().filter((course) => {
    const term = this.search().trim().toLowerCase();
    const matches = !term || `${course.title} ${course.code} ${course.instructor}`.toLowerCase().includes(term);
    return matches && (this.category() === 'All Courses' || course.category === this.category());
  }).sort((a, b) => {
    if (this.sortBy() === 'name') return a.title.localeCompare(b.title);
    if (this.sortBy() === 'rating') return (b.rating ?? -1) - (a.rating ?? -1);
    return (b.reviewCount ?? -1) - (a.reviewCount ?? -1);
  }));
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize)));
  readonly visibleCourses = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filtered().slice(start, start + this.pageSize);
  });
  readonly firstVisible = computed(() => this.filtered().length ? (this.page() - 1) * this.pageSize + 1 : 0);
  readonly lastVisible = computed(() => Math.min(this.page() * this.pageSize, this.filtered().length));
  readonly pageNumbers = computed(() => Array.from({ length: this.pageCount() }, (_, index) => index + 1));
  readonly heading = computed(() => this.mode() === 'mine' ? 'My Courses' : 'Explore Courses');
  courseImage(course: StudentCourse): string | null {
    if (course.imageUrl) return course.imageUrl;
    const map: Record<string,string> = this.mode() === 'mine'
      ? { 'CS-412':'my-courses-cs412.png','CS-201':'my-courses-cs201.png','CS-310':'my-courses-cs310.png','CS-350':'my-courses-cs350.png' }
      : { 'CS-304':'catalog-cs304.png','CS-201':'catalog-cs201.png','CS-310':'catalog-cs310.png','CS-350':'catalog-cs350.png','CS-420':'catalog-cs420.png' };
    const filename = map[course.code];
    return filename ? `/assets/student/${filename}` : null;
  }

  courseState(course: StudentCourse): 'enrolled' | 'open' | 'prerequisites' | 'pending' {
    if (course.enrollmentStatus === 'active') return 'enrolled';
    if (course.enrollmentStatus === 'pending') return 'pending';
    if (course.prerequisitesMet === false || (course.prerequisites?.length && course.prerequisitesMet !== true)) return 'prerequisites';
    return 'open';
  }

  ratingLabel(course: StudentCourse): string | null {
    const rating = typeof course.rating === 'number' && Number.isFinite(course.rating)
      ? Math.max(0, Math.min(5, course.rating)) : null;
    const reviews = typeof course.reviewCount === 'number' && Number.isFinite(course.reviewCount)
      ? Math.max(0, Math.floor(course.reviewCount)) : null;
    if (rating === null) return reviews === null ? null : `${reviews} reviews`;
    return `${rating.toFixed(1)}${reviews === null ? '' : ` (${reviews})`}`;
  }

  hasRating(course: StudentCourse): boolean { return typeof course.rating === 'number' && Number.isFinite(course.rating); }

  capacityPercent(course: StudentCourse): number | null {
    if (typeof course.seatsAvailable !== 'number' || typeof course.capacity !== 'number' || !Number.isFinite(course.seatsAvailable) || !Number.isFinite(course.capacity) || course.capacity <= 0) return null;
    return Math.max(0, Math.min(100, ((course.capacity - course.seatsAvailable) / course.capacity) * 100));
  }

  progressPercent(course: StudentCourse): number | null {
    if (typeof course.progress !== 'number' || !Number.isFinite(course.progress)) return null;
    return Math.max(0, Math.min(100, course.progress));
  }

  setPage(page: number): void { this.page.set(Math.max(1, Math.min(this.pageCount(), page))); }
  setSearch(term: string): void { this.search.set(term); this.page.set(1); }
  setCategory(category: string): void { this.category.set(category); this.page.set(1); }
  showGuidanceMessage(): void { this.actionMessage.set('Contact your academic advisor to plan your electives and prerequisites.'); }

  async ngOnInit(): Promise<void> {
    this.route.data.subscribe((data) => this.mode.set(data['studentCourseMode'] === 'mine' ? 'mine' : 'catalog'));
    this.route.queryParamMap.subscribe((params) => this.search.set(params.get('search') ?? ''));
    this.route.paramMap.subscribe((params) => { const id = params.get('courseId'); if (id) void this.openCourse(id); else this.selected.set(null); });
    await this.load();
  }

  async load(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) { this.error.set('Your session has expired. Please sign in again.'); this.loading.set(false); return; }
    this.loading.set(true); this.error.set(null);
    try {
      const catalog = await this.learning.listCatalog(uid);
      this.pendingRequests.set(this.mode() === 'mine' ? catalog.filter((course) => course.enrollmentStatus === 'pending') : []);
      this.courses.set(this.mode() === 'mine' ? catalog.filter((course) => course.enrollmentStatus === 'active') : catalog);
    }
    catch { this.error.set('Courses could not be loaded. Please try again.'); }
    finally { this.loading.set(false); }
  }

  async openCourse(courseId: string): Promise<void> {
    const uid = this.auth.currentUser?.uid; if (!uid) return;
    this.detailLoading.set(true); this.error.set(null);
    try {
      const course = this.courses().find((item) => item.id === courseId) ?? await this.learning.getCourse(uid, courseId);
      this.selected.set(course);
      this.materials.set(course?.enrollmentStatus === 'active' ? await this.learning.listMaterials(uid, courseId) : []);
    } catch { this.error.set('Course details could not be loaded.'); }
    finally { this.detailLoading.set(false); }
  }

  async requestEnrollment(course: StudentCourse): Promise<void> {
    const uid = this.auth.currentUser?.uid; if (!uid) return;
    this.actionMessage.set(null); this.error.set(null);
    try { await this.learning.requestEnrollment(uid, course); this.actionMessage.set(`Enrollment request sent for ${course.title}.`); await this.load(); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'The enrollment request could not be sent.'); }
  }

  async cancelRequest(course: StudentCourse): Promise<void> {
    const uid = this.auth.currentUser?.uid; if (!uid) return;
    try { await this.learning.cancelEnrollmentRequest(uid, course.id); this.actionMessage.set('Enrollment request cancelled.'); await this.load(); }
    catch { this.error.set('The request could not be cancelled.'); }
  }

  async downloadMaterial(file: unknown): Promise<void> {
    const path = typeof file === 'object' && file !== null && 'storagePath' in file ? String((file as {storagePath:unknown}).storagePath) : '';
    if (!path) { this.materialError.set('This course item does not have a file attached.'); return; }
    try { const url=await this.storage.getDownloadUrl(path); window.open(url,'_blank','noopener'); }
    catch (error) { this.materialError.set(error instanceof Error ? error.message : 'The material could not be opened.'); }
  }

  fileName(file: unknown): string {
    return typeof file === 'object' && file !== null && 'fileName' in file
      ? String((file as { fileName: unknown }).fileName) : 'Course resource';
  }
}
