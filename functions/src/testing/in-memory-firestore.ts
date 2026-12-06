import {
  CollectionReference,
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  FieldValue,
  Transaction,
} from 'firebase-admin/firestore';

type StoredDoc = Record<string, unknown>;

export class InMemoryFirestore {
  private readonly store = new Map<string, StoredDoc>();
  private autoIdCounter = 0;
  private txChain: Promise<unknown> = Promise.resolve();

  seed(path: string, data: StoredDoc): void {
    this.store.set(path, structuredClone(data));
  }

  read(path: string): StoredDoc | undefined {
    const found = this.store.get(path);
    return found ? structuredClone(found) : undefined;
  }

  listPrefix(prefix: string): Array<{ id: string; path: string; data: StoredDoc }> {
    const normalized = prefix.endsWith('/') ? prefix : `${prefix}/`;
    const entries: Array<{ id: string; path: string; data: StoredDoc }> = [];
    for (const [path, data] of this.store.entries()) {
      if (path.startsWith(normalized)) {
        const id = path.slice(normalized.length);
        entries.push({ id, path, data: structuredClone(data) });
      }
    }
    return entries;
  }

  doc(path: string): DocumentReference {
    const id = path.split('/').pop() ?? '';
    return {
      id,
      path,
      get: async () => this.makeSnapshot(path, this.store.get(path)),
    } as unknown as DocumentReference;
  }

  collection(collectionPath: string): CollectionReference {
    return {
      doc: (docId?: string) => {
        const id = docId ?? `auto-log-${++this.autoIdCounter}`;
        return this.doc(`${collectionPath}/${id}`);
      },
    } as unknown as CollectionReference;
  }

  async runTransaction<T>(
    updateFunction: (transaction: Transaction) => Promise<T>
  ): Promise<T> {
    // Serialize concurrent transactions just like Firestore's optimistic lock
    // retries so concurrent allocation tests exercise real sequential ordering.
    const run = this.txChain.then(async () => {
      const stagedWrites = new Map<string, StoredDoc>();

      const tx = {
        get: async (ref: DocumentReference) => {
          return this.makeSnapshot(ref.path, this.store.get(ref.path));
        },
        set: (ref: DocumentReference, data: DocumentData) => {
          stagedWrites.set(ref.path, this.materialize(data));
          return tx;
        },
        update: (ref: DocumentReference, data: DocumentData) => {
          const current = stagedWrites.get(ref.path) ?? this.store.get(ref.path);
          if (!current) {
            throw new Error(`Document not found for update: ${ref.path}`);
          }
          stagedWrites.set(ref.path, {
            ...structuredClone(current),
            ...this.materialize(data),
          });
          return tx;
        },
      } as unknown as Transaction;

      const result = await updateFunction(tx);
      for (const [path, data] of stagedWrites.entries()) {
        this.store.set(path, data);
      }
      return result;
    });

    this.txChain = run.catch(() => undefined);
    return run;
  }

  private makeSnapshot(
    path: string,
    data: StoredDoc | undefined
  ): DocumentSnapshot {
    const id = path.split('/').pop() ?? '';
    return {
      id,
      exists: data !== undefined,
      data: () => (data ? structuredClone(data) : undefined),
    } as unknown as DocumentSnapshot;
  }

  private materialize(data: DocumentData): StoredDoc {
    const out: StoredDoc = {};
    for (const [key, value] of Object.entries(data)) {
      if (
        value instanceof FieldValue ||
        (typeof value === 'object' &&
          value !== null &&
          value.constructor?.name === 'ServerTimestampTransform')
      ) {
        out[key] = new Date('2026-12-06T12:00:00.000Z');
      } else {
        out[key] = structuredClone(value);
      }
    }
    return out;
  }
}
