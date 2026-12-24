import React, { useRef, useState } from "react";
import { createCloudGist, pullCloudGist, pushCloudGist } from "../cloudSync";
import { base64ToUtf8, decryptWithPassphrase, encryptWithPassphrase, utf8ToBase64 } from "../crypto";
import { Icons } from "../icons";
import { AuditLogEntry, CloudSyncConfig, FullSyncVaultPayload, PasswordEntry } from "../types";

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLocked: boolean;
  ownerHash: string;
  cloudConfig: CloudSyncConfig;
  setCloudConfig: React.Dispatch<React.SetStateAction<CloudSyncConfig>>;
  buildFullVaultPayload: () => FullSyncVaultPayload;
  applySyncedVaultPayload: (
    payload: FullSyncVaultPayload,
    mode: "replace" | "merge",
  ) => Promise<{ added: number; updated: number; total: number }>;
  onLegacyImportPasswords: (entries: PasswordEntry[]) => number;
  onCopyText: (text: string, label: string, isSensitive?: boolean) => void;
  addLog: (actor: string, action: string, level?: AuditLogEntry["level"]) => void;
  notify: (msg: string, type?: "success" | "warn") => void;
}

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  isLocked,
  ownerHash,
  cloudConfig,
  setCloudConfig,
  buildFullVaultPayload,
  applySyncedVaultPayload,
  onLegacyImportPasswords,
  onCopyText,
  addLog,
  notify,
}) => {
  const [syncTab, setSyncTab] = useState<"cloud" | "code" | "file">("cloud");
  const [syncPassphrase, setSyncPassphrase] = useState(cloudConfig.rememberedPassphrase || "");
  const [syncRememberPass, setSyncRememberPass] = useState(!!cloudConfig.rememberedPassphrase);
  const [syncGistIdDraft, setSyncGistIdDraft] = useState(cloudConfig.gistId || "");
  const [syncTokenDraft, setSyncTokenDraft] = useState(cloudConfig.token || "");
  const [syncImportMode, setSyncImportMode] = useState<"replace" | "merge">(ownerHash ? "merge" : "replace");
  const [syncGeneratedCode, setSyncGeneratedCode] = useState("");
  const [syncDeviceLinkCode, setSyncDeviceLinkCode] = useState("");
  const [syncPasteCode, setSyncPasteCode] = useState("");
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<{ text: string; type: "ok" | "err" } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleCloudConnectAndPush = async () => {
    if (!syncTokenDraft.trim()) {
      setSyncStatusMsg({ text: "Lütfen GitHub Personal Access Token (gist izinli) girin.", type: "err" });
      return;
    }
    if (syncPassphrase.length < 4) {
      setSyncStatusMsg({ text: "En az 4 karakterli bir Eşitleme Şifresi belirleyin.", type: "err" });
      return;
    }
    setSyncBusy(true);
    setSyncStatusMsg(null);
    try {
      const encrypted = await encryptWithPassphrase(buildFullVaultPayload(), syncPassphrase);
      let activeGistId = syncGistIdDraft.trim();
      if (!activeGistId) {
        activeGistId = await createCloudGist(syncTokenDraft.trim(), encrypted);
        setSyncGistIdDraft(activeGistId);
      } else {
        await pushCloudGist(activeGistId, syncTokenDraft.trim(), encrypted);
      }

      const nowStr = new Date().toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      setCloudConfig((prev) => ({
        ...prev,
        enabled: true,
        gistId: activeGistId,
        token: syncTokenDraft.trim(),
        lastSyncedAt: nowStr,
        rememberedPassphrase: syncRememberPass ? syncPassphrase : "",
      }));

      const linkEnc = await encryptWithPassphrase({ gistId: activeGistId, token: syncTokenDraft.trim() }, syncPassphrase);
      setSyncDeviceLinkCode(`GENC-SYNC:${utf8ToBase64(linkEnc)}`);

      addLog("Senkronizasyon", "Tüm kasa AES-256-GCM ile şifrelenip buluta yüklendi.", "success");
      setSyncStatusMsg({
        text: "Başarılı! Kasa buluta yüklendi. Aşağıdaki 'Cihaz Bağlama Kodu'nu telefonunuza yapıştırabilirsiniz.",
        type: "ok",
      });
      notify("Kasa buluta şifrelenerek yüklendi.");
    } catch (err) {
      setSyncStatusMsg({ text: err instanceof Error ? err.message : "Bulut eşitleme hatası.", type: "err" });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudPull = async (overrideGistId?: string, overrideToken?: string) => {
    const targetGistId = (overrideGistId ?? syncGistIdDraft).trim();
    const targetToken = (overrideToken ?? syncTokenDraft).trim();
    if (!targetGistId || !targetToken) {
      setSyncStatusMsg({ text: "Gist ID ve Token girin (veya Cihaz Bağlama Kodu yapıştırın).", type: "err" });
      return;
    }
    if (syncPassphrase.length < 4) {
      setSyncStatusMsg({ text: "Kasayı çözmek için Eşitleme Şifrenizi girin.", type: "err" });
      return;
    }
    setSyncBusy(true);
    setSyncStatusMsg(null);
    try {
      const rawEnc = await pullCloudGist(targetGistId, targetToken);
      const decodedPayload = await decryptWithPassphrase<FullSyncVaultPayload>(rawEnc, syncPassphrase);
      const res = await applySyncedVaultPayload(decodedPayload, ownerHash ? syncImportMode : "replace");

      const nowStr = new Date().toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      setCloudConfig((prev) => ({
        ...prev,
        enabled: true,
        gistId: targetGistId,
        token: targetToken,
        lastSyncedAt: nowStr,
        rememberedPassphrase: syncRememberPass ? syncPassphrase : "",
      }));

      setSyncStatusMsg({
        text: `Kasa başarıyla çekildi! (${res.total} kayıt ve ${decodedPayload.family?.length || 4} aile profili hazır.)`,
        type: "ok",
      });
      notify("Kasa başarıyla senkronize edildi!");
    } catch (err) {
      setSyncStatusMsg({
        text:
          err instanceof Error && (err.message.includes("OperationError") || err.message.includes("JSON"))
            ? "Eşitleme şifresi hatalı veya bulut verisi çözülemedi."
            : err instanceof Error
              ? err.message
              : "Buluttan veri çekilemedi.",
        type: "err",
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleApplyDeviceLinkCode = async () => {
    const raw = syncPasteCode.trim();
    const prefix = raw.startsWith("GENC-SYNC:") ? "GENC-SYNC:" : raw.startsWith("NERA-SYNC:") ? "NERA-SYNC:" : "";
    if (!prefix) {
      setSyncStatusMsg({ text: "Geçerli bir 'GENC-SYNC:...' cihaz bağlama kodu girin.", type: "err" });
      return;
    }
    if (syncPassphrase.length < 4) {
      setSyncStatusMsg({ text: "Önce Eşitleme Şifrenizi girin.", type: "err" });
      return;
    }
    setSyncBusy(true);
    setSyncStatusMsg(null);
    try {
      const creds = await decryptWithPassphrase<{ gistId: string; token: string }>(
        base64ToUtf8(raw.slice(prefix.length)),
        syncPassphrase,
      );
      setSyncGistIdDraft(creds.gistId);
      setSyncTokenDraft(creds.token);
      await handleCloudPull(creds.gistId, creds.token);
    } catch {
      setSyncBusy(false);
      setSyncStatusMsg({ text: "Kod çözülemedi. Kod eksik veya Eşitleme Şifresi hatalı.", type: "err" });
    }
  };

  const handleGenerateEncryptedTextBundle = async () => {
    if (syncPassphrase.length < 4) {
      setSyncStatusMsg({ text: "En az 4 karakterli bir Eşitleme Şifresi girin.", type: "err" });
      return;
    }
    setSyncBusy(true);
    setSyncStatusMsg(null);
    try {
      const enc = await encryptWithPassphrase(buildFullVaultPayload(), syncPassphrase);
      setSyncGeneratedCode(`GENC-BUNDLE-V1:${utf8ToBase64(enc)}`);
      setSyncStatusMsg({ text: "Şifreli senkronizasyon kodu üretildi! Kopyalayıp telefonunuza gönderin.", type: "ok" });
    } catch (err) {
      setSyncStatusMsg({ text: err instanceof Error ? err.message : "Kod oluşturulamadı.", type: "err" });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleImportEncryptedTextBundle = async () => {
    const raw = syncPasteCode.trim();
    const prefix = raw.startsWith("GENC-BUNDLE-V1:") ? "GENC-BUNDLE-V1:" : raw.startsWith("NERA-BUNDLE-V1:") ? "NERA-BUNDLE-V1:" : "";
    if (!prefix) {
      setSyncStatusMsg({ text: "Geçerli bir 'GENC-BUNDLE-V1:...' kodu yapıştırın.", type: "err" });
      return;
    }
    if (syncPassphrase.length < 4) {
      setSyncStatusMsg({ text: "Paketi açmak için Eşitleme Şifrenizi girin.", type: "err" });
      return;
    }
    setSyncBusy(true);
    setSyncStatusMsg(null);
    try {
      const payload = await decryptWithPassphrase<FullSyncVaultPayload>(base64ToUtf8(raw.slice(prefix.length)), syncPassphrase);
      const res = await applySyncedVaultPayload(payload, ownerHash ? syncImportMode : "replace");
      setSyncPasteCode("");
      setSyncStatusMsg({ text: `Kasa aktarıldı! (${res.total} kayıt ve tüm profiller yüklendi.)`, type: "ok" });
      notify("Tüm kasa ve şifreler bu cihaza aktarıldı!");
    } catch {
      setSyncStatusMsg({ text: "Paket çözülemedi. Eşitleme şifresi yanlış veya kod eksik.", type: "err" });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleDownloadFullVaultFile = async () => {
    if (syncPassphrase.length < 4) {
      setSyncStatusMsg({ text: "En az 4 karakterli bir Eşitleme Şifresi girin.", type: "err" });
      return;
    }
    setSyncBusy(true);
    setSyncStatusMsg(null);
    try {
      const enc = await encryptWithPassphrase(buildFullVaultPayload(), syncPassphrase);
      const blob = new Blob([enc], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `genc-ailesi-kasa-${new Date().toISOString().slice(0, 10)}.neravault`;
      a.click();
      URL.revokeObjectURL(url);
      addLog("Senkronizasyon", "Tam şifreli .neravault dosyası indirildi.", "info");
      setSyncStatusMsg({ text: "Şifreli .neravault dosyası indirildi.", type: "ok" });
    } catch (err) {
      setSyncStatusMsg({ text: err instanceof Error ? err.message : "Dosya oluşturulamadı.", type: "err" });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const text = String(reader.result || "");
        const parsed = JSON.parse(text);
        if (parsed.format === "GENC_SYNC_AES256_V1" || parsed.format === "NERA_SYNC_AES256_V1") {
          if (syncPassphrase.length < 4) {
            setSyncStatusMsg({ text: "Dosyayı açmak için Eşitleme Şifresini girip dosyayı tekrar seçin.", type: "err" });
            return;
          }
          const payload = await decryptWithPassphrase<FullSyncVaultPayload>(text, syncPassphrase);
          const res = await applySyncedVaultPayload(payload, ownerHash ? syncImportMode : "replace");
          setSyncStatusMsg({ text: `Tam kasa yüklendi! (${res.total} kayıt ve tüm PIN'ler aktarıldı.)`, type: "ok" });
          notify("Tam kasa bu cihaza aktarıldı!");
          return;
        }
        if (Array.isArray(parsed.passwords)) {
          const validEntries: PasswordEntry[] = parsed.passwords.filter(
            (p: PasswordEntry) => p && typeof p.title === "string" && typeof p.password === "string",
          );
          const added = onLegacyImportPasswords(validEntries);
          setSyncStatusMsg({ text: `Eski yedekten ${added} şifre içe aktarıldı.`, type: "ok" });
          return;
        }
        setSyncStatusMsg({ text: "Tanınmayan dosya formatı.", type: "err" });
      } catch {
        setSyncStatusMsg({ text: "Dosya okunamadı veya Eşitleme Şifresi hatalı.", type: "err" });
      } finally {
        e.target.value = "";
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80">
      <input ref={fileInputRef} type="file" accept=".neravault,.json" onChange={handleFileChange} className="hidden" />
      <div className="w-full max-w-2xl bg-slate-900 border border-sky-400/30 ring-1 ring-inset ring-white/10 rounded-3xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-500 to-rose-500 flex items-center justify-center text-white shadow-lg">
              <Icons.Cloud className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">Cihazlar Arası Senkronizasyon (PC ↔ Telefon)</h2>
              <p className="text-xs text-slate-300">
                Tüm şifreleriniz, yönetim şifreniz ve aile PIN&apos;leri AES-256-GCM ile şifrelenerek aktarılır.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer">
            <Icons.Close />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/90 border border-white/10 mb-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-amber-200">
              1. Adım: Aktarım / Eşitleme Şifresi (İki cihazda da aynı olmalı)
            </label>
            {cloudConfig.lastSyncedAt && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                Son eşitleme: {cloudConfig.lastSyncedAt}
              </span>
            )}
          </div>
          <input
            type="password"
            value={syncPassphrase}
            onChange={(e) => setSyncPassphrase(e.target.value)}
            placeholder="Örn: genc-ailesi-sync-2026 (en az 4 karakter)"
            className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input type="checkbox" checked={syncRememberPass} onChange={(e) => setSyncRememberPass(e.target.checked)} className="accent-sky-500" />
              Otomatik bulut eşitleme için bu cihazda şifreyi hatırla
            </label>

            {ownerHash && (
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-slate-400">Aktarım modu:</span>
                <button
                  type="button"
                  onClick={() => setSyncImportMode("merge")}
                  className={`px-2 py-1 rounded-lg border cursor-pointer ${
                    syncImportMode === "merge" ? "bg-emerald-600/30 border-emerald-400 text-emerald-200" : "bg-slate-900 border-white/10 text-slate-400"
                  }`}
                >
                  Akıllı Birleştir
                </button>
                <button
                  type="button"
                  onClick={() => setSyncImportMode("replace")}
                  className={`px-2 py-1 rounded-lg border cursor-pointer ${
                    syncImportMode === "replace" ? "bg-amber-600/30 border-amber-400 text-amber-200" : "bg-slate-900 border-white/10 text-slate-400"
                  }`}
                >
                  Tam Değiştir
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 p-1.5 bg-slate-950 rounded-2xl border border-white/10 mb-4">
          <button
            type="button"
            onClick={() => {
              setSyncTab("cloud");
              setSyncStatusMsg(null);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              syncTab === "cloud" ? "bg-sky-600 text-white shadow" : "text-slate-400 hover:text-white"
            }`}
          >
            ☁️ Bulut Eşitleme
          </button>
          <button
            type="button"
            onClick={() => {
              setSyncTab("code");
              setSyncStatusMsg(null);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              syncTab === "code" ? "bg-rose-600 text-white shadow" : "text-slate-400 hover:text-white"
            }`}
          >
            📋 Şifreli Kod
          </button>
          <button
            type="button"
            onClick={() => {
              setSyncTab("file");
              setSyncStatusMsg(null);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              syncTab === "file" ? "bg-emerald-600 text-white shadow" : "text-slate-400 hover:text-white"
            }`}
          >
            📁 Dosya (.neravault)
          </button>
        </div>

        {syncTab === "cloud" && (
          <div className="space-y-4">
            {!isLocked && (
              <div className="p-4 rounded-2xl bg-sky-500/10 border border-sky-400/25 space-y-3">
                <div className="text-xs font-bold text-sky-200">PC&apos;den Buluta Yükle ve Telefona Gönder</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Ücretsiz bir <strong className="text-white">GitHub Token (sadece &quot;gist&quot; izinli)</strong> ile gizli
                  kasa oluşturulur. Şifreler tarayıcıda AES-256-GCM ile şifrelendiği için kimse okuyamaz.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">GitHub Token (gist izinli)</label>
                    <input
                      type="password"
                      value={syncTokenDraft}
                      onChange={(e) => setSyncTokenDraft(e.target.value)}
                      placeholder="ghp_xxxxxxxxxxxx"
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Gist ID (Boşsa otomatik oluşur)</label>
                    <input
                      type="text"
                      value={syncGistIdDraft}
                      onChange={(e) => setSyncGistIdDraft(e.target.value)}
                      placeholder="Otomatik oluşturulur..."
                      className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                </div>

                {cloudConfig.enabled && (
                  <label className="flex items-center gap-2 text-xs text-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cloudConfig.autoSync}
                      onChange={(e) => setCloudConfig((prev) => ({ ...prev, autoSync: e.target.checked }))}
                      className="accent-emerald-500"
                    />
                    Değişiklik yaptığımda otomatik buluta yükle
                  </label>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={handleCloudConnectAndPush}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                  >
                    {syncBusy ? "İşleniyor..." : "Buluta Yükle & Cihaz Bağlama Kodu Üret"}
                  </button>
                  {syncGistIdDraft && syncTokenDraft && (
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => handleCloudPull()}
                      className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                    >
                      Buluttan Çek
                    </button>
                  )}
                </div>

                {syncDeviceLinkCode && (
                  <div className="p-3 rounded-xl bg-slate-950 border border-emerald-400/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-300">Telefona Yapıştırılacak Cihaz Bağlama Kodu:</span>
                      <button
                        type="button"
                        onClick={() => onCopyText(syncDeviceLinkCode, "Cihaz bağlama kodu", true)}
                        className="text-xs px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Kodu Kopyala
                      </button>
                    </div>
                    <div className="text-[11px] font-mono text-slate-300 break-all max-h-20 overflow-y-auto select-all">{syncDeviceLinkCode}</div>
                  </div>
                )}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-white/10 space-y-3">
              <div className="text-xs font-bold text-white">
                {isLocked ? "PC'den Aldığınız Cihaz Bağlama Kodunu Yapıştırın" : "Başka Bir Bulut Kasasını Bağla / Güncelle"}
              </div>
              <textarea
                rows={3}
                value={syncPasteCode}
                onChange={(e) => setSyncPasteCode(e.target.value)}
                placeholder="PC'den kopyaladığınız GENC-SYNC:... kodunu buraya yapıştırın"
                className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-sky-200 placeholder-slate-500"
              />
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleApplyDeviceLinkCode}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                {syncBusy ? "Bağlanıyor..." : "Kodu Çöz ve Tüm Kasayı Bu Cihaza Getir"}
              </button>

              {isLocked && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="text-[11px] text-slate-400">Veya Gist ID &amp; Token ile manuel çekin:</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={syncGistIdDraft}
                      onChange={(e) => setSyncGistIdDraft(e.target.value)}
                      placeholder="Gist ID"
                      className="bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="password"
                      value={syncTokenDraft}
                      onChange={(e) => setSyncTokenDraft(e.target.value)}
                      placeholder="GitHub Token"
                      className="bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  {syncGistIdDraft && syncTokenDraft && (
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => handleCloudPull()}
                      className="w-full py-2 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 text-xs font-semibold text-white cursor-pointer"
                    >
                      Manuel Buluttan İndir
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {syncTab === "code" && (
          <div className="space-y-4">
            {!isLocked && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/25 space-y-3">
                <div className="text-xs font-bold text-rose-200">Tüm Kasayı Şifreli Metin Koduna Çevir</div>
                <p className="text-[11px] text-slate-300">Sunucu olmadan şifreli metni kopyalayıp WhatsApp/Telegram ile telefonunuza atabilirsiniz.</p>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={handleGenerateEncryptedTextBundle}
                  className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                >
                  Şifreli Senkronizasyon Kodu Üret
                </button>
                {syncGeneratedCode && (
                  <div className="space-y-2">
                    <textarea readOnly rows={3} value={syncGeneratedCode} className="w-full bg-slate-950 border border-rose-400/40 rounded-xl p-2.5 text-[11px] font-mono text-emerald-300 select-all" />
                    <button
                      type="button"
                      onClick={() => onCopyText(syncGeneratedCode, "Şifreli kasa kodu", true)}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      Şifreli Kodu Kopyala
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-white/10 space-y-3">
              <div className="text-xs font-bold text-white">Şifreli Kasa Kodunu Bu Cihaza Yükle</div>
              <textarea
                rows={4}
                value={syncPasteCode}
                onChange={(e) => setSyncPasteCode(e.target.value)}
                placeholder="GENC-BUNDLE-V1:... (veya NERA-BUNDLE-V1:...) kodunu yapıştırın"
                className="w-full bg-slate-900 border border-white/15 rounded-xl p-3 text-xs font-mono text-emerald-200 placeholder-slate-500"
              />
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleImportEncryptedTextBundle}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:brightness-110 text-xs font-semibold text-white cursor-pointer"
              >
                Paketi Çöz ve Bu Cihaza Aktar
              </button>
            </div>
          </div>
        )}

        {syncTab === "file" && (
          <div className="space-y-4">
            {!isLocked && (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 space-y-2.5">
                <div className="text-xs font-bold text-emerald-200">Tam Şifreli Kasa Dosyası (.neravault) İndir</div>
                <p className="text-[11px] text-slate-300">Yönetim şifrenizi, kurtarma anahtarınızı ve tüm aile üyelerinin PIN&apos;lerini şifreli olarak içerir.</p>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={handleDownloadFullVaultFile}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                >
                  <Icons.Download className="w-4 h-4" />
                  Şifreli .neravault Dosyasını İndir
                </button>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-white/10 space-y-2.5">
              <div className="text-xs font-bold text-white">Dosyadan Kasa Yükle (.neravault veya .json)</div>
              <p className="text-[11px] text-slate-400">.neravault dosyası seçmeden önce yukarıdaki Eşitleme Şifresi kutusunu doldurun.</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                <Icons.Upload className="w-4 h-4" />
                Dosya Seç ve Kasayı Geri Yükle
              </button>
            </div>
          </div>
        )}

        {syncStatusMsg && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs border ${
              syncStatusMsg.type === "ok" ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-200" : "bg-rose-500/15 border-rose-500/35 text-rose-200"
            }`}
          >
            {syncStatusMsg.text}
          </div>
        )}
      </div>
    </div>
  );
};