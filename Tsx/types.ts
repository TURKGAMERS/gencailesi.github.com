export type Category = "gmail" | "app" | "web" | "finance";
export type SortMode = "recent" | "title" | "strength" | "category";

export interface FamilyMember {
  id: string;
  name: string;
  role: string;
  pinHash: string;
  hasPin: boolean;
  avatar: string;
  color: string;
  ring: string;
}

export interface PasswordHistoryItem {
  password: string;
  changedAt: string;
}

export interface PasswordEntry {
  id: string;
  title: string;
  url: string;
  category: Category;
  username: string;
  password: string;
  recoveryInfo: string;
  notes: string;
  accountOwnerId: string;
  sharedWith: string[];
  favorite: boolean;
  updatedAt: string;
  updatedTimestamp?: number;
  createdAt?: string;
  passwordHistory?: PasswordHistoryItem[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  level: "info" | "success" | "warning" | "danger";
}

export interface SecurityQuestionData {
  question: string;
  answerHash: string;
}

export interface CloudSyncConfig {
  enabled: boolean;
  gistId: string;
  token: string;
  lastSyncedAt: string;
  autoSync: boolean;
  rememberedPassphrase?: string;
}

export interface FullSyncVaultPayload {
  version: "6.0";
  exportedAt: string;
  ownerHash: string;
  recoveryHash: string;
  securityQ: SecurityQuestionData | null;
  family: FamilyMember[];
  passwords: PasswordEntry[];
  logs: AuditLogEntry[];
  autoLockMinutes: number;
}

export type ActiveSession =
  | { type: "locked" }
  | { type: "owner" }
  | { type: "member"; memberId: string };

export type AuthView = "login" | "owner-forgot" | "member-forgot";