import React, { useRef, useState } from "react";
import {
  AVATAR_OPTIONS,
  CATEGORY_META,
  DEFAULT_SECURITY_QUESTIONS,
  DEFAULT_VAULT_BG_IMAGE,
  MEMBER_COLOR_PALETTES,
} from "../constants";
import { generateCustomPassword, generatePassphrase, getPasswordStrength } from "../crypto";
import { CategoryIcon, Icons } from "../icons";
import {
  ActiveSession,
  AuditLogEntry,
  Category,
  FamilyMember,
  PasswordEntry,
  SecurityQuestionData,
} from "../types";

// ==========================================
// 1. ŞİFRE EKLE / DÜZENLE MODALI
// ==========================================
interface AddEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingEntry: PasswordEntry | null;
  session: ActiveSession;
  family: FamilyMember[];
  currentMember: FamilyMember | null;
  defaultOwnerId: string;
  getOwnerBadgeInfo: (id: string) => { name: string; avatar: string; color: string };
  onSave: (data: {
    title: string;
    url: string;
    category: Category;
    username: string;
    password: string;
    recoveryInfo: string;
    notes: string;
    accountOwnerId: string;
    sharedWith: string[];
  }) => void;
}

export const AddEditModal: React.FC<AddEditModalProps> = ({
  isOpen,
  onClose,
  editingEntry,
  session,
  family,
  currentMember,
  defaultOwnerId,
  getOwnerBadgeInfo,
  onSave,
}) => {
  const [title, setTitle] = useState(editingEntry?.title || "");
  const [url, setUrl] = useState(editingEntry?.url || "https://");
  const [category, setCategory] = useState<Category>(editingEntry?.category || "gmail");
  const [username, setUsername] = useState(editingEntry?.username || "");
  const [password, setPassword] = useState(editingEntry?.password || generateCustomPassword(16, true, true, true));
  const [recoveryInfo, setRecoveryInfo] = useState(editingEntry?.recoveryInfo || "");
  const [notes, setNotes] = useState(editingEntry?.notes || "");
  const [accountOwnerId, setAccountOwnerId] = useState<string>(editingEntry?.accountOwnerId || defaultOwnerId);
  const [shareEnabled, setShareEnabled] = useState<boolean>(() => {
    if (!editingEntry) return false;
    const others = editingEntry.sharedWith.filter((id) => id !== editingEntry.accountOwnerId).length;
    return others > 0 || (editingEntry.accountOwnerId === "owner" && editingEntry.sharedWith.length > 0);
  });
  const [sharedWith, setSharedWith] = useState<string[]>(
    editingEntry?.sharedWith || (defaultOwnerId !== "owner" ? [defaultOwnerId] : []),
  );
  const [showPw, setShowPw] = useState(true);
  const [genLength, setGenLength] = useState(16);
  const [genUpper, setGenUpper] = useState(true);
  const [genNums, setGenNums] = useState(true);
  const [genSyms, setGenSyms] = useState(true);

  if (!isOpen) return null;

  const handleOwnerChange = (newOwnerId: string) => {
    setAccountOwnerId(newOwnerId);
    if (!shareEnabled) {
      setSharedWith(newOwnerId === "owner" ? [] : [newOwnerId]);
    } else if (newOwnerId !== "owner" && !sharedWith.includes(newOwnerId)) {
      setSharedWith((prev) => [...prev, newOwnerId]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalShared = shareEnabled
      ? Array.from(new Set(accountOwnerId !== "owner" ? [accountOwnerId, ...sharedWith] : sharedWith))
      : accountOwnerId !== "owner"
        ? [accountOwnerId]
        : [];
    onSave({ title, url, category, username, password, recoveryInfo, notes, accountOwnerId, sharedWith: finalShared });
  };

  const strength = getPasswordStrength(password);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-xl bg-slate-900 border border-white/15 ring-1 ring-inset ring-white/10 rounded-3xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-extrabold text-white">{editingEntry ? "Şifre Kaydını Düzenle" : "Yeni Şifre Kaydet"}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer">
            <Icons.Close />
          </button>
        </div>

        <div className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-400/30">
          {session.type === "member" ? (
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${currentMember?.color} flex items-center justify-center text-xl shrink-0`}>
                {currentMember?.avatar}
              </div>
              <div>
                <div className="text-xs font-bold text-rose-200">&quot;{currentMember?.name}&quot; hesabı için kaydediliyor</div>
                <div className="text-[11px] text-slate-300">Dilerseniz aşağıdan aile paylaşımı açabilirsiniz.</div>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-rose-200 mb-2">Bu Şifre Hangi Hesap İçin Kaydedilsin?</label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleOwnerChange("owner")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    accountOwnerId === "owner" ? "bg-amber-500/25 border-amber-400 text-amber-200" : "bg-slate-950/70 border-white/10 text-slate-300"
                  }`}
                >
                  👑 Yönetim
                </button>
                {family.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleOwnerChange(m.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      accountOwnerId === m.id ? "bg-rose-600 border-rose-400 text-white" : "bg-slate-950/70 border-white/10 text-slate-300"
                    }`}
                  >
                    {m.avatar} {m.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(["gmail", "app", "web", "finance"] as Category[]).map((catKey) => (
              <button
                key={catKey}
                type="button"
                onClick={() => setCategory(catKey)}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  category === catKey ? "bg-rose-600 border-rose-400 text-white shadow" : "bg-slate-950/70 border-white/10 text-slate-300 hover:bg-white/5"
                }`}
              >
                <CategoryIcon category={catKey} />
                {CATEGORY_META[catKey].short}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Platform / Site Adı *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Gmail, Ziraat, Instagram"
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-rose-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Giriş Linki (URL)</label>
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-rose-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">E-posta / Kullanıcı Adı / Telefon *</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Hesap giriş bilginiz"
              className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-rose-400"
            />
          </div>

          <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-200">Şifre *</label>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setPassword(generatePassphrase())} className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer">
                  Akılda Kalıcı Üret
                </button>
                <button
                  type="button"
                  onClick={() => setPassword(generateCustomPassword(genLength, genUpper, genNums, genSyms))}
                  className="flex items-center gap-1 text-xs font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  <Icons.Refresh className="w-3.5 h-3.5" />
                  Güçlü Şifre Üret
                </button>
              </div>
            </div>

            <div className="relative">
              <input
                type={showPw ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 pr-10 text-sm font-mono text-emerald-300 focus:outline-none focus:border-rose-400"
              />
              <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer">
                {showPw ? <Icons.EyeOff /> : <Icons.Eye />}
              </button>
            </div>

            {password && (
              <div className="flex items-center justify-between text-[11px]">
                <span className={strength.textColor}>
                  Güç: <strong>{strength.label}</strong> ({strength.crackTime})
                </span>
                <span className="text-slate-400">{password.length} karakter</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-300">
              <div className="flex items-center gap-2">
                <span>Uzunluk: {genLength}</span>
                <input type="range" min={8} max={28} value={genLength} onChange={(e) => setGenLength(Number(e.target.value))} className="w-24 accent-rose-500" />
              </div>
              <div className="flex items-center gap-2.5">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={genUpper} onChange={(e) => setGenUpper(e.target.checked)} className="accent-rose-500" /> A-Z
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={genNums} onChange={(e) => setGenNums(e.target.checked)} className="accent-rose-500" /> 0-9
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={genSyms} onChange={(e) => setGenSyms(e.target.checked)} className="accent-rose-500" /> !@#
                </label>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">2FA / Kurtarma Bilgisi (Opsiyonel)</label>
            <input
              type="text"
              value={recoveryInfo}
              onChange={(e) => setRecoveryInfo(e.target.value)}
              placeholder="Yedek mail, telefon veya 2FA kurtarma kodu"
              className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-rose-400"
            />
          </div>

          <div className="bg-slate-950/70 border border-white/10 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-white">Paylaşım İzni</div>
                <div className="text-[11px] text-slate-400">
                  {shareEnabled ? "Seçtiğiniz aile üyeleri de erişebilir." : `Sadece ${getOwnerBadgeInfo(accountOwnerId).name} görür.`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareEnabled(!shareEnabled)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  shareEnabled ? "bg-emerald-500/20 border-emerald-400 text-emerald-300" : "bg-white/10 border-white/15 text-slate-300"
                }`}
              >
                {shareEnabled ? "Aileyle Paylaşılıyor" : "Kişisel (Gizli)"}
              </button>
            </div>

            {shareEnabled && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {family.map((m) => {
                  const isOwnerMember = accountOwnerId === m.id;
                  const checked = isOwnerMember || sharedWith.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={isOwnerMember}
                      onClick={() => setSharedWith((prev) => (checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]))}
                      className={`flex items-center gap-2 p-2 rounded-xl border text-left transition ${
                        checked ? "bg-emerald-500/20 border-emerald-400/60 text-white" : "bg-slate-900 border-white/10 text-slate-400"
                      } ${isOwnerMember ? "opacity-75 cursor-not-allowed" : "cursor-pointer"}`}
                    >
                      <span>{m.avatar}</span>
                      <span className="text-xs font-semibold flex-1 truncate">{m.name}</span>
                      <span className="text-xs">{checked ? "✓" : ""}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Ek Notlar (Opsiyonel)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Özel notunuz..."
              className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-rose-400"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm text-slate-200 cursor-pointer">
              İptal
            </button>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:brightness-110 text-sm font-semibold text-white shadow-lg cursor-pointer">
              {editingEntry ? "Değişiklikleri Kaydet" : "Şifrele ve Kaydet"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 2. DETAY MODALI
// ==========================================
export const DetailModal: React.FC<{
  entry: PasswordEntry | null;
  onClose: () => void;
  getOwnerBadgeInfo: (id: string) => { name: string; avatar: string; color: string };
  onCopyText: (text: string, label: string, isSensitive?: boolean) => void;
}> = ({ entry, onClose, getOwnerBadgeInfo, onCopyText }) => {
  if (!entry) return null;
  const owner = getOwnerBadgeInfo(entry.accountOwnerId);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-md bg-slate-900 border border-white/15 ring-1 ring-inset ring-white/10 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${CATEGORY_META[entry.category].gradient} flex items-center justify-center text-white font-bold text-lg`}>
              {entry.title.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">{entry.title}</h3>
              <p className="text-xs text-slate-400">
                Hesap Sahibi: {owner.avatar} {owner.name}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer">
            <Icons.Close />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <div className="bg-slate-950/90 border border-white/10 rounded-xl p-3 flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400 uppercase">Kullanıcı / E-posta</div>
              <div className="text-white font-medium truncate">{entry.username}</div>
            </div>
            <button onClick={() => onCopyText(entry.username, "Kullanıcı adı")} className="p-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 cursor-pointer">
              <Icons.Copy />
            </button>
          </div>

          <div className="bg-slate-950/90 border border-white/10 rounded-xl p-3 flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400 uppercase">Şifre</div>
              <div className="text-emerald-300 font-mono break-all">{entry.password}</div>
            </div>
            <button onClick={() => onCopyText(entry.password, "Şifre", true)} className="p-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 shrink-0 ml-2 cursor-pointer">
              <Icons.Copy />
            </button>
          </div>

          {entry.recoveryInfo && (
            <div className="bg-amber-500/10 border border-amber-400/20 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] text-amber-300 uppercase mb-0.5">2FA / Kurtarma Bilgisi</div>
                <div className="text-amber-100 text-xs break-words">{entry.recoveryInfo}</div>
              </div>
              <button onClick={() => onCopyText(entry.recoveryInfo, "Kurtarma bilgisi", true)} className="p-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 shrink-0 cursor-pointer">
                <Icons.Copy />
              </button>
            </div>
          )}

          {entry.notes && (
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[10px] text-slate-400 uppercase mb-0.5">Notlar</div>
              <div className="text-slate-200 text-xs leading-relaxed whitespace-pre-wrap">{entry.notes}</div>
            </div>
          )}

          {entry.passwordHistory && entry.passwordHistory.length > 0 && (
            <div className="bg-slate-950/70 border border-white/10 rounded-xl p-3 space-y-2">
              <div className="text-[10px] text-slate-400 uppercase">Eski Şifre Geçmişi (Son {entry.passwordHistory.length})</div>
              {entry.passwordHistory.map((h, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-xs bg-slate-900 rounded-lg px-2.5 py-1.5">
                  <div className="min-w-0">
                    <div className="font-mono text-slate-300 truncate">{h.password}</div>
                    <div className="text-[10px] text-slate-500">{h.changedAt}</div>
                  </div>
                  <button onClick={() => onCopyText(h.password, "Eski şifre", true)} className="p-1.5 rounded-md bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer">
                    <Icons.Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="text-[11px] text-slate-400 flex justify-between pt-1">
            <span>Son güncelleme: {entry.updatedAt}</span>
            {entry.createdAt && <span>Oluşturma: {entry.createdAt}</span>}
          </div>
        </div>

        {entry.url && (
          <a
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onCopyText(entry.password, "Şifre", true)}
            className="mt-5 w-full flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold py-3 rounded-xl transition"
          >
            Şifreyi Kopyala ve Siteye Git
            <Icons.ExternalLink />
          </a>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 3. GÜVENLİK DENETİMİ MODALI
// ==========================================
export const AuditModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  securityScore: number;
  weakEntries: PasswordEntry[];
  reusedEntries: PasswordEntry[];
  missingRecoveryEntries: PasswordEntry[];
  onEditEntry: (entry: PasswordEntry) => void;
}> = ({ isOpen, onClose, securityScore, weakEntries, reusedEntries, missingRecoveryEntries, onEditEntry }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-2xl bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-white">Kasa Güvenlik Denetimi</h2>
            <p className="text-xs text-slate-400">Zayıf, tekrarlanan veya 2FA bilgisi eksik hesapları güçlendirin.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer">
            <Icons.Close />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10">
            <div className="text-[10px] uppercase text-slate-400">Genel Skor</div>
            <div className="text-2xl font-extrabold text-emerald-300 mt-1">%{securityScore}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10">
            <div className="text-[10px] uppercase text-slate-400">Zayıf Şifre</div>
            <div className="text-2xl font-extrabold text-rose-400 mt-1">{weakEntries.length}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10">
            <div className="text-[10px] uppercase text-slate-400">Tekrarlanan</div>
            <div className="text-2xl font-extrabold text-amber-400 mt-1">{reusedEntries.length}</div>
          </div>
        </div>

        <div className="space-y-4">
          {[
            { list: weakEntries, title: "Zayıf Şifreler", btn: "Güçlendir", cls: "bg-rose-500/10 border-rose-500/25", btnCls: "bg-rose-600 hover:bg-rose-500", titleCls: "text-rose-300" },
            { list: reusedEntries, title: "Aynı Şifreyi Kullananlar", btn: "Değiştir", cls: "bg-amber-500/10 border-amber-500/25", btnCls: "bg-amber-600 hover:bg-amber-500", titleCls: "text-amber-300" },
            { list: missingRecoveryEntries, title: "2FA / Kurtarma Bilgisi Eksik", btn: "2FA Ekle", cls: "bg-sky-500/10 border-sky-500/25", btnCls: "bg-sky-600 hover:bg-sky-500", titleCls: "text-sky-300" },
          ].map(
            (group) =>
              group.list.length > 0 && (
                <div key={group.title} className="space-y-2">
                  <div className={`text-xs font-bold ${group.titleCls}`}>
                    {group.title} ({group.list.length})
                  </div>
                  {group.list.map((entry) => (
                    <div key={entry.id} className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${group.cls}`}>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{entry.title}</div>
                        <div className="text-xs text-slate-300 truncate">{entry.username}</div>
                      </div>
                      <button
                        onClick={() => {
                          onClose();
                          onEditEntry(entry);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white shrink-0 cursor-pointer ${group.btnCls}`}
                      >
                        {group.btn}
                      </button>
                    </div>
                  ))}
                </div>
              ),
          )}

          {weakEntries.length === 0 && reusedEntries.length === 0 && missingRecoveryEntries.length === 0 && (
            <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 text-center text-sm text-emerald-200">
              Harika! Tüm şifreleriniz güçlü, benzersiz ve kritik hesaplarda kurtarma bilgisi mevcut.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 4. SİLME ONAYI MODALI
// ==========================================
export const DeleteModal: React.FC<{
  target: PasswordEntry | null;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ target, onCancel, onConfirm }) => {
  if (!target) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-sm bg-slate-900 border border-rose-500/30 rounded-3xl p-6 shadow-2xl">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-400 flex items-center justify-center mb-4">
          <Icons.Trash className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-white">Kaydı Silmek İstiyor musunuz?</h3>
        <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
          <strong>&quot;{target.title}&quot;</strong> ({target.username}) kaydı kalıcı olarak silinecektir.
        </p>
        <div className="flex justify-end gap-2.5 mt-6">
          <button type="button" onClick={onCancel} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer">
            Vazgeç
          </button>
          <button type="button" onClick={onConfirm} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer">
            Evet, Kalıcı Sil
          </button>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 5. AİLE YÖNETİMİ MODALI (ÜYE EKLEME/SİLME DAHİL)
// ==========================================
export const FamilyModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  family: FamilyMember[];
  onUpdateMeta: (id: string, field: "name" | "role" | "avatar", value: string) => void;
  onSavePin: (id: string, pin: string) => Promise<void>;
  onResetPin: (id: string) => void;
  onAddMember: (name: string, role: string, avatar: string, colorIdx: number) => void;
  onRemoveMember: (id: string) => void;
}> = ({ isOpen, onClose, family, onUpdateMeta, onSavePin, onResetPin, onAddMember, onRemoveMember }) => {
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("Aile Üyesi");
  const [newAvatar, setNewAvatar] = useState("👦");

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-3xl bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-white">GENC AİLESİ Profilleri &amp; Gizli PIN Yönetimi</h2>
            <p className="text-xs text-slate-400">Üyeleri düzenleyebilir, PIN sıfırlayabilir veya yeni aile üyesi ekleyebilirsiniz.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer">
            <Icons.Close />
          </button>
        </div>

        <div className="space-y-3 mb-5">
          {family.map((m) => (
            <div key={m.id} className="bg-slate-950/80 border border-white/10 rounded-2xl p-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-slate-400 mb-1">Avatar &amp; İsim</label>
                  <div className="flex items-center gap-2">
                    <select
                      value={m.avatar}
                      onChange={(e) => onUpdateMeta(m.id, "avatar", e.target.value)}
                      className="bg-slate-900 border border-white/15 rounded-lg px-1.5 py-1.5 text-base"
                    >
                      {AVATAR_OPTIONS.map((av) => (
                        <option key={av} value={av}>
                          {av}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={m.name}
                      onChange={(e) => onUpdateMeta(m.id, "name", e.target.value)}
                      className="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-slate-400 mb-1">Rol</label>
                  <input
                    type="text"
                    value={m.role}
                    onChange={(e) => onUpdateMeta(m.id, "role", e.target.value)}
                    className="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-white"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-slate-400 mb-1">{m.hasPin ? "Yeni Gizli PIN" : "Gizli PIN Tanımla"}</label>
                  <input
                    type="password"
                    maxLength={12}
                    value={pinDrafts[m.id] || ""}
                    onChange={(e) => setPinDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                    placeholder="••••"
                    className="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-emerald-300"
                  />
                </div>

                <div className="sm:col-span-3 flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await onSavePin(m.id, pinDrafts[m.id] || "");
                      setPinDrafts((prev) => ({ ...prev, [m.id]: "" }));
                    }}
                    className="flex-1 py-2 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Kaydet
                  </button>
                  {m.hasPin && (
                    <button
                      type="button"
                      onClick={() => onResetPin(m.id)}
                      className="py-2 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-xs font-semibold text-amber-200 cursor-pointer"
                      title="PIN Sıfırla"
                    >
                      Sıfırla
                    </button>
                  )}
                  {family.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(m.id)}
                      className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                      title="Üyeyi Kaldır"
                    >
                      <Icons.Trash className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Yeni Aile Üyesi Ekle */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            onAddMember(newName.trim(), newRole.trim() || "Aile Üyesi", newAvatar, family.length % MEMBER_COLOR_PALETTES.length);
            setNewName("");
          }}
          className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-400/25 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-[10px] text-indigo-200 mb-1">Yeni Üye Avatar &amp; Adı</label>
            <div className="flex items-center gap-2">
              <select value={newAvatar} onChange={(e) => setNewAvatar(e.target.value)} className="bg-slate-950 border border-white/15 rounded-lg px-1.5 py-1.5 text-base">
                {AVATAR_OPTIONS.map((av) => (
                  <option key={av} value={av}>
                    {av}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Üye adı..."
                className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-white"
              />
            </div>
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[10px] text-indigo-200 mb-1">Rol</label>
            <input type="text" value={newRole} onChange={(e) => setNewRole(e.target.value)} className="w-full bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-white" />
          </div>
          <div className="sm:col-span-4">
            <button type="submit" className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer">
              + Yeni Üye Ekle
            </button>
          </div>
        </form>

        <div className="flex justify-end mt-5">
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white cursor-pointer">
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 6. GÜVENLİK GÜNLÜĞÜ MODALI
// ==========================================
export const LogsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  logs: AuditLogEntry[];
  onClearLogs: () => void;
}> = ({ isOpen, onClose, logs, onClearLogs }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-xl bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-white">Güvenlik &amp; Erişim Günlüğü</h2>
            <p className="text-xs text-slate-400">Son giriş denemeleri ve kasa işlemleri</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer">
            <Icons.Close />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {logs.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-400">Henüz güvenlik kaydı bulunmuyor.</div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-950/80 border border-white/10 text-xs">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      log.level === "danger" ? "bg-rose-400" : log.level === "warning" ? "bg-amber-400" : log.level === "success" ? "bg-emerald-400" : "bg-sky-400"
                    }`}
                  />
                  <div>
                    <span className="font-bold text-white">{log.actor}: </span>
                    <span className="text-slate-300">{log.action}</span>
                  </div>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0">{log.timestamp}</span>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-between items-center mt-4 pt-3 border-t border-white/10">
          <button type="button" onClick={onClearLogs} className="text-xs text-rose-300 hover:text-rose-200 cursor-pointer">
            Günlüğü Temizle
          </button>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer">
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 7. YÖNETİCİ GÜVENLİK & ARKA PLAN AYARLARI MODALI
// ==========================================
export const SettingsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  autoLockMinutes: number;
  setAutoLockMinutes: (v: number) => void;
  clipboardClearSec: number;
  setClipboardClearSec: (v: number) => void;
  vaultBgImage: string;
  setVaultBgImage: (url: string) => void;
  securityQ: SecurityQuestionData | null;
  recoveryHash: string;
  onChangeOwnerPw: (newPw: string, confirmPw: string) => Promise<void>;
  onSaveSecurityQuestion: (q: string, a: string) => Promise<void>;
  onRegenerateRecoveryKey: () => Promise<string>;
  onDownloadRecoveryKey: (key: string) => void;
  onCopyText: (text: string, label: string, isSensitive?: boolean) => void;
  onWipeAll: (confirmText: string) => void;
  notify: (msg: string, type?: "success" | "warn") => void;
}> = ({
  isOpen,
  onClose,
  autoLockMinutes,
  setAutoLockMinutes,
  clipboardClearSec,
  setClipboardClearSec,
  vaultBgImage,
  setVaultBgImage,
  securityQ,
  recoveryHash,
  onChangeOwnerPw,
  onSaveSecurityQuestion,
  onRegenerateRecoveryKey,
  onDownloadRecoveryKey,
  onCopyText,
  onWipeAll,
  notify,
}) => {
  const [newOwnerPw, setNewOwnerPw] = useState("");
  const [confirmOwnerPw, setConfirmOwnerPw] = useState("");
  const [secQ, setSecQ] = useState(securityQ?.question || DEFAULT_SECURITY_QUESTIONS[0]);
  const [secA, setSecA] = useState("");
  const [regeneratedKey, setRegeneratedKey] = useState<string | null>(null);
  const [wipeText, setWipeText] = useState("");
  const [customBgInput, setCustomBgInput] = useState(vaultBgImage);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      notify("Görsel 3.5 MB'dan küçük olmalıdır (veya Png/ klasörüne koyun).", "warn");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setVaultBgImage(dataUrl);
      setCustomBgInput(dataUrl);
      notify("Kasa içi arka plan fotoğrafı güncellendi.");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <input ref={bgUploadRef} type="file" accept="image/*" onChange={handleUploadBg} className="hidden" />
      <div className="w-full max-w-lg bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Yönetici Güvenlik &amp; Görünüm Ayarları</h2>
          <button
            onClick={() => {
              setRegeneratedKey(null);
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <Icons.Close />
          </button>
        </div>

        {/* Kasa İçi İkinci Arka Plan Seçimi */}
        <div className="mb-5 p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-200 flex items-center gap-1.5">
              <Icons.Image className="w-4 h-4" />
              Kasa İçi Arka Plan (Giriş Sonrası)
            </span>
            <button
              type="button"
              onClick={() => {
                setVaultBgImage(DEFAULT_VAULT_BG_IMAGE);
                setCustomBgInput(DEFAULT_VAULT_BG_IMAGE);
                notify("Varsayılan kasa arka planına dönüldü.");
              }}
              className="text-[10px] text-sky-300 hover:underline cursor-pointer"
            >
              Varsayılan (./nera1.png)
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={customBgInput.startsWith("data:") ? "Yüklü Özel Fotoğraf" : customBgInput}
              onChange={(e) => setCustomBgInput(e.target.value)}
              placeholder="./nera1.png veya ./kasa-bg.png"
              className="flex-1 bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!customBgInput.startsWith("data:")) {
                  setVaultBgImage(customBgInput.trim() || DEFAULT_VAULT_BG_IMAGE);
                  notify("Kasa içi arka plan yolu güncellendi.");
                }
              }}
              className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
            >
              Uygula
            </button>
            <button
              type="button"
              onClick={() => bgUploadRef.current?.click()}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              Foto Seç
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10">
            <label className="block text-xs font-semibold text-white mb-1.5">Otomatik Kilitleme</label>
            <select
              value={autoLockMinutes}
              onChange={(e) => {
                setAutoLockMinutes(Number(e.target.value));
                notify("Otomatik kilitleme süresi güncellendi.");
              }}
              className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value={3}>3 Dakika</option>
              <option value={5}>5 Dakika</option>
              <option value={10}>10 Dakika (Önerilen)</option>
              <option value={30}>30 Dakika</option>
              <option value={0}>Kapalı</option>
            </select>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10">
            <label className="block text-xs font-semibold text-white mb-1.5">Pano Oto-Temizleme</label>
            <select
              value={clipboardClearSec}
              onChange={(e) => {
                setClipboardClearSec(Number(e.target.value));
                notify("Pano temizleme süresi güncellendi.");
              }}
              className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value={15}>15 Saniye</option>
              <option value={30}>30 Saniye (Önerilen)</option>
              <option value={60}>60 Saniye</option>
              <option value={0}>Kapalı</option>
            </select>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onChangeOwnerPw(newOwnerPw, confirmOwnerPw);
            setNewOwnerPw("");
            setConfirmOwnerPw("");
          }}
          className="space-y-3 mb-5"
        >
          <div className="text-xs font-semibold text-slate-200">Yönetim Şifresini Değiştir</div>
          <input type="password" value={newOwnerPw} onChange={(e) => setNewOwnerPw(e.target.value)} placeholder="Yeni gizli yönetim şifresi" className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white" />
          <input type="password" value={confirmOwnerPw} onChange={(e) => setConfirmOwnerPw(e.target.value)} placeholder="Yeni yönetim şifresi (Tekrar)" className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white cursor-pointer">
            Yönetim Şifresini Güncelle
          </button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveSecurityQuestion(secQ, secA);
            setSecA("");
          }}
          className="mb-5 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-200">Kurtarma Güvenlik Sorusu</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">{securityQ ? "Kayıtlı" : "Yok"}</span>
          </div>
          <select value={secQ} onChange={(e) => setSecQ(e.target.value)} className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white">
            {DEFAULT_SECURITY_QUESTIONS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
          <input type="text" value={secA} onChange={(e) => setSecA(e.target.value)} placeholder="Yeni cevabınız..." className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white" />
          <button type="submit" className="w-full py-2 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 text-xs font-semibold text-white cursor-pointer">
            Güvenlik Sorusunu Kaydet
          </button>
        </form>

        <div className="mb-5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/25 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-200">Kurtarma Anahtarı</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">{recoveryHash ? "Aktif" : "Yok"}</span>
          </div>
          {regeneratedKey ? (
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-slate-950 border border-amber-400/40 font-mono text-xs text-center text-white select-all">{regeneratedKey}</div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => onCopyText(regeneratedKey, "Kurtarma anahtarı", true)} className="py-1.5 rounded-lg bg-white/10 text-xs text-white cursor-pointer">
                  Kopyala
                </button>
                <button type="button" onClick={() => onDownloadRecoveryKey(regeneratedKey)} className="py-1.5 rounded-lg bg-amber-500/25 text-xs text-amber-200 cursor-pointer">
                  .TXT İndir
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={async () => setRegeneratedKey(await onRegenerateRecoveryKey())}
              className="w-full py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-xs font-semibold text-amber-200 cursor-pointer"
            >
              Yeni Kurtarma Anahtarı Üret
            </button>
          )}
        </div>

        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <div className="text-[11px] text-rose-300">
            Tehlikeli Bölge: Sıfırlamak için aşağıya <strong>SIFIRLA</strong> yazın.
          </div>
          <input type="text" value={wipeText} onChange={(e) => setWipeText(e.target.value)} placeholder="SIFIRLA" className="w-full bg-slate-950 border border-rose-500/30 rounded-xl px-3.5 py-2 text-xs text-white" />
          <button
            type="button"
            onClick={() => {
              onWipeAll(wipeText);
              setWipeText("");
            }}
            className="w-full py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/35 text-xs font-semibold text-rose-200 cursor-pointer"
          >
            Kasayı Tamamen Sıfırla (Tüm Verileri Sil)
          </button>
        </div>
      </div>
    </div>
  );
};