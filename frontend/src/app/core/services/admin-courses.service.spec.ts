import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';

const firestoreMocks = vi.hoisted(() => ({
  collection: vi.fn((...parts: any[]) => ({ path: parts.slice(1).join('/') })),
  doc: vi.fn((...parts: any[]) => ({
    path: parts.length === 1 ? `${parts[0].path}/generated-course` : parts.slice(1).join('/'),
    id: parts.length === 1 ? 'generated-course' : parts[parts.length - 1],
  })),
  getDocs: vi.fn(), getDoc: vi.fn(), setDoc: vi.fn(), updateDoc: vi.fn(), serverTimestamp: vi.fn(() => 'server-time'),
  query: vi.fn((...args: unknown[]) => ({ args })), where: vi.fn((...args: unknown[]) => ({ args })),
}));

vi.mock('@angular/fire/firestore', () => ({
  Firestore: class TestFirestore {},
  Timestamp: class TestTimestamp {},
  collection: firestoreMocks.collection,
  doc: firestoreMocks.doc,
  getDocs: firestoreMocks.getDocs,
  getDoc: firestoreMocks.getDoc,
  setDoc: firestoreMocks.setDoc,
  updateDoc: firestoreMocks.updateDoc,
  serverTimestamp: firestoreMocks.serverTimestamp,
  query: firestoreMocks.query,
  where: firestoreMocks.where,
}));

import { AdminCoursesService, AdminCourseInput } from './admin-courses.service';

const courseInput: AdminCourseInput = {
  title: 'Human Computer Interaction', code: 'cs-412', description: 'Study interaction design.',
  status: 'draft', credits: 3, category: 'Design & HCI', term: 'Fall 2026', department: 'Computing',
  level: 'Undergraduate', capacity: 60, schedule: '', location: '', imageUrl: '', instructorName: '', instructorIds: [],
};

describe('AdminCoursesService', () => {
  let service: AdminCoursesService;

  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ status: 'draft' }) });
    TestBed.configureTestingModule({ providers: [{ provide: Firestore, useValue: {} }] });
    service = TestBed.inject(AdminCoursesService);
  });

  it('creates a real course document with schema fields and the admin as creator', async () => {
    await expect(service.createCourse('admin-1', courseInput)).resolves.toBe('generated-course');
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'courses/generated-course' }),
      expect.objectContaining({
        courseId: 'generated-course', title: 'Human Computer Interaction', code: 'CS-412',
        status: 'draft', instructorIds: [], createdBy: 'admin-1', createdAt: 'server-time', updatedAt: 'server-time',
      }),
    );
  });

  it('updates course fields without replacing instructor or historical nested records', async () => {
    await service.updateCourse('course-1', { ...courseInput, status: 'published' });
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'courses/course-1' }),
      expect.objectContaining({ title: courseInput.title, status: 'published', updatedAt: 'server-time' }),
    );
    const updates = firestoreMocks.updateDoc.mock.calls[0][1];
    expect(updates.instructorIds).toEqual([]);
    expect(updates).not.toHaveProperty('enrollments');
  });

  it('archives by changing status without deleting the course', async () => {
    await service.archiveCourse('course-1');
    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'courses/course-1' }), { status: 'archived', updatedAt: 'server-time' },
    );
  });

  it('rejects invalid values before writing', async () => {
    await expect(service.createCourse('admin-1', { ...courseInput, credits: 31 })).rejects.toThrow('Credits must');
    expect(firestoreMocks.setDoc).not.toHaveBeenCalled();
  });
});
