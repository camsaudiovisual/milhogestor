import { createClient } from "@supabase/supabase-js"
import { ANDROID, SEM_CONTA } from "@/lib/android"

// No modo "teste" (npm run local), o servidor local entrega o app e a API no mesmo endereço.
const local = import.meta.env.MODE === "teste"
const url: string | undefined = local ? location.origin : import.meta.env.VITE_SUPABASE_URL
const chave: string | undefined = local ? "local" : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** O botão do Google só aparece depois de ligado no Supabase. No APK e na demonstração, é também o que liga a conta na nuvem. */
export const comGoogle = local || (Boolean(url && chave) && import.meta.env.VITE_LOGIN_GOOGLE === "sim")

export const configurado = SEM_CONTA || Boolean(url && chave)
// Com PKCE, o código que volta do login só vale no aparelho que o pediu, mesmo que outro aplicativo capture o endereço.
export const supabase = (SEM_CONTA ? comGoogle : configurado)
  ? createClient(url!, chave!, SEM_CONTA ? { auth: { flowType: "pkce", detectSessionInUrl: !ANDROID } } : undefined)
  : null!
