const GIST_FILENAME = "genc-ailesi-vault.enc.json";
const LEGACY_GIST_FILENAME = "nera-family-vault.enc.json";

export const createCloudGist = async (token: string, encryptedContent: string): Promise<string> => {
  const res = await fetch("https://api.github.com/gists", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      description: "GENC AİLESİ Kasası — Sıfır Bilgi Şifreli Senkronizasyon",
      public: false,
      files: { [GIST_FILENAME]: { content: encryptedContent } },
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `GitHub Gist oluşturulamadı (HTTP ${res.status})`);
  }
  const data = await res.json();
  return data.id as string;
};

export const pushCloudGist = async (
  gistId: string,
  token: string,
  encryptedContent: string,
): Promise<void> => {
  const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ files: { [GIST_FILENAME]: { content: encryptedContent } } }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `Buluta yüklenemedi (HTTP ${res.status})`);
  }
};

export const pullCloudGist = async (gistId: string, token: string): Promise<string> => {
  const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `Bulut kasası okunamadı (HTTP ${res.status})`);
  }
  const data = await res.json();
  const file = data?.files?.[GIST_FILENAME] || data?.files?.[LEGACY_GIST_FILENAME];
  if (!file || !file.content) {
    throw new Error("Bulut kasasında şifreli kasa dosyası bulunamadı.");
  }
  return file.content as string;
};