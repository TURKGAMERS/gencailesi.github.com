import { Category, FamilyMember } from "./types";

export const LOGIN_BG_IMAGE = "./genc-ailesi.png";
export const DEFAULT_VAULT_BG_IMAGE = "./nera1.png";

export const INITIAL_FAMILY: FamilyMember[] = [
  {
    id: "m1",
    name: "Abdullah",
    role: "Aile Üyesi",
    pinHash: "",
    hasPin: false,
    avatar: "👨",
    color: "from-blue-500 to-indigo-600",
    ring: "ring-blue-500/40",
  },
  {
    id: "m2",
    name: "Seyhan",
    role: "Aile Üyesi",
    pinHash: "",
    hasPin: false,
    avatar: "👩",
    color: "from-rose-500 to-pink-600",
    ring: "ring-rose-500/40",
  },
  {
    id: "m3",
    name: "Hüseyin",
    role: "Aile Üyesi",
    pinHash: "",
    hasPin: false,
    avatar: "🧑",
    color: "from-emerald-500 to-teal-600",
    ring: "ring-emerald-500/40",
  },
  {
    id: "m4",
    name: "Onur",
    role: "Aile Üyesi",
    pinHash: "",
    hasPin: false,
    avatar: "🧔",
    color: "from-amber-500 to-orange-600",
    ring: "ring-amber-500/40",
  },
];

export const MEMBER_COLOR_PALETTES = [
  { color: "from-blue-500 to-indigo-600", ring: "ring-blue-500/40" },
  { color: "from-rose-500 to-pink-600", ring: "ring-rose-500/40" },
  { color: "from-emerald-500 to-teal-600", ring: "ring-emerald-500/40" },
  { color: "from-amber-500 to-orange-600", ring: "ring-amber-500/40" },
  { color: "from-violet-500 to-purple-600", ring: "ring-violet-500/40" },
  { color: "from-cyan-500 to-sky-600", ring: "ring-cyan-500/40" },
];

export const AVATAR_OPTIONS = ["👨", "👩", "🧑", "🧔", "👦", "👧", "👴", "👵", "🦊", "🦁", "🛡️", "⭐"];

export const DEFAULT_SECURITY_QUESTIONS = [
  "İlk evcil hayvanınızın adı nedir?",
  "Doğduğunuz şehrin adı nedir?",
  "İlkokul öğretmeninizin adı nedir?",
  "En sevdiğiniz yemek nedir?",
  "Annenizin kızlık soyadı nedir?",
];

// Önceki kayıtlı şifreleriniz ve PIN'lerinizin gitmemesi için _v5 anahtarları korunur.
export const STORAGE_KEYS = {
  OWNER_HASH: "nera_zk_owner_hash_v5",
  RECOVERY_HASH: "nera_zk_recovery_hash_v5",
  SECURITY_Q: "nera_zk_security_q_v5",
  FAMILY: "nera_zk_family_v5",
  VAULT: "nera_zk_vault_v5",
  SALT: "nera_zk_salt_v5",
  LOGS: "nera_zk_logs_v5",
  AUTOLOCK: "nera_zk_autolock_v5",
  CLOUD_SYNC: "nera_zk_cloud_sync_v5",
  CLIPBOARD_CLEAR: "nera_zk_clipboard_clear_v5",
  VAULT_BG: "genc_vault_bg_v1",
};

export const CATEGORY_META: Record<
  Category,
  { label: string; short: string; badge: string; gradient: string }
> = {
  gmail: {
    label: "Gmail / E-posta",
    short: "Gmail",
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    gradient: "from-rose-500 to-orange-500",
  },
  app: {
    label: "Uygulamalar",
    short: "Uygulama",
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    gradient: "from-violet-500 to-purple-600",
  },
  web: {
    label: "Web Siteleri",
    short: "Web",
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    gradient: "from-sky-500 to-cyan-500",
  },
  finance: {
    label: "Banka & Resmi",
    short: "Banka",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    gradient: "from-emerald-500 to-teal-600",
  },
};