import { TestBed } from '@angular/core/testing';
import {
  Firestore,
  Timestamp,
  WriteBatch,
} from '@angular/fire/firestore';

import {
  USER_PROFILE_FIRESTORE_GATEWAY,
  UserProfileFirestoreGateway,
  UserProfileService,
} from './user-profile.service';

describe('UserProfileService', () => {
  let service: UserProfileService;
  let gateway: UserProfileFirestoreGateway;
  let batchMock: {
    set: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    commit: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    batchMock = {
      set: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn().mockResolvedValue(undefined),
    };

    gateway = {
      doc: vi.fn((_fs, path = '', ...segments: string[]) => ({
        path: [path, ...segments].filter(Boolean).join('/'),
      })) as unknown as UserProfileFirestoreGateway['doc'],
      docData: vi.fn(),
      getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
      serverTimestamp: vi.fn(() => 'SERVER_TIMESTAMP' as unknown as ReturnType<UserProfileFirestoreGateway['serverTimestamp']>),
      setDoc: vi.fn().mockResolvedValue(undefined),
      updateDoc: vi.fn().mockResolvedValue(undefined),
      deleteDoc: vi.fn().mockResolvedValue(undefined),
      writeBatch: vi.fn(() => batchMock as unknown as WriteBatch),
    };

    TestBed.configureTestingModule({
      providers: [
        UserProfileService,
        { provide: Firestore, useValue: {} },
        { provide: USER_PROFILE_FIRESTORE_GATEWAY, useValue: gateway },
      ],
    });

    service = TestBed.inject(UserProfileService);
  });

  it('builds a pending student profile payload matching firestore.rules', () => {
    const policyTimestamp = Timestamp.now();
    const payload = service.buildPendingStudentProfilePayload({
      uid: 'student-123',
      email: 'student@example.com',
      displayName: '  Jane Doe  ',
      institutionalId: '  STU-2026-001  ',
      registrationPolicyAcceptedAt: policyTimestamp,
    });

    expect(Object.keys(payload).sort()).toEqual([
      'createdAt',
      'displayName',
      'email',
      'institutionalId',
      'institutionalIdVerified',
      'institutionalIdVerifiedAt',
      'institutionalIdVerifiedBy',
      'registrationPolicyAcceptedAt',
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
    expect(payload.institutionalId).toBe('STU-2026-001');
    expect(payload.institutionalIdVerified).toBe(false);
    expect(payload.institutionalIdVerifiedAt).toBeNull();
    expect(payload.institutionalIdVerifiedBy).toBeNull();
    expect(payload.registrationPolicyAcceptedAt).toBe(policyTimestamp);
    expect(payload.createdAt).toBeDefined();
    expect(payload.updatedAt).toBeDefined();
  });

  it('rejects empty or oversized display names and oversized institutional IDs', () => {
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

    expect(() =>
      service.buildPendingStudentProfilePayload({
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'Jane Doe',
        institutionalId: '1'.repeat(101),
      })
    ).toThrow(/Institutional ID/);
  });

  it('creates and updates owner-scoped registration drafts without privileged fields', async () => {
    vi.mocked(gateway.getDoc).mockResolvedValueOnce({ exists: () => false } as never);
    await service.saveStudentRegistrationDraft({
      uid: 'student-123',
      email: 'student@example.com',
      displayName: '  Jane Doe  ',
      institutionalId: '  STU-2026-001  ',
    });

    expect(gateway.setDoc).toHaveBeenCalledWith(
      { path: 'registrationDrafts/student-123' },
      expect.objectContaining({
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'Jane Doe',
        institutionalId: 'STU-2026-001',
      })
    );
    const savedPayload = vi.mocked(gateway.setDoc).mock.calls[0][1] as Record<string, unknown>;
    expect(savedPayload['role']).toBe('student');
    expect(savedPayload['status']).toBeUndefined();
    expect(savedPayload['studentNumber']).toBeUndefined();

    vi.mocked(gateway.getDoc).mockResolvedValueOnce({ exists: () => false } as never);
    await service.saveStudentRegistrationDraft({
      uid: 'inst-123',
      email: 'instructor@example.com',
      displayName: 'Dr. Ada Lovelace',
      institutionalId: 'INS-2026-001',
      role: 'instructor',
    });
    const instructorPayload = vi.mocked(gateway.setDoc).mock.calls[1][1] as Record<string, unknown>;
    expect(instructorPayload['role']).toBe('instructor');
    expect(instructorPayload['status']).toBeUndefined();

    vi.mocked(gateway.getDoc).mockResolvedValueOnce({ exists: () => true } as never);
    await service.saveStudentRegistrationDraft({
      uid: 'student-123',
      email: 'student@example.com',
      displayName: 'Jane Updated',
      institutionalId: 'STU-2026-002',
    });

    expect(gateway.updateDoc).toHaveBeenCalledWith(
      { path: 'registrationDrafts/student-123' },
      expect.objectContaining({
        displayName: 'Jane Updated',
        institutionalId: 'STU-2026-002',
      })
    );
  });

  it('atomically creates pending profile and deletes registration draft in one batch', async () => {
    const policyAcceptedAt = Timestamp.now();
    const createdTimestamp = Timestamp.now();

    vi.mocked(gateway.getDoc)
      .mockResolvedValueOnce({ exists: () => false } as never)
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'student-123',
        data: () => ({
          uid: 'student-123',
          email: 'student@example.com',
          displayName: 'Jane Doe',
          role: 'student',
          status: 'pending',
          studentNumber: null,
          institutionalId: 'STU-2026-001',
          institutionalIdVerified: false,
          institutionalIdVerifiedAt: null,
          institutionalIdVerifiedBy: null,
          registrationPolicyAcceptedAt: policyAcceptedAt,
          createdAt: createdTimestamp,
          updatedAt: createdTimestamp,
        }),
      } as never);

    const created = await service.createPendingStudentProfile(
      {
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'Jane Doe',
        institutionalId: 'STU-2026-001',
        registrationPolicyAcceptedAt: policyAcceptedAt,
      },
      {
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'Jane Doe',
        institutionalId: 'STU-2026-001',
        policyAcceptedAt,
      }
    );

    expect(batchMock.set).toHaveBeenCalledWith(
      { path: 'users/student-123' },
      expect.objectContaining({
        role: 'student',
        status: 'pending',
        studentNumber: null,
        institutionalId: 'STU-2026-001',
        institutionalIdVerified: false,
        registrationPolicyAcceptedAt: policyAcceptedAt,
      })
    );
    expect(batchMock.delete).toHaveBeenCalledWith({
      path: 'registrationDrafts/student-123',
    });
    expect(batchMock.commit).toHaveBeenCalled();
    expect(created.institutionalId).toBe('STU-2026-001');
    expect(created.institutionalIdVerified).toBe(false);
  });

  it('cleans up an orphaned registration draft if the profile already exists', async () => {
    const policyAcceptedAt = Timestamp.now();
    const createdTimestamp = Timestamp.now();

    vi.mocked(gateway.getDoc).mockResolvedValueOnce({
      exists: () => true,
      id: 'student-123',
      data: () => ({
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'Jane Doe',
        role: 'student',
        status: 'pending',
        studentNumber: null,
        institutionalId: 'STU-2026-001',
        institutionalIdVerified: false,
        institutionalIdVerifiedAt: null,
        institutionalIdVerifiedBy: null,
        registrationPolicyAcceptedAt: policyAcceptedAt,
        createdAt: createdTimestamp,
        updatedAt: createdTimestamp,
      }),
    } as never);

    const existing = await service.createPendingStudentProfile(
      {
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'Jane Doe',
      },
      {
        uid: 'student-123',
        email: 'student@example.com',
        displayName: 'Jane Doe',
        institutionalId: 'STU-2026-001',
        policyAcceptedAt,
      }
    );

    expect(existing.uid).toBe('student-123');
    expect(batchMock.commit).not.toHaveBeenCalled();
    expect(gateway.deleteDoc).toHaveBeenCalledWith({
      path: 'registrationDrafts/student-123',
    });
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
