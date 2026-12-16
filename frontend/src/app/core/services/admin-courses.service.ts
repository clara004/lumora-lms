import { Injectable, InjectionToken, inject } from '@angular/core';
import {
  Firestore, Timestamp, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where,
} from '@angular/fire/firestore';

export interface AdminCoursesFirestoreGateway {
  collection: typeof collection;
  doc: typeof doc;
  getDoc: typeof getDoc;
  getDocs: typeof getDocs;
  query: typeof query;
  serverTimestamp: typeof serverTimestamp;
  setDoc: typeof setDoc;
  updateDoc: typeof updateDoc;
  where: typeof where;
}

export const ADMIN_COURSES_FIRESTORE_GATEWAY = new InjectionToken<AdminCoursesFirestoreGateway>(
  'ADMIN_COURSES_FIRESTORE_GATEWAY',
  {
    providedIn: 'root',
    factory: () => ({
      collection,
      doc,
      getDoc,
      getDocs,
      query,
      serverTimestamp,
      setDoc,
      updateDoc,
      where,
    }),
  },
);

export type AdminCourseStatus = 'draft' | 'published' | 'archived';

export interface AdminCourse {
  id: string;
  title: string;
  code: string;
  description: string;
  status: AdminCourseStatus;
  credits: number;
  category: string;
  term: string;
  department: string;
  level: string;
  capacity: number;
  schedule: string;
  location: string;
  imageUrl: string;
  instructorName: string;
  instructorIds: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface InstructorAssignmentOption {
  uid: string;
  displayName: string;
  email: string;
  status: string;
}

export interface AdminCourseInput {
  title: string;
  code: string;
  description: string;
  status: Exclude<AdminCourseStatus, 'archived'>;
  credits: number;
  category: string;
  term: string;
  department: string;
  level: string;
  capacity: number;
  schedule: string;
  location: string;
  imageUrl: string;
  instructorName: string;
  instructorIds: string[];
}

@Injectable({ providedIn: 'root' })
export class AdminCoursesService {
  private readonly firestore = inject(Firestore);
  private readonly gateway = inject(ADMIN_COURSES_FIRESTORE_GATEWAY);

  async listCourses(): Promise<AdminCourse[]> {
    const snapshot = await this.gateway.getDocs(this.gateway.collection(this.firestore, 'courses'));
    return snapshot.docs
      .map((item) => this.parseCourse(item.id, item.data()))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async listInstructors(): Promise<InstructorAssignmentOption[]> {
    const snapshot = await this.gateway.getDocs(this.gateway.query(
      this.gateway.collection(this.firestore, 'users'),
      this.gateway.where('role', '==', 'instructor'),
    ));
    return snapshot.docs.map((item) => {
      const data = item.data();
      return {
        uid: item.id,
        displayName: this.string(data['displayName']) || item.id,
        email: this.string(data['email']),
        status: this.string(data['status']),
      };
    });
  }

  async createCourse(adminUid: string, input: AdminCourseInput): Promise<string> {
    if (!this.validUid(adminUid)) throw new Error('A valid administrator account is required.');
    const value = this.validate(input);
    const ref = this.gateway.doc(this.gateway.collection(this.firestore, 'courses'));
    const now = this.gateway.serverTimestamp();
    await this.gateway.setDoc(ref, {
      courseId: ref.id,
      ...value,
      instructorId: value.instructorIds[0] ?? null,
      createdBy: adminUid,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  }

  async updateCourse(courseId: string, input: AdminCourseInput): Promise<void> {
    if (!this.validUid(courseId)) throw new Error('Invalid course ID.');
    const value = this.validate(input);
    const ref = this.gateway.doc(this.firestore, 'courses', courseId);
    const existing = await this.gateway.getDoc(ref);
    if (!existing.exists()) throw new Error('The course no longer exists.');
    if (existing.data()['status'] === 'archived') {
      throw new Error('Archived courses cannot be edited or republished.');
    }
    await this.gateway.updateDoc(ref, {
      ...value,
      instructorId: value.instructorIds[0] ?? null,
      updatedAt: this.gateway.serverTimestamp(),
    });
  }

  async archiveCourse(courseId: string): Promise<void> {
    if (!this.validUid(courseId)) throw new Error('Invalid course ID.');
    const ref = this.gateway.doc(this.firestore, 'courses', courseId);
    const existing = await this.gateway.getDoc(ref);
    if (!existing.exists()) throw new Error('The course no longer exists.');
    if (existing.data()['status'] === 'archived') return;
    await this.gateway.updateDoc(ref, { status: 'archived', updatedAt: this.gateway.serverTimestamp() });
  }

  mapError(error: unknown): string {
    if (error instanceof Error && error.message) return error.message;
    return 'The course could not be saved. Check your connection and administrator access.';
  }

  private validate(input: AdminCourseInput): Omit<AdminCourseInput, never> {
    const title = input.title.trim();
    const code = input.code.trim().toUpperCase();
    const description = input.description.trim();
    const instructorIds = [...new Set(input.instructorIds)];
    if (!title || title.length > 150) throw new Error('Course title is required (max 150 characters).');
    if (!code || code.length > 32) throw new Error('Course code is required (max 32 characters).');
    if (!description || description.length > 5000) throw new Error('Course description is required (max 5,000 characters).');
    if (instructorIds.length > 1) throw new Error('Choose at most one instructor per course.');
    if (instructorIds.some((uid) => !this.validUid(uid))) {
      throw new Error('The selected instructor account has an invalid ID.');
    }
    if (!Number.isInteger(input.credits) || input.credits < 0 || input.credits > 30) {
      throw new Error('Credits must be a whole number from 0 to 30.');
    }
    if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 2000) {
      throw new Error('Capacity must be a whole number from 1 to 2,000.');
    }
    for (const [label, value, limit] of [
      ['Category', input.category, 80], ['Term', input.term, 80], ['Department', input.department, 120],
      ['Level', input.level, 80], ['Schedule', input.schedule, 150], ['Location', input.location, 150],
      ['Image URL', input.imageUrl, 500], ['Instructor name', input.instructorName, 120],
    ] as const) {
      if (value.trim().length > limit) throw new Error(`${label} must be ${limit} characters or fewer.`);
    }
    if (input.status !== 'draft' && input.status !== 'published') throw new Error('Invalid course status.');
    return {
      ...input,
      instructorIds,
      title,
      code,
      description,
      category: input.category.trim(),
      term: input.term.trim(),
      department: input.department.trim(),
      level: input.level.trim(),
      schedule: input.schedule.trim(),
      location: input.location.trim(),
      imageUrl: input.imageUrl.trim(),
      instructorName: input.instructorName.trim(),
      credits: Number(input.credits),
      capacity: Number(input.capacity),
    };
  }

  private parseCourse(id: string, data: Record<string, unknown>): AdminCourse {
    const status = data['status'];
    return {
      id,
      title: this.string(data['title']),
      code: this.string(data['code']) || id,
      description: this.string(data['description']),
      status: status === 'published' || status === 'archived' ? status : 'draft',
      credits: this.number(data['credits'], 0),
      category: this.string(data['category']),
      term: this.string(data['term']),
      department: this.string(data['department']),
      level: this.string(data['level']),
      capacity: this.number(data['capacity'], 0),
      schedule: this.string(data['schedule']),
      location: this.string(data['location']),
      imageUrl: this.string(data['imageUrl']),
      instructorName: this.string(data['instructorName']),
      instructorIds: Array.isArray(data['instructorIds'])
        ? data['instructorIds'].filter((id): id is string => typeof id === 'string') : [],
      createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null,
      updatedAt: data['updatedAt'] instanceof Timestamp ? data['updatedAt'] : null,
    };
  }

  private string(value: unknown): string { return typeof value === 'string' ? value : ''; }
  private number(value: unknown, fallback: number): number { return typeof value === 'number' && Number.isFinite(value) ? value : fallback; }
  private validUid(value: string): boolean {
    return value.length > 0 && value.length <= 128 && !value.includes('/');
  }
}
