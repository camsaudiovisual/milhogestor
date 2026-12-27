import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import type { Plugin } from "vite"

const raiz = import.meta.dirname

/** Para o build se a chave secreta for parar no app, que qualquer pessoa consegue ler. */
function conferirChave(chave = "") {
  // A chave antiga é um token com o papel escrito dentro.
  const conteudo = Buffer.from(chave.split(".")[1] ?? "", "base64url").toString()
  if (chave.startsWith("sb_secret_") || /"role"\s*:\s*"service_role"/.test(conteudo))
    throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY está com a chave secreta, que dá acesso aos dados de todos. Use a chave publicável (sb_publishable_...).")
}

/** Origem do Supabase para a política de segurança. Com o endereço errado, o app abriria sem falar com o banco. */
function origemDoSupabase(endereco = "") {
  if (!endereco) return ""
  const url = URL.canParse(endereco) ? new URL(endereco) : null
  if (url?.protocol === "https:" || url?.hostname === "localhost") return url.origin
  throw new Error("VITE_SUPABASE_URL precisa ser o endereço completo do projeto, como https://seu-projeto.supabase.co.")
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

/** Só o próprio app roda código, e ele só conversa com o Supabase do projeto, com os dois endereços de onde lê o preço do milho e com os dois da previsão do tempo. */
function politicaDeSeguranca(supabase = ""): Plugin {
  const politica = [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self' https://www.cepea.org.br https://raw.githubusercontent.com/camsaudiovisual/milhogestor/precos/milho-por-estado.json https://api.open-meteo.com/v1/forecast https://geocoding-api.open-meteo.com/v1/search ${supabase}`,
    "object-src 'none'",
    "base-uri 'none'",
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
  const semConta = android || mode === "demonstracao"
  const base = mode === "demonstracao" ? "/milhogestor/" : "/"
  // O APK e a demonstração ignoram o .env.local, para nada deste computador ir junto. Quem publica informa os valores no ambiente.
  const env = loadEnv(mode, semConta ? false : raiz)
  conferirChave(env.VITE_SUPABASE_PUBLISHABLE_KEY)
  const nuvem = !semConta || env.VITE_LOGIN_GOOGLE === "sim"
  const faltando = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "VITE_RESPONSAVEL", "VITE_CONTATO_PRIVACIDADE"].filter((v) => !env[v])
  if (command === "build" && semConta && nuvem && faltando.length) throw new Error(`Para entrar com o Google, informe: ${faltando.join(", ")}`)
  if (command === "build" && mode === "production" && faltando.length) console.warn(`Falta preencher no .env.local antes de publicar: ${faltando.join(", ")}`)
  return {
    base,
    envDir: semConta ? false : raiz,
    plugins: [react(), tailwindcss(), esperarTema, !android && semInternet(base), politicaDeSeguranca(nuvem ? origemDoSupabase(env.VITE_SUPABASE_URL) : "")],
    resolve: { alias: { "@": resolve(raiz, "./src") } },
    build: {
      chunkSizeWarningLimit: 900,
      // O jsPDF só usa estes três para desenhar HTML e SVG, o que o app não faz. Sem isto, 390 kB iriam para o aparelho à toa.
      rolldownOptions: { external: ["canvg", "html2canvas", "dompurify"] },
    },
  }
})
