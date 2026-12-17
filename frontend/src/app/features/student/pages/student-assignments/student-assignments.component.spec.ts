import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../../../core/services/auth.service';
import { StudentLearningService } from '../../../../core/services/student-learning.service';
import { STUDENT_STORAGE } from '../../../../core/services/student-storage.service';
import { StudentAssignmentsComponent } from './student-assignments.component';

describe('StudentAssignmentsComponent', () => {
  let fixture: ComponentFixture<StudentAssignmentsComponent>;
  const assessment = {
    id: 'quiz-1', courseId: 'course-1', courseTitle: 'HCI', title: 'Quiz', description: 'Answer carefully.',
    dueAt: null, maxPoints: 10, status: 'published', submission: null, grade: null, isAssessment: true,
    assessmentType: 'quiz' as const, durationMinutes: 20,
    questions: [{ id: 'q1', prompt: 'Select one', questionType: 'mcq' as const, options: ['A', 'B'], points: 10 }],
  };
  const learning = {
    listMyCourses: vi.fn().mockResolvedValue([{ id: 'course-1', title: 'HCI' }]),
    listAssignments: vi.fn().mockResolvedValue([]),
    listAssessments: vi.fn().mockResolvedValue([assessment]),
    saveAssessmentSubmission: vi.fn().mockResolvedValue(undefined),
    saveSubmission: vi.fn().mockResolvedValue(undefined),
  };
  const storage = { uploadSubmissionFile: vi.fn(), uploadMaterialFile: vi.fn(), downloadFile: vi.fn(), deleteFile: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    learning.listMyCourses.mockResolvedValue([{ id: 'course-1', title: 'HCI' }]);
    learning.listAssignments.mockResolvedValue([]);
    learning.listAssessments.mockResolvedValue([assessment]);
    await TestBed.configureTestingModule({
      imports: [StudentAssignmentsComponent],
      providers: [
        { provide: AuthService, useValue: { currentUser: { uid: 'student-1' } } },
        { provide: StudentLearningService, useValue: learning },
        { provide: STUDENT_STORAGE, useValue: storage },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentAssignmentsComponent);
  });

  it('submits assessment answers without relying on file storage', async () => {
    await fixture.componentInstance.ngOnInit();
    fixture.componentInstance.select(assessment);
    fixture.componentInstance.setAnswer('q1', 'B');
    await fixture.componentInstance.submit();
    expect(learning.saveAssessmentSubmission).toHaveBeenCalledWith('student-1', assessment, { q1: 'B' }, true);
    expect(storage.uploadSubmissionFile).not.toHaveBeenCalled();
  });

  it('requires every assessment question to have an answer before submission', async () => {
    await fixture.componentInstance.ngOnInit();
    fixture.componentInstance.select(assessment);
    await fixture.componentInstance.submit();
    expect(fixture.componentInstance.error()).toContain('Answer every question');
    expect(learning.saveAssessmentSubmission).not.toHaveBeenCalled();
  });

  it('submits a written assignment response without requiring file storage', async () => {
    const assignment = {
      id: 'asg-1', courseId: 'course-1', courseTitle: 'HCI', title: 'Essay', description: 'Submit response.',
      dueAt: null, maxPoints: 100, status: 'published', submission: null, grade: null,
    };
    learning.listAssignments.mockResolvedValue([assignment]);
    await fixture.componentInstance.ngOnInit();
    fixture.componentInstance.select(assignment);
    fixture.componentInstance.notes.set('Completed evaluation report: https://example.com/report');
    await fixture.componentInstance.submit();
    expect(learning.saveSubmission).toHaveBeenCalledWith(
      'student-1', assignment, 'Completed evaluation report: https://example.com/report', true, undefined,
    );
    expect(storage.uploadSubmissionFile).not.toHaveBeenCalled();
  });

  it('locks assessment inputs and action buttons once submitted', async () => {
    const submittedAssessment = {
      ...assessment,
      submission: { status: 'submitted', answers: { q1: 'A' } },
    };
    learning.listAssessments.mockResolvedValue([submittedAssessment]);
    await fixture.componentInstance.ngOnInit();
    fixture.detectChanges();

    expect(fixture.componentInstance.isLocked(submittedAssessment)).toBe(true);
    const radios = Array.from(fixture.nativeElement.querySelectorAll('input[type="radio"]')) as HTMLInputElement[];
    expect(radios.every((radio) => radio.disabled)).toBe(true);
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('.detail-actions button')) as HTMLButtonElement[];
    expect(buttons.every((button) => button.disabled)).toBe(true);

    fixture.componentInstance.setAnswer('q1', 'B');
    expect(fixture.componentInstance.answers()['q1']).toBe('A');
  });
});
