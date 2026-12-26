import { createClient } from "@supabase/supabase-js"
import { ANDROID } from "@/lib/android"

// No modo "teste" (npm run local), o servidor local entrega o app e a API no mesmo endereço.
const local = import.meta.env.MODE === "teste"
const url: string | undefined = local ? location.origin : import.meta.env.VITE_SUPABASE_URL
const chave: string | undefined = local ? "local" : import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const configurado = ANDROID || Boolean(url && chave)
export const supabase = !ANDROID && configurado ? createClient(url!, chave!) : null!
