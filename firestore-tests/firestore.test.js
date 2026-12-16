
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing';

import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PROJECT_ID = 'lumora-lms-c60f8';
const FIRESTORE_EMULATOR_PORT = Number(process.env.FIRESTORE_EMULATOR_PORT ?? 8080);

let testEnv;

function authenticatedDb(uid, role, emailVerified = true) {
  return testEnv.authenticatedContext(uid, {
    email: `${uid}@example.com`,
    email_verified: emailVerified
  }).firestore();
}

async function assertDeniedCleanly(promise) {
  const err = await assertFails(promise);
  assert.doesNotMatch(
    err?.message ?? '',
    /maximum of 1000 expressions/i,
    `Expected clean denial without expression-limit failure, got: ${err?.message}`
  );
  return err;
}

function unauthenticatedDb() {
  return testEnv.unauthenticatedContext().firestore();
}

function assignmentPath(assignmentId = 'assignment-a') {
  return `courses/course-a/assignments/${assignmentId}`;
}

function submissionPath(studentId = 'student-1') {
  return `${assignmentPath()}/submissions/${studentId}`;
}

function gradePath(studentId = 'student-1') {
  return `${assignmentPath()}/grades/${studentId}`;
}

function validAssignmentData(assignmentId, createdBy = 'instructor-1', overrides = {}) {
  return {
    assignmentId,
    courseId: 'course-a',
    title: 'Test Assignment',
    description: 'Complete the assigned work.',
    maxPoints: 100,
    dueAt: Timestamp.fromDate(new Date('2027-01-15T12:00:00Z')),
    status: 'draft',
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function validAssessmentData(assessmentId, createdBy = 'instructor-1', overrides = {}) {
  return {
    assessmentId,
    courseId: 'course-a',
    title: 'HCI Quiz',
    description: 'Answer the questions.',
    assessmentType: 'quiz',
    durationMinutes: 30,
    maxPoints: 10,
    dueAt: Timestamp.fromDate(new Date('2027-01-15T12:00:00Z')),
    status: 'published',
    questions: [{ id: 'q1', prompt: 'Pick one', questionType: 'mcq', options: ['A', 'B'], points: 10 }],
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function validAssessmentSubmissionData(studentId, assessmentId) {
  return {
    submissionId: studentId, studentId, courseId: 'course-a', assessmentId,
    status: 'submitted', answers: { q1: 'B' }, submittedAt: serverTimestamp(),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
}

function validGradeData(studentId, activityId, overrides = {}) {
  return {
    gradeId: studentId, studentId, courseId: 'course-a', assignmentId: activityId,
    score: 8, maxPoints: 10, status: 'published', feedback: 'Good work.',
    gradedBy: 'instructor-1', publishedAt: serverTimestamp(),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

function validAttachment(overrides = {}) {
  return {
    fileId: 'file-001',
    fileName: 'instructions.pdf',
    storagePath:
      'courses/course-a/assignments/assignment-attachment-test/attachments/file-001',
    contentType: 'application/pdf',
    sizeBytes: 1024,
    ...overrides
  };
}

function validProfileData(uid, overrides = {}) {
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: 'New Student',
    role: 'student',
    status: 'pending',
    studentNumber: null,
    institutionalId: null,
    institutionalIdVerified: false,
    institutionalIdVerifiedAt: null,
    institutionalIdVerifiedBy: null,
    registrationPolicyAcceptedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides
  };
}

function validRegistrationDraftData(uid, overrides = {}) {
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: 'New Student',
    institutionalId: 'STU-2026-0001',
    policyAcceptedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides
  };
}

function validCourseData(courseId, overrides = {}) {
  return {
    courseId,
    title: 'Human Computer Interaction',
    code: 'CS-412',
    description: 'Study interaction design and usability.',
    status: 'draft',
    credits: 3,
    instructorIds: [],
    instructorId: null,
    instructorName: '',
    category: 'Design & HCI',
    term: 'Fall 2026',
    schedule: '',
    location: '',
    capacity: 60,
    level: 'Undergraduate',
    department: 'Computing',
    imageUrl: '',
    createdBy: 'admin-1',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

before(async () => {
  const rules = readFileSync(
    resolve(__dirname, '../firestore.rules'),
    'utf8'
  );

  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: FIRESTORE_EMULATOR_PORT,
      rules
    }
  });

  await testEnv.clearFirestore();

  // Seed test data without applying security rules.
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    // USER PROFILES

    const users = [
      {
        uid: 'student-1',
        role: 'student',
        status: 'approved'
      },
      {
        uid: 'student-2',
        role: 'student',
        status: 'approved'
      },
      {
        uid: 'student-3',
        role: 'student',
        status: 'approved'
      },
      {
        uid: 'pending-student',
        role: 'student',
        status: 'pending'
      },
      {
        uid: 'suspended-student',
        role: 'student',
        status: 'suspended'
      },
      {
        uid: 'rejected-student',
        role: 'student',
        status: 'rejected'
      },
      {
        uid: 'instructor-1',
        role: 'instructor',
        status: 'approved'
      },
      {
        uid: 'instructor-2',
        role: 'instructor',
        status: 'approved'
      },
      {
        uid: 'admin-1',
        role: 'admin',
        status: 'approved'
      }
    ];

    for (const user of users) {
      await setDoc(doc(db, `users/${user.uid}`), {
        uid: user.uid,
        email: `${user.uid}@example.com`,
        displayName: user.uid,
        role: user.role,
        status: user.status,
        studentNumber: null
      });
    }

    // COURSES

    await setDoc(doc(db, 'courses/course-a'), {
      courseId: 'course-a',
      title: 'Published Course A',
      status: 'published',
      instructorIds: ['instructor-1'],
      instructorId: 'instructor-1'
    });

    await setDoc(doc(db, 'courses/course-b'), {
      courseId: 'course-b',
      title: 'Published Course B',
      status: 'published',
      instructorIds: ['instructor-2'],
      instructorId: 'instructor-2'
    });

    await setDoc(doc(db, 'courses/course-draft'), {
      courseId: 'course-draft',
      title: 'Draft Course',
      status: 'draft',
      instructorIds: ['instructor-1'],
      instructorId: 'instructor-1'
    });

    await setDoc(doc(db, 'courses/course-admin-edit'), validCourseData('course-admin-edit', {
      status: 'published', createdAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
      updatedAt: Timestamp.fromDate(new Date('2026-01-01T00:00:00Z')),
    }));
    await setDoc(doc(db, 'courses/course-admin-archive'), validCourseData('course-admin-archive', {
      status: 'published', createdAt: Timestamp.fromDate(new Date('2026-01-02T00:00:00Z')),
      updatedAt: Timestamp.fromDate(new Date('2026-01-02T00:00:00Z')),
    }));
    await setDoc(doc(db, 'courses/course-admin-archive/enrollments/student-1'), {
      studentId: 'student-1', courseId: 'course-admin-archive', status: 'active',
    });
    await setDoc(doc(db, 'courses/course-admin-archive/assignments/history-assignment'), {
      assignmentId: 'history-assignment', courseId: 'course-admin-archive', title: 'Historical assignment', status: 'closed',
    });
    await setDoc(doc(db, 'courses/course-admin-archive/assignments/history-assignment/submissions/student-1'), {
      studentId: 'student-1', courseId: 'course-admin-archive', assignmentId: 'history-assignment', status: 'submitted',
    });
    await setDoc(doc(db, 'courses/course-admin-archive/assignments/history-assignment/grades/student-1'), {
      studentId: 'student-1', courseId: 'course-admin-archive', assignmentId: 'history-assignment', score: 95,
    });

    // ENROLLMENTS

    await setDoc(
      doc(db, 'courses/course-a/enrollments/student-1'),
      {
        studentId: 'student-1',
        courseId: 'course-a',
        status: 'active'
      }
    );

    await setDoc(
      doc(db, 'courses/course-a/enrollments/student-2'),
      {
        studentId: 'student-2',
        courseId: 'course-a',
        status: 'dropped'
      }
    );

    await setDoc(doc(db, 'courses/course-b/enrollmentRequests/student-2'), {
      requestId: 'student-2',
      studentId: 'student-2',
      courseId: 'course-b',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await setDoc(doc(db, 'courses/course-b/enrollmentRequests/student-3'), {
      requestId: 'student-3',
      studentId: 'student-3',
      courseId: 'course-b',
      status: 'rejected',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    // MATERIALS

    await setDoc(
      doc(db, 'courses/course-a/materials/material-published'),
      {
        materialId: 'material-published',
        courseId: 'course-a',
        title: 'Published Material',
        status: 'published'
      }
    );

    await setDoc(
      doc(db, 'courses/course-a/materials/material-draft'),
      {
        materialId: 'material-draft',
        courseId: 'course-a',
        title: 'Draft Material',
        status: 'draft'
      }
    );

    await setDoc(doc(db, 'courses/course-b/materials/material-b-published'), {
      materialId: 'material-b-published',
      courseId: 'course-b',
      title: 'Course B Material',
      status: 'published'
    });

    // ASSIGNMENTS

    await setDoc(
      doc(db, assignmentPath()),
      {
        assignmentId: 'assignment-a',
        courseId: 'course-a',
        title: 'Test Assignment',
        description: 'Complete the assigned work.',
        maxPoints: 100,
        dueAt: Timestamp.fromDate(
          new Date('2027-01-15T12:00:00Z')
        ),
        status: 'published',
        createdBy: 'instructor-1',
        createdAt: Timestamp.fromDate(
          new Date('2026-12-01T10:00:00Z')
        ),
        updatedAt: Timestamp.fromDate(
          new Date('2026-12-01T10:00:00Z')
        )
      }
    );

    await setDoc(doc(db, 'courses/course-a/assignments/student-submission-test'), {
      assignmentId: 'student-submission-test', courseId: 'course-a',
      title: 'Student submission test', description: 'Submit before the deadline.',
      maxPoints: 20, dueAt: Timestamp.fromDate(new Date('2027-01-15T12:00:00Z')),
      status: 'published', createdBy: 'instructor-1',
      createdAt: Timestamp.fromDate(new Date('2026-12-01T10:00:00Z')),
      updatedAt: Timestamp.fromDate(new Date('2026-12-01T10:00:00Z'))
    });
    await setDoc(doc(db, 'courses/course-a/assignments/expired-assignment'), {
      assignmentId: 'expired-assignment', courseId: 'course-a',
      title: 'Expired assignment', description: 'Past deadline.', maxPoints: 20,
      dueAt: Timestamp.fromDate(new Date('2026-01-15T12:00:00Z')),
      status: 'published', createdBy: 'instructor-1',
      createdAt: Timestamp.fromDate(new Date('2025-12-01T10:00:00Z')),
      updatedAt: Timestamp.fromDate(new Date('2025-12-01T10:00:00Z'))
    });

    // SUBMISSIONS

    await setDoc(doc(db, submissionPath()), {
      submissionId: 'submission-1',
      studentId: 'student-1',
      courseId: 'course-a',
      assignmentId: 'assignment-a',
      status: 'submitted'
    });

    // SUBMISSION REVISION

    await setDoc(
      doc(
        db,
        `${submissionPath()}/revisions/revision-1`
      ),
      {
        revisionId: 'revision-1',
        studentId: 'student-1',
        revisionNumber: 1
      }
    );

    // GRADES

    await setDoc(doc(db, gradePath()), {
      gradeId: 'grade-1',
      studentId: 'student-1',
      courseId: 'course-a',
      assignmentId: 'assignment-a',
      score: 85,
      maxPoints: 100,
      status: 'published'
    });

    await setDoc(doc(db, gradePath('student-2')), {
      gradeId: 'grade-2',
      studentId: 'student-2',
      courseId: 'course-a',
      assignmentId: 'assignment-a',
      score: 90,
      maxPoints: 100,
      status: 'published'
    });

    // GRADE REVISION

    await setDoc(
      doc(
        db,
        `${gradePath()}/revisions/grade-revision-1`
      ),
      {
        revisionId: 'grade-revision-1',
        studentId: 'student-1',
        score: 80
      }
    );
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});


// =============================================
// 1. AUTHENTICATION AND USER PROFILES
// =============================================

test('Unauthenticated users cannot read user profiles', async () => {
  const db = unauthenticatedDb();

  await assertFails(
    getDoc(doc(db, 'users/student-1'))
  );
});

test('Users can read their own profiles', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    getDoc(doc(db, 'users/student-1'))
  );
});

test('Users cannot read another student profile', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    getDoc(doc(db, 'users/student-2'))
  );
});

test('Pending students cannot browse courses', async () => {
  const db = authenticatedDb('pending-student', 'student');

  await assertFails(
    getDoc(doc(db, 'courses/course-a'))
  );
});

test('Unverified users cannot create student profiles', async () => {
  const db = authenticatedDb('unverified-new-student', 'student', false);

  await assertFails(
    setDoc(
      doc(db, 'users/unverified-new-student'),
      validProfileData('unverified-new-student')
    )
  );
});

test('Verified users can create their own pending student profile', async () => {
  const db = authenticatedDb('new-student', 'student');

  await assertSucceeds(
    setDoc(
      doc(db, 'users/new-student'),
      validProfileData('new-student')
    )
  );
});

test('Users cannot create an approved profile through self-registration', async () => {
  const db = authenticatedDb('fake-admin-student', 'student');

  await assertFails(
    setDoc(
      doc(db, 'users/fake-admin-student'),
      {
        ...validProfileData('fake-admin-student'),
        status: 'approved'
      }
    )
  );
});

test('Users cannot self-register with an instructor role', async () => {
  const db = authenticatedDb('fake-instructor', 'student');

  await assertFails(
    setDoc(
      doc(db, 'users/fake-instructor'),
      {
        ...validProfileData('fake-instructor'),
        role: 'instructor'
      }
    )
  );
});

test('Users can update their display name while approved', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    updateDoc(doc(db, 'users/student-1'), {
      displayName: 'Updated Student',
      updatedAt: serverTimestamp()
    })
  );
});

test('Users can update their display name while pending', async () => {
  const db = authenticatedDb('pending-student', 'student');

  await assertSucceeds(
    updateDoc(doc(db, 'users/pending-student'), {
      displayName: 'Updated Pending Student',
      updatedAt: serverTimestamp()
    })
  );
});

test('Users cannot change their own role', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    updateDoc(doc(db, 'users/student-1'), {
      role: 'admin',
      updatedAt: serverTimestamp()
    })
  );
});

test('Users cannot approve themselves', async () => {
  const db = authenticatedDb('pending-student', 'student');

  await assertFails(
    updateDoc(doc(db, 'users/pending-student'), {
      status: 'approved',
      updatedAt: serverTimestamp()
    })
  );
});

test('Suspended users cannot update their profile', async () => {
  const db = authenticatedDb('suspended-student', 'student');

  await assertFails(
    updateDoc(doc(db, 'users/suspended-student'), {
      displayName: 'Attempted Update',
      updatedAt: serverTimestamp()
    })
  );
});

test('Rejected users cannot update their profile', async () => {
  const db = authenticatedDb('rejected-student', 'student');

  await assertFails(
    updateDoc(doc(db, 'users/rejected-student'), {
      displayName: 'Attempted Update',
      updatedAt: serverTimestamp()
    })
  );
});

test('Students cannot delete their own profiles', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    deleteDoc(doc(db, 'users/student-1'))
  );
});

test('Unverified applicant can create and read only their own registration draft', async () => {
  const applicantDb = authenticatedDb('draft-applicant', 'student', false);
  const otherDb = authenticatedDb('other-applicant', 'student', false);

  await assertSucceeds(
    setDoc(
      doc(applicantDb, 'registrationDrafts/draft-applicant'),
      validRegistrationDraftData('draft-applicant')
    )
  );
  await assertSucceeds(getDoc(doc(applicantDb, 'registrationDrafts/draft-applicant')));
  await assertFails(getDoc(doc(otherDb, 'registrationDrafts/draft-applicant')));
  await assertFails(getDocs(collection(applicantDb, 'registrationDrafts')));
});

test('Applicants cannot include privileged fields in registration drafts or create unbacked institutionalId profiles', async () => {
  const unverifiedDb = authenticatedDb('forged-draft', 'student', false);
  await assertFails(
    setDoc(doc(unverifiedDb, 'registrationDrafts/forged-draft'), {
      ...validRegistrationDraftData('forged-draft'),
      role: 'admin'
    })
  );

  const verifiedDb = authenticatedDb('unbacked-student', 'student', true);
  await assertFails(
    setDoc(
      doc(verifiedDb, 'users/unbacked-student'),
      validProfileData('unbacked-student', {
        institutionalId: 'STU-FAKE-999',
        registrationPolicyAcceptedAt: serverTimestamp()
      })
    )
  );
});

test('Applicants cannot set studentNumber or institutionalIdVerified on create or update', async () => {
  const verifiedDb = authenticatedDb('priv-student', 'student', true);
  await assertFails(
    setDoc(
      doc(verifiedDb, 'users/priv-student'),
      validProfileData('priv-student', { studentNumber: 'LM-2026-99999' })
    )
  );
  await assertFails(
    setDoc(
      doc(verifiedDb, 'users/priv-student'),
      validProfileData('priv-student', { institutionalIdVerified: true })
    )
  );

  const existingPendingDb = authenticatedDb('pending-student', 'student', true);
  await assertFails(
    updateDoc(doc(existingPendingDb, 'users/pending-student'), {
      institutionalIdVerified: true,
      updatedAt: serverTimestamp()
    })
  );
  await assertFails(
    updateDoc(doc(existingPendingDb, 'users/pending-student'), {
      studentNumber: 'LM-2026-99999',
      updatedAt: serverTimestamp()
    })
  );
});

test('Verified applicant can atomically create pending profile from matching draft and delete the draft', async () => {
  const unverifiedDb = authenticatedDb('batch-student', 'student', false);
  await assertSucceeds(
    setDoc(
      doc(unverifiedDb, 'registrationDrafts/batch-student'),
      validRegistrationDraftData('batch-student')
    )
  );

  // Before email verification, deleting the draft is denied.
  await assertFails(deleteDoc(doc(unverifiedDb, 'registrationDrafts/batch-student')));

  const verifiedDb = authenticatedDb('batch-student', 'student', true);
  const draftSnap = await assertSucceeds(
    getDoc(doc(verifiedDb, 'registrationDrafts/batch-student'))
  );
  const draftData = draftSnap.data();

  const batch = writeBatch(verifiedDb);
  batch.set(
    doc(verifiedDb, 'users/batch-student'),
    validProfileData('batch-student', {
      institutionalId: draftData.institutionalId,
      registrationPolicyAcceptedAt: draftData.policyAcceptedAt
    })
  );
  batch.delete(doc(verifiedDb, 'registrationDrafts/batch-student'));
  await assertSucceeds(batch.commit());
});


// =============================================
// 2. COURSE CATALOG
// =============================================

test('Approved students can browse published courses', async () => {
  const db = authenticatedDb('student-2', 'student');

  await assertSucceeds(
    getDoc(doc(db, 'courses/course-b'))
  );
});

test('Approved students can query published courses', async () => {
  const db = authenticatedDb('student-2', 'student');

  const publishedCoursesQuery = query(
    collection(db, 'courses'),
    where('status', '==', 'published')
  );

  const result = await assertSucceeds(
    getDocs(publishedCoursesQuery)
  );

  assert.equal(result.size, 4);
});

test('Approved instructors can query all courses assigned to them', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');
  const assignedCoursesQuery = query(
    collection(db, 'courses'),
    where('instructorId', '==', 'instructor-1')
  );

  const result = await assertSucceeds(getDocs(assignedCoursesQuery));

  assert.deepEqual(
    result.docs.map((course) => course.id).sort(),
    ['course-a', 'course-draft']
  );
});

test('Students cannot read draft courses', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    getDoc(doc(db, 'courses/course-draft'))
  );
});

test('Admins can read draft courses', async () => {
  const db = authenticatedDb('admin-1', 'admin');

  await assertSucceeds(
    getDoc(doc(db, 'courses/course-draft'))
  );
});

test('Assigned instructors can read their course', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    getDoc(doc(db, 'courses/course-a'))
  );
});

test('Instructors cannot read another instructor course', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(doc(db, 'courses/course-a'))
  );
});

test('Approved administrators can create courses with validated schema', async () => {
  const db = authenticatedDb('admin-1', 'admin');
  await assertSucceeds(setDoc(doc(db, 'courses/course-admin-created'), validCourseData('course-admin-created')));
});

test('Approved instructors can create draft or published courses owned by themselves', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');
  const ownCourse = validCourseData('instructor-owned', {
    createdBy: 'instructor-1', instructorIds: ['instructor-1'], instructorId: 'instructor-1', status: 'draft'
  });
  await assertSucceeds(setDoc(doc(db, 'courses/instructor-owned'), ownCourse));
  await assertDeniedCleanly(setDoc(doc(db, 'courses/instructor-assigned-someone-else'), validCourseData('instructor-assigned-someone-else', {
    createdBy: 'instructor-1', instructorIds: ['instructor-2'], instructorId: 'instructor-2'
  })));
  await assertDeniedCleanly(setDoc(doc(db, 'courses/instructor-archived'), validCourseData('instructor-archived', {
    createdBy: 'instructor-1', instructorIds: ['instructor-1'], instructorId: 'instructor-1', status: 'archived'
  })));
});

test('Administrators can assign only approved instructor IDs to courses', async () => {
  const adminDb = authenticatedDb('admin-1', 'admin');
  const courseRef = doc(adminDb, 'courses/course-admin-edit');
  await assertSucceeds(updateDoc(courseRef, {
    instructorIds: ['instructor-1'], instructorId: 'instructor-1', updatedAt: serverTimestamp()
  }));
  await assertDeniedCleanly(updateDoc(courseRef, {
    instructorIds: ['student-1'], instructorId: 'student-1', updatedAt: serverTimestamp()
  }));
  const instructorDb = authenticatedDb('instructor-2', 'instructor');
  await assertDeniedCleanly(updateDoc(doc(instructorDb, 'courses/course-admin-edit'), {
    instructorIds: ['instructor-2'], instructorId: 'instructor-2', updatedAt: serverTimestamp()
  }));
});

test('Assigned instructors can create assessments without storing answer keys in student-readable documents', async () => {
  const instructorDb = authenticatedDb('instructor-1', 'instructor');
  const assessment = validAssessmentData('quiz-rules-test');
  await assertSucceeds(setDoc(doc(instructorDb, 'courses/course-a/assessments/quiz-rules-test'), assessment));
  await assertSucceeds(setDoc(doc(instructorDb, 'courses/course-a/assessments/quiz-rules-test/answerKeys/current'), {
    answerKeyId: 'current', assessmentId: 'quiz-rules-test', courseId: 'course-a',
    answers: { q1: 'A' }, updatedBy: 'instructor-1', updatedAt: serverTimestamp(),
  }));
  const studentDb = authenticatedDb('student-1', 'student');
  await assertSucceeds(getDoc(doc(studentDb, 'courses/course-a/assessments/quiz-rules-test')));
  await assertDeniedCleanly(getDoc(doc(studentDb, 'courses/course-a/assessments/quiz-rules-test/answerKeys/current')));
  const leakedAnswer = validAssessmentData('quiz-with-leaked-answer', 'instructor-1', {
    questions: [{ ...assessment.questions[0], correctAnswer: 'A' }],
  });
  await assertDeniedCleanly(setDoc(doc(instructorDb, 'courses/course-a/assessments/quiz-with-leaked-answer'), leakedAnswer));
  const unassignedInstructor = authenticatedDb('instructor-2', 'instructor');
  await assertDeniedCleanly(setDoc(doc(unassignedInstructor, 'courses/course-a/assessments/quiz-forbidden'), validAssessmentData('quiz-forbidden', 'instructor-2')));
});

test('Students can submit published assessments only for themselves and active course enrollments', async () => {
  const instructorDb = authenticatedDb('instructor-1', 'instructor');
  await assertSucceeds(setDoc(doc(instructorDb, 'courses/course-a/assessments/quiz-submission-test'), validAssessmentData('quiz-submission-test')));
  const studentDb = authenticatedDb('student-1', 'student');
  await assertSucceeds(setDoc(
    doc(studentDb, 'courses/course-a/assessments/quiz-submission-test/submissions/student-1'),
    validAssessmentSubmissionData('student-1', 'quiz-submission-test'),
  ));
  await assertDeniedCleanly(setDoc(
    doc(studentDb, 'courses/course-a/assessments/quiz-submission-test/submissions/student-2'),
    validAssessmentSubmissionData('student-2', 'quiz-submission-test'),
  ));
  const unenrolledDb = authenticatedDb('student-3', 'student');
  await assertDeniedCleanly(setDoc(
    doc(unenrolledDb, 'courses/course-a/assessments/quiz-submission-test/submissions/student-3'),
    validAssessmentSubmissionData('student-3', 'quiz-submission-test'),
  ));
});

test('Instructors can grade their own activity submissions; students can read only published grades', async () => {
  const instructorDb = authenticatedDb('instructor-1', 'instructor');
  const assessmentId = 'quiz-grading-test';
  await assertSucceeds(setDoc(doc(instructorDb, `courses/course-a/assessments/${assessmentId}`), validAssessmentData(assessmentId)));
  const studentDb = authenticatedDb('student-1', 'student');
  await assertSucceeds(setDoc(doc(studentDb, `courses/course-a/assessments/${assessmentId}/submissions/student-1`), validAssessmentSubmissionData('student-1', assessmentId)));
  await assertSucceeds(setDoc(doc(instructorDb, `courses/course-a/assessments/${assessmentId}/grades/student-1`), validGradeData('student-1', assessmentId)));
  await assertSucceeds(getDoc(doc(studentDb, `courses/course-a/assessments/${assessmentId}/grades/student-1`)));
  await assertDeniedCleanly(updateDoc(doc(studentDb, `courses/course-a/assessments/${assessmentId}/grades/student-1`), {
    score: 10, updatedAt: serverTimestamp(),
  }));
  const anotherInstructor = authenticatedDb('instructor-2', 'instructor');
  await assertDeniedCleanly(setDoc(doc(anotherInstructor, `courses/course-a/assessments/${assessmentId}/grades/student-1`), validGradeData('student-1', assessmentId)));
  await assertDeniedCleanly(setDoc(doc(instructorDb, `courses/course-a/assessments/${assessmentId}/grades/student-1/revisions/fake`), {
    revisionId: 'fake', studentId: 'student-1', courseId: 'course-a', assignmentId: assessmentId,
    score: 11, maxPoints: 10, status: 'published', feedback: '', gradedBy: 'instructor-1', createdAt: serverTimestamp(),
  }));
});

test('Assigned instructors can publish assignment grades within the assignment point limit', async () => {
  const instructorDb = authenticatedDb('instructor-1', 'instructor');
  const assignmentId = 'assignment-grade-test';
  await assertSucceeds(setDoc(doc(instructorDb, `courses/course-a/assignments/${assignmentId}`), validAssignmentData(assignmentId, 'instructor-1', { status: 'published' })));
  const studentDb = authenticatedDb('student-1', 'student');
  await assertSucceeds(setDoc(doc(studentDb, `courses/course-a/assignments/${assignmentId}/submissions/student-1`), {
    ...validStudentSubmissionData('student-1', assignmentId), status: 'submitted', submittedAt: serverTimestamp(),
  }));
  const gradeRef = doc(instructorDb, `courses/course-a/assignments/${assignmentId}/grades/student-1`);
  await assertSucceeds(setDoc(gradeRef, validGradeData('student-1', assignmentId, {
    maxPoints: 100, score: 90,
  })));
  await assertSucceeds(setDoc(doc(instructorDb, `courses/course-a/assignments/${assignmentId}/grades/student-1/revisions/grade-revision-test`), {
    revisionId: 'grade-revision-test', studentId: 'student-1', courseId: 'course-a', assignmentId,
    score: 90, maxPoints: 100, status: 'published', feedback: 'Good work.',
    gradedBy: 'instructor-1', createdAt: serverTimestamp(),
  }));
  await assertDeniedCleanly(updateDoc(gradeRef, { score: 101, updatedAt: serverTimestamp() }));
});

test('Progress notes are limited to managers of a course and its active students', async () => {
  const instructorDb = authenticatedDb('instructor-1', 'instructor');
  const note = {
    studentId: 'student-1', courseId: 'course-a', note: 'Check in next week.',
    updatedBy: 'instructor-1', updatedAt: serverTimestamp(),
  };
  await assertSucceeds(setDoc(doc(instructorDb, 'courses/course-a/studentNotes/student-1'), note));
  await assertSucceeds(getDoc(doc(instructorDb, 'courses/course-a/studentNotes/student-1')));
  const otherInstructor = authenticatedDb('instructor-2', 'instructor');
  await assertDeniedCleanly(setDoc(doc(otherInstructor, 'courses/course-a/studentNotes/student-1'), {
    ...note, updatedBy: 'instructor-2', updatedAt: serverTimestamp(),
  }));
  await assertDeniedCleanly(setDoc(doc(instructorDb, 'courses/course-a/studentNotes/student-3'), {
    ...note, studentId: 'student-3', updatedAt: serverTimestamp(),
  }));
});

test('Only approved administrators can create courses', async () => {
  const studentDb = authenticatedDb('student-1', 'student');
  const instructorDb = authenticatedDb('instructor-1', 'instructor');
  const anonymousDb = unauthenticatedDb();
  const data = validCourseData('course-forbidden');
  await assertDeniedCleanly(setDoc(doc(studentDb, 'courses/course-forbidden'), data));
  await assertDeniedCleanly(setDoc(doc(instructorDb, 'courses/course-forbidden'), data));
  await assertDeniedCleanly(setDoc(doc(anonymousDb, 'courses/course-forbidden'), data));
});

test('Administrators cannot hard-delete courses', async () => {
  const db = authenticatedDb('admin-1', 'admin');
  await assertDeniedCleanly(deleteDoc(doc(db, 'courses/course-admin-edit')));
});

test('Administrators can edit course details while immutable instructor and creator fields remain protected', async () => {
  const db = authenticatedDb('admin-1', 'admin');
  const ref = doc(db, 'courses/course-admin-edit');
  await assertSucceeds(updateDoc(ref, {
    title: 'Updated Interaction Design',
    description: 'Updated description.',
    status: 'draft',
    updatedAt: serverTimestamp(),
  }));
  await assertDeniedCleanly(updateDoc(ref, { instructorIds: ['admin-1'], updatedAt: serverTimestamp() }));
  await assertDeniedCleanly(updateDoc(ref, { createdBy: 'student-1', updatedAt: serverTimestamp() }));
});

test('Students, instructors, and unauthenticated users cannot edit or archive courses', async () => {
  const studentDb = authenticatedDb('student-1', 'student');
  const instructorDb = authenticatedDb('instructor-2', 'instructor');
  const anonymousDb = unauthenticatedDb();
  for (const db of [studentDb, instructorDb, anonymousDb]) {
    await assertDeniedCleanly(updateDoc(doc(db, 'courses/course-admin-edit'), {
      title: 'Unauthorized change', updatedAt: serverTimestamp(),
    }));
    await assertDeniedCleanly(updateDoc(doc(db, 'courses/course-admin-edit'), {
      status: 'archived', updatedAt: serverTimestamp(),
    }));
  }
});

test('Archiving preserves enrollment, assignment, submission, and grade history and blocks new enrollment', async () => {
  const adminDb = authenticatedDb('admin-1', 'admin');
  const studentDb = authenticatedDb('student-2', 'student');
  const courseRef = doc(adminDb, 'courses/course-admin-archive');
  await assertSucceeds(updateDoc(courseRef, { status: 'archived', updatedAt: serverTimestamp() }));
  await assertDeniedCleanly(updateDoc(courseRef, { status: 'published', updatedAt: serverTimestamp() }));

  const enrollment = await getDoc(doc(adminDb, 'courses/course-admin-archive/enrollments/student-1'));
  const assignment = await getDoc(doc(adminDb, 'courses/course-admin-archive/assignments/history-assignment'));
  const submission = await getDoc(doc(adminDb, 'courses/course-admin-archive/assignments/history-assignment/submissions/student-1'));
  const grade = await getDoc(doc(adminDb, 'courses/course-admin-archive/assignments/history-assignment/grades/student-1'));
  assert.equal(enrollment.exists(), true);
  assert.equal(assignment.exists(), true);
  assert.equal(submission.exists(), true);
  assert.equal(grade.exists(), true);

  await assertDeniedCleanly(setDoc(doc(studentDb, 'courses/course-admin-archive/enrollmentRequests/student-2'), {
    requestId: 'student-2', studentId: 'student-2', courseId: 'course-admin-archive',
    status: 'pending', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertDeniedCleanly(setDoc(doc(adminDb, 'courses/course-admin-archive/enrollments/student-2'), {
    studentId: 'student-2', courseId: 'course-admin-archive', status: 'active',
    assignedBy: 'admin-1', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
});

test('Course create validation rejects malformed fields and unapproved instructor relationships', async () => {
  const db = authenticatedDb('admin-1', 'admin');
  await assertDeniedCleanly(setDoc(doc(db, 'courses/course-bad-title'), validCourseData('course-bad-title', { title: 'x'.repeat(151) })));
  await assertDeniedCleanly(setDoc(doc(db, 'courses/course-bad-instructor'), validCourseData('course-bad-instructor', { instructorIds: ['student-1'] })));
  await assertDeniedCleanly(setDoc(doc(db, 'courses/course-extra-field'), validCourseData('course-extra-field', { extra: true })));
});


// =============================================
// 3. COURSE ENROLLMENTS
// =============================================

test('Students can read their own enrollment', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    getDoc(
      doc(db, 'courses/course-a/enrollments/student-1')
    )
  );
});

test('Students cannot read another student enrollment', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    getDoc(
      doc(db, 'courses/course-a/enrollments/student-2')
    )
  );
});

test('Assigned instructors can read course enrollments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    getDoc(
      doc(db, 'courses/course-a/enrollments/student-1')
    )
  );
});

test('Unassigned instructors cannot read course enrollments', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(
      doc(db, 'courses/course-a/enrollments/student-1')
    )
  );
});

test('Students can query their own enrollments with a studentId filter', async () => {
  const db = authenticatedDb('student-1', 'student');

  const enrollmentQuery = query(
    collection(db, 'courses/course-a/enrollments'),
    where('studentId', '==', 'student-1')
  );

  const result = await assertSucceeds(
    getDocs(enrollmentQuery)
  );

  assert.equal(result.size, 1);
});

test('Students cannot query another student enrollment', async () => {
  const db = authenticatedDb('student-1', 'student');

  const enrollmentQuery = query(
    collection(db, 'courses/course-a/enrollments'),
    where('studentId', '==', 'student-2')
  );

  await assertFails(
    getDocs(enrollmentQuery)
  );
});

test('Students cannot create enrollments directly', async () => {
  const db = authenticatedDb('student-2', 'student');

  await assertFails(
    setDoc(
      doc(db, 'courses/course-a/enrollments/student-2'),
      {
        studentId: 'student-2',
        courseId: 'course-a',
        status: 'active'
      }
    )
  );
});

test('Pending and rejected enrollment requests do not grant material access', async () => {
  const pendingStudent = authenticatedDb('student-2', 'student');
  const rejectedStudent = authenticatedDb('student-3', 'student');

  await assertFails(getDoc(doc(pendingStudent, 'courses/course-b/materials/material-b-published')));
  await assertFails(getDoc(doc(rejectedStudent, 'courses/course-b/materials/material-b-published')));
});

test('Only an approved admin can create an active enrollment', async () => {
  const studentDb = authenticatedDb('student-3', 'student');
  const instructorDb = authenticatedDb('instructor-2', 'instructor');
  const enrollment = {
    studentId: 'student-3',
    courseId: 'course-b',
    status: 'active',
    assignedBy: 'admin-1',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  await assertDeniedCleanly(setDoc(doc(studentDb, 'courses/course-b/enrollments/student-3'), enrollment));
  await assertDeniedCleanly(setDoc(doc(instructorDb, 'courses/course-b/enrollments/student-3'), enrollment));
  await assertDeniedCleanly(setDoc(doc(unauthenticatedDb(), 'courses/course-b/enrollments/student-3'), enrollment));
});

test('Admins can assign an approved student and that enrollment grants course and material access', async () => {
  const adminDb = authenticatedDb('admin-1', 'admin');
  const studentDb = authenticatedDb('student-2', 'student');
  const enrollmentRef = doc(adminDb, 'courses/course-b/enrollments/student-2');

  await assertSucceeds(setDoc(enrollmentRef, {
    studentId: 'student-2',
    courseId: 'course-b',
    status: 'active',
    assignedBy: 'admin-1',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));

  await assertSucceeds(getDoc(doc(studentDb, 'courses/course-b')));
  await assertSucceeds(getDoc(doc(studentDb, 'courses/course-b/enrollments/student-2')));
  await assertSucceeds(getDoc(doc(studentDb, 'courses/course-b/materials/material-b-published')));
});

test('An active enrollment record cannot be assigned a second time or overwritten by its student', async () => {
  const adminDb = authenticatedDb('admin-1', 'admin');
  const studentDb = authenticatedDb('student-2', 'student');
  const duplicate = {
    studentId: 'student-2',
    courseId: 'course-b',
    status: 'active',
    assignedBy: 'admin-1',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  await assertDeniedCleanly(setDoc(doc(adminDb, 'courses/course-b/enrollments/student-2'), duplicate));
  await assertDeniedCleanly(updateDoc(doc(studentDb, 'courses/course-b/enrollments/student-2'), { status: 'dropped' }));
});

test('Admins cannot assign pending users, instructors, or students to unpublished courses', async () => {
  const adminDb = authenticatedDb('admin-1', 'admin');
  const enrollment = (studentId, courseId) => ({
    studentId,
    courseId,
    status: 'active',
    assignedBy: 'admin-1',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  await assertDeniedCleanly(setDoc(doc(adminDb, 'courses/course-a/enrollments/pending-student'), enrollment('pending-student', 'course-a')));
  await assertDeniedCleanly(setDoc(doc(adminDb, 'courses/course-a/enrollments/instructor-1'), enrollment('instructor-1', 'course-a')));
  await assertDeniedCleanly(setDoc(doc(adminDb, 'courses/course-draft/enrollments/student-3'), enrollment('student-3', 'course-draft')));
});


// =============================================
// 4. COURSE MATERIALS
// =============================================

test('Enrolled students can read published materials', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    getDoc(
      doc(db, 'courses/course-a/materials/material-published')
    )
  );
});

test('Enrolled students cannot read draft materials', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    getDoc(
      doc(db, 'courses/course-a/materials/material-draft')
    )
  );
});

test('Unenrolled students cannot read published materials', async () => {
  const db = authenticatedDb('student-2', 'student');

  await assertFails(
    getDoc(
      doc(db, 'courses/course-a/materials/material-published')
    )
  );
});

test('Assigned instructors can read draft materials', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    getDoc(
      doc(db, 'courses/course-a/materials/material-draft')
    )
  );
});

test('Assigned instructors can create and update validated course resource metadata', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');
  const ref = doc(db, 'courses/course-a/materials/instructor-material');
  const material = {
    materialId: 'instructor-material', courseId: 'course-a', title: 'Lecture slides',
    description: 'Week one slides', status: 'published', materialType: 'slides',
    moduleTitle: 'Module 1', resourceUrl: 'https://example.com/slides', attachments: [],
    createdBy: 'instructor-1', createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  };
  await assertSucceeds(setDoc(ref, material));
  await assertSucceeds(updateDoc(ref, {
    resourceUrl: 'https://example.com/updated-slides', updatedAt: serverTimestamp()
  }));
  await assertDeniedCleanly(updateDoc(ref, {
    resourceUrl: 'javascript:alert(1)', updatedAt: serverTimestamp()
  }));
  const otherInstructorDb = authenticatedDb('instructor-2', 'instructor');
  await assertDeniedCleanly(updateDoc(doc(otherInstructorDb, 'courses/course-a/materials/instructor-material'), {
    title: 'Unauthorized', updatedAt: serverTimestamp()
  }));
});

test('Unassigned instructors cannot read another instructor materials', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(
      doc(db, 'courses/course-a/materials/material-published')
    )
  );
});

test('Students cannot create materials directly', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    setDoc(
      doc(db, 'courses/course-a/materials/fake-material'),
      {
        materialId: 'fake-material',
        courseId: 'course-a',
        title: 'Fake Material',
        description: '',
        status: 'published',
        attachments: [],
        createdBy: 'student-1',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }
    )
  );
});


// =============================================
// 5. ASSIGNMENT ACCESS
// =============================================

test('Enrolled students can read published assignments', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    getDoc(doc(db, assignmentPath()))
  );
});

test('Unenrolled students cannot read published assignments', async () => {
  const db = authenticatedDb('student-2', 'student');

  await assertFails(
    getDoc(doc(db, assignmentPath()))
  );
});

test('Pending students cannot read assignments', async () => {
  const db = authenticatedDb('pending-student', 'student');

  await assertFails(
    getDoc(doc(db, assignmentPath()))
  );
});

test('Assigned instructors can read assignments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    getDoc(doc(db, assignmentPath()))
  );
});

test('Unassigned instructors cannot read assignments', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(doc(db, assignmentPath()))
  );
});

test('Students can query published assignments when actively enrolled', async () => {
  const db = authenticatedDb('student-1', 'student');

  const assignmentsQuery = query(
    collection(db, 'courses/course-a/assignments'),
    where('status', '==', 'published')
  );

  const result = await assertSucceeds(
    getDocs(assignmentsQuery)
  );

  assert.equal(result.size, 4);
});

test('Unenrolled students cannot query assignments', async () => {
  const db = authenticatedDb('student-2', 'student');

  const assignmentsQuery = query(
    collection(db, 'courses/course-a/assignments'),
    where('status', '==', 'published')
  );

  await assertFails(
    getDocs(assignmentsQuery)
  );
});


// =============================================
// 6. ASSIGNMENT CREATION AND UPDATES
// =============================================

test('Assigned instructors can create valid assignments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    setDoc(
      doc(db, assignmentPath('assignment-created')),
      validAssignmentData('assignment-created')
    )
  );
});

test('Unassigned instructors cannot create assignments', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-unassigned')),
      validAssignmentData('assignment-unassigned', 'instructor-2')
    )
  );
});

test('Admins can create valid assignments', async () => {
  const db = authenticatedDb('admin-1', 'admin');

  await assertSucceeds(
    setDoc(
      doc(db, assignmentPath('assignment-admin')),
      validAssignmentData('assignment-admin', 'admin-1')
    )
  );
});

test('Students cannot create assignments', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-student')),
      validAssignmentData('assignment-student', 'student-1')
    )
  );
});

test('Assigned instructors can update allowed assignment fields', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    updateDoc(doc(db, assignmentPath()), {
      title: 'Updated Assignment Title',
      updatedAt: serverTimestamp()
    })
  );
});

test('Unassigned instructors cannot update assignments', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertDeniedCleanly(
    updateDoc(doc(db, assignmentPath()), {
      title: 'Unauthorized Update',
      updatedAt: serverTimestamp()
    })
  );
});

test('Students cannot update assignments', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertDeniedCleanly(
    updateDoc(doc(db, assignmentPath()), {
      title: 'Student Update',
      updatedAt: serverTimestamp()
    })
  );
});

test('Instructors cannot change maxPoints after assignment creation', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    updateDoc(doc(db, assignmentPath()), {
      maxPoints: 200,
      updatedAt: serverTimestamp()
    })
  );
});

test('Instructors cannot change assignmentId or courseId', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    updateDoc(doc(db, assignmentPath()), {
      courseId: 'course-b',
      updatedAt: serverTimestamp()
    })
  );
});

test('Instructors cannot delete assignments directly', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    deleteDoc(doc(db, assignmentPath()))
  );
});

test('Assignments cannot be created with maxPoints above 1000', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-invalid-points')),
      {
        ...validAssignmentData('assignment-invalid-points'),
        maxPoints: 1001
      }
    )
  );
});

test('Assignments cannot be created with zero or negative maxPoints', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-zero-points')),
      {
        ...validAssignmentData('assignment-zero-points'),
        maxPoints: 0
      }
    )
  );
});

test('Assignments cannot be created with empty titles', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-empty-title')),
      {
        ...validAssignmentData('assignment-empty-title'),
        title: ''
      }
    )
  );
});

test('Assignments cannot be created with oversized titles', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-oversized-title')),
      {
        ...validAssignmentData('assignment-oversized-title'),
        title: 'A'.repeat(151)
      }
    )
  );
});

test('Assignments cannot be created with an invalid status', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-invalid-status')),
      {
        ...validAssignmentData('assignment-invalid-status'),
        status: 'active'
      }
    )
  );
});

test('Assignments cannot be created with a mismatched courseId', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-wrong-course-id')),
      {
        ...validAssignmentData('assignment-wrong-course-id'),
        courseId: 'course-b'
      }
    )
  );
});

test('Assignments cannot be created with a mismatched assignmentId', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-wrong-id')),
      {
        ...validAssignmentData('other-assignment-id')
      }
    )
  );
});


// =============================================
// 7. ASSIGNMENT ATTACHMENT VALIDATION
// =============================================

test('Assignments can be created with valid attachments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  const attachment = validAttachment();

  await assertSucceeds(
    setDoc(
      doc(db, assignmentPath('assignment-attachment-test')),
      {
        ...validAssignmentData('assignment-attachment-test'),
        attachments: [attachment]
      }
    )
  );
});

test('Assignments can be created with five valid attachments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  const attachments = Array.from(
    { length: 5 },
    (_, index) => validAttachment({
      fileId: `file-${index}`,
      fileName: `file-${index}.pdf`,
      storagePath:
        `courses/course-a/assignments/assignment-five-attachments/attachments/file-${index}`
    })
  );

  await assertSucceeds(
    setDoc(
      doc(db, assignmentPath('assignment-five-attachments')),
      {
        ...validAssignmentData('assignment-five-attachments'),
        attachments
      }
    )
  );
});

test('Assignments can be created without attachments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    setDoc(
      doc(db, assignmentPath('assignment-no-attachments')),
      validAssignmentData('assignment-no-attachments')
    )
  );
});

test('Assignments cannot have more than five attachments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  const attachments = Array.from(
    { length: 6 },
    (_, index) => validAttachment({
      fileId: `file-${index}`,
      fileName: `file-${index}.pdf`,
      storagePath:
        `courses/course-a/assignments/assignment-too-many/attachments/file-${index}`
    })
  );

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-too-many')),
      {
        ...validAssignmentData('assignment-too-many'),
        attachments
      }
    )
  );
});

test('Assignments cannot contain unsupported attachment types', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-bad-type')),
      {
        ...validAssignmentData('assignment-bad-type'),
        attachments: [
          validAttachment({
            storagePath:
              'courses/course-a/assignments/assignment-bad-type/attachments/file-001',
            contentType: 'application/x-msdownload'
          })
        ]
      }
    )
  );
});

test('Assignments cannot contain attachments larger than 25 MiB', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-large-file')),
      {
        ...validAssignmentData('assignment-large-file'),
        attachments: [
          validAttachment({
            storagePath:
              'courses/course-a/assignments/assignment-large-file/attachments/file-001',
            sizeBytes: 26214401
          })
        ]
      }
    )
  );
});

test('Assignments cannot contain zero-byte attachments', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-zero-file')),
      {
        ...validAssignmentData('assignment-zero-file'),
        attachments: [
          validAttachment({
            storagePath:
              'courses/course-a/assignments/assignment-zero-file/attachments/file-001',
            sizeBytes: 0
          })
        ]
      }
    )
  );
});

test('Assignments cannot contain attachment paths from another assignment', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-wrong-path')),
      {
        ...validAssignmentData('assignment-wrong-path'),
        attachments: [
          validAttachment({
            storagePath:
              'courses/course-a/assignments/another-assignment/attachments/file-001'
          })
        ]
      }
    )
  );
});

test('Assignments cannot contain attachment paths from another course', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-wrong-course')),
      {
        ...validAssignmentData('assignment-wrong-course'),
        attachments: [
          validAttachment({
            storagePath:
              'courses/course-b/assignments/assignment-wrong-course/attachments/file-001'
          })
        ]
      }
    )
  );
});

test('Assignments cannot contain attachment metadata with extra fields', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-extra-field')),
      {
        ...validAssignmentData('assignment-extra-field'),
        attachments: [
          validAttachment({
            storagePath:
              'courses/course-a/assignments/assignment-extra-field/attachments/file-001',
            publicUrl: 'https://example.com/file.pdf'
          })
        ]
      }
    )
  );
});

test('Assignments reject an invalid fifth attachment on creation', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  const attachments = Array.from(
    { length: 5 },
    (_, index) => validAttachment({
      fileId: `file-${index}`,
      fileName: `file-${index}.pdf`,
      storagePath:
        `courses/course-a/assignments/assignment-fifth-bad/attachments/file-${index}`,
      contentType: index === 4 ? 'application/x-msdownload' : 'application/pdf'
    })
  );

  await assertDeniedCleanly(
    setDoc(
      doc(db, assignmentPath('assignment-fifth-bad')),
      {
        ...validAssignmentData('assignment-fifth-bad'),
        attachments
      }
    )
  );
});

test('Assigned instructors can update assignment attachments with five valid files', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  const attachments = Array.from(
    { length: 5 },
    (_, index) => validAttachment({
      fileId: `upd-${index}`,
      fileName: `upd-${index}.pdf`,
      storagePath:
        `courses/course-a/assignments/assignment-a/attachments/upd-${index}`
    })
  );

  await assertSucceeds(
    updateDoc(doc(db, assignmentPath()), {
      attachments,
      updatedAt: serverTimestamp()
    })
  );
});

test('Assigned instructors cannot update assignment attachments with invalid fifth file', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  const attachments = Array.from(
    { length: 5 },
    (_, index) => validAttachment({
      fileId: `badupd-${index}`,
      fileName: `badupd-${index}.pdf`,
      storagePath:
        index === 4
          ? 'courses/course-b/assignments/assignment-a/attachments/badupd-4'
          : `courses/course-a/assignments/assignment-a/attachments/badupd-${index}`
    })
  );

  await assertDeniedCleanly(
    updateDoc(doc(db, assignmentPath()), {
      attachments,
      updatedAt: serverTimestamp()
    })
  );
});


// =============================================
// 8. SUBMISSIONS
// =============================================

test('Students can read their own submission', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    getDoc(doc(db, submissionPath()))
  );
});

test('Students cannot read another student submission', async () => {
  const db = authenticatedDb('student-2', 'student');

  await assertFails(
    getDoc(doc(db, submissionPath()))
  );
});

test('Students cannot create submissions directly', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    setDoc(
      doc(db, 'courses/course-a/assignments/student-submission-test/submissions/student-2'),
      {
        submissionId: 'fake-submission',
        studentId: 'student-2', courseId: 'course-a', assignmentId: 'student-submission-test',
        status: 'submitted', notes: '', attachments: [], submittedAt: serverTimestamp(),
        createdAt: serverTimestamp(), updatedAt: serverTimestamp()
      }
    )
  );
});

function validStudentSubmissionData(uid, assignmentId = 'student-submission-test') {
  return { submissionId: uid, studentId: uid, courseId: 'course-a', assignmentId,
    status: 'draft', notes: '', attachments: [], submittedAt: null,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
}

test('Students can create their own submission drafts before the deadline', async () => {
  const db = authenticatedDb('student-1', 'student');
  await assertSucceeds(setDoc(doc(db, 'courses/course-a/assignments/student-submission-test/submissions/student-1'), validStudentSubmissionData('student-1')));
});

test('Students can save only their own submission attachment path metadata', async () => {
  const db = authenticatedDb('student-1', 'student');
  const attachment = { fileId: 'upload-a', fileName: 'answer.pdf', storagePath: 'courses/course-a/assignments/student-submission-test/submissions/student-1/upload-a', contentType: 'application/pdf', sizeBytes: 128 };
  await assertSucceeds(updateDoc(doc(db, 'courses/course-a/assignments/student-submission-test/submissions/student-1'), {
    attachments: [attachment], updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(db, 'courses/course-a/assignments/student-submission-test/submissions/student-1'), {
    attachments: [{ ...attachment, storagePath: 'courses/course-a/assignments/student-submission-test/submissions/student-2/upload-a' }], updatedAt: serverTimestamp(),
  }));
});

test('Students cannot submit another student assignment or identity', async () => {
  const db = authenticatedDb('student-1', 'student');
  await assertDeniedCleanly(setDoc(doc(db, 'courses/course-a/assignments/student-submission-test/submissions/student-2'), validStudentSubmissionData('student-2')));
});

test('Students cannot create submission drafts after the deadline', async () => {
  const db = authenticatedDb('student-1', 'student');
  await assertFails(setDoc(doc(db, 'courses/course-a/assignments/expired-assignment/submissions/student-1'), validStudentSubmissionData('student-1', 'expired-assignment')));
});

test('Students can request enrollment for themselves in a published course', async () => {
  const db = authenticatedDb('student-1', 'student');
  await assertSucceeds(setDoc(doc(db, 'courses/course-b/enrollmentRequests/student-1'), {
    requestId: 'student-1', studentId: 'student-1', courseId: 'course-b', status: 'pending',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  }));
});

test('Students cannot request enrollment for someone else', async () => {
  const db = authenticatedDb('student-1', 'student');
  await assertDeniedCleanly(setDoc(doc(db, 'courses/course-b/enrollmentRequests/student-2'), {
    requestId: 'student-2', studentId: 'student-2', courseId: 'course-b', status: 'pending',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  }));
});

test('Students cannot request enrollment in a course they already joined', async () => {
  const db = authenticatedDb('student-1', 'student');
  await assertDeniedCleanly(setDoc(doc(db, 'courses/course-a/enrollmentRequests/student-1'), {
    requestId: 'student-1', studentId: 'student-1', courseId: 'course-a', status: 'pending',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  }));
});

test('Students cannot request enrollment in an unpublished course', async () => {
  const db = authenticatedDb('student-1', 'student');
  await assertDeniedCleanly(setDoc(doc(db, 'courses/course-draft/enrollmentRequests/student-1'), {
    requestId: 'student-1', studentId: 'student-1', courseId: 'course-draft', status: 'pending',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  }));
});

test('Students can cancel and renew their own enrollment request', async () => {
  const db=authenticatedDb('student-1','student');
  const ref=doc(db,'courses/course-b/enrollmentRequests/student-1');
  await assertSucceeds(updateDoc(ref,{status:'cancelled',updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(ref,{status:'pending',updatedAt:serverTimestamp()}));
});

test('Students cannot write to course records', async () => {
  const db=authenticatedDb('student-1','student');
  await assertDeniedCleanly(updateDoc(doc(db,'courses/course-a'),{title:'Changed course'}));
});

test('Students can save only their own allowed notification preferences', async () => {
  const db=authenticatedDb('student-1','student');
  const data={courseAnnouncements:true,newMaterials:true,assignmentDeadlines:false,gradePublication:true,platformUpdates:false,updatedAt:serverTimestamp()};
  await assertSucceeds(setDoc(doc(db,'studentPreferences/student-1'),data));
  await assertDeniedCleanly(setDoc(doc(db,'studentPreferences/student-2'),data));
  await assertDeniedCleanly(setDoc(doc(db,'studentPreferences/student-1'),{...data,role:'admin'}));
});

test('Students cannot read another student submission revisions', async () => {
  const db = authenticatedDb('student-2', 'student');

  await assertFails(
    getDoc(
      doc(
        db,
        `${submissionPath()}/revisions/revision-1`
      )
    )
  );
});

test('Students can read their own submission revision history', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    getDoc(
      doc(
        db,
        `${submissionPath()}/revisions/revision-1`
      )
    )
  );
});

test('Students can query their own submissions with required filters', async () => {
  const db = authenticatedDb('student-1', 'student');

  const submissionsQuery = query(
    collection(db, `${assignmentPath()}/submissions`),
    where('studentId', '==', 'student-1'),
    where('courseId', '==', 'course-a'),
    where('assignmentId', '==', 'assignment-a')
  );

  const result = await assertSucceeds(
    getDocs(submissionsQuery)
  );

  assert.equal(result.size, 1);
});

test('Students cannot query another student submissions', async () => {
  const db = authenticatedDb('student-1', 'student');

  const submissionsQuery = query(
    collection(db, `${assignmentPath()}/submissions`),
    where('studentId', '==', 'student-2'),
    where('courseId', '==', 'course-a'),
    where('assignmentId', '==', 'assignment-a')
  );

  await assertFails(
    getDocs(submissionsQuery)
  );
});

test('Assigned instructors can read student submissions', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    getDoc(doc(db, submissionPath()))
  );
});

test('Unassigned instructors cannot read student submissions', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(doc(db, submissionPath()))
  );
});

test('Students cannot delete submissions', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    deleteDoc(doc(db, submissionPath()))
  );
});


// =============================================
// 9. GRADES
// =============================================

test('Students can read their own published grades', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertSucceeds(
    getDoc(doc(db, gradePath()))
  );
});

test('Students cannot read another student grades', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    getDoc(doc(db, gradePath('student-2')))
  );
});

test('Students cannot create grades directly', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    setDoc(
      doc(db, gradePath()),
      {
        gradeId: 'fake-grade',
        studentId: 'student-1',
        score: 100,
        status: 'published'
      }
    )
  );
});

test('Students cannot read grade revision audit history', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    getDoc(
      doc(
        db,
        `${gradePath()}/revisions/grade-revision-1`
      )
    )
  );
});

test('Assigned instructors can read grade revision history', async () => {
  const db = authenticatedDb('instructor-1', 'instructor');

  await assertSucceeds(
    getDoc(
      doc(
        db,
        `${gradePath()}/revisions/grade-revision-1`
      )
    )
  );
});

test('Unassigned instructors cannot read grade revision history', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(
      doc(
        db,
        `${gradePath()}/revisions/grade-revision-1`
      )
    )
  );
});

test('Students can query their own published grades with required filters', async () => {
  const db = authenticatedDb('student-1', 'student');

  const gradesQuery = query(
    collection(db, `${assignmentPath()}/grades`),
    where('studentId', '==', 'student-1'),
    where('courseId', '==', 'course-a'),
    where('assignmentId', '==', 'assignment-a'),
    where('status', '==', 'published')
  );

  const result = await assertSucceeds(
    getDocs(gradesQuery)
  );

  assert.equal(result.size, 1);
});

test('Students cannot query another student grades', async () => {
  const db = authenticatedDb('student-1', 'student');

  const gradesQuery = query(
    collection(db, `${assignmentPath()}/grades`),
    where('studentId', '==', 'student-2'),
    where('courseId', '==', 'course-a'),
    where('assignmentId', '==', 'assignment-a'),
    where('status', '==', 'published')
  );

  await assertFails(
    getDocs(gradesQuery)
  );
});

test('Students cannot update grades', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    updateDoc(doc(db, gradePath()), {
      score: 100
    })
  );
});

test('Students cannot delete grades', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    deleteDoc(doc(db, gradePath()))
  );
});


// =============================================
// 10. COURSE AND ASSIGNMENT ISOLATION
// =============================================

test('An instructor assigned to course B cannot access course A assignments', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(doc(db, assignmentPath()))
  );
});

test('An instructor assigned to course B cannot access course A materials', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(
      doc(db, 'courses/course-a/materials/material-published')
    )
  );
});

test('An instructor assigned to course B cannot access course A enrollments', async () => {
  const db = authenticatedDb('instructor-2', 'instructor');

  await assertFails(
    getDoc(
      doc(db, 'courses/course-a/enrollments/student-1')
    )
  );
});


// =============================================
// 11. BACKEND-ONLY OPERATIONS
// =============================================

test('Students cannot update submission documents', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    updateDoc(doc(db, submissionPath()), {
      status: 'graded'
    })
  );
});

test('Students cannot create submission revision documents', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    setDoc(
      doc(
        db,
        `${submissionPath()}/revisions/fake-revision`
      ),
      {
        revisionId: 'fake-revision',
        studentId: 'student-1',
        revisionNumber: 2
      }
    )
  );
});

test('Students cannot create grade revision documents', async () => {
  const db = authenticatedDb('student-1', 'student');

  await assertFails(
    setDoc(
      doc(
        db,
        `${gradePath()}/revisions/fake-grade-revision`
      ),
      {
        revisionId: 'fake-grade-revision',
        studentId: 'student-1',
        score: 100
      }
    )
  );
});

test('Admins can reactivate an existing non-active enrollment without creating another record', async () => {
  const adminDb = authenticatedDb('admin-1', 'admin');
  const studentDb = authenticatedDb('student-2', 'student');

  await assertSucceeds(setDoc(doc(adminDb, 'courses/course-a/enrollments/student-2'), {
    studentId: 'student-2',
    courseId: 'course-a',
    status: 'active',
    assignedBy: 'admin-1',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }));
  await assertSucceeds(getDoc(doc(studentDb, 'courses/course-a/materials/material-published')));
});
