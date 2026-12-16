import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((...parts: any[]) => ({ path: parts.slice(1).join('/') })),
  doc: vi.fn((...parts: any[]) => ({
    path: parts.length === 1 ? `${parts[0].path}/generated-id` : parts.slice(1).join('/'),
    id: parts.length === 1 ? 'generated-id' : parts[parts.length - 1],
  })),
  getDocs: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), updateDoc: vi.fn(),
  serverTimestamp: vi.fn(() => 'server-time'),
  query: vi.fn((...args: unknown[]) => ({ args })),
  where: vi.fn((...args: unknown[]) => ({ args })),
  orderBy: vi.fn((...args: unknown[]) => ({ args })),
  writeBatch: vi.fn(() => ({ set: vi.fn(), update: vi.fn(), commit: vi.fn().mockResolvedValue(undefined) })),
}));

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class TestFirestore {},
  Timestamp: class TestTimestamp { static fromDate(value: Date) { return { toDate: () => value }; } },
  collection: firestoreMocks.collection,
  doc: firestoreMocks.doc,
  getDocs: firestoreMocks.getDocs,
  getDoc: firestoreMocks.getDoc,
  setDoc: firestoreMocks.setDoc,
  updateDoc: firestoreMocks.updateDoc,
  serverTimestamp: firestoreMocks.serverTimestamp,
  query: firestoreMocks.query,
  where: firestoreMocks.where,
  orderBy: firestoreMocks.orderBy,
  writeBatch: firestoreMocks.writeBatch,
}));

import { InstructorWorkspaceService, CourseInput } from './instructor-workspace.service';

const courseInput: CourseInput = {
  title: 'Interaction Design', code: 'hci-101', description: 'Design foundations.', status: 'draft',
  credits: 3, category: 'HCI', term: 'Fall 2026', schedule: '', location: '', capacity: 40,
  level: 'Undergraduate', department: 'Computing', prerequisites: [], learningObjectives: [], modules: [], imageUrl: '',
};

describe('InstructorWorkspaceService', () => {
  let service: InstructorWorkspaceService;

  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => true, id: 'generated-id', data: () => ({
      courseId: 'generated-id', title: 'Interaction Design', code: 'HCI-101', status: 'draft', instructorIds: ['instructor-1'],
    }) });
    TestBed.configureTestingModule({ providers: [{ provide: Firestore, useValue: {} }] });
    service = TestBed.inject(InstructorWorkspaceService);
  });

  it('queries only courses assigned to the signed-in instructor', async () => {
    await service.listMyCourses('instructor-1');
    expect(firestoreMocks.where).toHaveBeenCalledWith('instructorId', '==', 'instructor-1');
    expect(firestoreMocks.getDocs).toHaveBeenCalled();
  });

  it('creates a course with only the creator as its initial instructor', async () => {
    await service.createCourse('instructor-1', 'Instructor One', courseInput);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'courses/generated-id' }),
      expect.objectContaining({
        courseId: 'generated-id', createdBy: 'instructor-1', instructorIds: ['instructor-1'], instructorId: 'instructor-1', status: 'draft',
      }),
    );
  });

  it('rejects archive attempts and validates external material URLs before writing', async () => {
    await expect(service.createCourse('instructor-1', 'Instructor One', { ...courseInput, status: 'archived' }))
      .rejects.toThrow('Only administrators can archive');
    await expect(service.saveMaterial('instructor-1', 'course-a', {
      title: 'Unsafe link', description: '', status: 'published', materialType: 'other', moduleTitle: 'Module 1',
      resourceUrl: 'javascript:alert(1)',
    })).rejects.toThrow('HTTPS');
    expect(firestoreMocks.setDoc).not.toHaveBeenCalled();
  });

  it('stores assessment prompts separately from the instructor-only answer key', async () => {
    await service.saveAssessment('instructor-1', 'course-a', {
      title: 'HCI quiz', description: 'Week one', assessmentType: 'quiz', durationMinutes: 20,
      maxPoints: 10, dueDateIso: '2027-01-15T12:00:00Z', status: 'published',
      questions: [{ id: 'q1', prompt: 'Choose the correct option', questionType: 'mcq', options: ['A', 'B'], correctAnswer: 'A', points: 10 }],
    });
    const batch = firestoreMocks.writeBatch.mock.results[0].value;
    expect(batch.set).toHaveBeenCalledTimes(2);
    expect(batch.set.mock.calls[0][1].questions).toEqual([
      { id: 'q1', prompt: 'Choose the correct option', questionType: 'mcq', options: ['A', 'B'], points: 10 },
    ]);
    expect(batch.set.mock.calls[0][1].questions[0]).not.toHaveProperty('correctAnswer');
    expect(batch.set.mock.calls[1][1].answers).toEqual({ q1: 'A' });
    expect(batch.commit).toHaveBeenCalled();
  });
});
