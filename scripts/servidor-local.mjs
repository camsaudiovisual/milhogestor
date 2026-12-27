// Entrega o app pronto (dist-local) e imita as rotas do Supabase que ele usa, sobre o banco local.
// Serve para testar no computador. Não use para atender produtores de verdade.
//
//   npm run local               dados guardados em .dados-locais
//   npm run local -- --rede     também atende celulares na mesma rede Wi-Fi
//   MEMORIA=1 PORTA=5000 ...    banco vazio, só na memória (testes)
//   DIST=pasta ...              entrega outra cópia do app pronto
import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto"
import { readFile } from "node:fs/promises"
import http from "node:http"
import { networkInterfaces } from "node:os"
import { extname, join, normalize, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { abrirBanco, comoUsuario } from "./banco-local.mjs"

const RAIZ = fileURLToPath(new URL("../", import.meta.url))
const DIST = resolve(process.env.DIST ?? join(RAIZ, "dist-local"))
const PORTA = Number(process.env.PORTA ?? 4173)
const REDE = process.argv.includes("--rede")
const VALIDADE = 3600

export const db = await abrirBanco(process.env.MEMORIA ? undefined : join(RAIZ, ".dados-locais"))
await db.exec(`
  create table if not exists local.segredo (valor text not null);
  create table if not exists local.renovacao (codigo text primary key, user_id uuid not null references auth.users (id) on delete cascade);
`)
if (!(await db.query("select 1 from local.segredo")).rows.length)
  await db.query("insert into local.segredo values ($1)", [randomBytes(32).toString("hex")])
const SEGREDO = (await db.query("select valor from local.segredo")).rows[0].valor

class Erro extends Error {
  constructor(status, code, message = code) {
    super(message)
    Object.assign(this, { status, code })
  }
}

// Login -------------------------------------------------------------------------

const b64 = (x) => Buffer.from(JSON.stringify(x)).toString("base64url")
const assinar = (texto) => createHmac("sha256", SEGREDO).update(texto).digest("base64url")

function criarToken(u) {
  const corpo = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", exp: agora() + VALIDADE })}`
  return `${corpo}.${assinar(corpo)}`
}
const agora = () => Math.floor(Date.now() / 1000)

/** Devolve o id do usuário, ou null para visitante. Token vencido ou adulterado é recusado. */
function lerToken(req) {
  const token = req.headers.authorization?.replace("Bearer ", "")
  if (!token || token === "local") return null
  const [cabecalho, corpo, firma] = token.split(".")
  if (firma !== assinar(`${cabecalho}.${corpo}`)) throw new Erro(401, "PGRST301", "JWT invalid")
  const dados = JSON.parse(Buffer.from(corpo, "base64url"))
  if (dados.exp < agora()) throw new Erro(401, "PGRST303", "JWT expired")
  return dados.sub
}

const cifrar = (senha, sal = randomBytes(16).toString("hex")) => `${sal}:${scryptSync(senha, sal, 32).toString("hex")}`
const confere = (senha, guardada) =>
  Boolean(guardada) && // conta criada pelo Google não tem senha
  timingSafeEqual(Buffer.from(cifrar(senha, guardada.split(":")[0])), Buffer.from(guardada))

const mostrar = (u) => ({
  id: u.id, aud: "authenticated", role: "authenticated", email: u.email,
  user_metadata: u.raw_user_meta_data ?? {}, app_metadata: {}, identities: [{}], created_at: u.created_at,
})

async function criarSessao(u) {
  const codigo = randomUUID()
  await db.query("insert into local.renovacao values ($1, $2)", [codigo, u.id])
  return { access_token: criarToken(u), token_type: "bearer", expires_in: VALIDADE, expires_at: agora() + VALIDADE, refresh_token: codigo, user: mostrar(u) }
}

const usuario = async (campo, valor) =>
  (await db.query(`select * from auth.users where ${campo} = $1`, [valor])).rows[0]
const senhaValida = (s) => {
  if (typeof s !== "string" || s.length < 8) throw new Erro(422, "weak_password")
}

// Imita a tela do Google e o retorno do Supabase. Não fala com o Google de verdade.
const RETORNO_ANDROID = "br.com.camsaudiovisual.milhogestor://entrar"
const codigos = new Map()
const escapar = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Como a lista de endereços do Supabase: a sessão só volta para o próprio app. */
function retornoValido(req, url) {
  const destino = url.searchParams.get("redirect_to") ?? ""
  if (destino !== RETORNO_ANDROID && (!URL.canParse(destino) || new URL(destino).host !== req.headers.host)) throw new Erro(400, "retorno_invalido")
  return destino
}

const LOGIN = {
  async "GET authorize"(req, url) {
    if (url.searchParams.get("provider") !== "google") throw new Erro(400, "validation_failed")
    const guardados = { redirect_to: retornoValido(req, url), code_challenge: url.searchParams.get("code_challenge") }
    return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Google de teste</title>
<body style="font:18px system-ui;max-width:26rem;margin:2rem auto;padding:0 1rem"><h1>Google de teste</h1>
<p>Esta tela imita a entrada com o Google. Nenhuma conta de verdade é usada. Não digite dados reais.</p>
<form action="google-de-teste">${Object.entries(guardados).map(([k, v]) => (v ? `<input type="hidden" name="${k}" value="${escapar(v)}">` : "")).join("")}
<p><label>Nome<br><input name="nome" value="Maria do Teste" style="font:inherit;width:100%"></label></p>
<p><label>E-mail<br><input name="email" type="email" value="maria.google@exemplo.com" style="font:inherit;width:100%"></label></p>
<button name="acao" value="entrar" style="font:inherit;padding:.6rem 1rem">Continuar</button> <button name="acao" value="cancelar" style="font:inherit;padding:.6rem 1rem">Cancelar</button></form>`,
      { headers: { "content-type": "text/html; charset=utf-8" } })
  },
  async "GET google-de-teste"(req, url) {
    // Aqui basta digitar um e-mail para entrar. Pela rede, qualquer pessoa no Wi-Fi abriria a conta de outra.
    if (req.socket.localAddress !== "127.0.0.1") throw new Erro(403, "so_neste_computador")
    const destino = retornoValido(req, url)
    const q = url.searchParams
    const voltar = (dados, separador = "?") => new Response(null, { status: 302, headers: { location: `${destino}${separador}${new URLSearchParams(dados)}` } })
    if (q.get("acao") !== "entrar") return voltar({ error: "access_denied", error_description: "The user denied the request" })
    const email = (q.get("email") ?? "").trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Erro(422, "email_address_invalid")
    let u = await usuario("email", email)
    // O Google de verdade prova que o e-mail é da pessoa. Aqui ele é só digitado, então não abre uma conta com senha.
    if (u?.encrypted_password) throw new Erro(422, "email_exists")
    if (!u) {
      await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2)", [email, { email, full_name: q.get("nome"), name: q.get("nome") }])
      u = await usuario("email", email)
    }
    if (q.get("code_challenge")) {
      const codigo = randomUUID()
      codigos.set(codigo, { id: u.id, desafio: q.get("code_challenge") })
      return voltar({ code: codigo })
    }
    const s = await criarSessao(u)
    return voltar({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: VALIDADE, expires_at: s.expires_at, token_type: "bearer" }, "#")
  },
  async "POST signup"(req, url, corpo) {
    senhaValida(corpo.password)
    const email = corpo.email.toLowerCase()
    if (await usuario("email", email)) throw new Erro(422, "user_already_exists")
    await db.query("insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3)", [email, cifrar(corpo.password), corpo.data ?? {}])
    return criarSessao(await usuario("email", email))
  },
  async "POST token"(req, url, corpo) {
    if (url.searchParams.get("grant_type") === "refresh_token") {
      const { rows } = await db.query("delete from local.renovacao where codigo = $1 returning user_id", [corpo.refresh_token])
      if (!rows.length) throw new Erro(400, "refresh_token_not_found")
      return criarSessao(await usuario("id", rows[0].user_id))
    }
    if (url.searchParams.get("grant_type") === "pkce") {
      const pedido = codigos.get(corpo.auth_code)
      codigos.delete(corpo.auth_code)
      if (!pedido || createHash("sha256").update(corpo.code_verifier ?? "").digest("base64url") !== pedido.desafio) throw new Erro(400, "bad_code_verifier")
      return criarSessao(await usuario("id", pedido.id))
    }
    const u = await usuario("email", corpo.email.toLowerCase())
    if (!u || !confere(corpo.password, u.encrypted_password)) throw new Erro(400, "invalid_credentials")
    return criarSessao(u)
  },
  async "GET user"(req) {
    return mostrar((await usuario("id", lerToken(req))) ?? {})
  },
  async "PUT user"(req, url, corpo) {
    const id = lerToken(req)
    if (!id) throw new Erro(401, "no_authorization")
    senhaValida(corpo.password)
    if (confere(corpo.password, (await usuario("id", id)).encrypted_password)) throw new Erro(422, "same_password")
    await db.query("update auth.users set encrypted_password = $2 where id = $1", [id, cifrar(corpo.password)])
    return mostrar(await usuario("id", id))
  },
  async "POST recover"(req, url, corpo) {
    const u = await usuario("email", corpo.email.toLowerCase())
    if (u) {
      const s = await criarSessao(u)
      const dados = new URLSearchParams({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: VALIDADE, expires_at: s.expires_at, token_type: "bearer", type: "recovery" })
      console.log(`\nE-mail de recuperação (aqui ele aparece no terminal). Abra este link:\n${url.searchParams.get("redirect_to")}#${dados}\n`)
    }
    return {}
  },
  async "POST logout"() {
    return null
  },
}

// Tabelas -----------------------------------------------------------------------

const nome = (x) => {
  if (!/^[a-z_]+$/.test(x)) throw new Erro(400, "nome_invalido")
  return `"${x}"`
}

async function tabelas(req, url, corpo) {
  const [alvo, rpc] = url.pathname.replace("/rest/v1/", "").split("/")
  const id = lerToken(req)
  return comoUsuario(db, id, async (tx) => {
    if (alvo === "rpc") {
      if (rpc === "carimbos" && req.method === "POST") return (await tx.query("select public.carimbos() as c")).rows[0].c
      if (rpc !== "excluir_minha_conta" || req.method !== "POST") throw new Erro(404, "rota_desconhecida")
      return void (await tx.query("select public.excluir_minha_conta($1)", [corpo.conta_confirmada]))
    }
    const t = nome(alvo)
    if (req.method === "GET") {
      const limite = Number(url.searchParams.get("limit") ?? 1000)
      const { rows } = await tx.query(
        `select coalesce(json_agg(x), '[]') as linhas from (select * from public.${t} order by id limit ${Math.min(limite, 1000)} offset ${Number(url.searchParams.get("offset") ?? 0)}) x`)
      return rows[0].linhas
    }
    if (req.method === "DELETE") return void (await tx.query(`delete from public.${t} where id = $1`, [url.searchParams.get("id").replace("eq.", "")]))
    const colunas = Object.keys(corpo).map(nome)
    if (req.method === "PATCH") {
      const { rows } = await tx.query(
        `update public.${t} x set ${colunas.map((c) => `${c} = novo.${c}`)} from json_populate_record(null::public.${t}, $1) novo where x.id = $2 returning x.id`,
        [JSON.stringify(corpo), url.searchParams.get("id").replace("eq.", "")])
      return rows
    }
    const repetido = /ignore-duplicates/.test(req.headers.prefer) ? "nothing" : `update set ${colunas.map((c) => `${c} = excluded.${c}`)}`
    const { rows } = await tx.query(
      `insert into public.${t} (${colunas}) select ${colunas} from json_populate_record(null::public.${t}, $1)
       on conflict (id) do ${repetido} returning id`, [JSON.stringify(corpo)])
    return rows
  }).catch((e) => {
    if (e instanceof Erro) throw e
    throw new Erro(e.code === "42501" ? (id ? 403 : 401) : e.code?.startsWith("23") ? 409 : 400, e.code, e.message)
  })
}

// Fotos -------------------------------------------------------------------------

async function fotos(req, url, corpo, bruto) {
  const caminho = decodeURIComponent(url.pathname.replace("/storage/v1/object/", ""))
  const id = lerToken(req)
  const recusar = (e) => { throw new Erro(e.code === "42501" ? 403 : 400, e.code, e.message) }

  if (caminho.startsWith("list/"))
    return comoUsuario(db, id, async (tx) => {
      const { rows } = await tx.query("select id, name from storage.objects where bucket_id = 'fotos' and name like $1 limit $2", [`${corpo.prefix}/%`, corpo.limit])
      return rows.map((r) => ({ id: r.id, name: r.name.split("/").pop() }))
    }).catch(recusar)

  if (req.method === "DELETE") {
    const { rows } = await comoUsuario(db, id, (tx) => tx.query("delete from storage.objects where bucket_id = 'fotos' and name = any($1) returning name", [corpo.prefixes])).catch(recusar)
    await db.query("delete from local.arquivos where nome = any($1)", [rows.map((r) => r.name)])
    return rows
  }

  const arquivo = caminho.replace(/^(authenticated\/)?fotos\//, "")
  if (req.method === "GET") {
    const { rows } = await comoUsuario(db, id, (tx) => tx.query("select 1 from storage.objects where bucket_id = 'fotos' and name = $1", [arquivo])).catch(recusar)
    if (!rows.length) throw new Erro(404, "not_found")
    return Buffer.from((await db.query("select conteudo from local.arquivos where nome = $1", [arquivo])).rows[0].conteudo)
  }
  await comoUsuario(db, id, (tx) => tx.query("insert into storage.objects (bucket_id, name) values ('fotos', $1) on conflict (bucket_id, name) do update set name = excluded.name", [arquivo])).catch(recusar)
  await db.query("insert into local.arquivos values ($1, $2) on conflict (nome) do update set conteudo = excluded.conteudo", [arquivo, new Uint8Array(bruto)])
  return { Key: `fotos/${arquivo}`, path: arquivo }
}

// App pronto ----------------------------------------------------------------------

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
}

async function app(url) {
  const arquivo = normalize(join(DIST, decodeURIComponent(url.pathname)))
  if (!arquivo.startsWith(DIST + sep) && arquivo !== DIST) throw new Erro(400, "caminho_invalido")
  const tipo = TIPOS[extname(arquivo)]
  try {
    if (tipo) return { tipo, dados: await readFile(arquivo) }
  } catch {
    throw new Erro(404, "nao_encontrado")
  }
  return { tipo: TIPOS[".html"], dados: await readFile(join(DIST, "index.html")) }
}

// Servidor ------------------------------------------------------------------------

const LIMITE = 20 * 1024 * 1024

async function lerCorpo(req) {
  const partes = []
  let total = 0
  for await (const p of req) {
    if ((total += p.length) > LIMITE) throw new Erro(413, "muito_grande")
    partes.push(p)
  }
  return Buffer.concat(partes)
}

async function atender(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`)
  try {
    const bruto = await lerCorpo(req)
    const corpo = req.headers["content-type"]?.includes("json") && bruto.length ? JSON.parse(bruto) : {}
    let resposta
    if (url.pathname.startsWith("/auth/v1/")) {
      const rota = LOGIN[`${req.method} ${url.pathname.replace("/auth/v1/", "")}`]
      if (!rota) throw new Erro(404, "rota_desconhecida")
      resposta = await rota(req, url, corpo)
    } else if (url.pathname.startsWith("/rest/v1/")) resposta = await tabelas(req, url, corpo)
    else if (url.pathname.startsWith("/storage/v1/object/")) resposta = await fotos(req, url, corpo, bruto)
    else {
      const { tipo, dados } = await app(url)
      return res.writeHead(200, { "content-type": tipo, "cache-control": "no-cache" }).end(dados)
    }
    if (resposta instanceof Response) return res.writeHead(resposta.status, Object.fromEntries(resposta.headers)).end(await resposta.text())
    if (Buffer.isBuffer(resposta)) return res.writeHead(200, { "content-type": "image/jpeg" }).end(resposta)
    if (resposta == null) return res.writeHead(204).end()
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(resposta))
  } catch (e) {
    if (!e.status) console.error(e)
    const status = e.status ?? 500
    res.writeHead(status, { "content-type": "application/json" })
    res.end(JSON.stringify({ code: e.code, error_code: e.code, message: e.message, msg: e.message, statusCode: String(status), error: e.code }))
  }
}

export function iniciarServidor() {
  http.createServer(atender).listen(PORTA, "127.0.0.1", () => {
    console.log(`MilhoGestor local: http://localhost:${PORTA}`)
  })
  if (!REDE) return
  // Apenas endereços privados da rede local. Não exponha o servidor de teste em interfaces públicas.
  const enderecos = new Set(Object.values(networkInterfaces()).flat()
    .filter((i) => i.family === "IPv4" && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))
    .map((i) => i.address))
  if (!enderecos.size) console.warn("Não encontrei uma rede local. Conecte o computador ao Wi-Fi e tente de novo.")
  for (const ip of enderecos)
    http.createServer(atender).listen(PORTA, ip, () => console.log(`No celular: http://${ip}:${PORTA}`))
}

if (import.meta.main) iniciarServidor()
