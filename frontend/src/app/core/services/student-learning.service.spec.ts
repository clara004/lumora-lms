import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { StudentAssignment, StudentCourse, StudentLearningService } from './student-learning.service';

const firestoreMocks = vi.hoisted(() => ({
  doc: vi.fn((...parts: unknown[]) => ({ path: parts.slice(1).join('/') })),
  collection: vi.fn((...parts: unknown[]) => ({ path: parts.slice(1).join('/') })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn((...parts: unknown[]) => parts),
  where: vi.fn(),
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
    collection: firestoreMocks.collection,
    getDoc: firestoreMocks.getDoc,
    getDocs: firestoreMocks.getDocs,
    orderBy: vi.fn(),
    query: firestoreMocks.query,
    where: firestoreMocks.where,
  };
});

describe('StudentLearningService', () => {
  let service: StudentLearningService;

  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.doc.mockImplementation((...parts: unknown[]) => ({ path: parts.slice(1).join('/') }));
    firestoreMocks.collection.mockImplementation((...parts: unknown[]) => ({ path: parts.slice(1).join('/') }));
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

  it('lists only active enrollment records as My Courses and ignores pending requests', async () => {
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [
        { id: 'course-active', data: () => ({ title: 'Active Course', status: 'published' }) },
        { id: 'course-pending', data: () => ({ title: 'Requested Course', status: 'published' }) },
      ],
    });
    firestoreMocks.getDoc.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === 'courses/course-active/enrollments/student-1') {
        return { exists: () => true, data: () => ({ studentId: 'student-1', status: 'active' }) };
      }
      if (ref.path === 'courses/course-pending/enrollmentRequests/student-1') {
        return { exists: () => true, data: () => ({ studentId: 'student-1', status: 'pending' }) };
      }
      return { exists: () => false, data: () => ({}) };
    });

    const courses = await service.listMyCourses('student-1');

    expect(courses.map((course) => course.id)).toEqual(['course-active']);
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

  it('saves assessment answers under the authenticated student’s own submission path', async () => {
    const assessment: StudentAssignment = {
      id: 'quiz-1', courseId: 'course-1', courseTitle: 'HCI', title: 'Quiz', description: '',
      dueAt: null, maxPoints: 10, status: 'published', submission: null, grade: null, isAssessment: true,
    };
    await service.saveAssessmentSubmission('student-1', assessment, { q1: 'B' }, true);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'courses/course-1/assessments/quiz-1/submissions/student-1' },
      expect.objectContaining({
        submissionId: 'student-1', studentId: 'student-1', assessmentId: 'quiz-1',
        status: 'submitted', answers: { q1: 'B' },
      }),
      { merge: true },
    );
  });

  it('calculates course completion and average from stored activity records', async () => {
    const course: StudentCourse = {
      id: 'course-1', title: 'HCI', code: 'CS-412', description: '', instructor: '',
      credits: 3, category: 'Design & HCI', imageUrl: '', status: 'published', progress: null, enrollmentStatus: 'active',
    };
    vi.spyOn(service, 'listAssignments').mockResolvedValue([
      { id: 'a1', courseId: 'course-1', courseTitle: 'HCI', title: 'Assignment', description: '', dueAt: null, maxPoints: 100,
        status: 'published', submission: { status: 'submitted' }, grade: { score: 80, maxPoints: 100, status: 'published' } },
    ]);
    vi.spyOn(service, 'listAssessments').mockResolvedValue([
      { id: 'q1', courseId: 'course-1', courseTitle: 'HCI', title: 'Quiz', description: '', dueAt: null, maxPoints: 10,
        status: 'published', submission: null, grade: null, isAssessment: true },
    ]);

    await expect(service.getStudentProgress('student-1', [course])).resolves.toEqual([{
      courseId: 'course-1', courseTitle: 'HCI', submittedActivities: 1, totalActivities: 2,
      completionPercent: 50, completionStatus: 'In Progress', averageGradePercent: 80,
    }]);
  });

  it('treats unreadable draft grades as unpublished rather than failing activity loading', async () => {
    const course: StudentCourse = {
      id: 'course-1', title: 'HCI', code: 'CS-412', description: '', instructor: '',
      credits: 3, category: 'Design & HCI', imageUrl: '', status: 'published', progress: null, enrollmentStatus: 'active',
    };
    firestoreMocks.getDocs.mockResolvedValue({ docs: [{ id: 'a1', data: () => ({ title: 'Assignment', status: 'published', maxPoints: 100 }) }] });
    firestoreMocks.getDoc.mockImplementation(async (ref: { path: string }) => {
      if (ref.path.endsWith('/grades/student-1')) throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
      return { exists: () => false, data: () => ({}) };
    });

    const activities = await service.listAssignments('student-1', [course]);
    expect(activities[0].grade).toBeNull();
  });
});
