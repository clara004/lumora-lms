import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';

import { UserProfileService } from './user-profile.service';

describe('UserProfileService', () => {
  let service: UserProfileService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UserProfileService,
        {
          provide: Firestore,
          useValue: {},
        },
      ],
    });

    service = TestBed.inject(UserProfileService);
  });

  it('builds a pending student profile payload matching firestore.rules', () => {
    const payload = service.buildPendingStudentProfilePayload({
      uid: 'student-123',
      email: 'student@example.com',
      displayName: '  Jane Doe  ',
    });

    expect(Object.keys(payload).sort()).toEqual([
      'createdAt',
      'displayName',
      'email',
      'role',
      'status',
      'studentNumber',
      'uid',
      'updatedAt',
    ]);
    expect(payload.uid).toBe('student-123');
    expect(payload.email).toBe('student@example.com');
    expect(payload.displayName).toBe('Jane Doe');
    expect(payload.role).toBe('student');
    expect(payload.status).toBe('pending');
    expect(payload.studentNumber).toBeNull();
    expect(payload.createdAt).toBeDefined();
    expect(payload.updatedAt).toBeDefined();
  });

  it('rejects empty or oversized display names', () => {
    expect(() =>
      service.buildPendingStudentProfilePayload({
        uid: 'student-123',
        email: 'student@example.com',
        displayName: '   ',
      })
    ).toThrow(/Display name/);

    expect(() =>
      service.buildPendingStudentProfilePayload({
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'A'.repeat(101),
      })
    ).toThrow(/Display name/);
  });

  it('maps Firestore permission errors to friendly messages', () => {
    expect(service.mapFirestoreError({ code: 'permission-denied' })).toContain(
      'Permission denied'
    );
    expect(service.mapFirestoreError({ code: 'unavailable' })).toContain(
      'Unable to reach Lumora servers'
    );
  });
});
