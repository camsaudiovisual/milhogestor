export const ANDROID = import.meta.env.MODE === "android"

declare global {
  interface Window {
    MilhoGestor?: {
      versao(): string
      verificar(): void
      limparHistorico(): void
      salvar(nome: string, base64: string, compartilhar: boolean): void
    }
  }
}
