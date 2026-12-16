import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';

export type CourseStatus = 'draft' | 'published' | 'archived';
export type MaterialType = 'lecture' | 'slides' | 'reading' | 'multimedia' | 'other';
export type AssignmentStatus = 'draft' | 'published' | 'closed';
export type AssessmentType = 'quiz' | 'midterm' | 'final';

export interface CourseModuleItem {
  id: string;
  title: string;
  weeks: string;
  summary: string;
  status: 'completed' | 'active' | 'upcoming';
}

export interface InstructorCourse {
  id: string;
  courseId: string;
  title: string;
  code: string;
  description: string;
  status: CourseStatus;
  credits: number;
  instructorIds: string[];
  instructorName: string;
  category: string;
  term: string;
  schedule: string;
  location: string;
  capacity: number;
  level: string;
  department: string;
  prerequisites: string[];
  learningObjectives: string[];
  modules: CourseModuleItem[];
  imageUrl: string;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CourseInput {
  title: string;
  code: string;
  description: string;
  status: CourseStatus;
  credits: number;
  category: string;
  term: string;
  schedule: string;
  location: string;
  capacity: number;
  level: string;
  department: string;
  prerequisites: string[];
  learningObjectives: string[];
  modules: CourseModuleItem[];
  imageUrl: string;
}

export interface MaterialAttachment {
  fileId: string;
  fileName: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
}

export interface InstructorMaterial {
  id: string;
  materialId: string;
  courseId: string;
  title: string;
  description: string;
  status: 'draft' | 'published';
  materialType: MaterialType;
  moduleTitle: string;
  resourceUrl: string;
  attachments: MaterialAttachment[];
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MaterialInput {
  title: string;
  description: string;
  status: 'draft' | 'published';
  materialType: MaterialType;
  moduleTitle: string;
  resourceUrl: string;
}

export interface InstructorAssignment {
  id: string;
  activityType: 'assignment';
  assignmentId: string;
  courseId: string;
  title: string;
  description: string;
  maxPoints: number;
  dueAt: Timestamp | null;
  status: AssignmentStatus;
  assessmentType: 'assignment' | AssessmentType;
  weightPercent: number;
  latePolicy: string;
  rubric: string[];
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AssignmentInput {
  title: string;
  description: string;
  maxPoints: number;
  dueDateIso: string;
  status: AssignmentStatus;
  assessmentType: 'assignment' | AssessmentType;
  weightPercent: number;
  latePolicy: string;
  rubric: string[];
}

export interface AssessmentQuestion {
  id: string;
  prompt: string;
  questionType: 'mcq' | 'short_answer';
  options: string[];
  correctAnswer: string;
  points: number;
}

export interface InstructorAssessment {
  id: string;
  activityType: 'assessment';
  assessmentId: string;
  courseId: string;
  title: string;
  description: string;
  assessmentType: AssessmentType;
  durationMinutes: number;
  maxPoints: number;
  dueAt: Timestamp | null;
  status: AssignmentStatus;
  questions: AssessmentQuestion[];
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AssessmentInput {
  title: string;
  description: string;
  assessmentType: AssessmentType;
  durationMinutes: number;
  maxPoints: number;
  dueDateIso: string;
  status: AssignmentStatus;
  questions: AssessmentQuestion[];
}

export interface EnrolledStudentSummary {
  studentId: string;
  displayName: string;
  email: string;
  studentNumber: string | null;
  institutionalId: string | null;
  enrollmentStatus: string;
  enrolledAt: Timestamp | null;
}

export interface GradingQueueRow {
  studentId: string;
  displayName: string;
  email: string;
  studentNumber: string | null;
  submissionStatus: 'submitted' | 'late' | 'draft' | 'missing' | 'graded';
  submittedAt: Timestamp | null;
  notes: string;
  assessmentAnswers: string;
  attachments: MaterialAttachment[];
  gradeStatus: 'draft' | 'published' | 'ungraded';
  score: number | null;
  maxPoints: number;
  feedback: string;
  gradeCreatedAt: Timestamp | null;
  publishedAt: Timestamp | null;
}

export interface CourseAnnouncement {
  id: string;
  announcementId: string;
  courseId: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  createdAt: Timestamp | null;
}

export interface StudentProgressRecord {
  student: EnrolledStudentSummary;
  averagePercent: number | null;
  gradedCount: number;
  submittedCount: number;
  totalAssignments: number;
  completionPercent: number;
  performanceStatus: 'Excellent' | 'Good' | 'Needs Attention' | 'At Risk' | 'No Grades';
  grades: Array<{
    assignmentId: string;
    assignmentTitle: string;
    score: number | null;
    maxPoints: number;
    status: string;
    feedback: string;
  }>;
  note: string;
}

export interface CourseProgressReport {
  courseId: string;
  enrolledCount: number;
  averageGradePercent: number | null;
  meanCompletionPercent: number;
  atRiskCount: number;
  distribution: { A: number; B: number; C: number; D: number; F: number };
  milestones: Array<{
    assignmentId: string;
    title: string;
    dueAt: Timestamp | null;
    submittedCount: number;
    averagePercent: number | null;
  }>;
  students: StudentProgressRecord[];
}

export interface InstructorPreferences {
  courseSubmissions: boolean;
  enrollmentRequests: boolean;
  deadlineReminders: boolean;
  studentMessages: boolean;
  platformUpdates: boolean;
}

export const DEFAULT_INSTRUCTOR_PREFERENCES: InstructorPreferences = {
  courseSubmissions: true,
  enrollmentRequests: true,
  deadlineReminders: true,
  studentMessages: true,
  platformUpdates: false,
};

@Injectable({ providedIn: 'root' })
export class InstructorWorkspaceService {
  private readonly firestore = inject(Firestore);

  async listMyCourses(instructorUid: string): Promise<InstructorCourse[]> {
    const q = query(
      collection(this.firestore, 'courses'),
      where('instructorId', '==', instructorUid)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => this.parseCourse(d.id, d.data()))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async getCourse(courseId: string): Promise<InstructorCourse | null> {
    const snap = await getDoc(doc(this.firestore, 'courses', courseId));
    if (!snap.exists()) return null;
    return this.parseCourse(snap.id, snap.data());
  }

  async createCourse(
    instructorUid: string,
    instructorName: string,
    input: CourseInput
  ): Promise<InstructorCourse> {
    const title = input.title.trim();
    const code = input.code.trim().toUpperCase();
    if (!title || title.length > 150) throw new Error('Course title is required (max 150 characters).');
    if (!code || code.length > 32) throw new Error('Course code is required (max 32 characters).');
    if (input.credits < 0 || input.credits > 30) throw new Error('Credits must be between 0 and 30.');
    if (input.status === 'archived') throw new Error('Only administrators can archive courses.');

    const courseRef = doc(collection(this.firestore, 'courses'));
    const now = serverTimestamp();
    await setDoc(courseRef, {
      courseId: courseRef.id,
      title,
      code,
      description: input.description.trim(),
      status: input.status,
      credits: Number(input.credits),
      instructorIds: [instructorUid],
      instructorId: instructorUid,
      instructorName: instructorName.trim() || 'Course Faculty',
      category: input.category.trim() || 'Computer Science',
      term: input.term.trim() || 'Fall 2026',
      schedule: input.schedule.trim(),
      location: input.location.trim(),
      capacity: Math.max(1, Math.min(2000, Math.round(Number(input.capacity) || 60))),
      level: input.level.trim() || 'Undergraduate',
      department: input.department.trim() || 'Computer Science',
      prerequisites: input.prerequisites.map((p) => p.trim()).filter(Boolean).slice(0, 20),
      learningObjectives: input.learningObjectives.map((o) => o.trim()).filter(Boolean).slice(0, 30),
      modules: input.modules.slice(0, 40),
      imageUrl: input.imageUrl.trim() || '/assets/student/dashboard-hci.png',
      createdBy: instructorUid,
      createdAt: now,
      updatedAt: now,
    });

    const created = await this.getCourse(courseRef.id);
    if (!created) throw new Error('Course was created but could not be reloaded.');
    return created;
  }

  async updateCourse(courseId: string, input: Partial<CourseInput>): Promise<void> {
    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title || title.length > 150) throw new Error('Course title is required (max 150 characters).');
      updates['title'] = title;
    }
    if (input.code !== undefined) {
      const code = input.code.trim().toUpperCase();
      if (!code || code.length > 32) throw new Error('Course code is required (max 32 characters).');
      updates['code'] = code;
    }
    if (input.description !== undefined) updates['description'] = input.description.trim();
    if (input.status !== undefined) updates['status'] = input.status;
    if (input.credits !== undefined) updates['credits'] = Number(input.credits);
    if (input.category !== undefined) updates['category'] = input.category.trim();
    if (input.term !== undefined) updates['term'] = input.term.trim();
    if (input.schedule !== undefined) updates['schedule'] = input.schedule.trim();
    if (input.location !== undefined) updates['location'] = input.location.trim();
    if (input.capacity !== undefined) updates['capacity'] = Math.max(1, Math.min(2000, Math.round(Number(input.capacity))));
    if (input.level !== undefined) updates['level'] = input.level.trim();
    if (input.department !== undefined) updates['department'] = input.department.trim();
    if (input.prerequisites !== undefined) updates['prerequisites'] = input.prerequisites.map((p) => p.trim()).filter(Boolean).slice(0, 20);
    if (input.learningObjectives !== undefined) updates['learningObjectives'] = input.learningObjectives.map((o) => o.trim()).filter(Boolean).slice(0, 30);
    if (input.modules !== undefined) updates['modules'] = input.modules.slice(0, 40);
    if (input.imageUrl !== undefined) updates['imageUrl'] = input.imageUrl.trim();

    await updateDoc(doc(this.firestore, 'courses', courseId), updates);
  }

  async listMaterials(courseId: string): Promise<InstructorMaterial[]> {
    const q = query(
      collection(this.firestore, 'courses', courseId, 'materials'),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => this.parseMaterial(d.id, courseId, d.data()));
  }

  async saveMaterial(
    instructorUid: string,
    courseId: string,
    input: MaterialInput,
    existingId?: string
  ): Promise<string> {
    const title = input.title.trim();
    if (!title || title.length > 150) throw new Error('Material title is required (max 150 characters).');
    const resourceUrl = input.resourceUrl.trim();
    if (resourceUrl) {
      let parsed: URL;
      try { parsed = new URL(resourceUrl); } catch { throw new Error('Enter a valid HTTPS resource URL.'); }
      if (parsed.protocol !== 'https:') throw new Error('Course resources must use HTTPS.');
    }
    const colRef = collection(this.firestore, 'courses', courseId, 'materials');
    if (existingId) {
      await updateDoc(doc(colRef, existingId), {
        title,
        description: input.description.trim(),
        status: input.status,
        materialType: input.materialType,
        moduleTitle: input.moduleTitle.trim(),
        resourceUrl,
        updatedAt: serverTimestamp(),
      });
      return existingId;
    }

    const ref = doc(colRef);
    const now = serverTimestamp();
    await setDoc(ref, {
      materialId: ref.id,
      courseId,
      title,
      description: input.description.trim(),
      status: input.status,
      materialType: input.materialType,
      moduleTitle: input.moduleTitle.trim(),
      resourceUrl,
      attachments: [],
      createdBy: instructorUid,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  }

  async addMaterialAttachment(courseId: string, materialId: string, attachment: MaterialAttachment): Promise<void> {
    const ref = doc(this.firestore, 'courses', courseId, 'materials', materialId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Material not found.');
    const old = Array.isArray(snap.data()['attachments']) ? snap.data()['attachments'] as MaterialAttachment[] : [];
    if (old.length >= 5) throw new Error('A material can have at most five files.');
    if (old.some((item) => item.fileId === attachment.fileId)) throw new Error('This file is already attached.');
    await updateDoc(ref, { attachments: [...old, attachment], updatedAt: serverTimestamp() });
  }

  async removeMaterialAttachment(courseId: string, materialId: string, fileId: string): Promise<MaterialAttachment | null> {
    const ref = doc(this.firestore, 'courses', courseId, 'materials', materialId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Material not found.');
    const old = Array.isArray(snap.data()['attachments']) ? snap.data()['attachments'] as MaterialAttachment[] : [];
    const removed = old.find((item) => item.fileId === fileId) ?? null;
    await updateDoc(ref, { attachments: old.filter((item) => item.fileId !== fileId), updatedAt: serverTimestamp() });
    return removed;
  }

  async listAssignments(courseId: string): Promise<InstructorAssignment[]> {
    const q = query(
      collection(this.firestore, 'courses', courseId, 'assignments'),
      orderBy('dueAt', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => this.parseAssignment(d.id, courseId, d.data()));
  }

  async saveAssignment(
    instructorUid: string,
    courseId: string,
    input: AssignmentInput,
    existingId?: string
  ): Promise<string> {
    const title = input.title.trim();
    if (!title || title.length > 150) throw new Error('Assignment title is required (max 150 characters).');
    const dueDate = new Date(input.dueDateIso);
    if (Number.isNaN(dueDate.getTime())) throw new Error('Enter a valid due date and time.');
    const colRef = collection(this.firestore, 'courses', courseId, 'assignments');

    if (existingId) {
      await updateDoc(doc(colRef, existingId), {
        title,
        description: input.description.trim(),
        dueAt: Timestamp.fromDate(dueDate),
        status: input.status,
        assessmentType: input.assessmentType,
        weightPercent: Math.max(0, Math.min(100, Number(input.weightPercent) || 0)),
        latePolicy: input.latePolicy.trim(),
        rubric: input.rubric.map((r) => r.trim()).filter(Boolean).slice(0, 20),
        updatedAt: serverTimestamp(),
      });
      return existingId;
    }

    const maxPoints = Number(input.maxPoints);
    if (!Number.isFinite(maxPoints) || maxPoints <= 0 || maxPoints > 1000) {
      throw new Error('Maximum points must be between 1 and 1000.');
    }

    const ref = doc(colRef);
    const now = serverTimestamp();
    await setDoc(ref, {
      assignmentId: ref.id,
      courseId,
      title,
      description: input.description.trim(),
      maxPoints,
      dueAt: Timestamp.fromDate(dueDate),
      status: input.status,
      assessmentType: input.assessmentType,
      weightPercent: Math.max(0, Math.min(100, Number(input.weightPercent) || 0)),
      latePolicy: input.latePolicy.trim(),
      rubric: input.rubric.map((r) => r.trim()).filter(Boolean).slice(0, 20),
      createdBy: instructorUid,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  }

  async listAssessments(courseId: string): Promise<InstructorAssessment[]> {
    const q = query(
      collection(this.firestore, 'courses', courseId, 'assessments'),
      orderBy('dueAt', 'asc')
    );
    const snap = await getDocs(q);
    return Promise.all(snap.docs.map(async (d) => {
      const key = await getDoc(doc(this.firestore, 'courses', courseId, 'assessments', d.id, 'answerKeys', 'current'));
      const answers = key.exists() && key.data()['answers'] && typeof key.data()['answers'] === 'object'
        ? key.data()['answers'] as Record<string, unknown> : {};
      return this.parseAssessment(d.id, courseId, d.data(), answers);
    }));
  }

  async saveAssessment(
    instructorUid: string,
    courseId: string,
    input: AssessmentInput,
    existingId?: string
  ): Promise<string> {
    const title = input.title.trim();
    if (!title || title.length > 150) throw new Error('Assessment title is required (max 150 characters).');
    const dueDate = new Date(input.dueDateIso);
    if (Number.isNaN(dueDate.getTime())) throw new Error('Enter a valid assessment due date.');
    const duration = Math.max(1, Math.min(300, Math.round(Number(input.durationMinutes) || 30)));
    const colRef = collection(this.firestore, 'courses', courseId, 'assessments');
    if (input.questions.length < 1 || input.questions.length > 3) {
      throw new Error('Assessments must contain between 1 and 3 questions.');
    }
    const maxPoints = Number(input.maxPoints);
    const questionPoints = input.questions.reduce((sum, question) => sum + Number(question.points), 0);
    if (!Number.isFinite(maxPoints) || maxPoints <= 0 || maxPoints > 1000 || questionPoints !== maxPoints) {
      throw new Error('Question points must add up to the assessment maximum points.');
    }
    for (const question of input.questions) {
      if (!question.id.trim() || question.id.length > 80 || !question.prompt.trim() || question.prompt.length > 1000
        || !Number.isFinite(question.points) || question.points <= 0 || question.points > 1000
        || question.options.length > 4 || question.options.some((option) => option.length > 200)
        || (question.questionType === 'mcq' && (question.options.length < 2 || !question.options.includes(question.correctAnswer)))) {
        throw new Error('Check the assessment question text, options, answer, and point values.');
      }
      if (question.questionType === 'short_answer' && question.correctAnswer.length > 2000) {
        throw new Error('Short-answer keys must be 2,000 characters or fewer.');
      }
    }
    if (new Set(input.questions.map((question) => question.id)).size !== input.questions.length) {
      throw new Error('Assessment question IDs must be unique.');
    }
    const publicQuestions = input.questions.map(({ correctAnswer: _answer, ...question }) => question);
    const answers = Object.fromEntries(input.questions.map((question) => [question.id, question.correctAnswer]));
    const batch = writeBatch(this.firestore);

    if (existingId) {
      const assessmentRef = doc(colRef, existingId);
      const keyRef = doc(this.firestore, 'courses', courseId, 'assessments', existingId, 'answerKeys', 'current');
      batch.update(assessmentRef, {
        title,
        description: input.description.trim(),
        assessmentType: input.assessmentType,
        durationMinutes: duration,
        dueAt: Timestamp.fromDate(dueDate),
        status: input.status,
        questions: publicQuestions,
        updatedAt: serverTimestamp(),
      });
      batch.set(keyRef, {
        answerKeyId: 'current', assessmentId: existingId, courseId, answers,
        updatedBy: instructorUid, updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return existingId;
    }

    const ref = doc(colRef);
    const now = serverTimestamp();
    batch.set(ref, {
      assessmentId: ref.id,
      courseId,
      title,
      description: input.description.trim(),
      assessmentType: input.assessmentType,
      durationMinutes: duration,
      maxPoints,
      dueAt: Timestamp.fromDate(dueDate),
      status: input.status,
      questions: publicQuestions,
      createdBy: instructorUid,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(this.firestore, 'courses', courseId, 'assessments', ref.id, 'answerKeys', 'current'), {
      answerKeyId: 'current', assessmentId: ref.id, courseId, answers,
      updatedBy: instructorUid, updatedAt: now,
    });
    await batch.commit();
    return ref.id;
  }

  async listCourseEnrollments(courseId: string): Promise<EnrolledStudentSummary[]> {
    const snap = await getDocs(collection(this.firestore, 'courses', courseId, 'enrollments'));
    const activeDocs = snap.docs.filter((d) => d.data()['status'] === 'active');

    return activeDocs.map((d) => {
        const data = d.data();
        const studentId = this.str(data['studentId']) || d.id;
        const displayName = this.str(data['studentName']) || this.str(data['displayName']) || studentId;
        const email = this.str(data['studentEmail']) || '';
        const studentNumber: string | null =
          typeof data['studentNumber'] === 'string' ? data['studentNumber'] : null;
        const institutionalId: string | null = null;

        return {
          studentId,
          displayName,
          email,
          studentNumber,
          institutionalId,
          enrollmentStatus: this.str(data['status']) || 'active',
          enrolledAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null,
        };
      });
  }

  async listPendingEnrollmentRequests(courseId: string): Promise<Array<{ studentId: string; status: string; createdAt: Timestamp | null }>> {
    try {
      const snap = await getDocs(
        query(collection(this.firestore, 'courses', courseId, 'enrollmentRequests'), where('status', '==', 'pending'))
      );
      return snap.docs.map((d) => ({
        studentId: this.str(d.data()['studentId']) || d.id,
        status: this.str(d.data()['status']),
        createdAt: d.data()['createdAt'] instanceof Timestamp ? d.data()['createdAt'] : null,
      }));
    } catch {
      return [];
    }
  }

  async listAssignmentGradingQueue(
    courseId: string,
    assignment: InstructorAssignment | InstructorAssessment
  ): Promise<GradingQueueRow[]> {
    const activityCollection = assignment.activityType === 'assessment' ? 'assessments' : 'assignments';
    const [students, submissionsSnap, gradesSnap] = await Promise.all([
      this.listCourseEnrollments(courseId),
      getDocs(collection(this.firestore, 'courses', courseId, activityCollection, assignment.id, 'submissions')),
      getDocs(collection(this.firestore, 'courses', courseId, activityCollection, assignment.id, 'grades')),
    ]);

    const subByStudent = new Map<string, Record<string, unknown>>();
    submissionsSnap.docs.forEach((d) => subByStudent.set(d.id, d.data()));

    const gradeByStudent = new Map<string, Record<string, unknown>>();
    gradesSnap.docs.forEach((d) => gradeByStudent.set(d.id, d.data()));

    const allIds = new Set<string>([
      ...students.map((s) => s.studentId),
      ...subByStudent.keys(),
      ...gradeByStudent.keys(),
    ]);
    const studentMap = new Map(students.map((s) => [s.studentId, s]));
    const dueMs = assignment.dueAt?.toDate().getTime() ?? null;

    return Array.from(allIds).map((studentId) => {
      const student = studentMap.get(studentId);
      const sub = subByStudent.get(studentId);
      const grade = gradeByStudent.get(studentId);
      const submittedAt = sub?.['submittedAt'] instanceof Timestamp ? sub['submittedAt'] : null;
      const rawSubStatus = this.str(sub?.['status']);

      let submissionStatus: GradingQueueRow['submissionStatus'] = 'missing';
      if (grade && grade['status'] === 'published') {
        submissionStatus = 'graded';
      } else if (rawSubStatus === 'submitted' || rawSubStatus === 'graded') {
        const isLate = Boolean(dueMs && submittedAt && submittedAt.toDate().getTime() > dueMs);
        submissionStatus = isLate ? 'late' : rawSubStatus === 'graded' ? 'graded' : 'submitted';
      } else if (rawSubStatus === 'draft') {
        submissionStatus = 'draft';
      }

      const rawGradeStatus = this.str(grade?.['status']);
      const gradeStatus: GradingQueueRow['gradeStatus'] =
        rawGradeStatus === 'published' ? 'published' : rawGradeStatus === 'draft' ? 'draft' : 'ungraded';

      return {
        studentId,
        displayName: student?.displayName || studentId,
        email: student?.email || '',
        studentNumber: student?.studentNumber ?? null,
        submissionStatus,
        submittedAt,
        notes: this.str(sub?.['notes']),
        assessmentAnswers: sub?.['answers'] && typeof sub['answers'] === 'object'
          ? JSON.stringify(sub['answers'])
          : this.str(sub?.['answers']),
        attachments: Array.isArray(sub?.['attachments']) ? (sub['attachments'] as MaterialAttachment[]) : [],
        gradeStatus,
        score: typeof grade?.['score'] === 'number' ? grade['score'] : null,
        maxPoints: typeof grade?.['maxPoints'] === 'number' ? grade['maxPoints'] : assignment.maxPoints,
        feedback: this.str(grade?.['feedback']),
        gradeCreatedAt: grade?.['createdAt'] instanceof Timestamp ? grade['createdAt'] : null,
        publishedAt: grade?.['publishedAt'] instanceof Timestamp ? grade['publishedAt'] : null,
      };
    });
  }

  async saveGrade(
    instructorUid: string,
    courseId: string,
    assignmentId: string,
    studentId: string,
    maxPoints: number,
    score: number,
    feedback: string,
    publish: boolean,
    existingCreatedAt: Timestamp | null,
    activityType: 'assignment' | 'assessment' = 'assignment'
  ): Promise<void> {
    if (!Number.isFinite(score) || score < 0 || score > maxPoints) {
      throw new Error(`Score must be between 0 and ${maxPoints}.`);
    }

    const activityCollection = activityType === 'assessment' ? 'assessments' : 'assignments';
    const gradeRef = doc(this.firestore, 'courses', courseId, activityCollection, assignmentId, 'grades', studentId);
    const revRef = doc(collection(gradeRef, 'revisions'));
    const status = publish ? 'published' : 'draft';
    const now = serverTimestamp();
    const batch = writeBatch(this.firestore);

    batch.set(gradeRef, {
      gradeId: studentId,
      studentId,
      courseId,
      assignmentId,
      score,
      maxPoints,
      status,
      feedback: feedback.trim(),
      gradedBy: instructorUid,
      publishedAt: publish ? now : null,
      createdAt: existingCreatedAt ?? now,
      updatedAt: now,
    });

    batch.set(revRef, {
      revisionId: revRef.id,
      studentId,
      courseId,
      assignmentId,
      score,
      maxPoints,
      status,
      feedback: feedback.trim(),
      gradedBy: instructorUid,
      createdAt: now,
    });

    await batch.commit();
  }

  async getCourseProgressReport(courseId: string): Promise<CourseProgressReport> {
    const [students, assignments, assessments, notesSnap] = await Promise.all([
      this.listCourseEnrollments(courseId),
      this.listAssignments(courseId),
      this.listAssessments(courseId),
      getDocs(collection(this.firestore, 'courses', courseId, 'studentNotes')),
    ]);
    const activities = [...assignments, ...assessments].filter((item) => item.status === 'published' || item.status === 'closed');

    const noteByStudent = new Map<string, string>();
    notesSnap.docs.forEach((d) => noteByStudent.set(d.id, this.str(d.data()['note'])));

    const queues = await Promise.all(
      activities.map(async (assignment) => ({
        assignment,
        rows: await this.listAssignmentGradingQueue(courseId, assignment),
      }))
    );

    const milestones = queues.map(({ assignment, rows }) => {
      const submittedCount = rows.filter(
        (r) => r.submissionStatus === 'submitted' || r.submissionStatus === 'graded' || r.submissionStatus === 'late'
      ).length;
      const graded = rows.filter((r) => r.gradeStatus === 'published' && r.score !== null && r.maxPoints > 0);
      const averagePercent = graded.length
        ? Math.round(graded.reduce((sum, r) => sum + ((r.score ?? 0) / r.maxPoints) * 100, 0) / graded.length)
        : null;
      return { assignmentId: assignment.id, title: assignment.title, dueAt: assignment.dueAt, submittedCount, averagePercent };
    });

    const distribution = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    const studentRecords: StudentProgressRecord[] = students.map((student) => {
      const grades = queues.map(({ assignment, rows }) => {
        const match = rows.find((r) => r.studentId === student.studentId);
        return {
          assignmentId: assignment.id,
          assignmentTitle: assignment.title,
          score: match?.gradeStatus === 'published' ? match.score : null,
          maxPoints: match?.gradeStatus === 'published' ? match.maxPoints : assignment.maxPoints,
          status: match?.gradeStatus ?? 'ungraded',
          feedback: match?.feedback ?? '',
          submitted: match?.submissionStatus === 'submitted' || match?.submissionStatus === 'graded' || match?.submissionStatus === 'late',
        };
      });

      const gradedItems = grades.filter((g) => g.score !== null && g.maxPoints > 0);
      const submittedCount = grades.filter((g) => g.submitted).length;
      const averagePercent = gradedItems.length
        ? Math.round(gradedItems.reduce((sum, g) => sum + ((g.score ?? 0) / g.maxPoints) * 100, 0) / gradedItems.length)
        : null;
      const completionPercent = activities.length
        ? Math.round((submittedCount / activities.length) * 100)
        : 0;

      if (averagePercent !== null) {
        if (averagePercent >= 90) distribution.A += 1;
        else if (averagePercent >= 80) distribution.B += 1;
        else if (averagePercent >= 70) distribution.C += 1;
        else if (averagePercent >= 60) distribution.D += 1;
        else distribution.F += 1;
      }

      let performanceStatus: StudentProgressRecord['performanceStatus'] = 'No Grades';
      if (averagePercent !== null) {
        if (averagePercent < 60 || (activities.length > 0 && completionPercent < 50)) {
          performanceStatus = 'At Risk';
        } else if (averagePercent < 75) {
          performanceStatus = 'Needs Attention';
        } else if (averagePercent < 90) {
          performanceStatus = 'Good';
        } else {
          performanceStatus = 'Excellent';
        }
      } else if (activities.length > 0 && completionPercent < 50) {
        performanceStatus = 'At Risk';
      }

      return {
        student,
        averagePercent,
        gradedCount: gradedItems.length,
        submittedCount,
        totalAssignments: activities.length,
        completionPercent,
        performanceStatus,
        grades: grades.map(({ submitted: _s, ...rest }) => rest),
        note: noteByStudent.get(student.studentId) ?? '',
      };
    });

    const averages = studentRecords
      .map((s) => s.averagePercent)
      .filter((v): v is number => v !== null);
    const averageGradePercent = averages.length
      ? Math.round(averages.reduce((a, b) => a + b, 0) / averages.length)
      : null;
    const meanCompletionPercent = studentRecords.length
      ? Math.round(studentRecords.reduce((sum, s) => sum + s.completionPercent, 0) / studentRecords.length)
      : 0;
    const atRiskCount = studentRecords.filter((s) => s.performanceStatus === 'At Risk').length;

    return {
      courseId,
      enrolledCount: students.length,
      averageGradePercent,
      meanCompletionPercent,
      atRiskCount,
      distribution,
      milestones,
      students: studentRecords,
    };
  }

  async saveStudentNote(
    instructorUid: string,
    courseId: string,
    studentId: string,
    note: string
  ): Promise<void> {
    await setDoc(doc(this.firestore, 'courses', courseId, 'studentNotes', studentId), {
      studentId,
      courseId,
      note: note.trim(),
      updatedBy: instructorUid,
      updatedAt: serverTimestamp(),
    });
  }

  async listAnnouncements(courseId: string): Promise<CourseAnnouncement[]> {
    const q = query(
      collection(this.firestore, 'courses', courseId, 'announcements'),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      announcementId: this.str(d.data()['announcementId']) || d.id,
      courseId,
      title: this.str(d.data()['title']),
      body: this.str(d.data()['body']),
      authorId: this.str(d.data()['authorId']),
      authorName: this.str(d.data()['authorName']),
      createdAt: d.data()['createdAt'] instanceof Timestamp ? d.data()['createdAt'] : null,
    }));
  }

  async createAnnouncement(
    instructorUid: string,
    instructorName: string,
    courseId: string,
    title: string,
    body: string
  ): Promise<void> {
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle) throw new Error('Announcement title is required.');
    if (!cleanBody) throw new Error('Announcement message is required.');
    const ref = doc(collection(this.firestore, 'courses', courseId, 'announcements'));
    const now = serverTimestamp();
    await setDoc(ref, {
      announcementId: ref.id,
      courseId,
      title: cleanTitle,
      body: cleanBody,
      authorId: instructorUid,
      authorName: instructorName.trim() || 'Instructor',
      createdAt: now,
      updatedAt: now,
    });
  }

  async getPreferences(uid: string): Promise<InstructorPreferences> {
    const snap = await getDoc(doc(this.firestore, 'instructorPreferences', uid));
    return snap.exists()
      ? { ...DEFAULT_INSTRUCTOR_PREFERENCES, ...(snap.data() as Partial<InstructorPreferences>) }
      : { ...DEFAULT_INSTRUCTOR_PREFERENCES };
  }

  async savePreferences(uid: string, prefs: InstructorPreferences): Promise<void> {
    await setDoc(doc(this.firestore, 'instructorPreferences', uid), {
      ...prefs,
      updatedAt: serverTimestamp(),
    });
  }

  private parseCourse(id: string, data: Record<string, unknown>): InstructorCourse {
    const status = data['status'];
    return {
      id,
      courseId: this.str(data['courseId']) || id,
      title: this.str(data['title']),
      code: this.str(data['code']) || id,
      description: this.str(data['description']),
      status: status === 'published' || status === 'archived' ? status : 'draft',
      credits: typeof data['credits'] === 'number' ? data['credits'] : 3,
      instructorIds: Array.isArray(data['instructorIds']) ? data['instructorIds'].filter((v): v is string => typeof v === 'string') : [],
      instructorName: this.str(data['instructorName']),
      category: this.str(data['category']) || 'Computer Science',
      term: this.str(data['term']) || 'Fall 2026',
      schedule: this.str(data['schedule']),
      location: this.str(data['location']),
      capacity: typeof data['capacity'] === 'number' ? data['capacity'] : 60,
      level: this.str(data['level']) || 'Undergraduate',
      department: this.str(data['department']) || 'Computer Science',
      prerequisites: Array.isArray(data['prerequisites']) ? data['prerequisites'].filter((v): v is string => typeof v === 'string') : [],
      learningObjectives: Array.isArray(data['learningObjectives']) ? data['learningObjectives'].filter((v): v is string => typeof v === 'string') : [],
      modules: Array.isArray(data['modules']) ? (data['modules'] as CourseModuleItem[]) : [],
      imageUrl: this.str(data['imageUrl']) || '/assets/student/dashboard-hci.png',
      createdBy: this.str(data['createdBy']),
      createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null,
      updatedAt: data['updatedAt'] instanceof Timestamp ? data['updatedAt'] : null,
    };
  }

  private parseMaterial(id: string, courseId: string, data: Record<string, unknown>): InstructorMaterial {
    const t = data['materialType'];
    const materialType: MaterialType =
      t === 'lecture' || t === 'slides' || t === 'reading' || t === 'multimedia' ? t : 'other';
    return {
      id,
      materialId: this.str(data['materialId']) || id,
      courseId,
      title: this.str(data['title']),
      description: this.str(data['description']),
      status: data['status'] === 'published' ? 'published' : 'draft',
      materialType,
      moduleTitle: this.str(data['moduleTitle']),
      resourceUrl: this.str(data['resourceUrl']),
      attachments: Array.isArray(data['attachments']) ? (data['attachments'] as MaterialAttachment[]) : [],
      createdBy: this.str(data['createdBy']),
      createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null,
      updatedAt: data['updatedAt'] instanceof Timestamp ? data['updatedAt'] : null,
    };
  }

  private parseAssignment(id: string, courseId: string, data: Record<string, unknown>): InstructorAssignment {
    const status = data['status'];
    const type = data['assessmentType'];
    return {
      id,
      activityType: 'assignment',
      assignmentId: this.str(data['assignmentId']) || id,
      courseId,
      title: this.str(data['title']),
      description: this.str(data['description']),
      maxPoints: typeof data['maxPoints'] === 'number' ? data['maxPoints'] : 100,
      dueAt: data['dueAt'] instanceof Timestamp ? data['dueAt'] : null,
      status: status === 'published' || status === 'closed' ? status : 'draft',
      assessmentType: type === 'quiz' || type === 'midterm' || type === 'final' ? type : 'assignment',
      weightPercent: typeof data['weightPercent'] === 'number' ? data['weightPercent'] : 10,
      latePolicy: this.str(data['latePolicy']),
      rubric: Array.isArray(data['rubric']) ? data['rubric'].filter((v): v is string => typeof v === 'string') : [],
      createdBy: this.str(data['createdBy']),
      createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null,
      updatedAt: data['updatedAt'] instanceof Timestamp ? data['updatedAt'] : null,
    };
  }

  private parseAssessment(id: string, courseId: string, data: Record<string, unknown>, answers: Record<string, unknown> = {}): InstructorAssessment {
    const status = data['status'];
    const type = data['assessmentType'];
    return {
      id,
      activityType: 'assessment',
      assessmentId: this.str(data['assessmentId']) || id,
      courseId,
      title: this.str(data['title']),
      description: this.str(data['description']),
      assessmentType: type === 'midterm' || type === 'final' ? type : 'quiz',
      durationMinutes: typeof data['durationMinutes'] === 'number' ? data['durationMinutes'] : 30,
      maxPoints: typeof data['maxPoints'] === 'number' ? data['maxPoints'] : 50,
      dueAt: data['dueAt'] instanceof Timestamp ? data['dueAt'] : null,
      status: status === 'published' || status === 'closed' ? status : 'draft',
      questions: Array.isArray(data['questions']) ? (data['questions'] as Omit<AssessmentQuestion, 'correctAnswer'>[]).map((q) => ({
        ...q,
        correctAnswer: typeof answers[q.id] === 'string' ? answers[q.id] as string : '',
      })) : [],
      createdBy: this.str(data['createdBy']),
      createdAt: data['createdAt'] instanceof Timestamp ? data['createdAt'] : null,
      updatedAt: data['updatedAt'] instanceof Timestamp ? data['updatedAt'] : null,
    };
  }

  private str(value: unknown): string {
    return typeof value === 'string' ? value : '';
  }
}
