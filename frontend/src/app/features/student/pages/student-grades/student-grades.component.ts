import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AuthService } from '../../../../core/services/auth.service';
import { StudentCourse, StudentCourseProgress, StudentLearningService } from '../../../../core/services/student-learning.service';

@Component({ selector:'app-student-grades', standalone:true, imports:[DatePipe], templateUrl:'./student-grades.component.html', styleUrl:'./student-grades.component.scss' })
export class StudentGradesComponent implements OnInit {
  private readonly auth=inject(AuthService);private readonly learning=inject(StudentLearningService);
  readonly courses=signal<StudentCourse[]>([]);readonly grades=signal<Record<string,unknown>[]>([]);readonly progress=signal<StudentCourseProgress[]>([]);readonly loading=signal(true);readonly error=signal<string|null>(null);readonly selectedCourse=signal<string>('');
  readonly average=computed(()=>{const rows=this.grades().filter(g=>typeof g['score']==='number'&&typeof g['maxPoints']==='number');return rows.length?Math.round(rows.reduce((s,g)=>s+Number(g['score'])/Number(g['maxPoints'])*100,0)/rows.length):null;});
  readonly gradedCount=computed(()=>this.grades().length);
  readonly courseGrades=computed(()=>this.grades().filter(g=>!this.selectedCourse()||g['courseId']===this.selectedCourse()));
  readonly courseSummaries=computed(()=>this.courses().map(course=>{const scores=this.grades().filter(g=>g['courseId']===course.id&&typeof g['score']==='number'&&typeof g['maxPoints']==='number');const avg=scores.length?Math.round(scores.reduce((s,g)=>s+Number(g['score'])/Number(g['maxPoints'])*100,0)/scores.length):null;const progress=this.progress().find(row=>row.courseId===course.id);return{...course,average:avg,count:scores.length,completion:progress?.completionPercent??0,submitted:progress?.submittedActivities??0,total:progress?.totalActivities??0,status:progress?.completionStatus??'No Activities'};}));
  async ngOnInit():Promise<void>{const uid=this.auth.currentUser?.uid;if(!uid){this.error.set('Your session has expired. Please sign in again.');this.loading.set(false);return;}try{const courses=await this.learning.listMyCourses(uid);const[grades,progress]=await Promise.all([this.learning.listPublishedGrades(uid),this.learning.getStudentProgress(uid,courses)]);this.courses.set(courses);this.grades.set(grades);this.progress.set(progress);this.selectedCourse.set(courses[0]?.id??'');}catch(error){console.error('Student grades load failed:',error);const detail=error instanceof Error&&error.message?` (${error.message})`:'';this.error.set(`Grades and progress could not be loaded. Please try again.${detail}`);}finally{this.loading.set(false);}}
  label(g:Record<string,unknown>):string{return typeof g['assignmentTitle']==='string'?String(g['assignmentTitle']):typeof g['title']==='string'?String(g['title']):'Published assessment';}
  percent(g:Record<string,unknown>):number{return Number(g['maxPoints'])?Math.round(Number(g['score'])/Number(g['maxPoints'])*100):0;}
  publishedAt(g:Record<string,unknown>):Date|null { const value=g['publishedAt'];return value&&typeof value==='object'&&'toDate' in value?((value as {toDate:()=>Date}).toDate()):null; }
  printTranscript():void { window.print(); }
}
