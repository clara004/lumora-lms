import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';

import {
  ADMIN_COURSES_FIRESTORE_GATEWAY,
  AdminCourseInput,
  AdminCoursesFirestoreGateway,
  AdminCoursesService,
} from './admin-courses.service';

const courseInput: AdminCourseInput = {
  title: 'Human Computer Interaction', code: 'cs-412', description: 'Study interaction design.',
  status: 'draft', credits: 3, category: 'Design & HCI', term: 'Fall 2026', department: 'Computing',
  level: 'Undergraduate', capacity: 60, schedule: '', location: '', imageUrl: '', instructorName: '', instructorIds: [],
};

describe('AdminCoursesService', () => {
  let service: AdminCoursesService;
  let gateway: {
    collection: ReturnType<typeof vi.fn>;
    doc: ReturnType<typeof vi.fn>;
    getDocs: ReturnType<typeof vi.fn>;
    getDoc: ReturnType<typeof vi.fn>;
    setDoc: ReturnType<typeof vi.fn>;
    updateDoc: ReturnType<typeof vi.fn>;
    serverTimestamp: ReturnType<typeof vi.fn>;
    query: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    gateway = {
      collection: vi.fn((...parts: unknown[]) => ({ path: parts.slice(1).join('/') })),
      doc: vi.fn((...parts: unknown[]) => ({
        path: parts.length === 1 ? `${(parts[0] as { path: string }).path}/generated-course` : parts.slice(1).join('/'),
        id: parts.length === 1 ? 'generated-course' : String(parts[parts.length - 1]),
      })),
      getDocs: vi.fn().mockResolvedValue({ docs: [] }),
      getDoc: vi.fn().mockResolvedValue({ exists: () => true, data: () => ({ status: 'draft' }) }),
      setDoc: vi.fn().mockResolvedValue(undefined),
      updateDoc: vi.fn().mockResolvedValue(undefined),
      serverTimestamp: vi.fn(() => 'server-time'),
      query: vi.fn((...args: unknown[]) => ({ args })),
      where: vi.fn((...args: unknown[]) => ({ args })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: Firestore, useValue: {} },
        { provide: ADMIN_COURSES_FIRESTORE_GATEWAY, useValue: gateway as unknown as AdminCoursesFirestoreGateway },
      ],
    });
    service = TestBed.inject(AdminCoursesService);
  });

  it('creates a real course document with schema fields and the admin as creator', async () => {
    await expect(service.createCourse('admin-1', courseInput)).resolves.toBe('generated-course');
    expect(gateway.setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'courses/generated-course' }),
      expect.objectContaining({
        courseId: 'generated-course', title: 'Human Computer Interaction', code: 'CS-412',
        status: 'draft', instructorIds: [], instructorId: null, createdBy: 'admin-1', createdAt: 'server-time', updatedAt: 'server-time',
      }),
    );
  });

  it('accepts Firebase UIDs containing punctuation and writes the instructor query field', async () => {
    await service.createCourse('admin-1', {
      ...courseInput,
      instructorIds: ['firebase.uid:teacher-42'],
    });
    expect(gateway.setDoc).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        instructorIds: ['firebase.uid:teacher-42'],
        instructorId: 'firebase.uid:teacher-42',
      }),
    );
  });

  it('rejects multiple instructors with a specific validation message', async () => {
    await expect(service.createCourse('admin-1', {
      ...courseInput,
      instructorIds: ['instructor-1', 'instructor-2'],
    })).rejects.toThrow('Choose at most one instructor');
  });

  it('updates course fields without replacing instructor or historical nested records', async () => {
    await service.updateCourse('course-1', { ...courseInput, status: 'published' });
    expect(gateway.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'courses/course-1' }),
      expect.objectContaining({ title: courseInput.title, status: 'published', updatedAt: 'server-time' }),
    );
    const updates = gateway.updateDoc.mock.calls[0][1];
    expect(updates.instructorIds).toEqual([]);
    expect(updates).not.toHaveProperty('enrollments');
  });

  it('archives by changing status without deleting the course', async () => {
    await service.archiveCourse('course-1');
    expect(gateway.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'courses/course-1' }), { status: 'archived', updatedAt: 'server-time' },
    );
  });

  it('rejects invalid values before writing', async () => {
    await expect(service.createCourse('admin-1', { ...courseInput, credits: 31 })).rejects.toThrow('Credits must');
    expect(gateway.setDoc).not.toHaveBeenCalled();
  });
});
