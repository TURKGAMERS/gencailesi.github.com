import React, { useState } from "react";
import { DEFAULT_SECURITY_QUESTIONS } from "../constants";
import { Icons } from "../icons";
import { AuthView, CloudSyncConfig, FamilyMember, SecurityQuestionData } from "../types";

interface AuthScreenProps {
  family: FamilyMember[];
  ownerHash: string;
  recoveryHash: string;
  securityQ: SecurityQuestionData | null;
  cloudConfig: CloudSyncConfig;
  pendingRecoveryKey: string | null;
  recoveryConfirmed: boolean;
  setRecoveryConfirmed: (v: boolean) => void;
  onConfirmRecoveryAndEnter: () => void;
  onOpenSyncModal: () => void;
  onCopyText: (text: string, label: string, isSensitive?: boolean) => void;
  onDownloadRecoveryKey: (key: string) => void;
  onOwnerSetupOrLogin: (pw: string, confirmPw: string, secQ: string, secA: string) => Promise<string | null>;
  onOwnerResetRecovery: (recKey: string, newPw: string, confirmPw: string) => Promise<string | null>;
  onOwnerResetQuestion: (answer: string, newPw: string, confirmPw: string) => Promise<string | null>;
  onMemberLoginOrSetup: (memberId: string, pin: string, confirmPin: string) => Promise<string | null>;
  onMemberResetPin: (memberId: string, authSecret: string, newPin: string, confirmPin: string) => Promise<string | null>;
  onEmergencyWipe: (confirmText: string) => string | null;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  family,
  ownerHash,
  recoveryHash,
  securityQ,
  cloudConfig,
  pendingRecoveryKey,
  recoveryConfirmed,
  setRecoveryConfirmed,
  onConfirmRecoveryAndEnter,
  onOpenSyncModal,
  onCopyText,
  onDownloadRecoveryKey,
  onOwnerSetupOrLogin,
  onOwnerResetRecovery,
  onOwnerResetQuestion,
  onMemberLoginOrSetup,
  onMemberResetPin,
  onEmergencyWipe,
}) => {
  const [loginTab, setLoginTab] = useState<"owner" | "family">("owner");
  const [authView, setAuthView] = useState<AuthView>("login");

  const [ownerPwInput, setOwnerPwInput] = useState("");
  const [ownerPwConfirmInput, setOwnerPwConfirmInput] = useState("");
  const [setupSecQuestion, setSetupSecQuestion] = useState(DEFAULT_SECURITY_QUESTIONS[0]);
  const [setupSecAnswer, setSetupSecAnswer] = useState("");
  const [showOwnerPw, setShowOwnerPw] = useState(false);

  const [selectedMemberId, setSelectedMemberId] = useState<string>(family[0]?.id || "m1");
  const [memberPinInput, setMemberPinInput] = useState("");
  const [memberPinConfirmInput, setMemberPinConfirmInput] = useState("");
  const [showMemberPin, setShowMemberPin] = useState(false);
  const [showNumpad, setShowNumpad] = useState(false);

  const [forgotTab, setForgotTab] = useState<"recovery" | "question" | "emergency">("recovery");
  const [resetRecoveryInput, setResetRecoveryInput] = useState("");
  const [resetQuestionAnswer, setResetQuestionAnswer] = useState("");
  const [resetNewPw, setResetNewPw] = useState("");
  const [resetConfirmPw, setResetConfirmPw] = useState("");
  const [emergencyConfirmText, setEmergencyConfirmText] = useState("");

  const [memberResetAuth, setMemberResetAuth] = useState("");
  const [memberResetNewPin, setMemberResetNewPin] = useState("");
  const [memberResetConfirmPin, setMemberResetConfirmPin] = useState("");

  const [loginError, setLoginError] = useState("");
  const selectedMember = family.find((m) => m.id === selectedMemberId) || family[0];

  const handleNumpadDigit = (digit: string) => {
    setLoginError("");
    if (memberPinInput.length < 12) setMemberPinInput((prev) => prev + digit);
  };

  if (pendingRecoveryKey) {
    return (
      <div className="relative z-10 min-h-screen flex items-center justify-center lg:justify-end p-4 sm:p-6 lg:px-14 xl:px-20">
        <div className="w-full max-w-lg bg-slate-950/92 border border-amber-400/40 rounded-[32px] p-8 shadow-2xl shadow-black/90 ring-1 ring-inset ring-white/10 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/90 to-transparent" />
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow-xl mb-4 text-white">
              <Icons.Key className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">Kurtarma Anahtarınız Hazır</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
              Şifrenizi veya aile üyelerinin PIN kodunu unutursanız bu anahtar ile sıfırlama yapabilirsiniz.
            </p>
          </div>

          <div className="bg-slate-900 border border-amber-400/40 rounded-2xl p-5 text-center mb-5">
            <div className="text-[11px] uppercase tracking-widest text-amber-300 mb-1.5">
              GENC AİLESİ Kurtarma Anahtarı
            </div>
            <div className="text-lg sm:text-xl font-mono font-bold text-white tracking-wider select-all">
              {pendingRecoveryKey}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-5">
            <button
              type="button"
              onClick={() => onCopyText(pendingRecoveryKey, "Kurtarma anahtarı", true)}
              className="flex items-center justify-center gap-2 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white cursor-pointer"
            >
              <Icons.Copy className="w-4 h-4" />
              Kopyala
            </button>
            <button
              type="button"
              onClick={() => onDownloadRecoveryKey(pendingRecoveryKey)}
              className="flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-xs sm:text-sm font-semibold text-amber-200 cursor-pointer"
            >
              <Icons.Download className="w-4 h-4" />
              .TXT İndir
            </button>
          </div>

          <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-300 mb-6 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={recoveryConfirmed}
              onChange={(e) => setRecoveryConfirmed(e.target.checked)}
              className="w-4 h-4 accent-emerald-500 rounded"
            />
            Kurtarma anahtarımı güvenli bir yere kaydettim.
          </label>

          <button
            type="button"
            disabled={!recoveryConfirmed}
            onClick={onConfirmRecoveryAndEnter}
            className={`w-full py-3.5 rounded-xl font-semibold text-sm transition ${
              recoveryConfirmed
                ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white shadow-lg cursor-pointer"
                : "bg-slate-800 text-slate-500 cursor-not-allowed"
            }`}
          >
            Kasaya Giriş Yap
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center lg:justify-end p-4 sm:p-6 lg:px-14 xl:px-20">
      <div className="w-full max-w-[465px] bg-slate-950/90 border border-rose-500/25 rounded-[32px] p-6 sm:p-8 shadow-2xl shadow-black/95 ring-1 ring-inset ring-white/10 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/90 to-transparent" />

        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-600 via-pink-600 to-emerald-600 flex items-center justify-center shadow-xl shadow-rose-500/25 mb-3 ring-4 ring-white/10">
            <Icons.Shield className="w-7 h-7 text-white" />
          </div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-rose-500/15 text-rose-200 border border-rose-400/30 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Birlikte Daha Güçlü 💖 • AES-256 Şifreli
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">GENC AİLESİ Kasası</h1>
          <p className="text-xs text-slate-300 mt-1">{family.map((f) => f.name).join(" • ")}</p>
        </div>

        {authView === "login" && (
          <button
            type="button"
            onClick={onOpenSyncModal}
            className="w-full mb-5 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-sky-500/15 to-rose-500/10 hover:from-sky-500/25 hover:to-rose-500/20 border border-sky-400/35 text-left transition cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                <Icons.Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-sky-200 truncate">
                  {ownerHash ? "Cihazlar Arası Eşitle (PC ↔ Telefon)" : "PC'deki Kasayı Bu Cihaza Aktar"}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {ownerHash
                    ? cloudConfig.enabled
                      ? `Bulut bağlı • Son: ${cloudConfig.lastSyncedAt || "Hazır"}`
                      : "Bulut kodu, şifreli kod veya dosya ile senkronize et"
                    : "Yeni şifre kurmadan PC şifrelerinizi ve PIN'leri getirin"}
                </div>
              </div>
            </div>
            <span className="text-xs font-bold text-sky-300 group-hover:translate-x-0.5 transition shrink-0">Aç →</span>
          </button>
        )}

        {authView === "login" && (
          <>
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-900 rounded-2xl border border-white/10 mb-5">
              <button
                type="button"
                onClick={() => {
                  setLoginTab("owner");
                  setLoginError("");
                }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  loginTab === "owner" ? "bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-lg" : "text-slate-400 hover:text-white"
                }`}
              >
                <Icons.Crown className="w-4 h-4" />
                Yönetim Girişi
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginTab("family");
                  setLoginError("");
                }}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  loginTab === "family" ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg" : "text-slate-400 hover:text-white"
                }`}
              >
                <Icons.Users className="w-4 h-4" />
                Aile ({family.length})
              </button>
            </div>

            {loginTab === "owner" ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const err = await onOwnerSetupOrLogin(ownerPwInput, ownerPwConfirmInput, setupSecQuestion, setupSecAnswer);
                  if (err) setLoginError(err);
                  else {
                    setOwnerPwInput("");
                    setOwnerPwConfirmInput("");
                    setSetupSecAnswer("");
                    setLoginError("");
                  }
                }}
                className="space-y-4"
              >
                {!ownerHash && (
                  <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-400/25 text-[11px] text-rose-100 leading-relaxed">
                    İlk kurulumda şifrenizi belirleyin veya başka cihazdan veri almak için yukarıdaki{" "}
                    <strong>&quot;PC&apos;deki Kasayı Bu Cihaza Aktar&quot;</strong> tuşunu kullanın.
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      {ownerHash ? "Gizli Yönetim (Owner) Şifresi" : "Gizli Yönetim Şifresi Oluştur"}
                    </label>
                    {ownerHash && (
                      <button
                        type="button"
                        onClick={() => {
                          setLoginError("");
                          setForgotTab(recoveryHash ? "recovery" : securityQ ? "question" : "emergency");
                          setAuthView("owner-forgot");
                        }}
                        className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 hover:underline cursor-pointer"
                      >
                        Şifremi Unuttum?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showOwnerPw ? "text" : "password"}
                      value={ownerPwInput}
                      onChange={(e) => {
                        setOwnerPwInput(e.target.value);
                        setLoginError("");
                      }}
                      placeholder="••••••••••••"
                      autoComplete="current-password"
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-4 py-3.5 pr-11 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-500/30 tracking-wider"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowOwnerPw(!showOwnerPw)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showOwnerPw ? <Icons.EyeOff /> : <Icons.Eye />}
                    </button>
                  </div>
                </div>

                {!ownerHash && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">Gizli Yönetim Şifresi (Tekrar)</label>
                      <input
                        type={showOwnerPw ? "text" : "password"}
                        value={ownerPwConfirmInput}
                        onChange={(e) => {
                          setOwnerPwConfirmInput(e.target.value);
                          setLoginError("");
                        }}
                        placeholder="••••••••••••"
                        className="w-full bg-slate-900 border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-rose-400 tracking-wider"
                      />
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-white/10 space-y-2.5">
                      <div className="text-[11px] font-semibold text-emerald-300">Ekstra Kurtarma: Güvenlik Sorusu (Önerilen)</div>
                      <select
                        value={setupSecQuestion}
                        onChange={(e) => setSetupSecQuestion(e.target.value)}
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-400"
                      >
                        {DEFAULT_SECURITY_QUESTIONS.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={setupSecAnswer}
                        onChange={(e) => setSetupSecAnswer(e.target.value)}
                        placeholder="Cevabınız (örn: Karabaş)"
                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-400"
                      />
                    </div>
                  </>
                )}

                {loginError && (
                  <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-rose-600 via-pink-600 to-rose-600 hover:brightness-110 text-white font-semibold py-3.5 rounded-xl shadow-xl shadow-rose-600/25 transition cursor-pointer"
                >
                  <Icons.Unlock className="w-4 h-4" />
                  {ownerHash ? "GENC AİLESİ Kasasını Aç" : "Şifreyi Kaydet ve Devam Et"}
                </button>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const err = await onMemberLoginOrSetup(selectedMember.id, memberPinInput, memberPinConfirmInput);
                  if (err) setLoginError(err);
                  else {
                    setMemberPinInput("");
                    setMemberPinConfirmInput("");
                    setLoginError("");
                  }
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">Aile Hesabını Seçin</label>
                  <div className="grid grid-cols-2 gap-2.5 max-h-44 overflow-y-auto pr-0.5">
                    {family.map((m) => {
                      const active = selectedMember.id === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedMemberId(m.id);
                            setMemberPinInput("");
                            setMemberPinConfirmInput("");
                            setLoginError("");
                          }}
                          className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                            active ? `bg-white/15 border-emerald-400 shadow-lg ring-2 ${m.ring}` : "bg-slate-900/85 border-white/10 hover:bg-white/5"
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${m.color} flex items-center justify-center text-lg shrink-0 shadow`}>
                            {m.avatar}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">{m.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{m.hasPin ? "PIN Aktif" : "İlk Giriş"}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!selectedMember.hasPin && (
                  <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] text-emerald-200 leading-relaxed">
                    <strong>{selectedMember.name}</strong> ilk kez giriş yapıyor. Gizli PIN oluşturup hesabınızı açabilirsiniz.
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      {selectedMember.hasPin ? `${selectedMember.name} — Gizli PIN` : `${selectedMember.name} — Gizli PIN Oluştur`}
                    </label>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setShowNumpad(!showNumpad)}
                        className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        {showNumpad ? "Tuş Takımını Gizle" : "🔢 Tuş Takımı"}
                      </button>
                      {selectedMember.hasPin && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthView("member-forgot");
                            setLoginError("");
                          }}
                          className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 hover:underline cursor-pointer"
                        >
                          PIN&apos;imi Unuttum?
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      type={showMemberPin ? "text" : "password"}
                      maxLength={12}
                      value={memberPinInput}
                      onChange={(e) => {
                        setMemberPinInput(e.target.value);
                        setLoginError("");
                      }}
                      placeholder="••••"
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-4 py-3.5 pr-11 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/30 tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMemberPin(!showMemberPin)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showMemberPin ? <Icons.EyeOff /> : <Icons.Eye />}
                    </button>
                  </div>
                </div>

                {showNumpad && (
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-slate-900/90 border border-white/10">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          if (key === "C") setMemberPinInput("");
                          else if (key === "⌫") setMemberPinInput((p) => p.slice(0, -1));
                          else handleNumpadDigit(key);
                        }}
                        className="py-2.5 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-sm font-bold text-white transition cursor-pointer"
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                )}

                {!selectedMember.hasPin && (
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Gizli PIN (Tekrar)</label>
                    <input
                      type={showMemberPin ? "text" : "password"}
                      maxLength={12}
                      value={memberPinConfirmInput}
                      onChange={(e) => {
                        setMemberPinConfirmInput(e.target.value);
                        setLoginError("");
                      }}
                      placeholder="••••"
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-4 py-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 tracking-widest"
                    />
                  </div>
                )}

                {loginError && (
                  <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-semibold py-3.5 rounded-xl shadow-xl shadow-emerald-600/25 transition cursor-pointer"
                >
                  <Icons.Unlock className="w-4 h-4" />
                  {selectedMember.hasPin ? `${selectedMember.name} Hesabına Giriş Yap` : `PIN Oluştur ve ${selectedMember.name} Hesabını Aç`}
                </button>
              </form>
            )}
          </>
        )}

        {authView === "owner-forgot" && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setAuthView("login");
                setLoginError("");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              <Icons.ArrowLeft className="w-3.5 h-3.5" />
              Giriş Ekranına Dön
            </button>

            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-900 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setForgotTab("recovery");
                  setLoginError("");
                }}
                className={`py-2 px-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  forgotTab === "recovery" ? "bg-rose-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Kurtarma Kodu
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgotTab("question");
                  setLoginError("");
                }}
                className={`py-2 px-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  forgotTab === "question" ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Güvenlik Sorusu
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgotTab("emergency");
                  setLoginError("");
                }}
                className={`py-2 px-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  forgotTab === "emergency" ? "bg-amber-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Acil Sıfırlama
              </button>
            </div>

            {forgotTab === "recovery" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const err = await onOwnerResetRecovery(resetRecoveryInput, resetNewPw, resetConfirmPw);
                  if (err) setLoginError(err);
                  else {
                    setResetRecoveryInput("");
                    setResetNewPw("");
                    setResetConfirmPw("");
                    setLoginError("");
                    setAuthView("login");
                  }
                }}
                className="space-y-3.5"
              >
                <input
                  type="text"
                  value={resetRecoveryInput}
                  onChange={(e) => {
                    setResetRecoveryInput(e.target.value);
                    setLoginError("");
                  }}
                  placeholder="GENC-XXXX-... veya NERA-XXXX-..."
                  className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white focus:outline-none focus:border-rose-400"
                />
                <input
                  type="password"
                  value={resetNewPw}
                  onChange={(e) => {
                    setResetNewPw(e.target.value);
                    setLoginError("");
                  }}
                  placeholder="Yeni gizli yönetim şifresi"
                  className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
                <input
                  type="password"
                  value={resetConfirmPw}
                  onChange={(e) => {
                    setResetConfirmPw(e.target.value);
                    setLoginError("");
                  }}
                  placeholder="Yeni yönetim şifresi (Tekrar)"
                  className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
                {loginError && <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">{loginError}</div>}
                <button
                  type="submit"
                  disabled={!recoveryHash}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:brightness-110 disabled:opacity-40 text-sm font-semibold text-white cursor-pointer"
                >
                  Yönetim Şifresini Sıfırla
                </button>
              </form>
            )}

            {forgotTab === "question" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const err = await onOwnerResetQuestion(resetQuestionAnswer, resetNewPw, resetConfirmPw);
                  if (err) setLoginError(err);
                  else {
                    setResetQuestionAnswer("");
                    setResetNewPw("");
                    setResetConfirmPw("");
                    setLoginError("");
                    setAuthView("login");
                  }
                }}
                className="space-y-3.5"
              >
                {securityQ ? (
                  <>
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-xs text-emerald-200">
                      <span className="text-[10px] uppercase tracking-wider text-emerald-300 block mb-0.5">Güvenlik Sorunuz</span>
                      <strong>{securityQ.question}</strong>
                    </div>
                    <input
                      type="text"
                      value={resetQuestionAnswer}
                      onChange={(e) => {
                        setResetQuestionAnswer(e.target.value);
                        setLoginError("");
                      }}
                      placeholder="Cevabınız..."
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                    />
                    <input
                      type="password"
                      value={resetNewPw}
                      onChange={(e) => {
                        setResetNewPw(e.target.value);
                        setLoginError("");
                      }}
                      placeholder="Yeni yönetim şifresi"
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                    />
                    <input
                      type="password"
                      value={resetConfirmPw}
                      onChange={(e) => {
                        setResetConfirmPw(e.target.value);
                        setLoginError("");
                      }}
                      placeholder="Yeni şifre (Tekrar)"
                      className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                    />
                    {loginError && <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">{loginError}</div>}
                    <button
                      type="submit"
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-sm font-semibold text-white cursor-pointer"
                    >
                      Doğrula ve Şifreyi Değiştir
                    </button>
                  </>
                ) : (
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-slate-300">Güvenlik sorusu tanımlı değil.</div>
                )}
              </form>
            )}

            {forgotTab === "emergency" && (
              <div className="space-y-3.5">
                <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 leading-relaxed flex gap-2.5">
                  <Icons.Alert className="w-5 h-5 shrink-0 text-rose-400" />
                  <div>
                    Kurtarma anahtarınız yoksa aşağıya <strong className="text-white">SIFIRLA</strong> yazarak bu cihazdaki kasayı sıfırlayabilirsiniz.
                  </div>
                </div>
                <input
                  type="text"
                  value={emergencyConfirmText}
                  onChange={(e) => {
                    setEmergencyConfirmText(e.target.value);
                    setLoginError("");
                  }}
                  placeholder="SIFIRLA"
                  className="w-full bg-slate-900 border border-rose-500/30 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
                {loginError && <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">{loginError}</div>}
                <button
                  type="button"
                  onClick={() => {
                    const err = onEmergencyWipe(emergencyConfirmText);
                    if (err) setLoginError(err);
                    else {
                      setEmergencyConfirmText("");
                      setAuthView("login");
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white cursor-pointer"
                >
                  Kasayı Sıfırla ve Yeni Kuruluma Geç
                </button>
              </div>
            )}
          </div>
        )}

        {authView === "member-forgot" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const err = await onMemberResetPin(selectedMember.id, memberResetAuth, memberResetNewPin, memberResetConfirmPin);
              if (err) setLoginError(err);
              else {
                setMemberResetAuth("");
                setMemberResetNewPin("");
                setMemberResetConfirmPin("");
                setLoginError("");
                setAuthView("login");
              }
            }}
            className="space-y-3.5"
          >
            <button
              type="button"
              onClick={() => {
                setAuthView("login");
                setLoginError("");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              <Icons.ArrowLeft className="w-3.5 h-3.5" />
              Giriş Ekranına Dön
            </button>

            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-900 border border-white/10">
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${selectedMember.color} flex items-center justify-center text-xl`}>
                {selectedMember.avatar}
              </div>
              <div>
                <div className="text-sm font-bold text-white">{selectedMember.name} — PIN Sıfırlama</div>
                <div className="text-[11px] text-slate-400">Yönetim şifresi veya kurtarma anahtarı ile doğrulayın</div>
              </div>
            </div>

            <input
              type="password"
              value={memberResetAuth}
              onChange={(e) => {
                setMemberResetAuth(e.target.value);
                setLoginError("");
              }}
              placeholder="Owner şifresi veya Kurtarma Anahtarı"
              className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="password"
                maxLength={12}
                value={memberResetNewPin}
                onChange={(e) => {
                  setMemberResetNewPin(e.target.value);
                  setLoginError("");
                }}
                placeholder="Yeni PIN"
                className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white tracking-widest"
              />
              <input
                type="password"
                maxLength={12}
                value={memberResetConfirmPin}
                onChange={(e) => {
                  setMemberResetConfirmPin(e.target.value);
                  setLoginError("");
                }}
                placeholder="PIN (Tekrar)"
                className="w-full bg-slate-900 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white tracking-widest"
              />
            </div>
            {loginError && <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">{loginError}</div>}
            <button type="submit" className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-sm font-semibold text-white cursor-pointer">
              {selectedMember.name} PIN&apos;ini Güncelle
            </button>
          </form>
        )}
      </div>
    </div>
  );
};