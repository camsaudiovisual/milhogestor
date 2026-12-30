// Roda o servidor da Cloudflare (servidor/) neste computador, com um Google de mentira. Serve para os testes e para "npm run local".
// Os dados ficam só na memória e somem quando ele para.
//
//   PORTA=5000 DIST=pasta node scripts/nuvem-local.mjs    outra porta e outra cópia do app pronto
//   MINIFLARE=pasta/do/miniflare ...                      usa o motor da Cloudflare no lugar do node:sqlite
import { readFile } from "node:fs/promises"
import http from "node:http"
import { extname, join, resolve, sep } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath, pathToFileURL } from "node:url"
import servidor, { Conta } from "../servidor/src/index.js"

const PASTA = new URL("../servidor/", import.meta.url)
const DIST = resolve(process.env.DIST ?? fileURLToPath(new URL("../dist-local", import.meta.url)))
const PORTA = Number(process.env.PORTA ?? 4173)
const LOCAL = `http://localhost:${PORTA}`
export const SERVIDOR = "https://milho.supabase.co"
export const VOLTA = "br.com.camsaudiovisual.milhogestor://entrar"
export const SEGREDO = "segredo-somente-dos-testes-0123456789"
const ESQUEMA = (await Promise.all(["0001_inicial.sql", "0002_indices.sql", "0003_acesso_email.sql", "0004_pedidos.sql", "0005_origem_compra.sql", "0006_aceite_cadastro.sql"].map((nome) => readFile(new URL(`migracoes/${nome}`, PASTA), "utf8")))).join("\n")
const emulador = process.env.FIREBASE_AUTH_EMULATOR_HOST
if (emulador && !/^127\.0\.0\.1:\d{1,5}$/.test(emulador)) throw new Error("Use o Firebase Auth Emulator em 127.0.0.1:PORTA.")
const rede = globalThis.fetch
const VARIAVEIS = {
  SEGREDO, CHAVE_MFA: "ab".repeat(32), GOOGLE_CLIENT_ID: "cliente", GOOGLE_CLIENT_SECRET: "chave",
  ...(emulador ? { FIREBASE_API_KEY: "demo-milhogestor" } : {}),
  RETORNOS: [VOLTA, "https://site.exemplo/app/", `${LOCAL}/`, `${LOCAL}/milhogestor/`], ORIGENS: ["https://site.exemplo", LOCAL],
}
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString("base64url")

/** O código do Google de mentira já leva a pessoa dentro dele. */
export const codigoDoGoogle = (pessoa) => b64(pessoa)
async function googleDeMentira(req) {
  const url = new URL(req.url)
  if (emulador && ["identitytoolkit.googleapis.com", "securetoken.googleapis.com"].includes(url.hostname)) {
    return rede(`http://${emulador}/${url.hostname}${url.pathname}${url.search}`, {
      method: "POST", headers: req.headers, body: await req.text(), redirect: "error",
    })
  }
  if (req.url !== "https://oauth2.googleapis.com/token") return new Response("fora do teste", { status: 500 })
  const q = new URLSearchParams(await req.text())
  if (q.get("client_secret") !== "chave" || q.get("redirect_uri") !== `${SERVIDOR}/auth/v1/callback`) return new Response("{}", { status: 400 })
  const pessoa = JSON.parse(Buffer.from(q.get("code"), "base64url"))
  const token = { iss: "https://accounts.google.com", aud: "cliente", exp: Date.now() / 1000 + 60, email_verified: true, ...pessoa }
  return Response.json({ id_token: `${b64({})}.${b64(token)}.x` })
}

// Imitação, em node:sqlite, do que o servidor usa da Cloudflare ------------------------

function d1(db) {
  const preparar = (sql, valores = []) => ({
    bind: (...v) => preparar(sql, v),
    all: async () => ({ results: db.prepare(sql).all(...valores) }),
    first: async () => db.prepare(sql).get(...valores) ?? null,
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...valores).changes) } }),
  })
  return {
    prepare: preparar, exec: async (sql) => void db.exec(sql),
    async batch(comandos) {
      db.exec("begin")
      try {
        const resultados = []
        for (const comando of comandos) resultados.push(await comando.run())
        db.exec("commit")
        return resultados
      } catch (erro) {
        db.exec("rollback")
        throw erro
      }
    },
  }
}

export function armazenamento() {
  let db = new DatabaseSync(":memory:")
  let nivel = 0
  return {
    sql: {
      databaseSize: 0,
      exec(sql, ...valores) {
        if (!valores.length && /;\s*\S/.test(sql)) return db.exec(sql), { toArray: () => [] }
        const linhas = db.prepare(sql).all(...valores)
        return { toArray: () => linhas }
      },
    },
    transactionSync(acao) {
      const ponto = `p${nivel++}`
      db.exec(`savepoint ${ponto}`)
      try {
        const r = acao()
        db.exec(`release ${ponto}`)
        return r
      } catch (e) {
        db.exec(`rollback to ${ponto}; release ${ponto}`)
        throw e
      } finally {
        nivel--
      }
    },
    async setAlarm(quando) { this.alarme = quando },
    async deleteAlarm() { this.alarme = null },
    async deleteAll() {
      db = new DatabaseSync(":memory:")
    },
  }
}

function comNode() {
  const original = globalThis.fetch
  globalThis.fetch = (url, opcoes) => {
    const req = new Request(url, opcoes)
    return new URL(req.url).hostname.endsWith("googleapis.com") ? googleDeMentira(req) : original(req)
  }
  const central = new DatabaseSync(":memory:")
  const contas = new Map()
  const env = {
    ...VARIAVEIS,
    DB: d1(central),
    TENTATIVAS: { limit: async () => ({ success: true }) },
    API_LIMITES: { limit: async () => ({ success: true }) },
    POR_CONTA: { limit: async () => ({ success: true }) },
    POR_EMAIL: { limit: async () => ({ success: true }) },
    CONTAS: {
      idFromName: (nome) => nome,
      get(nome) {
        if (!contas.has(nome)) contas.set(nome, new Conta({ storage: armazenamento() }, env))
        return { fetch: (r, o) => contas.get(nome).fetch(new Request(r, o)) }
      },
    },
  }
  return { env, DB: env.DB, pedir: (caminho, opcoes) => servidor.fetch(new Request(SERVIDOR + caminho, opcoes), env), fechar() {} }
}

async function comMiniflare(pasta, { bindings = {}, r2Buckets = [] } = {}) {
  const { Miniflare, convertV4MiniflareOptions } = await import(pathToFileURL(join(pasta, "dist/src/index.js")))
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: [
      ...await Promise.all(["index.js", "conta.js", "http.js", "email.js", "cobranca.js", "seguranca.js"].map(async (nome) => ({
        type: "ESModule", path: nome, contents: await readFile(new URL(`src/${nome}`, PASTA), "utf8"),
      }))),
      { type: "ESModule", path: "otpauth", contents: await readFile(new URL("../node_modules/otpauth/dist/otpauth.esm.js", PASTA), "utf8") },
    ],
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["fetch_redirect_error"],
    host: "127.0.0.1",
    bindings: { ...VARIAVEIS, ...bindings },
    r2Buckets,
    durableObjects: { CONTAS: { className: "Conta", useSQLite: true } },
    d1Databases: ["DB"],
    ratelimits: {
      TENTATIVAS: { namespace_id: "1", simple: { limit: 100_000, period: 60 } },
      API_LIMITES: { namespace_id: "2", simple: { limit: 100_000, period: 60 } },
      POR_CONTA: { namespace_id: "3", simple: { limit: 100_000, period: 60 } },
      POR_EMAIL: { namespace_id: "4", simple: { limit: 100_000, period: 60 } },
    },
    outboundService: googleDeMentira,
  }))
  return { DB: await mf.getD1Database("DB"), bucket: (nome) => mf.getR2Bucket(nome), pedir: (caminho, opcoes) => mf.dispatchFetch(SERVIDOR + caminho, { redirect: "manual", ...opcoes }), fechar: () => mf.dispose() }
}

export async function abrirNuvem(motor = process.env.MINIFLARE, opcoes) {
  const nuvem = await (motor ? comMiniflare(motor, opcoes) : comNode())
  for (const comando of ESQUEMA.replace(/--.*$/gm, "").split(";").map((c) => c.trim()).filter(Boolean)) await nuvem.DB.prepare(comando).run()
  return nuvem
}

// Servidor para os testes de navegador --------------------------------------------------

const escapar = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" }

/** Põe a tela do Google de mentira entre a ida e a volta do login, que são as de verdade. */
async function login(nuvem, url) {
  const q = url.searchParams
  if (url.pathname.endsWith("/authorize")) {
    const ida = await nuvem.pedir(url.pathname + url.search)
    if (ida.status !== 302) return ida
    const google = new URL(ida.headers.get("location")).searchParams
    const campos = { state: google.get("state"), nonce: google.get("nonce"), biscoito: ida.headers.get("set-cookie").split(";")[0], code_challenge: q.get("code_challenge") }
    return new Response(`<!doctype html><html lang="pt-BR"><title>Google de teste</title><h1>Google de teste</h1><p>Nenhuma conta de verdade é usada.</p><form action="google-de-teste">${Object.entries(campos).map(([k, v]) => `<input type="hidden" name="${k}" value="${escapar(v)}">`).join("")}
<label>Nome <input name="nome" value="Maria do Teste"></label> <label>E-mail <input name="email" value="maria.google@exemplo.com"></label> <button name="acao" value="entrar">Continuar</button><button name="acao" value="cancelar">Cancelar</button></form>`, { headers: { "content-type": TIPOS[".html"] } })
  }
  const codigo = codigoDoGoogle({ sub: q.get("email"), email: q.get("email"), name: q.get("nome"), nonce: q.get("nonce") })
  const volta = new URLSearchParams({ state: q.get("state"), ...(q.get("acao") === "entrar" ? { code: codigo } : { error: "access_denied" }) })
  return nuvem.pedir(`/auth/v1/callback?${volta}`, { headers: { cookie: q.get("biscoito") } })
}

async function entregar(url) {
  const tipo = TIPOS[extname(url.pathname)] // sem extensão conhecida, é uma tela do app
  const arquivo = join(DIST, tipo ? decodeURIComponent(url.pathname) : url.pathname.startsWith("/milhogestor/") ? "milhogestor/index.html" : "index.html")
  const dados = arquivo.startsWith(DIST + sep) ? await readFile(arquivo).catch(() => null) : null
  return dados ? new Response(dados, { headers: { "content-type": tipo ?? TIPOS[".html"], "cache-control": "no-cache" } }) : new Response("", { status: 404 })
}

/** Entrega o app pronto e o servidor no mesmo endereço, só para este computador. */
export function iniciarServidor(nuvem) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`)
    const partes = []
    for await (const p of req) partes.push(p)
    try {
      const r = /^\/auth\/v1\/(authorize|google-de-teste)$/.test(url.pathname) ? await login(nuvem, url)
        : /^\/(auth|rest|storage)\/v1\/|^\/(readyz|healthz|pagamentos\/mp|android\/(download|versao))$/.test(url.pathname) ? await nuvem.pedir(url.pathname + url.search, {
            method: req.method, body: partes.length ? Buffer.concat(partes) : undefined,
            headers: Object.fromEntries(Object.entries(req.headers).filter(([k]) => ["authorization", "content-type", "prefer", "origin", "access-control-request-headers", "x-request-id", "x-signature"].includes(k))),
          })
        : await entregar(url)
      res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()))
    } catch (e) {
      console.error(e)
      res.writeHead(500).end()
    }
  }).listen(PORTA, "127.0.0.1", () => console.log(`MilhoGestor local: ${LOCAL}`))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) iniciarServidor(await abrirNuvem())
