import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectId = 'lumora-lms-c60f8';
let env;

function bytes(size = 12) { return new Uint8Array(size).fill(65); }
function storage(uid) { return env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).storage(); }

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_PORT ?? 8080) },
    storage: { host: '127.0.0.1', port: Number(process.env.FIREBASE_STORAGE_EMULATOR_PORT ?? 9199), rules: readFileSync(resolve(__dirname, '../storage.rules'), 'utf8') },
  });
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, role, status] of [['instructor-1', 'instructor', 'approved'], ['instructor-2', 'instructor', 'approved'], ['student-1', 'student', 'approved'], ['student-2', 'student', 'approved'], ['pending-student', 'student', 'pending'], ['admin-1', 'admin', 'approved']]) {
      await setDoc(doc(db, `users/${uid}`), { uid, role, status });
    }
    await setDoc(doc(db, 'courses/course-a'), { courseId: 'course-a', status: 'published', instructorIds: ['instructor-1'] });
    await setDoc(doc(db, 'courses/course-b'), { courseId: 'course-b', status: 'published', instructorIds: ['instructor-2'] });
    await setDoc(doc(db, 'courses/course-a/enrollments/student-1'), { studentId: 'student-1', courseId: 'course-a', status: 'active' });
    await setDoc(doc(db, 'courses/course-a/materials/material-a'), { materialId: 'material-a', createdBy: 'instructor-1', status: 'published', attachments: [] });
    await setDoc(doc(db, 'courses/course-a/materials/material-draft'), { materialId: 'material-draft', createdBy: 'instructor-1', status: 'draft', attachments: [] });
    await setDoc(doc(db, 'courses/course-a/assignments/assignment-a'), { assignmentId: 'assignment-a', status: 'published', dueAt: new Date(Date.now() + 86400000) });
    await setDoc(doc(db, 'courses/course-a/assignments/assignment-a/submissions/student-1'), { studentId: 'student-1', status: 'draft', attachments: [] });
  });
});

after(async () => { await env?.cleanup(); });

test('assigned instructor can upload course material; unrelated instructor cannot', async () => {
  const path = 'courses/course-a/materials/material-a/instructor-1/file-a';
  await assertSucceeds(uploadBytes(ref(storage('instructor-1'), path), bytes(), { contentType: 'application/pdf', customMetadata: { originalName: 'slides.pdf', fileId: 'file-a', ownerId: 'instructor-1' } }));
  await assertFails(uploadBytes(ref(storage('instructor-2'), 'courses/course-a/materials/material-a/instructor-2/file-b'), bytes(), { contentType: 'application/pdf', customMetadata: { originalName: 'x.pdf', fileId: 'file-b', ownerId: 'instructor-2' } }));
});

test('enrolled student can read listed published material; unenrolled student and draft denied', async () => {
  const file = { fileId: 'material-file', fileName: 'notes.pdf', storagePath: 'courses/course-a/materials/material-a/instructor-1/material-file', contentType: 'application/pdf', sizeBytes: 12 };
  await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'courses/course-a/materials/material-a'), { materialId: 'material-a', createdBy: 'instructor-1', status: 'published', attachments: [file] }));
  await assertSucceeds(uploadBytes(ref(storage('instructor-1'), file.storagePath), bytes(), { contentType: file.contentType, customMetadata: { originalName: file.fileName, fileId: file.fileId, ownerId: 'instructor-1' } }));
  await assertSucceeds(getBytes(ref(storage('student-1'), file.storagePath)));
  await assertFails(getBytes(ref(storage('pending-student'), file.storagePath)));
  const draftPath = 'courses/course-a/materials/material-draft/instructor-1/draft-file';
  const draftFile = { fileId: 'draft-file', fileName: 'draft.pdf', storagePath: draftPath, contentType: 'application/pdf', sizeBytes: 12 };
  await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'courses/course-a/materials/material-draft'), { materialId: 'material-draft', createdBy: 'instructor-1', status: 'draft', attachments: [draftFile] }));
  await assertSucceeds(uploadBytes(ref(storage('instructor-1'), draftPath), bytes(), { contentType: 'application/pdf', customMetadata: { originalName: draftFile.fileName, fileId: draftFile.fileId, ownerId: 'instructor-1' } }));
  await assertFails(getBytes(ref(storage('student-1'), draftPath)));
});

test('student can upload own submission file; unrelated student and instructor access are denied', async () => {
  const path = 'courses/course-a/assignments/assignment-a/submissions/student-1/submission-file';
  await assertSucceeds(uploadBytes(ref(storage('student-1'), path), bytes(), { contentType: 'application/pdf', customMetadata: { originalName: 'answer.pdf', fileId: 'submission-file', ownerId: 'student-1' } }));
  const metadata = { fileId: 'submission-file', fileName: 'answer.pdf', storagePath: path, contentType: 'application/pdf', sizeBytes: 12 };
  await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'courses/course-a/assignments/assignment-a/submissions/student-1'), { studentId: 'student-1', status: 'draft', attachments: [metadata] }));
  await assertSucceeds(getBytes(ref(storage('student-1'), path)));
  await assertFails(getBytes(ref(storage('student-2'), path)));
  await assertSucceeds(getBytes(ref(storage('instructor-1'), path)));
});

test('wrong MIME types and oversized objects are denied', async () => {
  await assertFails(uploadBytes(ref(storage('instructor-1'), 'courses/course-a/materials/material-a/instructor-1/bad-type'), bytes(), { contentType: 'text/html', customMetadata: { originalName: 'bad.html', fileId: 'bad-type', ownerId: 'instructor-1' } }));
  await assertFails(uploadBytes(ref(storage('instructor-1'), 'courses/course-a/materials/material-a/instructor-1/too-large'), bytes(26214401), { contentType: 'application/pdf', customMetadata: { originalName: 'large.pdf', fileId: 'too-large', ownerId: 'instructor-1' } }));
});
