import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { StudentAssignment, StudentCourse, StudentLearningService } from '../../../../core/services/student-learning.service';
import { STUDENT_STORAGE } from '../../../../core/services/student-storage.service';
import { DeadlineHighlightDirective } from '../../../../shared/directives/deadline-highlight.directive';
import { FileSizePipe } from '../../../../shared/pipes/file-size.pipe';
import { StatusLabelPipe } from '../../../../shared/pipes/status-label.pipe';

type AssignmentFilter = 'All' | 'Upcoming' | 'Submitted' | 'Overdue' | 'Graded';
interface SubmissionFile { fileId: string; fileName: string; storagePath: string; contentType: string; sizeBytes: number; }

@Component({ selector:'app-student-assignments', standalone:true, imports:[DatePipe, DeadlineHighlightDirective, FileSizePipe, StatusLabelPipe], templateUrl:'./student-assignments.component.html', styleUrl:'./student-assignments.component.scss' })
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
  readonly answers = signal<Record<string, string>>({});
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
    try { const courses=await this.learning.listMyCourses(uid);this.courses.set(courses);const [assignments,assessments]=await Promise.all([this.learning.listAssignments(uid,courses),this.learning.listAssessments(uid,courses)]);const all=[...assignments,...assessments].sort((a,b)=>(a.dueAt?.toMillis()??0)-(b.dueAt?.toMillis()??0));this.assignments.set(all);this.selected.set(all[0]??null);this.select(this.selected()); }
    catch (error) {
      console.error('Student assignments load failed:', error);
      const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
      this.error.set(`Assignments could not be loaded. Please try again.${detail}`);
    }
    finally { this.loading.set(false); }
  }
  select(assignment: StudentAssignment|null): void { this.selected.set(assignment);this.notes.set(typeof assignment?.submission?.['notes']==='string'?String(assignment.submission['notes']):'');this.selectedFile.set(null);this.error.set(null);this.notice.set(null);let answers:Record<string,string>={};const stored=assignment?.submission?.['answers'];if(assignment?.isAssessment&&stored&&typeof stored==='object'&&!Array.isArray(stored)){answers=Object.fromEntries(Object.entries(stored).filter((entry):entry is [string,string]=>typeof entry[1]==='string'));}else if(assignment?.isAssessment&&typeof stored==='string'){try{const parsed=JSON.parse(stored);if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))answers=Object.fromEntries(Object.entries(parsed).filter((entry):entry is [string,string]=>typeof entry[1]==='string'));}catch{answers={};}}this.answers.set(answers); }
  setAnswer(questionId:string,value:string):void { const current=this.selected(); if(current&&this.isLocked(current)) return; this.answers.update((prev)=>({...prev,[questionId]:value})); }
  isFuture(a:StudentAssignment):boolean{return !!a.dueAt&&a.dueAt.toDate().getTime()>Date.now();}
  isPast(a:StudentAssignment):boolean{return !!a.dueAt&&a.dueAt.toDate().getTime()<=Date.now();}
  status(a:StudentAssignment):string { if(a.grade)return 'Graded';if(a.submission?.['submittedAt']||a.submission?.['status']==='submitted')return 'Submitted';if(this.isPast(a))return 'Overdue';return 'Upcoming'; }
  isLocked(a:StudentAssignment):boolean { return this.status(a)==='Overdue'||a.submission?.['status']==='submitted'||a.submission?.['status']==='graded'; }
  onFile(event:Event):void {const file=(event.target as HTMLInputElement).files?.[0]??null;this.selectedFile.set(file);}
  clearSelectedFile():void { this.selectedFile.set(null); }
  async downloadAttachment(file: { storagePath: string; fileName: string }): Promise<void> { try { await this.storage.downloadFile(file.storagePath, file.fileName); } catch (error) { this.error.set(error instanceof Error ? error.message : 'Attachment download failed.'); } }
  attachments(assignment: StudentAssignment): SubmissionFile[] { const files=assignment.submission?.['attachments'];return Array.isArray(files)?files.filter((file):file is SubmissionFile=>!!file&&typeof file==='object'&&typeof (file as SubmissionFile).storagePath==='string'&&typeof (file as SubmissionFile).fileName==='string'):[]; }
  async saveDraft():Promise<void>{await this.save(false);}
  async submit():Promise<void>{
    const selected=this.selected(); if(!selected)return;
    if(selected.isAssessment){const unanswered=(selected.questions??[]).filter((q)=>!this.answers()[q.id]?.trim());if(unanswered.length){this.error.set('Answer every question before submitting the assessment.');return;}await this.save(true);return;}
    const oldFiles=Array.isArray(selected.submission?.['attachments'])?selected.submission['attachments']:[];
    if(!this.selectedFile()&&!oldFiles.length&&!this.notes().trim()){this.error.set('Enter a submission response/notes or attach a file before submitting.');return;}
    await this.save(true);
  }
  private async save(submit:boolean):Promise<void>{
    const uid=this.auth.currentUser?.uid;const assignment=this.selected();if(!uid||!assignment)return;
    this.saving.set(true);this.error.set(null);this.notice.set(null);
    let uploadedPath: string | null = null;
    try {
      if(assignment.isAssessment){await this.learning.saveAssessmentSubmission(uid,assignment,this.answers(),submit);}
      else {
        const attachment=this.selectedFile()?await this.storage.uploadSubmissionFile(this.selectedFile()!,assignment.courseId,assignment.id,uid):undefined;
        uploadedPath=attachment?.storagePath??null;
        await this.learning.saveSubmission(uid,assignment,this.notes(),submit,attachment);
        uploadedPath=null;
      }
      this.notice.set(submit?'Submission saved successfully.':'Draft saved.');
      const [updated,assessments]=await Promise.all([this.learning.listAssignments(uid,this.courses()),this.learning.listAssessments(uid,this.courses())]);
      const all=[...updated,...assessments];this.assignments.set(all);this.select(all.find((a)=>a.id===assignment.id&&a.courseId===assignment.courseId)??null);
    }
    catch(e){if(uploadedPath)await this.storage.deleteFile(uploadedPath).catch(()=>undefined);this.error.set(e instanceof Error?e.message:'Your submission could not be saved.');}
    finally{this.saving.set(false);}
  }
}
