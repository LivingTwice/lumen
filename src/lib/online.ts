// IA en ligne, facultative : un fournisseur choisi par l'apprenant, avec sa clé,
// prend le relais de Qwen3.5 sur ce Mac pour la traduction et le chat
// (miroir des fournisseurs de `online.rs`). Whisper et la voix restent sur ce Mac.

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { t } from "./i18n";
import { useApp } from "./store";
import type { ChatGptStatus } from "./types";

export type OnlineId = "deepseek" | "gemini" | "nvidia" | "mistral" | "openai" | "chatgpt" | "anthropic" | "openrouter" | "custom";

export interface OnlineProvider {
  id: OnlineId;
  name: string;
  /** lettre de la tuile (pas de logo de marque) */
  mark: string;
  /** une ligne sous le nom */
  note: string;
  /** prix, où vont les demandes */
  about: string;
  /** page où l'on crée sa clé ("" : serveur choisi) */
  keyUrl: string;
  /** réglage qui garde la clé (celle de Gemini sert aussi aux podcasts) ; pour ChatGPT,
   *  l'adresse du compte connecté (les jetons restent hors des réglages, `chatgpt.rs`) */
  keySetting: string;
}

export const onlineProviders = (): OnlineProvider[] => [
  {
    id: "deepseek",
    name: "DeepSeek",
    mark: "D",
    note: t("Le moins cher", "The cheapest"),
    about: t("Moins de 20 centimes pour mille mots. Traité en Chine.", "Under 20 cents for a thousand words. Processed in China."),
    keyUrl: "https://platform.deepseek.com/api_keys",
    keySetting: "online_key_deepseek",
  },
  {
    id: "gemini",
    name: "Gemini",
    mark: "G",
    note: t("Gratuit, avec un quota", "Free, within a quota"),
    about: t("Gratuit, quota chaque jour. Google peut se servir des demandes.", "Free, daily quota. Google may use your requests."),
    keyUrl: "https://aistudio.google.com/apikey",
    keySetting: "gemini_key",
  },
  {
    id: "nvidia",
    name: "NVIDIA",
    mark: "N",
    note: t("Gratuit, modèles ouverts", "Free, open models"),
    about: t("Gratuit, environ 40 demandes par minute. L'attente est parfois longue.", "Free, about 40 requests per minute. The wait can be long."),
    keyUrl: "https://build.nvidia.com/settings/api-keys",
    keySetting: "online_key_nvidia",
  },
  {
    id: "mistral",
    name: "Mistral",
    mark: "M",
    note: t("Français, en Europe", "French, in Europe"),
    about: t("Traité en Europe. À l'usage, essai gratuit.", "Processed in Europe. Pay as you go, free trial."),
    keyUrl: "https://console.mistral.ai/api-keys",
    keySetting: "online_key_mistral",
  },
  {
    id: "openai",
    name: "OpenAI",
    mark: "O",
    note: t("Les modèles de ChatGPT", "ChatGPT's models"),
    about: t("À l'usage, compte séparé de ChatGPT", "Pay as you go, separate from your ChatGPT account"),
    keyUrl: "https://platform.openai.com/api-keys",
    keySetting: "online_key_openai",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    mark: "◎",
    note: t("Votre abonnement Plus ou Pro", "Your Plus or Pro subscription"),
    about: t("Votre forfait Plus ou Pro, sans clé", "Your Plus or Pro plan, no key"),
    keyUrl: "",
    keySetting: "online_key_chatgpt",
  },
  {
    id: "anthropic",
    name: "Claude",
    mark: "C",
    note: t("Anthropic", "Anthropic"),
    about: t("À l'usage, séparé de l'abonnement Claude", "Pay as you go, separate from a Claude subscription"),
    keyUrl: "https://console.anthropic.com/settings/keys",
    keySetting: "online_key_anthropic",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    mark: "R",
    note: t("Tous les modèles, une clé", "Every model, one key"),
    about: t("Des centaines de modèles avec une seule clé", "Hundreds of models with a single key"),
    keyUrl: "https://openrouter.ai/settings/keys",
    keySetting: "online_key_openrouter",
  },
  {
    id: "custom",
    name: t("Autre serveur", "Other server"),
    mark: "",
    note: t("Ollama, LM Studio…", "Ollama, LM Studio…"),
    about: t("Ollama, LM Studio ou tout serveur compatible", "Ollama, LM Studio or any compatible server"),
    keyUrl: "",
    keySetting: "online_key_custom",
  },
];

/**
 * Connexion à ChatGPT de cet appareil, relue à l'affichage. `online_key_chatgpt`
 * (l'adresse du compte) suit la connexion pour le reste de l'interface : jamais un
 * jeton, seulement de quoi dire « connecté ».
 */
export function useChatGpt(): { status: ChatGptStatus | null; refresh(): Promise<ChatGptStatus | null>; set(s: ChatGptStatus): void } {
  const [status, setStatus] = useState<ChatGptStatus | null>(null);
  const setSetting = useApp((s) => s.setSetting);
  const marker = useApp((s) => s.settings.online_key_chatgpt ?? "");
  const set = useCallback(
    (s: ChatGptStatus) => {
      setStatus(s);
      const want = s.signed_in && s.plan && !s.expired ? s.email || "1" : "";
      if (want !== marker) void setSetting("online_key_chatgpt", want);
    },
    [marker, setSetting],
  );
  const refresh = useCallback(async () => {
    try {
      const s = await api().chatgptStatus();
      set(s);
      return s;
    } catch {
      return null;
    }
  }, [set]);
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { status, refresh, set };
}

export const onlineProvider = (id: string | undefined): OnlineProvider => onlineProviders().find((p) => p.id === id) ?? onlineProviders()[0];

export interface OnlineState {
  /** l'apprenant a choisi l'IA en ligne */
  on: boolean;
  provider: OnlineProvider;
  /** clé (ou adresse du serveur) présente */
  ready: boolean;
  /** traduction des mots et des phrases en ligne */
  words: boolean;
  /** chat et Simplifier en ligne */
  chat: boolean;
  model: string;
}

/** Ce qui part en ligne, d'après les réglages (miroir de `online::config_from`). */
export function onlineState(s: Record<string, string>): OnlineState {
  const on = s.online_on === "1";
  const provider = onlineProvider(s.online_provider);
  const ready = provider.id === "custom" ? !!s.online_url?.trim() : !!s[provider.keySetting]?.trim();
  return {
    on,
    provider,
    ready,
    words: on && s.online_words !== "0",
    chat: on && s.online_chat !== "0",
    model: s[`online_model_${provider.id}`] ?? "",
  };
}

export function useOnline(): OnlineState {
  const settings = useApp((s) => s.settings);
  return onlineState(settings);
}

/** « 1,2 s », « 640 ms » */
export function latency(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = (ms / 1000).toFixed(1);
  return t(`${s.replace(".", ",")} s`, `${s} s`);
}
