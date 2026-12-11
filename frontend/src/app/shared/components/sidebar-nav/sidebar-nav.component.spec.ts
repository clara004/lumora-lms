import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { getNavigationForRole } from '../../../core/navigation/role-navigation';
import { SidebarNavComponent } from './sidebar-nav.component';

describe('SidebarNavComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarNavComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('renders navigation items and workspace label', () => {
    const fixture = TestBed.createComponent(SidebarNavComponent);
    fixture.componentRef.setInput('items', getNavigationForRole('student'));
    fixture.componentRef.setInput('roleLabel', 'Student');
    fixture.componentRef.setInput('homeRoute', '/student');
    fixture.componentRef.setInput('profile', { role: 'student' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const links = Array.from(el.querySelectorAll('.sidebar__link')).map((a) =>
      a.textContent?.trim()
    );

    expect(links).toEqual(['Dashboard', 'Explore Courses', 'My Courses', 'Assignments', 'Grades & Progress', 'My Profile']);
  });

  it('applies open class when mobileOpen is true and emits closeRequested on close/escape/nav click', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SidebarNavComponent);
    fixture.componentRef.setInput('items', getNavigationForRole('admin'));
    fixture.componentRef.setInput('mobileOpen', true);
    fixture.detectChanges();

    const closeSpy = vi.fn();
    fixture.componentInstance.closeRequested.subscribe(closeSpy);

    const aside = fixture.nativeElement.querySelector('aside') as HTMLElement;
    expect(aside.classList.contains('sidebar--open')).toBe(true);

    const closeBtn = fixture.nativeElement.querySelector(
      '.sidebar__close-btn'
    ) as HTMLButtonElement;
    closeBtn.click();
    expect(closeSpy).toHaveBeenCalledTimes(1);

    aside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closeSpy).toHaveBeenCalledTimes(2);

    const navLink = fixture.nativeElement.querySelector('.sidebar__link') as HTMLAnchorElement;
    navLink.click();
    await fixture.whenStable();
    expect(closeSpy).toHaveBeenCalledTimes(3);
  });
});
