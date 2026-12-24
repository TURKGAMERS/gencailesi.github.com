import { STORAGE_KEYS } from "./constants";
import { PasswordEntry } from "./types";

export const safeJsonParse = <T,>(raw: string | null, fallback: T): T => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const uint8ToBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

export const base64ToUint8 = (b64: string): Uint8Array => {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

export const utf8ToBase64 = (str: string): string => uint8ToBase64(new TextEncoder().encode(str));
export const base64ToUtf8 = (b64: string): string => new TextDecoder().decode(base64ToUint8(b64));

export const getRandomBytes = (len: number): Uint8Array => {
  const arr = new Uint8Array(len);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return arr;
};

export const cryptoRandomInt = (max: number): number => {
  if (max <= 1) return 0;
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / max) * max;
    let val = 0;
    do {
      window.crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % max;
  }
  return Math.floor(Math.random() * max);
};

export const getOrCreateVaultSalt = (): string => {
  let salt = localStorage.getItem(STORAGE_KEYS.SALT);
  if (!salt) {
    salt = Array.from(getRandomBytes(16))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    localStorage.setItem(STORAGE_KEYS.SALT, salt);
  }
  return salt;
};

export const generateRecoveryKey = (): string => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = (len: number) =>
    Array.from(getRandomBytes(len), (b) => chars[b % chars.length]).join("");
  return `GENC-${pick(4)}-${pick(4)}-${pick(4)}-${pick(4)}`;
};

export const hashSecret = async (secret: string): Promise<string> => {
  const salted = `nera_zk::${secret}`;
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const data = new TextEncoder().encode(salted);
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < salted.length; i++) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
};

const deriveStorageKey = async (salt: string): Promise<CryptoKey> => {
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`nera-zero-knowledge-${salt}`),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );
  return window.crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 60000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};

export const encryptVaultData = async (entries: PasswordEntry[]): Promise<string> => {
  const json = JSON.stringify(entries);
  const salt = getOrCreateVaultSalt();
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    try {
      const key = await deriveStorageKey(salt);
      const iv = getRandomBytes(12);
      const encoded = new TextEncoder().encode(json);
      const cipher = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv as BufferSource },
        key,
        encoded as BufferSource,
      );
      return JSON.stringify({
        alg: "AES-GCM",
        iv: uint8ToBase64(iv),
        data: uint8ToBase64(new Uint8Array(cipher)),
      });
    } catch {
      // Yedek aşağıda
    }
  }
  return JSON.stringify({ alg: "OBF", data: utf8ToBase64(json) });
};

export const decryptVaultData = async (raw: string): Promise<PasswordEntry[]> => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (parsed.alg === "AES-GCM" && window.crypto?.subtle) {
      const salt = getOrCreateVaultSalt();
      const key = await deriveStorageKey(salt);
      const iv = base64ToUint8(parsed.iv);
      const data = base64ToUint8(parsed.data);
      const decrypted = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv as BufferSource },
        key,
        data as BufferSource,
      );
      return JSON.parse(new TextDecoder().decode(decrypted));
    }
    if (parsed.alg === "OBF") {
      try {
        return JSON.parse(base64ToUtf8(parsed.data));
      } catch {
        return JSON.parse(decodeURIComponent(escape(atob(parsed.data))));
      }
    }
    return [];
  } catch {
    return [];
  }
};

const deriveSyncKey = async (passphrase: string, salt: Uint8Array): Promise<CryptoKey> => {
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );
  return window.crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};

export const encryptWithPassphrase = async (plainObj: unknown, passphrase: string): Promise<string> => {
  if (!window.crypto?.subtle) {
    throw new Error("Tarayıcınız Web Crypto API (HTTPS/localhost) desteklemiyor.");
  }
  const salt = getRandomBytes(16);
  const iv = getRandomBytes(12);
  const key = await deriveSyncKey(passphrase, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(plainObj));
  const cipher = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    encoded as BufferSource,
  );
  return JSON.stringify({
    format: "GENC_SYNC_AES256_V1",
    salt: uint8ToBase64(salt),
    iv: uint8ToBase64(iv),
    data: uint8ToBase64(new Uint8Array(cipher)),
  });
};

export const decryptWithPassphrase = async <T,>(envelopeJson: string, passphrase: string): Promise<T> => {
  if (!window.crypto?.subtle) {
    throw new Error("Tarayıcınız Web Crypto API (HTTPS/localhost) desteklemiyor.");
  }
  const parsed = JSON.parse(envelopeJson);
  if (parsed.format !== "GENC_SYNC_AES256_V1" && parsed.format !== "NERA_SYNC_AES256_V1") {
    throw new Error("Geçersiz şifreli kasa paketi formatı.");
  }
  const salt = base64ToUint8(parsed.salt);
  const iv = base64ToUint8(parsed.iv);
  const data = base64ToUint8(parsed.data);
  const key = await deriveSyncKey(passphrase, salt);
  const decrypted = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    data as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
};

export const generateCustomPassword = (
  length = 16,
  useUpper = true,
  useNums = true,
  useSyms = true,
  excludeAmbiguous = true,
): string => {
  const lower = excludeAmbiguous ? "abcdefghijkmnopqrstuvwxyz" : "abcdefghijklmnopqrstuvwxyz";
  const upper = excludeAmbiguous ? "ABCDEFGHJKLMNPQRSTUVWXYZ" : "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const nums = excludeAmbiguous ? "23456789" : "0123456789";
  const syms = "!@#$%&*?+=";

  let pool = lower;
  const chars: string[] = [lower[cryptoRandomInt(lower.length)]];
  if (useUpper) {
    pool += upper;
    chars.push(upper[cryptoRandomInt(upper.length)]);
  }
  if (useNums) {
    pool += nums;
    chars.push(nums[cryptoRandomInt(nums.length)]);
  }
  if (useSyms) {
    pool += syms;
    chars.push(syms[cryptoRandomInt(syms.length)]);
  }

  while (chars.length < length) {
    chars.push(pool[cryptoRandomInt(pool.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.slice(0, length).join("");
};

export const generatePassphrase = (): string => {
  const words = [
    "Deniz", "Gunes", "Yildiz", "Bulut", "Orman", "Kartal", "Zirve", "Kuzey",
    "Mavi", "Altin", "Cinar", "Nehir", "Bora", "Atlas", "Lale", "Safir",
  ];
  const pick = () => words[cryptoRandomInt(words.length)];
  const num = 10 + cryptoRandomInt(90);
  return `${pick()}-${pick()}-${pick()}-${num}!`;
};

export const getPasswordStrength = (pw: string) => {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 2) {
    return { score: 1, label: "Zayıf", crackTime: "Dakikalar", color: "bg-rose-500", textColor: "text-rose-400", width: "w-1/3" };
  }
  if (score <= 4) {
    return { score: 3, label: "Orta", crackTime: "Aylar", color: "bg-amber-400", textColor: "text-amber-300", width: "w-2/3" };
  }
  return { score: 5, label: "Güçlü", crackTime: "Yüzyıllar", color: "bg-emerald-400", textColor: "text-emerald-300", width: "w-full" };
};

export const extractDomain = (url: string): string => {
  if (!url) return "";
  try {
    const parsed = new URL(url.startsWith("http") ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};