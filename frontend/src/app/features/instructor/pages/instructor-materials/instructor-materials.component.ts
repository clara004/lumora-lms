import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../../../core/services/auth.service';
import { STUDENT_STORAGE } from '../../../../core/services/student-storage.service';
import {
  InstructorCourse,
  InstructorMaterial,
  InstructorWorkspaceService,
  MaterialType,
} from '../../../../core/services/instructor-workspace.service';

@Component({
  selector: 'app-instructor-materials',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './instructor-materials.component.html',
})
export class InstructorMaterialsComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly workspace = inject(InstructorWorkspaceService);
  private readonly storage = inject(STUDENT_STORAGE);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly courses = signal<InstructorCourse[]>([]);
  readonly selectedCourseId = signal<string>('');
  readonly materials = signal<InstructorMaterial[]>([]);
  readonly typeFilter = signal<'all' | MaterialType>('all');
  readonly statusFilter = signal<'all' | 'draft' | 'published'>('all');
  readonly search = signal('');

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly formTitle = signal('');
  readonly formType = signal<MaterialType>('lecture');
  readonly formModule = signal('Module 1');
  readonly formUrl = signal('');
  readonly formDescription = signal('');
  readonly formStatus = signal<'draft' | 'published'>('published');
  readonly selectedFile = signal<File | null>(null);

  readonly filteredMaterials = computed(() => {
    const q = this.search().trim().toLowerCase();
    const type = this.typeFilter();
    const status = this.statusFilter();
    return this.materials().filter((m) => {
      const okType = type === 'all' || m.materialType === type;
      const okStatus = status === 'all' || m.status === status;
      const okSearch = !q || `${m.title} ${m.moduleTitle} ${m.description}`.toLowerCase().includes(q);
      return okType && okStatus && okSearch;
    });
  });

  async ngOnInit(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) {
      this.error.set('Your session has expired. Please sign in again.');
      this.loading.set(false);
      return;
    }

    try {
      const myCourses = await this.workspace.listMyCourses(uid);
      this.courses.set(myCourses);

      const qCourse = this.route.snapshot.queryParamMap.get('courseId');
      const initialCourseId = myCourses.find((c) => c.id === qCourse)?.id ?? myCourses[0]?.id ?? '';
      this.selectedCourseId.set(initialCourseId);

      if (initialCourseId) {
        await this.loadMaterials(initialCourseId);
      }
      if (this.route.snapshot.queryParamMap.get('create') === '1' && initialCourseId) {
        this.openCreateModal();
      }
    } catch {
      this.error.set('Could not load course materials.');
    } finally {
      this.loading.set(false);
    }
  }

  async onCourseChange(courseId: string): Promise<void> {
    this.selectedCourseId.set(courseId);
    if (courseId) {
      await this.loadMaterials(courseId);
    } else {
      this.materials.set([]);
    }
  }

  async loadMaterials(courseId: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.materials.set(await this.workspace.listMaterials(courseId));
    } catch {
      this.error.set('Materials for the selected course could not be loaded.');
    } finally {
      this.loading.set(false);
    }
  }

  openCreateModal(): void {
    this.editingId.set(null);
    this.formTitle.set('');
    this.formType.set('lecture');
    this.formModule.set('Module 1');
    this.formUrl.set('');
    this.formDescription.set('');
    this.formStatus.set('published');
    this.selectedFile.set(null);
    this.modalOpen.set(true);
  }

  openEditModal(item: InstructorMaterial): void {
    this.editingId.set(item.id);
    this.formTitle.set(item.title);
    this.formType.set(item.materialType);
    this.formModule.set(item.moduleTitle);
    this.formUrl.set(item.resourceUrl);
    this.formDescription.set(item.description);
    this.formStatus.set(item.status);
    this.selectedFile.set(null);
    this.modalOpen.set(true);
  }

  async saveMaterial(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    const courseId = this.selectedCourseId();
    if (!uid || !courseId) return;

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);

    try {
      const materialId = await this.workspace.saveMaterial(
        uid,
        courseId,
        {
          title: this.formTitle(),
          materialType: this.formType(),
          moduleTitle: this.formModule(),
          resourceUrl: this.formUrl(),
          description: this.formDescription(),
          status: this.formStatus(),
        },
        this.editingId() ?? undefined
      );
      const file = this.selectedFile();
      if (file) {
        const attachment = await this.storage.uploadMaterialFile(file, courseId, materialId, uid);
        try {
          await this.workspace.addMaterialAttachment(courseId, materialId, attachment);
        } catch (error) {
          await this.storage.deleteFile(attachment.storagePath).catch(() => undefined);
          throw error;
        }
      }
      this.notice.set(this.editingId() ? 'Material updated.' : 'Learning material added.');
      this.modalOpen.set(false);
      await this.loadMaterials(courseId);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Unable to save learning material.');
    } finally {
      this.saving.set(false);
    }
  }

  onFile(event: Event): void {
    this.selectedFile.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  async removeAttachment(material: InstructorMaterial, fileId: string): Promise<void> {
    try {
      const removed = await this.workspace.removeMaterialAttachment(material.courseId, material.id, fileId);
      if (removed) await this.storage.deleteFile(removed.storagePath);
      this.notice.set('Material file removed.');
      await this.loadMaterials(material.courseId);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to remove material file.');
    }
  }

  async downloadAttachment(file: { storagePath: string; fileName: string }): Promise<void> {
    try { await this.storage.downloadFile(file.storagePath, file.fileName); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Unable to download material file.'); }
  }

  canManageAttachment(item: InstructorMaterial): boolean {
    return item.createdBy === this.auth.currentUser?.uid;
  }

  async togglePublish(item: InstructorMaterial): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    const nextStatus = item.status === 'published' ? 'draft' : 'published';
    try {
      await this.workspace.saveMaterial(
        uid,
        item.courseId,
        {
          title: item.title,
          description: item.description,
          status: nextStatus,
          materialType: item.materialType,
          moduleTitle: item.moduleTitle,
          resourceUrl: item.resourceUrl,
        },
        item.id
      );
      this.notice.set(`"${item.title}" is now ${nextStatus}.`);
      await this.loadMaterials(item.courseId);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not update material status.');
    }
  }
}
