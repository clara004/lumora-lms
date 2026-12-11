# Student page sample Firestore documents

The student pages read existing published LMS records and do not seed production data. The examples below show the minimum useful shape for local/staging data. Replace IDs and dates with the project's actual records. Keep course file metadata private and provide actual downloads only through the configured storage provider.

## Published course

Path: `courses/course-cs412`

```json
{
  "title": "Human-Computer Interaction",
  "code": "CS-412",
  "description": "Design and evaluate usable interactive systems.",
  "instructorName": "Course faculty",
  "instructorIds": ["instructor-uid"],
  "credits": 3,
  "category": "Design & HCI",
  "imageUrl": "/assets/student/dashboard-hci.png",
  "status": "published"
}
```

## Enrollment and request

Active enrollment path: `courses/course-cs412/enrollments/student-uid`

```json
{ "studentId": "student-uid", "courseId": "course-cs412", "status": "active" }
```

Request path: `courses/course-cs412/enrollmentRequests/student-uid`

```json
{
  "requestId": "student-uid",
  "studentId": "student-uid",
  "courseId": "course-cs412",
  "status": "pending",
  "createdAt": "Firestore Timestamp",
  "updatedAt": "Firestore Timestamp"
}
```

## Material and assignment

Material path: `courses/course-cs412/materials/lecture-1`

```json
{
  "title": "Design principles",
  "description": "Lecture slides and reading.",
  "status": "published",
  "createdAt": "Firestore Timestamp",
  "attachments": []
}
```

Assignment path: `courses/course-cs412/assignments/usability-review`

```json
{
  "assignmentId": "usability-review",
  "courseId": "course-cs412",
  "title": "Usability Evaluation",
  "description": "Evaluate a provided interface and submit findings.",
  "maxPoints": 100,
  "dueAt": "Future Firestore Timestamp",
  "status": "published",
  "createdBy": "instructor-uid",
  "createdAt": "Firestore Timestamp",
  "updatedAt": "Firestore Timestamp"
}
```

Student submission documents are written under `courses/{courseId}/assignments/{assignmentId}/submissions/{studentUid}` by the student UI and validated by Firestore rules. Grade documents are instructor/admin managed and the student UI reads only published grades.

## Preferences

Path: `studentPreferences/student-uid`

```json
{
  "courseAnnouncements": true,
  "newMaterials": true,
  "assignmentDeadlines": true,
  "gradePublication": true,
  "platformUpdates": false,
  "updatedAt": "Firestore Timestamp"
}
```

No automatic seed script is provided: administrator/instructor authorization and the storage-provider decision are still needed before writing course records or binary files.
