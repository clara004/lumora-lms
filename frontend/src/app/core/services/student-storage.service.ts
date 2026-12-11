import { Injectable, InjectionToken } from '@angular/core';

/** Provider seam for student submission files. Configure after storage provider is selected. */
export interface StudentStorageAdapter {
  uploadSubmissionFile(file: File, courseId: string, assignmentId: string, studentId: string): Promise<{ fileId: string; fileName: string; storagePath: string; contentType: string; sizeBytes: number }>;
  getDownloadUrl(storagePath: string): Promise<string>;
}

@Injectable({ providedIn: 'root' })
export class UnconfiguredStudentStorageAdapter implements StudentStorageAdapter {
  async uploadSubmissionFile(): Promise<never> {
    throw new Error('File uploads are unavailable until a storage provider is configured.');
  }
  async getDownloadUrl(): Promise<never> {
    throw new Error('Material downloads are unavailable until a storage provider is configured.');
  }
}

export const STUDENT_STORAGE = new InjectionToken<StudentStorageAdapter>('STUDENT_STORAGE', {
  providedIn: 'root', factory: () => new UnconfiguredStudentStorageAdapter(),
});
