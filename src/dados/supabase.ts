import { createClient } from "@supabase/supabase-js"
import { ANDROID, SEM_CONTA } from "@/lib/android"

// No modo "teste" (npm run local), o servidor local entrega o app e a API no mesmo endereço.
const local = import.meta.env.MODE === "teste"
const url: string | undefined = local ? location.origin : import.meta.env.VITE_SUPABASE_URL
const chave: string | undefined = local ? "local" : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** O botão do Google só aparece depois de ligado no Supabase. No APK e na demonstração, é também o que liga a conta na nuvem. */
export const comGoogle = local || (Boolean(url && chave) && import.meta.env.VITE_LOGIN_GOOGLE === "sim")

export const configurado = SEM_CONTA || Boolean(url && chave)
// No Android, o login volta por um endereço que outro aplicativo poderia capturar. Com PKCE, o código só vale neste aparelho.
export const supabase = (SEM_CONTA ? comGoogle : configurado)
  ? createClient(url!, chave!, ANDROID ? { auth: { flowType: "pkce", detectSessionInUrl: false } } : undefined)
  : null!
