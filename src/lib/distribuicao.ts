import { ANDROID } from "./android"

export const PLAY = ANDROID && import.meta.env.VITE_PLAY === "sim"
// A versão comercial funciona sem acessar os serviços externos da demonstração.
export const COMERCIAL = PLAY || import.meta.env.VITE_COMERCIAL === "sim"
export const VENDAS_ATIVAS = import.meta.env.VITE_VENDAS_ATIVAS === "sim"
export const PRECO = !ANDROID && COMERCIAL && VENDAS_ATIVAS ? Number(import.meta.env.VITE_PRECO_PRODUTOR_CENTAVOS || 0) : 0
export const SUPORTE: string | undefined = import.meta.env.VITE_SUPORTE || import.meta.env.VITE_CONTATO_PRIVACIDADE
export const WHATSAPP: string | undefined = import.meta.env.VITE_WHATSAPP
export const RESPONSAVEL: string | undefined = import.meta.env.VITE_RESPONSAVEL
export const CONTATO: string | undefined = import.meta.env.VITE_CONTATO_PRIVACIDADE
export const IDENTIFICACAO: string | undefined = import.meta.env.VITE_IDENTIFICACAO
