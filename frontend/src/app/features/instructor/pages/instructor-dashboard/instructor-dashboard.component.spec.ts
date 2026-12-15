import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { InstructorWorkspaceService } from '../../../../core/services/instructor-workspace.service';
import { InstructorDashboardComponent } from './instructor-dashboard.component';

describe('InstructorDashboardComponent', () => {
  let fixture: ComponentFixture<InstructorDashboardComponent>;
  const workspace = {
    listMyCourses: vi.fn().mockResolvedValue([{
      id: 'assigned-course', code: 'HCI-101', title: 'Interaction Design', status: 'published',
    }]),
    listCourseEnrollments: vi.fn().mockResolvedValue([]),
    listAssignments: vi.fn().mockResolvedValue([]),
    listAssignmentGradingQueue: vi.fn().mockResolvedValue([]),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    workspace.listMyCourses.mockResolvedValue([{
      id: 'assigned-course', code: 'HCI-101', title: 'Interaction Design', status: 'published',
    }]);
    await TestBed.configureTestingModule({
      imports: [InstructorDashboardComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: { uid: 'instructor-1', displayName: 'Dr. Example' } } },
        { provide: InstructorWorkspaceService, useValue: workspace },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(InstructorDashboardComponent);
  });

  it('loads only the signed-in instructor’s assigned courses and renders them', async () => {
    await fixture.componentInstance.ngOnInit();
    fixture.detectChanges();
    expect(workspace.listMyCourses).toHaveBeenCalledWith('instructor-1');
    expect(fixture.nativeElement.textContent).toContain('Interaction Design');
    expect(fixture.nativeElement.textContent).not.toContain('Unassigned course');
  });
});
