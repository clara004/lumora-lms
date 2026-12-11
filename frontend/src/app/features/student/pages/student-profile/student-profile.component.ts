import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { DEFAULT_STUDENT_PREFERENCES, StudentLearningService, StudentPreferences } from '../../../../core/services/student-learning.service';
import { UserProfile } from '../../../../core/models/user.model';

@Component({ selector:'app-student-profile', standalone:true, imports:[FormsModule], templateUrl:'./student-profile.component.html', styleUrl:'./student-profile.component.scss' })
export class StudentProfileComponent implements OnInit {
  private readonly auth=inject(AuthService);private readonly profiles=inject(UserProfileService);private readonly learning=inject(StudentLearningService);
  readonly profile=signal<UserProfile|null>(null);readonly name=signal('');readonly preferences=signal<StudentPreferences>({...DEFAULT_STUDENT_PREFERENCES});readonly loading=signal(true);readonly saving=signal(false);readonly error=signal<string|null>(null);readonly message=signal<string|null>(null);
  readonly preferenceRows: Array<{key:keyof StudentPreferences;label:string;description:string}>=[
    {key:'courseAnnouncements',label:'Course Announcements',description:'Receive alerts about urgent course updates from instructors.'},
    {key:'newMaterials',label:'New Learning Materials',description:'Get notified when new lectures, readings, and resources are published.'},
    {key:'assignmentDeadlines',label:'Assignment Deadlines',description:'Receive reminders before assignment deadlines.'},
    {key:'gradePublication',label:'Grade Publication',description:'Get a notification when a grade and feedback are published.'},
    {key:'platformUpdates',label:'Platform Updates',description:'System maintenance and new portal features.'},
  ];
  async ngOnInit():Promise<void>{const uid=this.auth.currentUser?.uid;if(!uid){this.error.set('Your session has expired. Please sign in again.');this.loading.set(false);return;}try{const[prefs,profile]=await Promise.all([this.learning.getPreferences(uid),this.profiles.getUserProfile(uid)]);this.preferences.set(prefs);this.profile.set(profile);this.name.set(profile?.displayName??'');}catch{this.error.set('Profile settings could not be loaded.');}finally{this.loading.set(false);}}
  updatePreference(key:keyof StudentPreferences,value:boolean):void{this.preferences.update(p=>({...p,[key]:value}));}
  discard():void{this.name.set(this.profile()?.displayName??'');void this.learning.getPreferences(this.auth.currentUser?.uid??'').then(p=>this.preferences.set(p));this.error.set(null);this.message.set(null);}
  async save():Promise<void>{const uid=this.auth.currentUser?.uid;if(!uid)return;this.saving.set(true);this.error.set(null);this.message.set(null);try{await Promise.all([this.profiles.updateDisplayName(uid,this.name()),this.learning.savePreferences(uid,this.preferences())]);this.message.set('Your profile and preferences have been saved.');const updated=await this.profiles.getUserProfile(uid);this.profile.set(updated);}catch(e){this.error.set(this.profiles.mapFirestoreError(e));}finally{this.saving.set(false);}}
  async sendPasswordReset():Promise<void>{const email=this.profile()?.email;if(!email)return;try{await this.auth.sendPasswordReset(email);this.message.set('A password reset link has been sent to your university email address.');}catch(e){this.error.set(this.auth.mapAuthError(e));}}
}
