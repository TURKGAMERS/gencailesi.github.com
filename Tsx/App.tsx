import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { SyncModal } from "./components/SyncModal";
import {
  AddEditModal,
  AuditModal,
  DeleteModal,
  DetailModal,
  FamilyModal,
  LogsModal,
  SettingsModal,
} from "./components/VaultModals";
import { pushCloudGist } from "./cloudSync";
import {
  CATEGORY_META,
  DEFAULT_VAULT_BG_IMAGE,
  INITIAL_FAMILY,
  LOGIN_BG_IMAGE,
  MEMBER_COLOR_PALETTES,
  STORAGE_KEYS,
} from "./constants";
import {
  decryptVaultData,
  encryptVaultData,
  encryptWithPassphrase,
  extractDomain,
  generateRecoveryKey,
  getPasswordStrength,
  hashSecret,
  safeJsonParse,
} from "./crypto";
import { CategoryIcon, Icons } from "./icons";
import {
  ActiveSession,
  AuditLogEntry,
  Category,
  CloudSyncConfig,
  FamilyMember,
  FullSyncVaultPayload,
  PasswordEntry,
  PasswordHistoryItem,
  SecurityQuestionData,
  SortMode,
} from "./types";

export default function App() {
  const [ownerHash, setOwnerHash] = useState<string>(() => localStorage.getItem(STORAGE_KEYS.OWNER_HASH) || "");
  const [recoveryHash, setRecoveryHash] = useState<string>(() => localStorage.getItem(STORAGE_KEYS.RECOVERY_HASH) || "");
  const [securityQ, setSecurityQ] = useState<SecurityQuestionData | null>(() =>
    safeJsonParse<SecurityQuestionData | null>(localStorage.getItem(STORAGE_KEYS.SECURITY_Q), null),
  );
  const [family, setFamily] = useState<FamilyMember[]>(() =>
    safeJsonParse<FamilyMember[]>(localStorage.getItem(STORAGE_KEYS.FAMILY), INITIAL_FAMILY),
  );
  const [logs, setLogs] = useState<AuditLogEntry[]>(() =>
    safeJsonParse<AuditLogEntry[]>(localStorage.getItem(STORAGE_KEYS.LOGS), []),
  );
  const [autoLockMinutes, setAutoLockMinutes] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.AUTOLOCK);
    return saved ? Number(saved) : 10;
  });
  const [clipboardClearSec, setClipboardClearSec] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CLIPBOARD_CLEAR);
    return saved !== null ? Number(saved) : 30;
  });
  const [vaultBgImage, setVaultBgImage] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.VAULT_BG) || DEFAULT_VAULT_BG_IMAGE,
  );
  const [cloudConfig, setCloudConfig] = useState<CloudSyncConfig>(() =>
    safeJsonParse<CloudSyncConfig>(localStorage.getItem(STORAGE_KEYS.CLOUD_SYNC), {
      enabled: false,
      gistId: "",
      token: "",
      lastSyncedAt: "",
      autoSync: false,
      rememberedPassphrase: "",
    }),
  );

  const [passwords, setPasswords] = useState<PasswordEntry[]>([]);
  const [vaultReady, setVaultReady] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const raw = localStorage.getItem(STORAGE_KEYS.VAULT) || "";
      const decoded = await decryptVaultData(raw);
      if (active) {
        setPasswords(decoded);
        setVaultReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!vaultReady) return;
    (async () => {
      localStorage.setItem(STORAGE_KEYS.VAULT, await encryptVaultData(passwords));
    })();
  }, [passwords, vaultReady]);

  useEffect(() => localStorage.setItem(STORAGE_KEYS.FAMILY, JSON.stringify(family)), [family]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs.slice(0, 60))), [logs]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.AUTOLOCK, String(autoLockMinutes)), [autoLockMinutes]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.CLIPBOARD_CLEAR, String(clipboardClearSec)), [clipboardClearSec]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.VAULT_BG, vaultBgImage), [vaultBgImage]);
  useEffect(() => localStorage.setItem(STORAGE_KEYS.CLOUD_SYNC, JSON.stringify(cloudConfig)), [cloudConfig]);

  const addLog = useCallback((actor: string, action: string, level: AuditLogEntry["level"] = "info") => {
    const now = new Date().toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    setLogs((prev) => [
      { id: "log_" + Date.now() + Math.random().toString(36).slice(2, 6), timestamp: now, actor, action, level },
      ...prev.slice(0, 59),
    ]);
  }, []);

  const [session, setSession] = useState<ActiveSession>({ type: "locked" });
  const [pendingRecoveryKey, setPendingRecoveryKey] = useState<string | null>(null);
  const [recoveryConfirmed, setRecoveryConfirmed] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"all" | "favorites" | "mine" | "weak" | "reused" | Category>("all");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [filterMemberId, setFilterMemberId] = useState<string>("all");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const revealTimersRef = useRef<Record<string, number>>({});

  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<PasswordEntry | null>(null);
  const [detailEntry, setDetailEntry] = useState<PasswordEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PasswordEntry | null>(null);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);

  const [toast, setToast] = useState<{ msg: string; type: "success" | "warn" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const clipboardTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const revealTimers = revealTimersRef.current;
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (clipboardTimerRef.current) window.clearTimeout(clipboardTimerRef.current);
      Object.values(revealTimers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const notify = useCallback((msg: string, type: "success" | "warn" = "success") => {
    setToast({ msg, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
  }, []);

  const copyText = useCallback(
    async (text: string, label: string, isSensitive = false) => {
      try {
        await navigator.clipboard.writeText(text);
        if (isSensitive && clipboardClearSec > 0) {
          if (clipboardTimerRef.current) window.clearTimeout(clipboardTimerRef.current);
          clipboardTimerRef.current = window.setTimeout(async () => {
            try {
              await navigator.clipboard.writeText("");
            } catch {
              // Odak yoksa sessiz geç
            }
          }, clipboardClearSec * 1000);
          notify(`${label} kopyalandı (${clipboardClearSec} sn sonra pano temizlenir).`);
        } else {
          notify(`${label} panoya kopyalandı.`);
        }
      } catch {
        notify(`${label} kopyalanamadı.`, "warn");
      }
    },
    [clipboardClearSec, notify],
  );

  const handleLogout = useCallback(() => {
    setSession({ type: "locked" });
    setRevealedIds({});
    Object.values(revealTimersRef.current).forEach((t) => window.clearTimeout(t));
    revealTimersRef.current = {};
    setSearchQuery("");
    setActiveCategory("all");
    setFilterMemberId("all");
    setDetailEntry(null);
    setDeleteTarget(null);
    setShowAddEditModal(false);
    setShowFamilyModal(false);
    setShowSettingsModal(false);
    setShowLogsModal(false);
    setShowAuditModal(false);
    setShowSyncModal(false);
  }, []);

  const lastActivityRef = useRef<number>(Date.now());
  useEffect(() => {
    if (session.type !== "locked") lastActivityRef.current = Date.now();
  }, [session.type]);

  useEffect(() => {
    if (session.type === "locked" || autoLockMinutes <= 0) return;
    const resetActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, resetActivity));

    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= autoLockMinutes * 60 * 1000) {
        addLog("Sistem", `Hareketsizlik nedeniyle kasa otomatik kilitlendi (${autoLockMinutes} dk).`, "warning");
        handleLogout();
        notify("Güvenlik: Kasa hareketsizlik nedeniyle otomatik kilitlendi.", "warn");
      }
    }, 10000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetActivity));
      window.clearInterval(interval);
    };
  }, [session.type, autoLockMinutes, handleLogout, addLog, notify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowAddEditModal(false);
        setDetailEntry(null);
        setDeleteTarget(null);
        setShowFamilyModal(false);
        setShowSettingsModal(false);
        setShowLogsModal(false);
        setShowAuditModal(false);
        setShowSyncModal(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && session.type !== "locked") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session.type]);

  const currentMember = session.type === "member" ? family.find((m) => m.id === session.memberId) || null : null;

  const getOwnerBadgeInfo = (ownerId: string) => {
    if (ownerId === "owner") return { name: "Yönetim Kasası", avatar: "👑", color: "from-rose-500 to-amber-500" };
    const mem = family.find((m) => m.id === ownerId);
    return mem || { name: "Bilinmeyen", avatar: "👤", color: "from-slate-500 to-slate-600" };
  };

  // ==========================================
  // TAM SENKRONİZASYON (PC <-> TELEFON)
  // ==========================================
  const buildFullVaultPayload = useCallback(
    (): FullSyncVaultPayload => ({
      version: "6.0",
      exportedAt: new Date().toISOString(),
      ownerHash,
      recoveryHash,
      securityQ,
      family,
      passwords,
      logs,
      autoLockMinutes,
    }),
    [ownerHash, recoveryHash, securityQ, family, passwords, logs, autoLockMinutes],
  );

  const applySyncedVaultPayload = useCallback(
    async (incoming: FullSyncVaultPayload, mode: "replace" | "merge") => {
      if (!incoming || !Array.isArray(incoming.passwords)) throw new Error("Kasa paketi geçersiz.");

      if (mode === "replace" || !ownerHash) {
        if (incoming.ownerHash) {
          localStorage.setItem(STORAGE_KEYS.OWNER_HASH, incoming.ownerHash);
          setOwnerHash(incoming.ownerHash);
        }
        if (incoming.recoveryHash) {
          localStorage.setItem(STORAGE_KEYS.RECOVERY_HASH, incoming.recoveryHash);
          setRecoveryHash(incoming.recoveryHash);
        }
        if (incoming.securityQ !== undefined) {
          if (incoming.securityQ) localStorage.setItem(STORAGE_KEYS.SECURITY_Q, JSON.stringify(incoming.securityQ));
          else localStorage.removeItem(STORAGE_KEYS.SECURITY_Q);
          setSecurityQ(incoming.securityQ);
        }
        if (Array.isArray(incoming.family) && incoming.family.length > 0) setFamily(incoming.family);
        if (typeof incoming.autoLockMinutes === "number") setAutoLockMinutes(incoming.autoLockMinutes);
        if (Array.isArray(incoming.logs)) setLogs(incoming.logs);
        setPasswords(incoming.passwords);
        localStorage.setItem(STORAGE_KEYS.VAULT, await encryptVaultData(incoming.passwords));
        return { added: incoming.passwords.length, updated: 0, total: incoming.passwords.length };
      }

      let added = 0;
      let updated = 0;
      const mergedMap = new Map<string, PasswordEntry>();
      passwords.forEach((p) => mergedMap.set(p.id, p));

      incoming.passwords.forEach((inc) => {
        const existing = mergedMap.get(inc.id);
        if (!existing) {
          mergedMap.set(inc.id, inc);
          added++;
        } else if ((inc.updatedTimestamp || 0) > (existing.updatedTimestamp || 0)) {
          mergedMap.set(inc.id, inc);
          updated++;
        }
      });

      const mergedList = Array.from(mergedMap.values()).sort((a, b) => (b.updatedTimestamp || 0) - (a.updatedTimestamp || 0));
      setPasswords(mergedList);
      localStorage.setItem(STORAGE_KEYS.VAULT, await encryptVaultData(mergedList));

      if (Array.isArray(incoming.family)) {
        setFamily((prev) =>
          prev.map((localMem) => {
            const remoteMem = incoming.family.find((f) => f.id === localMem.id);
            return !localMem.hasPin && remoteMem?.hasPin ? remoteMem : localMem;
          }),
        );
      }
      return { added, updated, total: mergedList.length };
    },
    [ownerHash, passwords],
  );

  const cloudPushTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      !vaultReady ||
      session.type === "locked" ||
      !cloudConfig.enabled ||
      !cloudConfig.autoSync ||
      !cloudConfig.gistId ||
      !cloudConfig.token ||
      !cloudConfig.rememberedPassphrase
    ) {
      return;
    }

    if (cloudPushTimerRef.current) window.clearTimeout(cloudPushTimerRef.current);
    cloudPushTimerRef.current = window.setTimeout(async () => {
      try {
        const encrypted = await encryptWithPassphrase(buildFullVaultPayload(), cloudConfig.rememberedPassphrase!);
        await pushCloudGist(cloudConfig.gistId, cloudConfig.token, encrypted);
        const nowStr = new Date().toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
        setCloudConfig((prev) => ({ ...prev, lastSyncedAt: nowStr }));
      } catch {
        // Manuel eşitleme her zaman açık
      }
    }, 2500);

    return () => {
      if (cloudPushTimerRef.current) window.clearTimeout(cloudPushTimerRef.current);
    };
  }, [
    passwords,
    family,
    ownerHash,
    vaultReady,
    session.type,
    cloudConfig.enabled,
    cloudConfig.autoSync,
    cloudConfig.gistId,
    cloudConfig.token,
    cloudConfig.rememberedPassphrase,
    buildFullVaultPayload,
  ]);

  // ==========================================
  // KİMLİK DOĞRULAMA HANDLER'LARI
  // ==========================================
  const downloadRecoveryKeyFile = (key: string) => {
    const text = `GENC AİLESİ KASASI — KURTARMA ANAHTARI\n========================================\nKurtarma Anahtarı: ${key}\nOluşturulma: ${new Date().toLocaleString("tr-TR")}\n\nBirlikte Daha Güçlü 💖\nBu dosyayı güvenli bir yerde saklayın.`;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "genc-ailesi-kurtarma-anahtari.txt";
    a.click();
    URL.revokeObjectURL(url);
    notify("Kurtarma anahtarı .txt olarak indirildi.");
  };

  const handleOwnerSetupOrLogin = async (pw: string, confirmPw: string, secQ: string, secA: string): Promise<string | null> => {
    if (!ownerHash) {
      if (pw.length < 4) return "Gizli yönetim şifresi en az 4 karakter olmalıdır.";
      if (pw !== confirmPw) return "Girilen şifreler eşleşmiyor.";

      const hashed = await hashSecret(pw);
      const newRecKey = generateRecoveryKey();
      const recHash = await hashSecret(newRecKey);
      localStorage.setItem(STORAGE_KEYS.OWNER_HASH, hashed);
      localStorage.setItem(STORAGE_KEYS.RECOVERY_HASH, recHash);
      setOwnerHash(hashed);
      setRecoveryHash(recHash);

      if (secA.trim().length >= 2) {
        const secData: SecurityQuestionData = {
          question: secQ.trim(),
          answerHash: await hashSecret(secA.trim().toLowerCase()),
        };
        localStorage.setItem(STORAGE_KEYS.SECURITY_Q, JSON.stringify(secData));
        setSecurityQ(secData);
      }

      setPendingRecoveryKey(newRecKey);
      setRecoveryConfirmed(false);
      addLog("Yönetim", "İlk gizli yönetim şifresi ve kurtarma anahtarı oluşturuldu.", "success");
      return null;
    }

    if (!pw) return "Lütfen gizli yönetim şifrenizi girin.";
    if ((await hashSecret(pw)) === ownerHash) {
      setSession({ type: "owner" });
      addLog("Yönetim", "Owner kasaya giriş yaptı.", "success");
      notify("GENC AİLESİ Yönetim girişi başarılı.");
      return null;
    }
    addLog("Yönetim", "Hatalı yönetim şifresi denemesi.", "danger");
    return "Gizli yönetim şifresi hatalı.";
  };

  const handleOwnerResetRecovery = async (recKey: string, newPw: string, confirmPw: string): Promise<string | null> => {
    if (!recoveryHash) return "Kayıtlı kurtarma anahtarı yok.";
    const normalized = recKey.trim().toUpperCase();
    if (!normalized) return "Lütfen kurtarma anahtarınızı girin.";
    if ((await hashSecret(normalized)) !== recoveryHash) {
      addLog("Sistem", "Hatalı kurtarma anahtarı denemesi.", "danger");
      return "Kurtarma anahtarı geçersiz.";
    }
    if (newPw.length < 4) return "Yeni şifre en az 4 karakter olmalıdır.";
    if (newPw !== confirmPw) return "Yeni şifreler eşleşmiyor.";

    const hashed = await hashSecret(newPw);
    localStorage.setItem(STORAGE_KEYS.OWNER_HASH, hashed);
    setOwnerHash(hashed);
    addLog("Yönetim", "Kurtarma anahtarı ile şifre sıfırlandı.", "warning");
    notify("Yönetim şifreniz güncellendi!");
    return null;
  };

  const handleOwnerResetQuestion = async (answer: string, newPw: string, confirmPw: string): Promise<string | null> => {
    if (!securityQ) return "Kayıtlı güvenlik sorusu yok.";
    if (!answer.trim()) return "Lütfen cevabınızı girin.";
    if ((await hashSecret(answer.trim().toLowerCase())) !== securityQ.answerHash) {
      addLog("Sistem", "Hatalı güvenlik sorusu cevabı denemesi.", "danger");
      return "Güvenlik sorusu cevabı hatalı.";
    }
    if (newPw.length < 4) return "Yeni şifre en az 4 karakter olmalıdır.";
    if (newPw !== confirmPw) return "Yeni şifreler eşleşmiyor.";

    const hashed = await hashSecret(newPw);
    localStorage.setItem(STORAGE_KEYS.OWNER_HASH, hashed);
    setOwnerHash(hashed);
    addLog("Yönetim", "Güvenlik sorusu ile şifre sıfırlandı.", "warning");
    notify("Yönetim şifreniz güncellendi!");
    return null;
  };

  const handleMemberLoginOrSetup = async (memberId: string, pin: string, confirmPin: string): Promise<string | null> => {
    const member = family.find((m) => m.id === memberId);
    if (!member) return "Üye bulunamadı.";

    if (!member.hasPin || !member.pinHash) {
      if (pin.length < 4) return `${member.name} için gizli PIN en az 4 karakter olmalıdır.`;
      if (pin !== confirmPin) return "PIN kodları eşleşmiyor.";
      const pinHash = await hashSecret(pin);
      setFamily((prev) => prev.map((m) => (m.id === memberId ? { ...m, pinHash, hasPin: true } : m)));
      setSession({ type: "member", memberId });
      addLog(member.name, "İlk gizli PIN oluşturuldu ve giriş yapıldı.", "success");
      notify(`${member.name} için gizli PIN oluşturuldu.`);
      return null;
    }

    if (!pin) return "Lütfen gizli PIN kodunuzu girin.";
    if ((await hashSecret(pin)) === member.pinHash) {
      setSession({ type: "member", memberId });
      addLog(member.name, "Aile hesabına giriş yaptı.", "success");
      notify(`Hoş geldin, ${member.name}.`);
      return null;
    }
    addLog(member.name, "Hatalı PIN giriş denemesi.", "danger");
    return "Gizli PIN kodu hatalı.";
  };

  const handleMemberResetPin = async (
    memberId: string,
    authSecret: string,
    newPin: string,
    confirmPin: string,
  ): Promise<string | null> => {
    const member = family.find((m) => m.id === memberId);
    if (!member) return "Üye bulunamadı.";
    if (!authSecret.trim()) return "Yönetim şifresi veya kurtarma anahtarı girin.";

    const ok =
      (ownerHash && (await hashSecret(authSecret)) === ownerHash) ||
      (recoveryHash && (await hashSecret(authSecret.trim().toUpperCase())) === recoveryHash);
    if (!ok) {
      addLog(member.name, "Yetkisiz PIN sıfırlama denemesi.", "danger");
      return "Yönetim şifresi veya kurtarma anahtarı doğrulanamadı.";
    }
    if (newPin.length < 4) return "Yeni PIN en az 4 karakter olmalıdır.";
    if (newPin !== confirmPin) return "Yeni PIN kodları eşleşmiyor.";

    const pinHash = await hashSecret(newPin);
    setFamily((prev) => prev.map((m) => (m.id === memberId ? { ...m, pinHash, hasPin: true } : m)));
    addLog(member.name, "Yönetici doğrulaması ile PIN sıfırlandı.", "warning");
    notify(`${member.name} için yeni PIN kaydedildi.`);
    return null;
  };

  const handleWipeAll = (confirmText: string): string | null => {
    if (confirmText.trim().toUpperCase() !== "SIFIRLA") {
      notify('Onaylamak için "SIFIRLA" yazmalısınız.', "warn");
      return 'Onaylamak için büyük harflerle "SIFIRLA" yazmalısınız.';
    }
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    setOwnerHash("");
    setRecoveryHash("");
    setSecurityQ(null);
    setFamily(INITIAL_FAMILY);
    setPasswords([]);
    setLogs([]);
    setVaultBgImage(DEFAULT_VAULT_BG_IMAGE);
    setCloudConfig({ enabled: false, gistId: "", token: "", lastSyncedAt: "", autoSync: false, rememberedPassphrase: "" });
    setSession({ type: "locked" });
    setShowSettingsModal(false);
    notify("Kasa sıfırlandı! Yeni kurulum yapabilir veya başka cihazdan veri aktarabilirsiniz.");
    return null;
  };

  // ==========================================
  // FİLTRELEME, SIRALAMA & İSTATİSTİK
  // ==========================================
  const accessiblePasswords = useMemo(() => {
    if (session.type === "owner") return passwords;
    if (session.type === "member") {
      return passwords.filter((p) => p.accountOwnerId === session.memberId || p.sharedWith.includes(session.memberId));
    }
    return [];
  }, [passwords, session]);

  const duplicatePasswordSet = useMemo(() => {
    const counts = new Map<string, number>();
    accessiblePasswords.forEach((p) => counts.set(p.password, (counts.get(p.password) || 0) + 1));
    const dupes = new Set<string>();
    counts.forEach((c, pw) => {
      if (c > 1) dupes.add(pw);
    });
    return dupes;
  }, [accessiblePasswords]);

  const categoryCounts = useMemo(() => {
    const counts = { all: accessiblePasswords.length, mine: 0, gmail: 0, app: 0, web: 0, finance: 0, favorites: 0 };
    accessiblePasswords.forEach((p) => {
      counts[p.category]++;
      if (p.favorite) counts.favorites++;
      if ((session.type === "member" && p.accountOwnerId === session.memberId) || (session.type === "owner" && p.accountOwnerId === "owner")) {
        counts.mine++;
      }
    });
    return counts;
  }, [accessiblePasswords, session]);

  const stats = useMemo(() => {
    const total = accessiblePasswords.length;
    const strongCount = accessiblePasswords.filter((p) => getPasswordStrength(p.password).score >= 5).length;
    const weakEntries = accessiblePasswords.filter((p) => getPasswordStrength(p.password).score <= 2);
    const reusedEntries = accessiblePasswords.filter((p) => duplicatePasswordSet.has(p.password));
    const missingRecoveryEntries = accessiblePasswords.filter(
      (p) => !p.recoveryInfo?.trim() && (p.category === "gmail" || p.category === "finance"),
    );
    const penalty = reusedEntries.length * 5;
    const rawScore = total === 0 ? 100 : Math.round((strongCount / total) * 100) - penalty;
    return {
      total,
      strongCount,
      weakCount: weakEntries.length,
      weakEntries,
      reusedCount: reusedEntries.length,
      reusedEntries,
      missingRecoveryEntries,
      myOwnedCount: categoryCounts.mine,
      securityScore: Math.max(0, Math.min(100, rawScore)),
    };
  }, [accessiblePasswords, duplicatePasswordSet, categoryCounts.mine]);

  const visiblePasswords = useMemo(() => {
    const filtered = accessiblePasswords.filter((item) => {
      if (activeCategory === "favorites" && !item.favorite) return false;
      if (activeCategory === "weak" && getPasswordStrength(item.password).score > 2) return false;
      if (activeCategory === "reused" && !duplicatePasswordSet.has(item.password)) return false;
      if (activeCategory === "mine") {
        if (session.type === "member" && item.accountOwnerId !== session.memberId) return false;
        if (session.type === "owner" && item.accountOwnerId !== "owner") return false;
      }
      if (!["all", "favorites", "mine", "weak", "reused"].includes(activeCategory) && item.category !== activeCategory) return false;
      if (session.type === "owner" && filterMemberId !== "all" && item.accountOwnerId !== filterMemberId && !item.sharedWith.includes(filterMemberId)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.username.toLowerCase().includes(q) ||
          item.url.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q) ||
          item.recoveryInfo.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortMode === "title") sorted.sort((a, b) => a.title.localeCompare(b.title, "tr"));
    else if (sortMode === "strength") sorted.sort((a, b) => getPasswordStrength(a.password).score - getPasswordStrength(b.password).score);
    else if (sortMode === "category") sorted.sort((a, b) => a.category.localeCompare(b.category));
    else sorted.sort((a, b) => (b.updatedTimestamp || 0) - (a.updatedTimestamp || 0));
    return sorted;
  }, [accessiblePasswords, duplicatePasswordSet, session, activeCategory, filterMemberId, searchQuery, sortMode]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = !prev[id];
      if (revealTimersRef.current[id]) {
        window.clearTimeout(revealTimersRef.current[id]);
        delete revealTimersRef.current[id];
      }
      if (next) {
        revealTimersRef.current[id] = window.setTimeout(() => setRevealedIds((cur) => ({ ...cur, [id]: false })), 25000);
      }
      return { ...prev, [id]: next };
    });
  };

  const openAddModal = (presetCat: Category = "gmail") => {
    setEditingEntry({
      id: "",
      title: "",
      url: "https://",
      category: presetCat,
      username: "",
      password: "",
      recoveryInfo: "",
      notes: "",
      accountOwnerId: session.type === "member" ? session.memberId : filterMemberId !== "all" ? filterMemberId : "owner",
      sharedWith: [],
      favorite: false,
      updatedAt: "",
    });
    setShowAddEditModal(true);
  };

  const handleSaveEntry = (data: {
    title: string;
    url: string;
    category: Category;
    username: string;
    password: string;
    recoveryInfo: string;
    notes: string;
    accountOwnerId: string;
    sharedWith: string[];
  }) => {
    if (!data.title.trim() || !data.username.trim() || !data.password.trim()) {
      notify("Lütfen platform adı, kullanıcı adı ve şifre alanlarını doldurun.", "warn");
      return;
    }
    const cleanUrl =
      data.url.trim() && data.url.trim() !== "https://" && !/^https?:\/\//i.test(data.url.trim())
        ? `https://${data.url.trim()}`
        : data.url.trim() === "https://"
          ? ""
          : data.url.trim();

    const ownerInfo = getOwnerBadgeInfo(data.accountOwnerId);
    const actorName = session.type === "owner" ? "Yönetim" : currentMember?.name || "Üye";
    const nowTime = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const nowTs = Date.now();
    const isEdit = !!(editingEntry && editingEntry.id);

    if (isEdit && editingEntry) {
      const nextHistory: PasswordHistoryItem[] =
        editingEntry.password !== data.password
          ? [{ password: editingEntry.password, changedAt: editingEntry.updatedAt }, ...(editingEntry.passwordHistory || [])].slice(0, 5)
          : editingEntry.passwordHistory || [];

      setPasswords((prev) =>
        prev.map((p) =>
          p.id === editingEntry.id
            ? {
                ...p,
                title: data.title.trim(),
                url: cleanUrl,
                category: data.category,
                username: data.username.trim(),
                password: data.password,
                recoveryInfo: data.recoveryInfo.trim(),
                notes: data.notes.trim(),
                accountOwnerId: data.accountOwnerId,
                sharedWith: data.sharedWith,
                updatedAt: `Bugün, ${nowTime}`,
                updatedTimestamp: nowTs,
                passwordHistory: nextHistory,
              }
            : p,
        ),
      );
      addLog(actorName, `"${data.title.trim()}" kaydını güncelledi.`, "info");
      notify(`${ownerInfo.name} hesabı güncellendi.`);
    } else {
      const newEntry: PasswordEntry = {
        id: "p_" + Date.now(),
        title: data.title.trim(),
        url: cleanUrl,
        category: data.category,
        username: data.username.trim(),
        password: data.password,
        recoveryInfo: data.recoveryInfo.trim(),
        notes: data.notes.trim(),
        accountOwnerId: data.accountOwnerId,
        sharedWith: data.sharedWith,
        favorite: false,
        updatedAt: `Bugün, ${nowTime}`,
        updatedTimestamp: nowTs,
        createdAt: new Date().toLocaleDateString("tr-TR"),
        passwordHistory: [],
      };
      setPasswords((prev) => [newEntry, ...prev]);
      addLog(actorName, `"${data.title.trim()}" (${ownerInfo.name}) için yeni şifre ekledi.`, "success");
      notify(`"${ownerInfo.name}" için şifrelenip kaydedildi.`);
    }
    setShowAddEditModal(false);
    setEditingEntry(null);
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      { version: "6.0", family: family.map(({ id, name, role, avatar }) => ({ id, name, role, avatar })), passwords, exportedAt: new Date().toISOString() },
      null,
      2,
    );
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `genc-ailesi-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addLog("Yönetim", "JSON kasa yedeği dışa aktardı.", "info");
    notify("Kasa yedeği indirildi.");
  };

  const mergeLegacyEntries = (entries: PasswordEntry[]): number => {
    let added = 0;
    setPasswords((prev) => {
      const existingIds = new Set(prev.map((x) => x.id));
      const merged = [...prev];
      entries.forEach((entry) => {
        if (!existingIds.has(entry.id)) {
          merged.unshift(entry);
          added++;
        }
      });
      return merged;
    });
    addLog("Yönetim", `Yedekten ${entries.length} kayıt tarandı.`, "success");
    notify("Yedek içe aktarıldı.");
    return added;
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (!Array.isArray(parsed.passwords)) return notify("Geçersiz yedek formatı.", "warn");
        const valid = parsed.passwords.filter((p: PasswordEntry) => p && typeof p.title === "string" && typeof p.password === "string");
        mergeLegacyEntries(valid);
      } catch {
        notify("Yedek dosyası okunamadı.", "warn");
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file);
  };

  // GİRİŞ EKRANINDA FARKLI FOTO (genc-ailesi.png), KASA İÇİNDE FARKLI FOTO (vaultBgImage)
  const activeBg = session.type === "locked" ? LOGIN_BG_IMAGE : vaultBgImage;

  return (
    <div className="min-h-[100dvh] w-full text-slate-100 relative isolate overflow-x-hidden bg-slate-950 font-sans antialiased selection:bg-rose-500/40">
      {/* Sabit arka plan katmanı: mobilde bg-fixed kaynaklı zoom/bozulma sorunlarını önler */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none bg-cover bg-center bg-no-repeat transition-all duration-500"
        style={{ backgroundImage: `url('${activeBg}')` }}
      />
      <div
        aria-hidden="true"
        className={`fixed inset-0 -z-10 pointer-events-none transition-all duration-500 ${
          session.type === "locked"
            ? "bg-gradient-to-r from-slate-950/15 via-slate-950/25 to-slate-950/75"
            : "bg-gradient-to-br from-slate-950/60 via-slate-950/35 to-slate-950/65"
        }`}
      />

      <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportBackup} className="hidden" />

      {toast && (
        <div
          className={`fixed bottom-3.5 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-[70] flex items-center gap-3 bg-slate-950/95 px-4 sm:px-5 py-3 sm:py-3.5 rounded-2xl shadow-2xl shadow-black/80 ring-1 ${
            toast.type === "warn" ? "ring-amber-400/50 text-amber-200" : "ring-emerald-400/40 text-emerald-200"
          }`}
        >
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 animate-pulse ${toast.type === "warn" ? "bg-amber-400" : "bg-emerald-400"}`} />
          <span className="text-xs sm:text-sm font-medium tracking-wide leading-snug">{toast.msg}</span>
        </div>
      )}

      {session.type === "locked" ? (
        <AuthScreen
          family={family}
          ownerHash={ownerHash}
          recoveryHash={recoveryHash}
          securityQ={securityQ}
          cloudConfig={cloudConfig}
          pendingRecoveryKey={pendingRecoveryKey}
          recoveryConfirmed={recoveryConfirmed}
          setRecoveryConfirmed={setRecoveryConfirmed}
          onConfirmRecoveryAndEnter={() => {
            setPendingRecoveryKey(null);
            setRecoveryConfirmed(false);
            setSession({ type: "owner" });
            notify("Kurtarma anahtarı doğrulandı, kasa açıldı.");
          }}
          onOpenSyncModal={() => setShowSyncModal(true)}
          onCopyText={copyText}
          onDownloadRecoveryKey={downloadRecoveryKeyFile}
          onOwnerSetupOrLogin={handleOwnerSetupOrLogin}
          onOwnerResetRecovery={handleOwnerResetRecovery}
          onOwnerResetQuestion={handleOwnerResetQuestion}
          onMemberLoginOrSetup={handleMemberLoginOrSetup}
          onMemberResetPin={handleMemberResetPin}
          onEmergencyWipe={handleWipeAll}
        />
      ) : (
        <div className="relative z-10 w-full max-w-[1720px] mx-auto px-3 sm:px-5 md:px-6 lg:px-8 xl:px-10 py-3.5 sm:py-5 lg:py-7 space-y-4 sm:space-y-5 lg:space-y-6">
          {/* ÜST BAŞLIK */}
          <header className="relative overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-950/88 border border-rose-500/20 ring-1 ring-inset ring-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-5 lg:px-7 shadow-2xl">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/70 to-transparent" />
            <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
              <div
                className={`w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-gradient-to-br ${
                  session.type === "owner" ? "from-rose-600 via-pink-600 to-emerald-600" : currentMember?.color || "from-emerald-500 to-teal-600"
                } flex items-center justify-center shadow-lg text-xl sm:text-2xl ring-2 ring-white/20 shrink-0`}
              >
                {session.type === "owner" ? <Icons.Shield className="w-6 h-6 sm:w-7 sm:h-7 text-white" /> : currentMember?.avatar}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="text-lg sm:text-xl lg:text-2xl font-extrabold tracking-tight text-white">GENC AİLESİ Kasası</h1>
                  {session.type === "owner" ? (
                    <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-2 sm:px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/35">
                      <Icons.Crown className="w-3 h-3" />
                      OWNER YÖNETİM
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold px-2 sm:px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      Aktif Hesap: {currentMember?.name}
                    </span>
                  )}
                  <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-slate-300 border border-white/10">
                    💖 Birlikte Daha Güçlü • {autoLockMinutes > 0 ? `${autoLockMinutes} dk Oto-Kilit` : "Oto-Kilit Kapalı"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                  {session.type === "owner"
                    ? "Tüm aile profillerini yönetebilir, PC-Telefon arası şifreli senkronizasyon yapabilir ve kasa arka planını özelleştirebilirsiniz."
                    : `Yeni kaydettiğiniz her şifre otomatik olarak ${currentMember?.name} hesabı için şifrelenir.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto lg:justify-end">
              <button
                onClick={() => openAddModal("gmail")}
                className="flex-1 sm:flex-initial min-h-[40px] flex items-center justify-center gap-2 bg-gradient-to-r from-rose-600 to-pink-600 hover:brightness-110 text-white text-xs sm:text-sm font-semibold px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl shadow-lg shadow-rose-600/25 transition cursor-pointer whitespace-nowrap"
              >
                <Icons.Plus className="w-4 h-4 shrink-0" />
                {session.type === "member" ? `${currentMember?.name} İçin Kaydet` : "Yeni Şifre Kaydet"}
              </button>

              {session.type === "owner" && (
                <>
                  <button
                    onClick={() => setShowSyncModal(true)}
                    className={`min-h-[40px] flex items-center justify-center gap-2 border text-xs sm:text-sm font-semibold px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl transition cursor-pointer ${
                      cloudConfig.enabled
                        ? "bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/40 text-sky-200"
                        : "bg-white/10 hover:bg-white/15 border-white/15 text-slate-100"
                    }`}
                    title="PC / Telefon Senkronizasyonu"
                  >
                    <Icons.Cloud className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Senkronizasyon</span>
                    {cloudConfig.enabled && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
                  </button>
                  <button
                    onClick={() => setShowAuditModal(true)}
                    className="min-h-[40px] flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-medium px-3 py-2 sm:py-2.5 rounded-xl transition cursor-pointer"
                    title="Güvenlik Denetimi"
                    aria-label="Güvenlik Denetimi"
                  >
                    <Icons.Alert className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="hidden xl:inline">Denetim</span>
                  </button>
                  <button
                    onClick={() => setShowFamilyModal(true)}
                    className="min-h-[40px] flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-medium px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl transition cursor-pointer whitespace-nowrap"
                  >
                    <Icons.Users className="w-4 h-4 shrink-0" />
                    Aile ({family.length})
                  </button>
                  <button
                    onClick={() => setShowLogsModal(true)}
                    className="min-h-[40px] flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-medium px-3 py-2 sm:py-2.5 rounded-xl transition cursor-pointer"
                    title="Güvenlik Günlüğü"
                    aria-label="Güvenlik Günlüğü"
                  >
                    <Icons.History className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleExportBackup}
                    className="min-h-[40px] flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-medium px-3 py-2 sm:py-2.5 rounded-xl transition cursor-pointer"
                    title="JSON Yedek İndir"
                    aria-label="JSON Yedek İndir"
                  >
                    <Icons.Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-medium px-3 py-2 sm:py-2.5 rounded-xl transition cursor-pointer"
                    title="JSON Yedekten İçe Aktar"
                    aria-label="JSON Yedekten İçe Aktar"
                  >
                    <Icons.Upload className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setShowSettingsModal(true)}
                    className="min-h-[40px] flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-medium px-3 py-2 sm:py-2.5 rounded-xl transition cursor-pointer"
                    title="Yönetici & Görünüm Ayarları"
                    aria-label="Yönetici ve Görünüm Ayarları"
                  >
                    <Icons.Settings className="w-4 h-4" />
                  </button>
                </>
              )}

              <button
                onClick={handleLogout}
                className="min-h-[40px] flex items-center justify-center gap-1.5 sm:gap-2 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-200 text-xs sm:text-sm font-medium px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl transition cursor-pointer ml-auto sm:ml-0"
              >
                <Icons.Lock className="w-4 h-4 shrink-0" />
                Kilitle
              </button>
            </div>
          </header>

          {/* İSTATİSTİK KARTLARI */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5 lg:gap-4">
            <div className="bg-slate-950/86 border border-white/15 ring-1 ring-inset ring-white/5 rounded-2xl p-3.5 sm:p-4 lg:p-5 shadow-lg">
              <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400">Erişilebilir Kayıt</div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-white mt-1">{stats.total}</div>
              <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5">AES-GCM şifreli</div>
            </div>

            <div className="bg-slate-950/86 border border-white/15 ring-1 ring-inset ring-white/5 rounded-2xl p-3.5 sm:p-4 lg:p-5 shadow-lg">
              <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400 truncate">
                {session.type === "member" ? `${currentMember?.name} Hesabı` : "Yönetim Hesabı"}
              </div>
              <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-rose-300 mt-1">{stats.myOwnedCount}</div>
              <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5">Bu hesaba kayıtlı</div>
            </div>

            <div
              onClick={() => setShowAuditModal(true)}
              className="bg-slate-950/86 border border-white/15 hover:border-emerald-400/50 ring-1 ring-inset ring-white/5 rounded-2xl p-3.5 sm:p-4 lg:p-5 shadow-lg cursor-pointer transition"
            >
              <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400">Güvenlik Skoru</div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-emerald-300">%{stats.securityScore}</span>
                <span className="text-[11px] sm:text-xs text-emerald-400/80">{stats.strongCount} güçlü</span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2.5 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-400 rounded-full transition-all" style={{ width: `${stats.securityScore}%` }} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveCategory(activeCategory === "weak" ? "all" : "weak")}
              className={`text-left rounded-2xl p-3.5 sm:p-4 lg:p-5 border ring-1 ring-inset ring-white/5 shadow-lg transition cursor-pointer ${
                activeCategory === "weak" ? "bg-rose-950/90 border-rose-400/60" : "bg-slate-950/86 border-white/15 hover:bg-slate-900/95"
              }`}
            >
              <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400">Zayıf Şifre</div>
              <div className={`text-xl sm:text-2xl lg:text-3xl font-extrabold mt-1 ${stats.weakCount > 0 ? "text-rose-400" : "text-emerald-300"}`}>
                {stats.weakCount}
              </div>
              <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">{stats.weakCount > 0 ? "Filtrelemek için tıklayın →" : "Zayıf şifre yok"}</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategory(activeCategory === "reused" ? "all" : "reused")}
              className={`col-span-2 sm:col-span-2 lg:col-span-1 text-left rounded-2xl p-3.5 sm:p-4 lg:p-5 border ring-1 ring-inset ring-white/5 shadow-lg transition cursor-pointer ${
                activeCategory === "reused" ? "bg-amber-950/90 border-amber-400/60" : "bg-slate-950/86 border-white/15 hover:bg-slate-900/95"
              }`}
            >
              <div className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-400">Tekrarlanan Şifre</div>
              <div className={`text-xl sm:text-2xl lg:text-3xl font-extrabold mt-1 ${stats.reusedCount > 0 ? "text-amber-400" : "text-emerald-300"}`}>
                {stats.reusedCount}
              </div>
              <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">{stats.reusedCount > 0 ? "Aynı şifre uyarısı →" : "Tüm şifreler benzersiz"}</div>
            </button>
          </section>

          {/* AİLE ÜYESİ KARTLARI */}
          <section className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4">
            {family.map((member) => {
              const ownedCount = passwords.filter((p) => p.accountOwnerId === member.id).length;
              const sharedCount = passwords.filter((p) => p.accountOwnerId !== member.id && p.sharedWith.includes(member.id)).length;
              const isFiltered = session.type === "owner" && filterMemberId === member.id;
              const isCurrentUser = session.type === "member" && session.memberId === member.id;

              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => {
                    if (session.type === "owner") setFilterMemberId(isFiltered ? "all" : member.id);
                  }}
                  className={`flex items-center gap-3 sm:gap-3.5 p-3 sm:p-4 rounded-2xl border ring-1 ring-inset ring-white/5 shadow-lg text-left transition min-w-0 ${
                    isFiltered || isCurrentUser ? `bg-slate-900/95 border-rose-400 ring-2 ${member.ring}` : "bg-slate-950/84 border-white/15 hover:bg-slate-900/95"
                  } ${session.type === "owner" ? "cursor-pointer" : "cursor-default"}`}
                >
                  <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br ${member.color} flex items-center justify-center text-xl sm:text-2xl shadow-md shrink-0`}>
                    {member.avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-bold text-sm lg:text-base text-white truncate">{member.name}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold shrink-0 ${member.hasPin ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-500/25 text-slate-300"}`}>
                        {member.hasPin ? "PIN ✓" : "Yeni"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 truncate mt-0.5">
                      {ownedCount} kişisel • {sharedCount} ortak
                    </p>
                  </div>
                </button>
              );
            })}
          </section>

          {/* FİLTRE, SIRALAMA VE ARAMA */}
          <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 md:flex-wrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {[
                { key: "all", label: `Tümü (${categoryCounts.all})` },
                { key: "mine", label: `${session.type === "member" ? `👤 ${currentMember?.name}` : "👑 Yönetim"} (${categoryCounts.mine})` },
                { key: "gmail", label: `Gmail / Mail (${categoryCounts.gmail})` },
                { key: "app", label: `Uygulamalar (${categoryCounts.app})` },
                { key: "web", label: `Web Siteleri (${categoryCounts.web})` },
                { key: "finance", label: `Banka & Resmi (${categoryCounts.finance})` },
                { key: "favorites", label: `⭐ Favoriler (${categoryCounts.favorites})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveCategory(tab.key as typeof activeCategory)}
                  className={`shrink-0 whitespace-nowrap px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition cursor-pointer ${
                    activeCategory === tab.key ? "bg-white text-slate-950 border-white shadow-md font-semibold" : "bg-slate-950/86 text-slate-200 border-white/15 hover:bg-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              {session.type === "owner" && filterMemberId !== "all" && (
                <button
                  onClick={() => setFilterMemberId("all")}
                  className="shrink-0 whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600/85 text-white border border-rose-400/50 hover:bg-rose-600 cursor-pointer"
                >
                  Üye Filtresini Temizle ✕
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 xl:shrink-0">
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="w-full sm:w-auto bg-slate-950/88 border border-white/15 rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-200 focus:outline-none focus:border-rose-400"
              >
                <option value="recent">Sırala: En Son Güncellenen</option>
                <option value="title">Sırala: İsim (A-Z)</option>
                <option value="strength">Sırala: En Zayıf Önce</option>
                <option value="category">Sırala: Kategoriye Göre</option>
              </select>

              <div className="relative w-full sm:flex-1 xl:w-72 2xl:w-80">
                <Icons.Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Kasa içinde ara... (Ctrl+K)"
                  className="w-full bg-slate-950/88 border border-white/15 rounded-xl pl-10 pr-8 py-2.5 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-rose-400"
                />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer">
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* KASA KARTLARI (Pencere genişliğine göre sütun sayısını otomatik ayarlar) */}
          {!vaultReady ? (
            <div className="bg-slate-950/86 border border-white/15 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center text-sm text-slate-300">
              Şifreli kasa çözülüyor...
            </div>
          ) : visiblePasswords.length === 0 ? (
            <div className="relative overflow-hidden bg-slate-950/88 border border-white/15 ring-1 ring-inset ring-white/5 rounded-2xl sm:rounded-3xl p-6 sm:p-12 lg:p-14 text-center shadow-2xl">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-rose-500/25 to-pink-500/25 border border-rose-400/30 flex items-center justify-center mx-auto mb-4 text-rose-300">
                <Icons.Shield className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-lg sm:text-xl lg:text-2xl font-bold text-white">
                {accessiblePasswords.length === 0 ? "GENC AİLESİ Kasanız Hazır" : "Bu filtreye uygun kayıt bulunamadı"}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto mt-2 mb-6 leading-relaxed">
                {accessiblePasswords.length === 0
                  ? "Aşağıdan kategori seçerek ilk şifrenizi kaydedebilir veya Senkronizasyon menüsünden diğer cihazınızdaki verileri aktarabilirsiniz."
                  : "Arama kriterini veya kategori filtresini temizleyerek diğer kayıtları görüntüleyebilirsiniz."}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                {(["gmail", "app", "web", "finance"] as Category[]).map((catKey) => (
                  <button
                    key={catKey}
                    onClick={() => openAddModal(catKey)}
                    className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl transition cursor-pointer"
                  >
                    <CategoryIcon category={catKey} />+ {CATEGORY_META[catKey].short} Ekle
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
              {visiblePasswords.map((item) => {
                const cat = CATEGORY_META[item.category];
                const isRevealed = !!revealedIds[item.id];
                const strength = getPasswordStrength(item.password);
                const isReused = duplicatePasswordSet.has(item.password);
                const ownerBadge = getOwnerBadgeInfo(item.accountOwnerId);
                const domain = extractDomain(item.url);
                const canEdit = session.type === "owner" || (session.type === "member" && item.accountOwnerId === session.memberId);

                return (
                  <div
                    key={item.id}
                    className="relative flex flex-col justify-between bg-slate-950/88 border border-white/15 hover:border-rose-400/60 ring-1 ring-inset ring-white/5 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl transition duration-200 group min-w-0"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${cat.badge}`}>
                            <CategoryIcon category={item.category} />
                            {cat.label}
                          </span>
                          {isReused && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/35">
                              Tekrarlı
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 ml-auto">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/10 text-slate-200 border border-white/10 max-w-[140px] truncate">
                            <span className="shrink-0">{ownerBadge.avatar}</span>
                            <span className="truncate">{ownerBadge.name}</span>
                          </span>
                          <button
                            onClick={() => setPasswords((prev) => prev.map((p) => (p.id === item.id ? { ...p, favorite: !p.favorite } : p)))}
                            className={`p-1.5 rounded-lg transition cursor-pointer shrink-0 ${
                              item.favorite ? "text-amber-400 bg-amber-400/10" : "text-slate-400 hover:text-amber-300 hover:bg-white/5"
                            }`}
                            aria-label="Favorilere ekle/çıkar"
                          >
                            <Icons.Star filled={item.favorite} />
                          </button>
                        </div>
                      </div>

                      <div onClick={() => setDetailEntry(item)} className="flex items-center gap-3 mb-4 cursor-pointer min-w-0">
                        <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${cat.gradient} flex items-center justify-center text-white font-extrabold text-base shadow-lg shrink-0`}>
                          {item.title.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold text-white truncate group-hover:text-rose-200 transition">{item.title}</h3>
                          <p className="text-xs text-slate-400 truncate">
                            {domain || "Özel Kayıt"} • {item.updatedAt}
                          </p>
                        </div>
                      </div>

                      <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-2.5 mb-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">E-posta / Kullanıcı</div>
                          <div className="text-sm text-slate-100 font-medium truncate">{item.username}</div>
                        </div>
                        <button
                          onClick={() => copyText(item.username, "Kullanıcı adı")}
                          className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition shrink-0 cursor-pointer"
                          title="Kopyala"
                          aria-label="Kullanıcı adını kopyala"
                        >
                          <Icons.Copy />
                        </button>
                      </div>

                      <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-2.5 mb-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0">Şifre</span>
                              <span className={`text-[10px] font-semibold truncate ${strength.textColor}`}>
                                {strength.label} • {strength.crackTime}
                              </span>
                            </div>
                            <div className="text-sm font-mono text-emerald-300 truncate mt-0.5">
                              {isRevealed ? item.password : "••••••••••••••"}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => toggleReveal(item.id)}
                              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition cursor-pointer"
                              title={isRevealed ? "Gizle" : "Göster (25 sn)"}
                              aria-label={isRevealed ? "Şifreyi gizle" : "Şifreyi göster"}
                            >
                              {isRevealed ? <Icons.EyeOff /> : <Icons.Eye />}
                            </button>
                            <button
                              onClick={() => copyText(item.password, "Şifre", true)}
                              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition cursor-pointer"
                              title="Şifreyi kopyala"
                              aria-label="Şifreyi kopyala"
                            >
                              <Icons.Copy />
                            </button>
                          </div>
                        </div>
                        <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-2">
                          <div className={`h-full ${strength.color} ${strength.width}`} />
                        </div>
                      </div>

                      {(item.recoveryInfo || item.notes) && (
                        <div className="text-xs text-slate-300 bg-white/5 border border-white/5 rounded-xl px-3 py-2 mb-3 space-y-1">
                          {item.recoveryInfo && (
                            <div className="flex items-center gap-1.5 text-amber-200/90 truncate">
                              <Icons.Key className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{item.recoveryInfo}</span>
                            </div>
                          )}
                          {item.notes && <p className="text-slate-400 line-clamp-1">{item.notes}</p>}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex items-center -space-x-1.5">
                          {item.sharedWith.length === 0 ? (
                            <span className="text-[11px] text-amber-300">Sadece Yönetim</span>
                          ) : (
                            <>
                              {item.sharedWith.slice(0, 4).map((mId) => {
                                const mem = family.find((f) => f.id === mId);
                                if (!mem) return null;
                                return (
                                  <span
                                    key={mId}
                                    title={mem.name}
                                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${mem.color} border-2 border-slate-900 flex items-center justify-center text-xs`}
                                  >
                                    {mem.avatar}
                                  </span>
                                );
                              })}
                              {item.sharedWith.length > 4 && (
                                <span className="w-7 h-7 rounded-full bg-slate-800 border-2 border-slate-900 flex items-center justify-center text-[10px] font-bold text-slate-200">
                                  +{item.sharedWith.length - 4}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        <button onClick={() => setDetailEntry(item)} className="text-[11px] text-slate-400 hover:text-white underline-offset-2 hover:underline cursor-pointer shrink-0">
                          Detay
                        </button>
                      </div>

                      <div className="flex items-center gap-1 ml-auto">
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => copyText(item.password, "Şifre (Giriş için)", true)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/30 transition whitespace-nowrap"
                          >
                            Giriş Yap
                            <Icons.ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {canEdit && (
                          <>
                            <button
                              onClick={() => {
                                setEditingEntry(item);
                                setShowAddEditModal(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
                              title="Düzenle"
                              aria-label="Kaydı düzenle"
                            >
                              <Icons.Edit />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(item)}
                              className="p-1.5 rounded-lg text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                              title="Sil"
                              aria-label="Kaydı sil"
                            >
                              <Icons.Trash />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODALLAR */}
      <SyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        isLocked={session.type === "locked"}
        ownerHash={ownerHash}
        cloudConfig={cloudConfig}
        setCloudConfig={setCloudConfig}
        buildFullVaultPayload={buildFullVaultPayload}
        applySyncedVaultPayload={applySyncedVaultPayload}
        onLegacyImportPasswords={mergeLegacyEntries}
        onCopyText={copyText}
        addLog={addLog}
        notify={notify}
      />

      {showAddEditModal && (
        <AddEditModal
          key={editingEntry?.id || `new-${editingEntry?.category || "gmail"}`}
          isOpen={showAddEditModal}
          onClose={() => {
            setShowAddEditModal(false);
            setEditingEntry(null);
          }}
          editingEntry={editingEntry && editingEntry.id ? editingEntry : null}
          session={session}
          family={family}
          currentMember={currentMember}
          defaultOwnerId={editingEntry?.accountOwnerId || (session.type === "member" ? session.memberId : "owner")}
          getOwnerBadgeInfo={getOwnerBadgeInfo}
          onSave={handleSaveEntry}
        />
      )}

      <DetailModal entry={detailEntry} onClose={() => setDetailEntry(null)} getOwnerBadgeInfo={getOwnerBadgeInfo} onCopyText={copyText} />

      <AuditModal
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        securityScore={stats.securityScore}
        weakEntries={stats.weakEntries}
        reusedEntries={stats.reusedEntries}
        missingRecoveryEntries={stats.missingRecoveryEntries}
        onEditEntry={(entry) => {
          setEditingEntry(entry);
          setShowAddEditModal(true);
        }}
      />

      <DeleteModal
        target={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const actorName = session.type === "owner" ? "Yönetim" : currentMember?.name || "Üye";
          setPasswords((prev) => prev.filter((p) => p.id !== deleteTarget.id));
          if (detailEntry?.id === deleteTarget.id) setDetailEntry(null);
          addLog(actorName, `"${deleteTarget.title}" kaydını sildi.`, "danger");
          notify(`"${deleteTarget.title}" kasadan silindi.`);
          setDeleteTarget(null);
        }}
      />

      {session.type === "owner" && (
        <>
          <FamilyModal
            isOpen={showFamilyModal}
            onClose={() => setShowFamilyModal(false)}
            family={family}
            onUpdateMeta={(id, field, value) => setFamily((prev) => prev.map((m) => (m.id === id ? { ...m, [field]: value } : m)))}
            onSavePin={async (id, pin) => {
              if (pin.trim().length < 4) return notify("PIN en az 4 karakter olmalıdır.", "warn");
              const pinHash = await hashSecret(pin.trim());
              setFamily((prev) => prev.map((m) => (m.id === id ? { ...m, pinHash, hasPin: true } : m)));
              const mem = family.find((f) => f.id === id);
              addLog("Yönetim", `${mem?.name} için yeni gizli PIN tanımladı.`, "warning");
              notify(`${mem?.name} için gizli PIN güncellendi.`);
            }}
            onResetPin={(id) => {
              const mem = family.find((f) => f.id === id);
              setFamily((prev) => prev.map((m) => (m.id === id ? { ...m, pinHash: "", hasPin: false } : m)));
              addLog("Yönetim", `${mem?.name} kullanıcısının PIN kilidini sıfırladı.`, "warning");
              notify(`${mem?.name} PIN'i sıfırlandı.`);
            }}
            onAddMember={(name, role, avatar, colorIdx) => {
              const palette = MEMBER_COLOR_PALETTES[colorIdx];
              const newMem: FamilyMember = {
                id: "m_" + Date.now(),
                name,
                role,
                avatar,
                pinHash: "",
                hasPin: false,
                color: palette.color,
                ring: palette.ring,
              };
              setFamily((prev) => [...prev, newMem]);
              addLog("Yönetim", `Yeni aile üyesi eklendi: ${name}`, "success");
              notify(`${name} aileye eklendi!`);
            }}
            onRemoveMember={(id) => {
              const mem = family.find((f) => f.id === id);
              setFamily((prev) => prev.filter((m) => m.id !== id));
              addLog("Yönetim", `${mem?.name} profilden kaldırıldı.`, "warning");
              notify(`${mem?.name} kaldırıldı.`);
            }}
          />

          <LogsModal
            isOpen={showLogsModal}
            onClose={() => setShowLogsModal(false)}
            logs={logs}
            onClearLogs={() => {
              setLogs([]);
              notify("Güvenlik günlüğü temizlendi.");
            }}
          />

          <SettingsModal
            key={showSettingsModal ? "settings-open" : "settings-closed"}
            isOpen={showSettingsModal}
            onClose={() => setShowSettingsModal(false)}
            autoLockMinutes={autoLockMinutes}
            setAutoLockMinutes={setAutoLockMinutes}
            clipboardClearSec={clipboardClearSec}
            setClipboardClearSec={setClipboardClearSec}
            vaultBgImage={vaultBgImage}
            setVaultBgImage={setVaultBgImage}
            securityQ={securityQ}
            recoveryHash={recoveryHash}
            onChangeOwnerPw={async (newPw, confirmPw) => {
              if (newPw.length < 4) return notify("Yeni şifre en az 4 karakter olmalıdır.", "warn");
              if (newPw !== confirmPw) return notify("Şifreler eşleşmiyor.", "warn");
              const hashed = await hashSecret(newPw);
              localStorage.setItem(STORAGE_KEYS.OWNER_HASH, hashed);
              setOwnerHash(hashed);
              addLog("Yönetim", "Gizli yönetim şifresini değiştirdi.", "warning");
              notify("Gizli yönetim şifresi güncellendi.");
            }}
            onSaveSecurityQuestion={async (q, a) => {
              if (a.trim().length < 2) return notify("Cevap en az 2 karakter olmalıdır.", "warn");
              const data: SecurityQuestionData = { question: q.trim(), answerHash: await hashSecret(a.trim().toLowerCase()) };
              localStorage.setItem(STORAGE_KEYS.SECURITY_Q, JSON.stringify(data));
              setSecurityQ(data);
              addLog("Yönetim", "Kurtarma güvenlik sorusu güncellendi.", "info");
              notify("Güvenlik sorusu kaydedildi.");
            }}
            onRegenerateRecoveryKey={async () => {
              const newKey = generateRecoveryKey();
              const recHash = await hashSecret(newKey);
              localStorage.setItem(STORAGE_KEYS.RECOVERY_HASH, recHash);
              setRecoveryHash(recHash);
              addLog("Yönetim", "Yeni kurtarma anahtarı oluşturdu.", "warning");
              notify("Yeni kurtarma anahtarı üretildi.");
              return newKey;
            }}
            onDownloadRecoveryKey={downloadRecoveryKeyFile}
            onCopyText={copyText}
            onWipeAll={handleWipeAll}
            notify={notify}
          />
        </>
      )}
    </div>
  );
}
