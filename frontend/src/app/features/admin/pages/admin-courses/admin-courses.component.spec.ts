import { TestBed } from '@angular/core/testing';
import { Timestamp } from '@angular/fire/firestore';

import { AdminCoursesService, AdminCourse } from '../../../../core/services/admin-courses.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AdminCoursesComponent } from './admin-courses.component';

const course: AdminCourse = {
  id: 'course-1', title: 'Human Computer Interaction', code: 'CS-412', description: 'Study interaction design.',
  status: 'published', credits: 3, category: 'Design & HCI', term: 'Fall 2026', department: 'Computing',
  level: 'Undergraduate', capacity: 60, schedule: '', location: '', imageUrl: '', instructorName: 'Faculty',
  instructorIds: ['instructor-1'], createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
};

describe('AdminCoursesComponent', () => {
  let service: { listCourses: ReturnType<typeof vi.fn>; listInstructors: ReturnType<typeof vi.fn>; createCourse: ReturnType<typeof vi.fn>; updateCourse: ReturnType<typeof vi.fn>; archiveCourse: ReturnType<typeof vi.fn>; mapError: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    service = {
      listCourses: vi.fn().mockResolvedValue([course]),
      listInstructors: vi.fn().mockResolvedValue([{ uid: 'instructor-1', displayName: 'Prof. Example', email: 'prof@example.com', status: 'approved' }]),
      createCourse: vi.fn().mockResolvedValue('course-new'),
      updateCourse: vi.fn().mockResolvedValue(undefined),
      archiveCourse: vi.fn().mockResolvedValue(undefined),
      mapError: vi.fn().mockReturnValue('Course operation failed.'),
    };
    await TestBed.configureTestingModule({
      imports: [AdminCoursesComponent],
      providers: [
        { provide: AdminCoursesService, useValue: service },
        { provide: AuthService, useValue: { currentUser: { uid: 'admin-1' } } },
      ],
    }).compileComponents();
  });

  it('loads and displays published courses and status summaries', async () => {
    const fixture = TestBed.createComponent(AdminCoursesComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('CS-412');
    expect(fixture.nativeElement.textContent).toContain('Published: 1');
    expect(fixture.nativeElement.textContent).toContain('Archived: 0');
  });

  it('validates the reactive form and creates a course through Firestore service', async () => {
    const fixture = TestBed.createComponent(AdminCoursesComponent);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.openCreate();
    expect(component.form.invalid).toBe(true);
    await component.saveCourse();
    expect(service.createCourse).not.toHaveBeenCalled();
    expect(component.error()).toContain('required fields');
    component.form.patchValue({ title: 'New course', code: 'new-101', description: 'Course description.' });
    await component.saveCourse();
    expect(service.createCourse).toHaveBeenCalledWith('admin-1', expect.objectContaining({ code: 'new-101' }));
    expect(component.notice()).toBe('Course created.');
  });

  it('loads course values before editing and saves updates', async () => {
    const fixture = TestBed.createComponent(AdminCoursesComponent);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.openEdit(course);
    expect(component.form.controls.title.value).toBe(course.title);
    component.form.controls.title.setValue('Updated course title');
    await component.saveCourse();
    expect(service.updateCourse).toHaveBeenCalledWith('course-1', expect.objectContaining({ title: 'Updated course title' }));
  });

  it('archives without deleting the course', async () => {
    const fixture = TestBed.createComponent(AdminCoursesComponent);
    await fixture.whenStable();
    await fixture.componentInstance.archiveCourse(course);
    expect(service.archiveCourse).toHaveBeenCalledWith('course-1');
    expect(service.listCourses).toHaveBeenCalledTimes(2);
  });
});
