import { TestBed } from '@angular/core/testing';
import { Firestore, Timestamp } from '@angular/fire/firestore';
import { Functions } from '@angular/fire/functions';

import {
  ADMIN_USERS_GATEWAY,
  AdminUsersGateway,
  AdminUsersService,
} from './admin-users.service';

describe('AdminUsersService', () => {
  let service: AdminUsersService;
  let gateway: AdminUsersGateway;

  beforeEach(() => {
    gateway = {
      listUserDocs: vi.fn().mockResolvedValue([
        {
          id: 'student-1',
          data: {
            uid: 'student-1',
            email: 'student-1@example.com',
            displayName: 'Jane Doe',
            role: 'student',
            status: 'pending',
            studentNumber: null,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          },
        },
      ]),
      callFunction: vi.fn().mockResolvedValue({
        ok: true,
        uid: 'student-1',
        role: 'student',
        status: 'approved',
        studentNumber: 'LM-2026-00001',
        auditLogId: 'log-1',
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminUsersService,
        { provide: Firestore, useValue: {} },
        { provide: Functions, useValue: {} },
        { provide: ADMIN_USERS_GATEWAY, useValue: gateway },
      ],
    });

    service = TestBed.inject(AdminUsersService);
  });

  it('lists and parses user profiles using the provided filters', async () => {
    const users = await service.listUsers({ role: 'student', status: 'pending' });

    expect(gateway.listUserDocs).toHaveBeenCalledWith({
      role: 'student',
      status: 'pending',
    });
    expect(users.length).toBe(1);
    expect(users[0].uid).toBe('student-1');
    expect(users[0].status).toBe('pending');
    expect(users[0].studentNumber).toBeNull();
  });

  it('invokes callable functions with validated trimmed payloads', async () => {
    await service.approveStudent('student-1');
    expect(gateway.callFunction).toHaveBeenCalledWith('approveStudent', {
      targetUid: 'student-1',
    });

    await service.approveStudent('student-1', true);
    expect(gateway.callFunction).toHaveBeenCalledWith('approveStudent', {
      targetUid: 'student-1',
      institutionalIdReviewed: true,
    });

    await service.rejectStudent('student-1', '  Missing ID  ');
    expect(gateway.callFunction).toHaveBeenCalledWith('rejectStudent', {
      targetUid: 'student-1',
      reason: 'Missing ID',
    });

    await service.suspendUser('student-1', '  Policy breach  ');
    expect(gateway.callFunction).toHaveBeenCalledWith('suspendUser', {
      targetUid: 'student-1',
      reason: 'Policy breach',
    });

    await service.restoreUser('student-1');
    expect(gateway.callFunction).toHaveBeenCalledWith('restoreUser', {
      targetUid: 'student-1',
    });

    await service.promoteToInstructor('student-1', 'TA assignment');
    expect(gateway.callFunction).toHaveBeenCalledWith('promoteToInstructor', {
      targetUid: 'student-1',
      reason: 'TA assignment',
    });
  });

  it('maps callable error codes to friendly messages', () => {
    expect(service.mapError({ code: 'functions/unauthenticated' })).toContain(
      'session has expired'
    );
    expect(
      service.mapError({
        code: 'functions/failed-precondition',
        message: 'Only pending students can be approved.',
      })
    ).toBe('Only pending students can be approved.');
  });
});
