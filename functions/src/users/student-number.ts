import {
  DocumentReference,
  DocumentSnapshot,
  FieldValue,
  Transaction,
} from 'firebase-admin/firestore';

export const SYSTEM_COUNTERS_COLLECTION = 'systemCounters';
export const STUDENT_NUMBERS_COUNTER_ID = 'studentNumbers';
export const STUDENT_NUMBERS_COUNTER_PATH =
  `${SYSTEM_COUNTERS_COLLECTION}/${STUDENT_NUMBERS_COUNTER_ID}`;

export function formatStudentNumber(year: number, sequence: number): string {
  return `LM-${year}-${String(sequence).padStart(5, '0')}`;
}

export interface StudentNumberAllocation {
  studentNumber: string;
  year: number;
  sequence: number;
}

/**
 * Computes and persists the next unique sequential student number inside an
 * active Firestore transaction using a pre-fetched counter snapshot.
 *
 * Callers must read `counterSnap` before performing any transaction writes.
 */
export function allocateStudentNumberInTransaction(
  tx: Pick<Transaction, 'set'>,
  counterRef: DocumentReference,
  counterSnap: DocumentSnapshot,
  now: Date = new Date()
): StudentNumberAllocation {
  const currentYear = now.getUTCFullYear();
  const data = counterSnap.exists ? counterSnap.data() ?? {} : {};

  const storedYear = typeof data['year'] === 'number' ? data['year'] : null;
  const storedSeq =
    typeof data['lastSequence'] === 'number' &&
    Number.isInteger(data['lastSequence']) &&
    data['lastSequence'] >= 0
      ? data['lastSequence']
      : 0;

  const nextSequence = storedYear === currentYear ? storedSeq + 1 : 1;
  const studentNumber = formatStudentNumber(currentYear, nextSequence);

  tx.set(counterRef, {
    year: currentYear,
    lastSequence: nextSequence,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {
    studentNumber,
    year: currentYear,
    sequence: nextSequence,
  };
}
