import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import type { Plugin } from "vite"

const raiz = import.meta.dirname

/** Origem do servidor da conta para a política de segurança. Com o endereço errado, o app abriria sem falar com ele. */
function origemDoServidor(endereco = "") {
  if (!endereco) return ""
  const url = URL.canParse(endereco) ? new URL(endereco) : null
  if (url?.protocol === "https:" || url?.hostname === "localhost") return url.origin
  throw new Error("VITE_SUPABASE_URL precisa ser o endereço completo do servidor, como https://milhogestor.sua-conta.workers.dev.")
}

/** Gera o sw.js com a lista de arquivos do app, para ele abrir sem internet. */
function semInternet(base: string): Plugin {
  return {
    name: "milhogestor-sem-internet",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_, pacote) {
        const publicos = readdirSync(resolve(raiz, "public"), { recursive: true, withFileTypes: true })
          // _headers e _redirects são instruções para a hospedagem, não arquivos do app.
          .filter((f) => f.isFile() && !f.name.startsWith("_"))
          .map((f) => resolve(f.parentPath, f.name))
        const caminho = (arquivo: string) => arquivo.slice(resolve(raiz, "public").length).replaceAll("\\", "/")
        const gerados = Object.keys(pacote).filter((nome) => nome !== "index.html")
        const pagina = pacote["index.html"]
        if (pagina?.type !== "asset") this.error("index.html não encontrado no pacote")
        const versao = createHash("sha256").update(pagina.source).update(gerados.join())
        for (const arquivo of publicos) versao.update(readFileSync(arquivo))
        const codigo = readFileSync(resolve(raiz, "src/sw.js"), "utf8")
          .replace("__VERSAO__", versao.digest("hex").slice(0, 12))
          .replace("__ARQUIVOS__", JSON.stringify(["", ...publicos.map((p) => caminho(p).slice(1)), ...gerados].map((nome) => base + nome)))
        this.emitFile({ type: "asset", fileName: "sw.js", source: codigo })
      },
    },
  }
}

/** Só o próprio app roda código, e ele só conversa com o servidor da conta, com os dois endereços de onde lê o preço do milho e com os dois da previsão do tempo. */
function politicaDeSeguranca(servidor = "", comercial = false): Plugin {
  const politica = [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    comercial ? `connect-src 'self' ${servidor}` : `connect-src 'self' https://www.cepea.org.br https://raw.githubusercontent.com/camsaudiovisual/milhogestor/precos/milho-por-estado.json https://api.open-meteo.com/v1/forecast https://geocoding-api.open-meteo.com/v1/search ${servidor}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ")
  return {
    name: "milhogestor-politica-de-seguranca",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: politica }, injectTo: "head-prepend" }],
  }
}

/** O tema é escolhido no script. Esperar por ele evita um clarão antes da tela escura. */
const esperarTema: Plugin = {
  name: "milhogestor-esperar-tema",
  apply: "build",
  transformIndexHtml: { order: "post", handler: (html) => html.replace('<script type="module"', '<script type="module" blocking="render"') },
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const android = mode === "android"
  if (readdirSync(resolve(raiz, "public"), { recursive: true }).some((nome) => /\.(apk|aab)$/i.test(String(nome))))
    throw new Error("Guarde os instaladores Android fora da pasta pública.")
  const base = mode === "demonstracao" ? "/milhogestor/" : "/"
  // O pacote pronto ignora o .env.local, para nada deste computador ir junto. Quem publica informa os valores no ambiente.
  const pasta = command === "build" ? false : raiz
  const env = loadEnv(mode, pasta)
  const nuvem = env.VITE_LOGIN_GOOGLE === "sim"
  const comercial = env.VITE_COMERCIAL === "sim" || (android && env.VITE_PLAY === "sim")
  if (env.VITE_WHATSAPP && !/^55[1-9]\d{9,10}$/.test(env.VITE_WHATSAPP)) throw new Error("Use WhatsApp com 55, DDD e número, só dígitos.")
  if (!android && env.VITE_VENDAS_ATIVAS === "sim") {
    if (!comercial || !/^\d{3,6}$/.test(env.VITE_PRECO_PRODUTOR_CENTAVOS) || Number(env.VITE_PRECO_PRODUTOR_CENTAVOS) < 100)
      throw new Error("Use VITE_COMERCIAL=sim e informe o preço em centavos inteiros.")
    if (mode !== "teste" && (mode === "demonstracao" || !nuvem || !env.VITE_IDENTIFICACAO?.trim() || !env.VITE_SUPORTE))
      throw new Error("Vendas exigem site próprio na raiz, conta, identificação comercial e suporte.")
  }
  if (comercial && mode !== "teste") {
    for (const chave of ["VITE_SUPORTE", "VITE_CONTATO_PRIVACIDADE"]) {
      if (env[chave] && (!/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(env[chave]) || /@example\.(com|org|net)$|\.(invalid|test)$/i.test(env[chave]))) throw new Error("Confira o e-mail em " + chave)
    }
  }
  if (env.VITE_LOGIN_EMAIL === "sim" && !nuvem && mode !== "teste")
    throw new Error("Ative o servidor de contas com VITE_LOGIN_GOOGLE=sim antes de oferecer e-mail e senha.")
  const faltando = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "VITE_RESPONSAVEL", "VITE_CONTATO_PRIVACIDADE"].filter((v) => !env[v])
  if (command === "build" && nuvem && faltando.length) throw new Error(`Para entrar com o Google, informe: ${faltando.join(", ")}`)
  return {
    base,
    envDir: pasta,
    plugins: [react(), tailwindcss(), esperarTema, !android && semInternet(base), politicaDeSeguranca(nuvem ? origemDoServidor(env.VITE_SUPABASE_URL) : "", comercial)],
    resolve: { alias: { "@": resolve(raiz, "./src") } },
    build: {
      chunkSizeWarningLimit: 900,
      // O jsPDF só usa estes três para desenhar HTML e SVG, o que o app não faz. Sem isto, 390 kB iriam para o aparelho à toa.
      rolldownOptions: { external: ["canvg", "html2canvas", "dompurify"] },
    },
  }
})
