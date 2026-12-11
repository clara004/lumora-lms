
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

function validAssignmentData(assignmentId, createdBy = 'instructor-1') {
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
    updatedAt: serverTimestamp()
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

before(async () => {
  const rules = readFileSync(
    resolve(__dirname, '../firestore.rules'),
    'utf8'
  );

  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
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
      instructorIds: ['instructor-1']
    });

    await setDoc(doc(db, 'courses/course-b'), {
      courseId: 'course-b',
      title: 'Published Course B',
      status: 'published',
      instructorIds: ['instructor-2']
    });

    await setDoc(doc(db, 'courses/course-draft'), {
      courseId: 'course-draft',
      title: 'Draft Course',
      status: 'draft',
      instructorIds: ['instructor-1']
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

  assert.equal(result.size, 2);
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

  assert.equal(result.size, 3);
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
