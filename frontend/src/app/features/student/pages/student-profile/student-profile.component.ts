import { Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { DEFAULT_STUDENT_PREFERENCES, StudentLearningService, StudentPreferences } from '../../../../core/services/student-learning.service';
import { UserProfile } from '../../../../core/models/user.model';

function trimmedNameValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value.trim() : '';
  if (!value) return { required: true };
  if (value.length > 100) return { maxlength: { requiredLength: 100, actualLength: value.length } };
  return null;
}

@Component({ selector:'app-student-profile', standalone:true, imports:[ReactiveFormsModule], templateUrl:'./student-profile.component.html', styleUrl:'./student-profile.component.scss' })
export class StudentProfileComponent implements OnInit {
  private readonly fb=inject(FormBuilder);private readonly auth=inject(AuthService);private readonly profiles=inject(UserProfileService);private readonly learning=inject(StudentLearningService);
  readonly profile=signal<UserProfile|null>(null);readonly loading=signal(true);readonly saving=signal(false);readonly error=signal<string|null>(null);readonly message=signal<string|null>(null);
  readonly form = this.fb.nonNullable.group({
    displayName: ['', [trimmedNameValidator]],
    preferences: this.fb.nonNullable.group({
      courseAnnouncements: [DEFAULT_STUDENT_PREFERENCES.courseAnnouncements],
      newMaterials: [DEFAULT_STUDENT_PREFERENCES.newMaterials],
      assignmentDeadlines: [DEFAULT_STUDENT_PREFERENCES.assignmentDeadlines],
      gradePublication: [DEFAULT_STUDENT_PREFERENCES.gradePublication],
      platformUpdates: [DEFAULT_STUDENT_PREFERENCES.platformUpdates],
    }),
  });
  readonly preferenceRows: Array<{key:keyof StudentPreferences;label:string;description:string}>=[
    {key:'courseAnnouncements',label:'Course Announcements',description:'Receive alerts about urgent course updates from instructors.'},
    {key:'newMaterials',label:'New Learning Materials',description:'Get notified when new lectures, readings, and resources are published.'},
    {key:'assignmentDeadlines',label:'Assignment Deadlines',description:'Receive reminders before assignment deadlines.'},
    {key:'gradePublication',label:'Grade Publication',description:'Get a notification when a grade and feedback are published.'},
    {key:'platformUpdates',label:'Platform Updates',description:'System maintenance and new portal features.'},
  ];
  async ngOnInit():Promise<void>{const uid=this.auth.currentUser?.uid;if(!uid){this.error.set('Your session has expired. Please sign in again.');this.loading.set(false);return;}try{const[prefs,profile]=await Promise.all([this.learning.getPreferences(uid),this.profiles.getUserProfile(uid)]);this.profile.set(profile);this.form.patchValue({displayName:profile?.displayName??'',preferences:prefs});}catch{this.error.set('Profile settings could not be loaded.');}finally{this.loading.set(false);}}
  discard():void{this.form.patchValue({displayName:this.profile()?.displayName??''});void this.learning.getPreferences(this.auth.currentUser?.uid??'').then(p=>this.form.controls.preferences.patchValue(p));this.form.markAsPristine();this.form.markAsUntouched();this.error.set(null);this.message.set(null);}
  async save():Promise<void>{const uid=this.auth.currentUser?.uid;if(!uid)return;if(this.form.invalid){this.form.markAllAsTouched();return;}this.saving.set(true);this.error.set(null);this.message.set(null);const{displayName,preferences}=this.form.getRawValue();try{await Promise.all([this.profiles.updateDisplayName(uid,displayName),this.learning.savePreferences(uid,preferences)]);this.message.set('Your profile and preferences have been saved.');const updated=await this.profiles.getUserProfile(uid);this.profile.set(updated);}catch(e){this.error.set(this.profiles.mapFirestoreError(e));}finally{this.saving.set(false);}}
  async sendPasswordReset():Promise<void>{const email=this.profile()?.email;if(!email)return;try{await this.auth.sendPasswordReset(email);this.message.set('A password reset link has been sent to your university email address.');}catch(e){this.error.set(this.auth.mapAuthError(e));}}
}
