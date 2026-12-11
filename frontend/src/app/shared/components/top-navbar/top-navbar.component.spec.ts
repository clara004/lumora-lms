import { TestBed } from '@angular/core/testing';
import { Timestamp } from '@angular/fire/firestore';

import { UserProfile } from '../../../core/models/user.model';
import { TopNavbarComponent } from './top-navbar.component';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'user-1',
    email: 'instructor@example.com',
    displayName: 'Dr. Clara',
    role: 'instructor',
    status: 'approved',
    studentNumber: null,
    institutionalId: null,
    institutionalIdVerified: false,
    institutionalIdVerifiedAt: null,
    institutionalIdVerifiedBy: null,
    registrationPolicyAcceptedAt: null,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    ...overrides,
  };
}

describe('TopNavbarComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TopNavbarComponent],
    }).compileComponents();
  });

  it('displays page title, user display name, and role badge', () => {
    const fixture = TestBed.createComponent(TopNavbarComponent);
    fixture.componentRef.setInput('profile', makeProfile());
    fixture.componentRef.setInput('pageTitle', 'Assignments');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.topbar__title')?.textContent?.trim()).toBe('Assignments');
    expect(el.querySelector('.topbar__user-name')?.textContent?.trim()).toBe('Dr. Clara');
    expect(el.textContent).toContain('Instructor');
  });

  it('uses SVG icons for the student search and shell controls', () => {
    const fixture = TestBed.createComponent(TopNavbarComponent);
    fixture.componentRef.setInput('profile', makeProfile({ role: 'student' }));
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.student-global-search svg')).not.toBeNull();
    expect(element.querySelector('.notification-button svg')).not.toBeNull();
    expect(element.querySelector('[aria-label="Toggle dark mode"] svg')).not.toBeNull();
    expect(element.querySelector('.student-profile-menu summary > svg')).not.toBeNull();
    expect(element.textContent).not.toContain('⌕');
  });

  it('emits menuToggle and signOutRequested and reflects loading/error states', () => {
    const fixture = TestBed.createComponent(TopNavbarComponent);
    fixture.componentRef.setInput('profile', makeProfile());
    fixture.componentRef.setInput('menuOpen', true);
    fixture.detectChanges();

    const menuSpy = vi.fn();
    const signOutSpy = vi.fn();
    fixture.componentInstance.menuToggle.subscribe(menuSpy);
    fixture.componentInstance.signOutRequested.subscribe(signOutSpy);

    const menuBtn = fixture.nativeElement.querySelector(
      '.topbar__menu-btn'
    ) as HTMLButtonElement;
    expect(menuBtn.getAttribute('aria-expanded')).toBe('true');
    menuBtn.click();
    expect(menuSpy).toHaveBeenCalledTimes(1);

    const signOutBtn = fixture.nativeElement.querySelector(
      '.topbar__right .btn'
    ) as HTMLButtonElement;
    signOutBtn.click();
    expect(signOutSpy).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('isSigningOut', true);
    fixture.componentRef.setInput('signOutError', 'Network error while signing out.');
    fixture.detectChanges();

    expect(signOutBtn.disabled).toBe(true);
    expect(signOutBtn.textContent).toContain('Signing out...');
    expect(fixture.nativeElement.querySelector('.topbar__error-banner')?.textContent).toContain(
      'Network error while signing out.'
    );
  });
});
