export const ANDROID = import.meta.env.MODE === "android"
/** Versões que abrem sem cadastro, com os dados só no aparelho: o APK e o site de demonstração. */
export const SEM_CONTA = ANDROID || import.meta.env.MODE === "demonstracao"

declare global {
  interface Window {
    MilhoGestor?: {
      versao(): string
      verificar(): void
      /** Enquanto estiver ocupado, o app não fecha para se atualizar. */
      ocupado(valor: boolean): void
      limparHistorico(): void
      /** Pinta as barras do celular com o fundo do tema. */
      tema(escuro: boolean): void
      /** Abre o login no navegador do celular. O Google recusa login dentro de um aplicativo como este. */
      entrar(url: string): void
      /** O que o login devolveu ao app, como "code=...". Só entrega uma vez; vazio se não houver nada. */
      retorno(): string
      salvar(nome: string, base64: string, compartilhar: boolean): void
    }
  }
}
