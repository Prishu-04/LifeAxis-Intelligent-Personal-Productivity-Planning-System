import type { EntityMap, RecordType, WritableFields } from './entities';
import type { UUID } from './ids';

export type Mutation = {
  [K in RecordType]: {
    entity_type: K;
    record_id: UUID;
    expected_local_revision: number;
    base_version: number;
  } & (
    | { action: 'create'; fields: WritableFields<K>; base_version: 0 }
    | { action: 'update'; fields: Partial<WritableFields<K>> }
    | { action: 'delete' | 'restore'; fields?: never }
  )
}[RecordType];

export interface LocalCommandBatch {
  workspace_id: UUID;
  operation_id: UUID;
  operations: readonly [Mutation, ...Mutation[]];
}

export interface LocalCommitResult {
  operation_id: UUID;
  revisions: readonly { entity_type: RecordType; record_id: UUID; local_revision: number }[];
}

export interface ListQuery<T extends RecordType> {
  filters?: Partial<WritableFields<T>>;
  sort?: keyof EntityMap[T];
  cursor?: string;
  limit?: number;
  include_deleted?: boolean;
}

// Each adapter is bound to one workspace and rejects mismatched batch scopes.
export interface Repository {
  readonly workspace_id: UUID;
  get<T extends RecordType>(type: T, id: UUID): Promise<EntityMap[T] | null>;
  list<T extends RecordType>(type: T, query: ListQuery<T>): Promise<{
    items: readonly EntityMap[T][];
    next_cursor: string | null;
  }>;
  commit(batch: LocalCommandBatch): Promise<LocalCommitResult>;
}
