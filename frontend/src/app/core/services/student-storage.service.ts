import { Injectable, InjectionToken, inject } from '@angular/core';
import { Storage, deleteObject, getBlob, ref, uploadBytes } from '@angular/fire/storage';

export interface StoredFile {
  fileId: string;
  fileName: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
}

export interface StudentStorageAdapter {
  uploadSubmissionFile(file: File, courseId: string, assignmentId: string, studentId: string): Promise<StoredFile>;
  uploadMaterialFile(file: File, courseId: string, materialId: string, instructorId: string): Promise<StoredFile>;
  downloadFile(storagePath: string, fileName: string): Promise<void>;
  deleteFile(storagePath: string): Promise<void>;
}

export const ALLOWED_UPLOAD_TYPES = new Set([
  'application/pdf', 'application/zip', 'application/x-zip-compressed',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv', 'image/png', 'image/jpeg',
]);
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

@Injectable({ providedIn: 'root' })
export class FirebaseStudentStorageAdapter implements StudentStorageAdapter {
  private readonly storage = inject(Storage);

  uploadSubmissionFile(file: File, courseId: string, assignmentId: string, studentId: string): Promise<StoredFile> {
    return this.upload(file, `courses/${courseId}/assignments/${assignmentId}/submissions/${studentId}`);
  }

  uploadMaterialFile(file: File, courseId: string, materialId: string, instructorId: string): Promise<StoredFile> {
    return this.upload(file, `courses/${courseId}/materials/${materialId}/${instructorId}`);
  }

  async downloadFile(storagePath: string, fileName: string): Promise<void> {
    this.validatePath(storagePath);
    const blob = await getBlob(ref(this.storage, storagePath));
    const url = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.rel = 'noopener';
      anchor.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  async deleteFile(storagePath: string): Promise<void> {
    this.validatePath(storagePath);
    await deleteObject(ref(this.storage, storagePath));
  }

  private async upload(file: File, folder: string): Promise<StoredFile> {
    if (!file.size || file.size > MAX_UPLOAD_BYTES) throw new Error('Files must be between 1 byte and 25 MB.');
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) throw new Error('This file type is not supported.');
    const fileId = crypto.randomUUID();
    const storagePath = `${folder}/${fileId}`;
    await uploadBytes(ref(this.storage, storagePath), file, {
      contentType: file.type,
      customMetadata: { originalName: file.name.slice(0, 255), fileId, ownerId: folder.split('/').at(-1) ?? '' },
    });
    return { fileId, fileName: file.name.slice(0, 255), storagePath, contentType: file.type, sizeBytes: file.size };
  }

  private validatePath(path: string): void {
    if (!/^courses\/[A-Za-z0-9_-]{1,128}\/(materials|assignments)\/[A-Za-z0-9_-]{1,128}\/.+/.test(path)) {
      throw new Error('The file path is invalid.');
    }
  }
}

export const STUDENT_STORAGE = new InjectionToken<StudentStorageAdapter>('STUDENT_STORAGE', {
  providedIn: 'root', factory: () => inject(FirebaseStudentStorageAdapter),
});
