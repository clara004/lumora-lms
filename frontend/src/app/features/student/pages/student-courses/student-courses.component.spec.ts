import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import { StudentCourse, StudentLearningService } from '../../../../core/services/student-learning.service';
import { STUDENT_STORAGE } from '../../../../core/services/student-storage.service';
import { StudentCoursesComponent } from './student-courses.component';

describe('StudentCoursesComponent', () => {
  const publishedCourse: StudentCourse = {
    id: 'course-1', title: 'Human Computer Interaction', code: 'CS-304', description: 'A course description',
    instructor: 'Prof. Elena Rostova', credits: 4, category: 'Design & HCI', imageUrl: '', status: 'published',
    progress: null, enrollmentStatus: null,
  };
  const learning = { listCatalog: vi.fn().mockResolvedValue([publishedCourse]) };

  beforeEach(async () => {
    learning.listCatalog.mockResolvedValue([publishedCourse]);
    await TestBed.configureTestingModule({
      imports: [StudentCoursesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: { uid: 'student-1' } } },
        { provide: StudentLearningService, useValue: learning },
        { provide: STUDENT_STORAGE, useValue: { uploadSubmissionFile: vi.fn(), uploadMaterialFile: vi.fn(), downloadFile: vi.fn(), deleteFile: vi.fn() } },
        { provide: ActivatedRoute, useValue: {
          data: of({ studentCourseMode: 'catalog' }),
          queryParamMap: of(convertToParamMap({})),
          paramMap: of(convertToParamMap({})),
        } },
      ],
    }).compileComponents();
  });

  it('renders the course grid without inventing optional metadata', async () => {
    const fixture = TestBed.createComponent(StudentCoursesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.course-grid')).not.toBeNull();
    expect(element.querySelector('.catalog-card__media img')?.getAttribute('src')).toBe('/assets/student/catalog-cs304.png');
    expect(element.querySelector('.course-rating')).toBeNull();
    expect(element.querySelector('.course-meter')).toBeNull();
    expect(element.textContent).toContain('Open for Enrollment');
    expect(element.textContent).not.toMatch(/undefined|NaN/);
  });

  it('renders optional rating, capacity and prerequisite values when supplied', async () => {
    learning.listCatalog.mockResolvedValue([
      { ...publishedCourse, rating: 4.8, reviewCount: 142, seatsAvailable: 18, capacity: 60 },
      { ...publishedCourse, id: 'course-2', code: 'CS-420', title: 'Machine Learning', prerequisites: ['CS-201', 'MATH-240'], prerequisitesMet: false },
    ]);
    const fixture = TestBed.createComponent(StudentCoursesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.course-rating')?.textContent).toContain('4.8 (142)');
    expect(element.textContent).toContain('18 of 60 seats available');
    expect(element.textContent).toContain('Requires: CS-201, MATH-240');
    expect(element.textContent).toContain('Prerequisites Required');
    expect(element.textContent).not.toMatch(/undefined|NaN/);
  });
});
