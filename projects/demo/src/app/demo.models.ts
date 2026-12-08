export type PolicyStatus = 'Active' | 'Pending' | 'Lapsed';

export interface PolicyRecord {
  id: string;
  polNum: string;
  holderName: string;
  jointLife: string;
  plan: string;
  premium: number;
  status: PolicyStatus;
  updatedAt: string;
}

export interface EditPolicyPayload {
  policy: PolicyRecord;
}

export interface EditPolicyResult {
  saved: boolean;
  policy?: PolicyRecord;
}

export interface PreviewPolicyPayload {
  policy: PolicyRecord;
  highlightNote?: string;
}

export interface PolicyFilterPayload {
  status: PolicyStatus | 'All';
  search: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  department: string;
  email: string;
  policiesManaged: number;
}

export type LifecycleLogKind =
  | 'open'
  | 'close'
  | 'guard'
  | 'stream'
  | 'data'
  | 'scope';

export interface LifecycleLogEntry {
  id: number;
  timestamp: string;
  kind: LifecycleLogKind;
  key: string;
  message: string;
  badge?: string;
}
