import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { StudentAssignment, StudentCourse, StudentLearningService } from '../../../../core/services/student-learning.service';
import { STUDENT_STORAGE } from '../../../../core/services/student-storage.service';

type AssignmentFilter = 'All' | 'Upcoming' | 'Submitted' | 'Overdue' | 'Graded';

@Component({ selector:'app-student-assignments', standalone:true, imports:[DatePipe], templateUrl:'./student-assignments.component.html', styleUrl:'./student-assignments.component.scss' })
export class StudentAssignmentsComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly learning = inject(StudentLearningService);
  private readonly storage = inject(STUDENT_STORAGE);
  readonly assignments = signal<StudentAssignment[]>([]);
  readonly courses = signal<StudentCourse[]>([]);
  readonly selected = signal<StudentAssignment | null>(null);
  readonly filter = signal<AssignmentFilter>('All');
  readonly search = signal('');
  readonly courseFilter = signal('All Courses');
  readonly notes = signal('');
  readonly selectedFile = signal<File | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly filters: AssignmentFilter[] = ['All','Upcoming','Submitted','Overdue','Graded'];
  readonly counts = computed(() => ({
    All:this.assignments().length,
    Upcoming:this.assignments().filter((a)=>!a.submission && this.isFuture(a)).length,
    Submitted:this.assignments().filter((a)=>!!a.submission?.['submittedAt']).length,
    Overdue:this.assignments().filter((a)=>this.isPast(a) && !a.submission?.['submittedAt']).length,
    Graded:this.assignments().filter((a)=>!!a.grade).length,
  }));
  readonly filtered = computed(() => this.assignments().filter((a) => {
    const text=`${a.title} ${a.courseTitle}`.toLowerCase(); const q=this.search().trim().toLowerCase();
    const filter=this.filter();
    const status=filter==='All' || (filter==='Upcoming' && !a.submission && this.isFuture(a)) || (filter==='Submitted' && !!a.submission?.['submittedAt']) || (filter==='Overdue' && this.isPast(a) && !a.submission?.['submittedAt']) || (filter==='Graded' && !!a.grade);
    return status && (!q || text.includes(q)) && (this.courseFilter()==='All Courses'||this.courseFilter()===a.courseId);
  }));

  async ngOnInit(): Promise<void> {
    const uid=this.auth.currentUser?.uid; if(!uid){this.error.set('Your session has expired. Please sign in again.');this.loading.set(false);return;}
    try { const courses=await this.learning.listMyCourses(uid);this.courses.set(courses);const assignments=await this.learning.listAssignments(uid,courses);this.assignments.set(assignments);this.selected.set(assignments[0]??null);this.select(this.selected()); }
    catch { this.error.set('Assignments could not be loaded. Please try again.'); }
    finally { this.loading.set(false); }
  }
  select(assignment: StudentAssignment|null): void { this.selected.set(assignment);this.notes.set(typeof assignment?.submission?.['notes']==='string'?String(assignment.submission['notes']):'');this.selectedFile.set(null);this.notice.set(null); }
  isFuture(a:StudentAssignment):boolean{return !!a.dueAt&&a.dueAt.toDate().getTime()>Date.now();}
  isPast(a:StudentAssignment):boolean{return !!a.dueAt&&a.dueAt.toDate().getTime()<=Date.now();}
  status(a:StudentAssignment):string { if(a.grade)return 'Graded';if(a.submission?.['submittedAt'])return 'Submitted';if(this.isPast(a))return 'Overdue';return 'Upcoming'; }
  onFile(event:Event):void {const file=(event.target as HTMLInputElement).files?.[0]??null;this.selectedFile.set(file);if(file)this.notice.set('A storage provider must be configured before this file can be uploaded. Your draft notes can still be saved.');}
  async saveDraft():Promise<void>{await this.save(false);}
  async submit():Promise<void>{
    const selected=this.selected(); if(!selected)return;
    const oldFiles=Array.isArray(selected.submission?.['attachments'])?selected.submission['attachments']:[];
    if(!this.selectedFile()&&!oldFiles.length){this.error.set('Choose a submission file before submitting. File uploads need a storage provider.');return;}
    await this.save(true);
  }
  private async save(submit:boolean):Promise<void>{
    const uid=this.auth.currentUser?.uid;const assignment=this.selected();if(!uid||!assignment)return;
    this.saving.set(true);this.error.set(null);this.notice.set(null);
    try { const attachment=this.selectedFile()?await this.storage.uploadSubmissionFile(this.selectedFile()!,assignment.courseId,assignment.id,uid):undefined;await this.learning.saveSubmission(uid,assignment,this.notes(),submit,attachment);this.notice.set(submit?'Assignment submitted successfully.':'Draft saved.');const updated=await this.learning.listAssignments(uid,this.courses());this.assignments.set(updated);this.select(updated.find((a)=>a.id===assignment.id&&a.courseId===assignment.courseId)??null); }
    catch(e){this.error.set(e instanceof Error?e.message:'Your submission could not be saved.');}
    finally{this.saving.set(false);}
  }
}
