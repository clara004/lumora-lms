import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { StudentAssignment, StudentCourse, StudentLearningService } from './student-learning.service';

const firestoreMocks = vi.hoisted(() => ({
  doc: vi.fn((...parts: unknown[]) => ({ path: parts.slice(1).join('/') })),
  setDoc: vi.fn().mockResolvedValue(undefined),
  updateDoc: vi.fn().mockResolvedValue(undefined),
  serverTimestamp: vi.fn(() => 'server-time'),
}));

vi.mock('@angular/fire/firestore', () => {
  class TestTimestamp {}
  return {
    Firestore: class TestFirestore {},
    Timestamp: TestTimestamp,
    doc: firestoreMocks.doc,
    setDoc: firestoreMocks.setDoc,
    updateDoc: firestoreMocks.updateDoc,
    serverTimestamp: firestoreMocks.serverTimestamp,
    collection: vi.fn(), getDoc: vi.fn(), getDocs: vi.fn(), orderBy: vi.fn(), query: vi.fn(), where: vi.fn(),
  };
});

describe('StudentLearningService', () => {
  let service: StudentLearningService;

  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.doc.mockImplementation((...parts: unknown[]) => ({ path: parts.slice(1).join('/') }));
    TestBed.configureTestingModule({ providers: [StudentLearningService, { provide: Firestore, useValue: {} }] });
    service = TestBed.inject(StudentLearningService);
  });

  it('creates an owner-scoped pending enrollment request', async () => {
    const course: StudentCourse = {
      id: 'course-1', title: 'HCI', code: 'CS-412', description: '', instructor: '',
      credits: 3, category: 'Design & HCI', imageUrl: '', status: 'published', progress: 0, enrollmentStatus: null,
    };
    await service.requestEnrollment('student-1', course);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'courses/course-1/enrollmentRequests/student-1' },
      expect.objectContaining({ requestId: 'student-1', studentId: 'student-1', courseId: 'course-1', status: 'pending' })
    );
  });

  it('saves a draft using the student submission document path', async () => {
    const assignment: StudentAssignment = {
      id: 'a1', courseId: 'course-1', courseTitle: 'HCI', title: 'Review', description: '',
      dueAt: null, maxPoints: 100, status: 'published', submission: null, grade: null,
    };
    await service.saveSubmission('student-1', assignment, 'My notes', false);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'courses/course-1/assignments/a1/submissions/student-1' },
      expect.objectContaining({ submissionId: 'student-1', status: 'draft', notes: 'My notes', attachments: [] }),
      { merge: true }
    );
  });

  it('rejects a submission after the assignment deadline', async () => {
    const assignment: StudentAssignment = {
      id: 'a1', courseId: 'course-1', courseTitle: 'HCI', title: 'Review', description: '',
      dueAt: { toDate: () => new Date('2020-01-01T00:00:00Z') } as never,
      maxPoints: 100, status: 'published', submission: null, grade: null,
    };
    await expect(service.saveSubmission('student-1', assignment, '', true)).rejects.toThrow('deadline has passed');
    expect(firestoreMocks.setDoc).not.toHaveBeenCalled();
  });
});
