// O servidor é o Worker de servidor/, que responde às rotas que o supabase-js usa.
import { enviarComDesafio } from "./desafio"
import { createClient } from "@supabase/supabase-js"
import { DEMO } from "@/lib/rotas"
import { ANDROID } from "@/lib/android"

// No modo "teste" (npm run local), o servidor local entrega o app e a API no mesmo endereço.
const local = import.meta.env.MODE === "teste"
export const url: string | undefined = local ? location.origin : import.meta.env.VITE_SUPABASE_URL
const chave: string | undefined = local ? "local" : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Sem o endereço do servidor e o Google ligado, o app funciona só com os perfis locais. */
export const comGoogle = !DEMO && window.top === window.self && (local || (Boolean(url && chave) && import.meta.env.VITE_LOGIN_GOOGLE === "sim"))
export const comEmail = comGoogle && import.meta.env.VITE_LOGIN_EMAIL === "sim"

// Com PKCE, o código que volta do login só vale no aparelho que o pediu, mesmo que outro aplicativo capture o endereço.
export const supabase = comGoogle ? createClient(url!, chave!, { global: { fetch: enviarComDesafio }, auth: { flowType: "pkce", detectSessionInUrl: !ANDROID } }) : null!
