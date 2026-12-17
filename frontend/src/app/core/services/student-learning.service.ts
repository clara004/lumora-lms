import { Injectable, inject } from '@angular/core';
import {
  Firestore, Timestamp, collection, doc, getDoc, getDocs,
  query, serverTimestamp, setDoc, updateDoc, where,
} from '@angular/fire/firestore';

export interface StudentCourse {
  id: string; title: string; code: string; description: string; instructor: string;
  credits: number; category: string; imageUrl: string; status: string;
  progress: number | null; enrollmentStatus: string | null;
  rating?: number; reviewCount?: number; seatsAvailable?: number; capacity?: number;
  prerequisites?: string[]; prerequisitesMet?: boolean;
}
export interface StudentAssignment {
  id: string; courseId: string; courseTitle: string; title: string; description: string;
  dueAt: Timestamp | null; maxPoints: number; status: string;
  submission: Record<string, unknown> | null; grade: Record<string, unknown> | null;
  isAssessment?: boolean;
  assessmentType?: 'quiz' | 'midterm' | 'final';
  durationMinutes?: number;
  questions?: Array<{ id: string; prompt: string; questionType: 'mcq' | 'short_answer'; options: string[]; points: number }>;
}
export interface StudentCourseProgress {
  courseId: string;
  courseTitle: string;
  submittedActivities: number;
  totalActivities: number;
  completionPercent: number;
  completionStatus: 'No Activities' | 'In Progress' | 'Completed';
  averageGradePercent: number | null;
}
export interface StudentMaterial { id: string; courseId: string; title: string; description: string; resourceUrl: string; attachments: unknown[]; createdAt: Timestamp | null; }
export interface StudentPreferences {
  courseAnnouncements: boolean; newMaterials: boolean; assignmentDeadlines: boolean;
  gradePublication: boolean; platformUpdates: boolean;
}
export const DEFAULT_STUDENT_PREFERENCES: StudentPreferences = {
  courseAnnouncements: true, newMaterials: true, assignmentDeadlines: true,
  gradePublication: true, platformUpdates: false,
};

@Injectable({ providedIn: 'root' })
export class StudentLearningService {
  private readonly firestore = inject(Firestore);

  async listCatalog(uid: string): Promise<StudentCourse[]> {
    const snapshot = await getDocs(query(collection(this.firestore, 'courses'), where('status', '==', 'published')));
    return Promise.all(snapshot.docs.map((item) => this.courseFromDoc(item.id, item.data(), uid)));
  }

  async getCourse(uid: string, courseId: string): Promise<StudentCourse | null> {
    const snap = await getDoc(doc(this.firestore, 'courses', courseId));
    return snap.exists() && snap.data()['status'] === 'published'
      ? this.courseFromDoc(snap.id, snap.data(), uid) : null;
  }

  async listMyCourses(uid: string): Promise<StudentCourse[]> {
    const catalog = await this.listCatalog(uid);
    return catalog.filter((course) => course.enrollmentStatus === 'active');
  }

  async requestEnrollment(uid: string, course: StudentCourse): Promise<void> {
    if (course.enrollmentStatus === 'active') throw new Error('You are already enrolled in this course.');
    if (course.enrollmentStatus === 'pending') throw new Error('Your enrollment request is already awaiting review.');
    const requestRef = doc(this.firestore, 'courses', course.id, 'enrollmentRequests', uid);
    await setDoc(requestRef, {
      requestId: uid, studentId: uid, courseId: course.id, status: 'pending',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  }

  async cancelEnrollmentRequest(uid: string, courseId: string): Promise<void> {
    await updateDoc(doc(this.firestore, 'courses', courseId, 'enrollmentRequests', uid), {
      status: 'cancelled', updatedAt: serverTimestamp(),
    });
  }

  async listMaterials(uid: string, courseId: string): Promise<StudentMaterial[]> {
    const enrollment = await getDoc(doc(this.firestore, 'courses', courseId, 'enrollments', uid));
    if (!enrollment.exists() || enrollment.data()['status'] !== 'active') return [];
    const snapshot = await getDocs(query(collection(this.firestore, 'courses', courseId, 'materials'), where('status', '==', 'published')));
    return snapshot.docs.map((item) => {
      const data = item.data();
      return { id: item.id, courseId, title: this.str(data['title']), description: this.str(data['description']), resourceUrl: this.str(data['resourceUrl']), attachments: Array.isArray(data['attachments']) ? data['attachments'] : [], createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null };
    }).sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  }

  async listAssignments(uid: string, courses?: StudentCourse[]): Promise<StudentAssignment[]> {
    const enrolled = courses ?? await this.listMyCourses(uid);
    const results = await Promise.all(enrolled.map(async (course) => {
      const snaps = await getDocs(query(collection(this.firestore, 'courses', course.id, 'assignments'), where('status', 'in', ['published', 'closed'])));
      return Promise.all(snaps.docs.map(async (item) => {
        const data = item.data();
        const [submission, grade] = await Promise.all([
          getDoc(doc(this.firestore, 'courses', course.id, 'assignments', item.id, 'submissions', uid)),
          this.getPublishedGrade(course.id, 'assignments', item.id, uid),
        ]);
        return { id: item.id, courseId: course.id, courseTitle: course.title, title: this.str(data['title']), description: this.str(data['description']), dueAt: data['dueAt'] instanceof Timestamp ? data['dueAt'] : null, maxPoints: typeof data['maxPoints'] === 'number' ? data['maxPoints'] : 0, status: this.str(data['status']), submission: submission.exists() ? submission.data() : null, grade };
      }));
    }));
    return results.flat().sort((a, b) => (a.dueAt?.toMillis() ?? 0) - (b.dueAt?.toMillis() ?? 0));
  }

  async listAssessments(uid: string, courses?: StudentCourse[]): Promise<StudentAssignment[]> {
    const enrolled = courses ?? await this.listMyCourses(uid);
    const results = await Promise.all(enrolled.map(async (course) => {
      const snaps = await getDocs(query(
        collection(this.firestore, 'courses', course.id, 'assessments'),
        where('status', 'in', ['published', 'closed']),
      ));
      return Promise.all(snaps.docs.map(async (item) => {
        const data = item.data();
        const [submission, grade] = await Promise.all([
          getDoc(doc(this.firestore, 'courses', course.id, 'assessments', item.id, 'submissions', uid)),
          this.getPublishedGrade(course.id, 'assessments', item.id, uid),
        ]);
        const questions = Array.isArray(data['questions']) ? data['questions'] as StudentAssignment['questions'] : [];
        return {
          id: item.id, courseId: course.id, courseTitle: course.title,
          title: this.str(data['title']), description: this.str(data['description']),
          dueAt: data['dueAt'] instanceof Timestamp ? data['dueAt'] : null,
          maxPoints: typeof data['maxPoints'] === 'number' ? data['maxPoints'] : 0,
          status: this.str(data['status']), submission: submission.exists() ? submission.data() : null,
          grade, isAssessment: true,
          assessmentType: data['assessmentType'] as 'quiz' | 'midterm' | 'final',
          durationMinutes: typeof data['durationMinutes'] === 'number' ? data['durationMinutes'] : 0,
          questions,
        } satisfies StudentAssignment;
      }));
    }));
    return results.flat().sort((a, b) => (a.dueAt?.toMillis() ?? 0) - (b.dueAt?.toMillis() ?? 0));
  }

  async getStudentProgress(uid: string, courses?: StudentCourse[]): Promise<StudentCourseProgress[]> {
    const enrolled = courses ?? await this.listMyCourses(uid);
    return Promise.all(enrolled.map(async (course) => {
      const [assignments, assessments] = await Promise.all([
        this.listAssignments(uid, [course]), this.listAssessments(uid, [course]),
      ]);
      const activities = [...assignments, ...assessments];
      const submittedActivities = activities.filter((activity) =>
        activity.submission?.['status'] === 'submitted'
        || activity.submission?.['status'] === 'graded'
        || activity.grade !== null
      ).length;
      const grades = activities.map((activity) => activity.grade).filter(
        (grade): grade is Record<string, unknown> => !!grade
          && typeof grade['score'] === 'number'
          && typeof grade['maxPoints'] === 'number'
          && Number(grade['maxPoints']) > 0,
      );
      const averageGradePercent = grades.length
        ? Math.round(grades.reduce((sum, grade) => sum + Number(grade['score']) / Number(grade['maxPoints']) * 100, 0) / grades.length)
        : null;
      const completionPercent = activities.length
        ? Math.round(submittedActivities / activities.length * 100)
        : 0;
      return {
        courseId: course.id,
        courseTitle: course.title,
        submittedActivities,
        totalActivities: activities.length,
        completionPercent,
        completionStatus: activities.length === 0 ? 'No Activities'
          : completionPercent === 100 ? 'Completed' : 'In Progress',
        averageGradePercent,
      };
    }));
  }

  async saveSubmission(uid: string, assignment: StudentAssignment, notes: string, submit: boolean, attachment?: { fileId: string; fileName: string; storagePath: string; contentType: string; sizeBytes: number }): Promise<void> {
    const deadline = assignment.dueAt?.toDate().getTime() ?? 0;
    if (deadline && deadline <= Date.now()) throw new Error('The assignment deadline has passed.');
    const ref = doc(this.firestore, 'courses', assignment.courseId, 'assignments', assignment.id, 'submissions', uid);
    const old = assignment.submission;
    const now = serverTimestamp();
    await setDoc(ref, {
      submissionId: uid, studentId: uid, courseId: assignment.courseId,
      assignmentId: assignment.id, status: submit ? 'submitted' : 'draft',
      notes: notes.trim(), attachments: attachment
        ? [...(Array.isArray(old?.['attachments']) ? old['attachments'] : []), attachment]
        : Array.isArray(old?.['attachments']) ? old['attachments'] : [],
      submittedAt: submit ? now : old?.['submittedAt'] ?? null,
      createdAt: old?.['createdAt'] ?? now, updatedAt: now,
    }, { merge: true });
  }

  async saveAssessmentSubmission(uid: string, assessment: StudentAssignment, answers: Record<string, string>, submit: boolean): Promise<void> {
    const deadline = assessment.dueAt?.toDate().getTime() ?? 0;
    if (deadline && deadline <= Date.now()) throw new Error('The assessment deadline has passed.');
    const ref = doc(this.firestore, 'courses', assessment.courseId, 'assessments', assessment.id, 'submissions', uid);
    const old = assessment.submission;
    const now = serverTimestamp();
    await setDoc(ref, {
      submissionId: uid, studentId: uid, courseId: assessment.courseId,
      assessmentId: assessment.id, status: submit ? 'submitted' : 'draft',
      answers, submittedAt: submit ? now : old?.['submittedAt'] ?? null,
      createdAt: old?.['createdAt'] ?? now, updatedAt: now,
    }, { merge: true });
  }

  async listPublishedGrades(uid: string): Promise<Record<string, unknown>[]> {
    const courses = await this.listMyCourses(uid);
    const [assignments, assessments] = await Promise.all([
      this.listAssignments(uid, courses), this.listAssessments(uid, courses),
    ]);
    return [...assignments, ...assessments].flatMap((activity) => activity.grade
      ? [{ id: activity.id, courseId: activity.courseId, assignmentTitle: activity.title, ...activity.grade }]
      : []);
  }

  async getPreferences(uid: string): Promise<StudentPreferences> {
    const snap = await getDoc(doc(this.firestore, 'studentPreferences', uid));
    return snap.exists() ? { ...DEFAULT_STUDENT_PREFERENCES, ...snap.data() } : { ...DEFAULT_STUDENT_PREFERENCES };
  }

  async savePreferences(uid: string, preferences: StudentPreferences): Promise<void> {
    await setDoc(doc(this.firestore, 'studentPreferences', uid), { ...preferences, updatedAt: serverTimestamp() });
  }

  private async getPublishedGrade(
    courseId: string, activityCollection: 'assignments' | 'assessments', activityId: string, uid: string,
  ): Promise<Record<string, unknown> | null> {
    try {
      const grade = await getDoc(doc(this.firestore, 'courses', courseId, activityCollection, activityId, 'grades', uid));
      return grade.exists() && grade.data()['status'] === 'published' ? grade.data() : null;
    } catch (error) {
      // Draft grades are intentionally unreadable to students under Firestore rules.
      if (typeof error === 'object' && error !== null && 'code' in error
        && (error as { code?: unknown }).code === 'permission-denied') return null;
      throw error;
    }
  }

  private async courseFromDoc(id: string, data: Record<string, unknown>, uid: string): Promise<StudentCourse> {
    const enrollment = await getDoc(doc(this.firestore, 'courses', id, 'enrollments', uid));
    const request = await getDoc(doc(this.firestore, 'courses', id, 'enrollmentRequests', uid));
    const status = enrollment.exists() ? this.str(enrollment.data()['status']) : request.exists() ? this.str(request.data()['status']) : null;
    const instructorIds = Array.isArray(data['instructorIds']) ? data['instructorIds'] as string[] : [];
    return {
      id, title: this.str(data['title']), code: this.str(data['code'] ?? data['courseCode'] ?? id),
      description: this.str(data['description']), instructor: this.str(data['instructorName'] ?? data['instructor'] ?? instructorIds[0] ?? 'Course faculty'),
      credits: this.finiteNumber(data['credits']) ?? 0,
      category: this.str(data['category'] ?? 'Other'), imageUrl: this.str(data['imageUrl']),
      status: this.str(data['status']), progress: this.finiteNumber(data['progress']) ?? null,
      rating: this.finiteNumber(data['rating']),
      reviewCount: this.finiteNumber(data['reviewCount']),
      seatsAvailable: this.finiteNumber(data['seatsAvailable']),
      capacity: this.finiteNumber(data['capacity']),
      prerequisites: Array.isArray(data['prerequisites']) ? data['prerequisites'].filter((item): item is string => typeof item === 'string') : undefined,
      prerequisitesMet: typeof data['prerequisitesMet'] === 'boolean' ? data['prerequisitesMet'] : undefined,
      enrollmentStatus: status,
    };
  }

  private str(value: unknown): string { return typeof value === 'string' ? value : ''; }
  private finiteNumber(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) ? value : undefined; }
}

