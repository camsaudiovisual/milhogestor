// Um banco por produtor. Tudo aqui dentro é de uma conta só, então nenhuma consulta alcança os dados de outra.
// Fala o pedaço da API do Supabase que o app usa (supabase-js).

import { baixarAndroid, iniciarPagamento, podeBaixarAndroid, termos } from "./cobranca.js"
import { emJson, Erro, json } from "./http.js"
import { ativo, auditar, completar, configurar, confirmarExclusao, desafiar, migracao } from "./seguranca.js"
import { apagarIdentidade, renovarIdentidade } from "./email.js"

export async function lerBytes(req, limite) {
  const stream = req.body
  if (!stream) return new Uint8Array()
  const leitor = stream.getReader()
  // Um limite em bytes também restringe pedidos sem Content-Length e com muitos pedaços pequenos.
  let dados = new Uint8Array(Math.min(limite, 8192))
  let total = 0
  try {
    while (true) {
      const { done, value } = await leitor.read()
      if (done) break
      const fim = total + value.byteLength
      if (fim > limite) {
        await leitor.cancel().catch(() => {})
        throw new Erro(413, "muito_grande")
      }
      if (fim > dados.length) {
        const maior = new Uint8Array(Math.min(limite, Math.max(fim, dados.length * 2)))
        maior.set(dados)
        dados = maior
      }
      dados.set(value, total)
      total = fim
    }
  } finally {
    leitor.releaseLock()
  }
  return dados.subarray(0, total)
}

export async function lerJson(req) {
  const bytes = await lerBytes(req, 200_000)
  try {
    const corpo = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
    if (corpo && typeof corpo === "object" && !Array.isArray(corpo)) return corpo
  } catch {
    // Cai no erro abaixo.
  }
  throw new Erro(400, "PGRST102", "Corpo inválido")
}

/** SHA-256 em base64url. */
export const resumo = async (texto) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto))).toBase64({ alphabet: "base64url", omitPadding: true })

export const agora = () => Math.floor(Date.now() / 1000)
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

// Estrutura ---------------------------------------------------------------------

const curto = (c) => `check (length(${c}) <= 200)`
const cheio = (c) => `text not null check (length(${c}) <= 200 and trim(${c}) <> '')`
const longo = (c) => `text check (length(${c}) <= 4000)`
const data = (c) => `check (date(${c}) is ${c})`
const um = (c, ...opcoes) => `check (${c} in (${opcoes.map((o) => `'${o}'`).join(", ")}))`
const DATAS = "criado_em text not null, atualizado_em text not null"
const FOTOS = "fotos text not null default '[]' check (json_array_length(fotos) <= 6)"

// Cada conta guarda em qual passo parou. Mudança de estrutura entra como passo novo no fim, nunca editando um passo publicado.
export const PASSOS = [
  `
  create table perfis (
    id text primary key,
    nome ${cheio("nome")},
    telefone text ${curto("telefone")},
    peso_saca_kg real not null default 60 check (peso_saca_kg between 1 and 1000),
    termos_versao text ${curto("termos_versao")},
    termos_aceitos_em text,
    ${DATAS}
  ) strict, without rowid;
  create table fazendas (
    id text primary key,
    nome ${cheio("nome")},
    municipio ${cheio("municipio")},
    uf text not null ${um("uf", ..."AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "))},
    area_total_ha real not null check (area_total_ha > 0),
    observacoes ${longo("observacoes")},
    ${DATAS}
  ) strict, without rowid;
  create table talhoes (
    id text primary key,
    fazenda_id text not null references fazendas (id),
    nome ${cheio("nome")},
    area_ha real not null check (area_ha > 0),
    tipo_solo text ${um("tipo_solo", "arenoso", "medio", "argiloso", "muito_argiloso", "organico", "nao_sei")},
    historico ${longo("historico")},
    observacoes ${longo("observacoes")},
    ${DATAS},
    unique (id, fazenda_id)
  ) strict, without rowid;
  create table safras (
    id text primary key,
    epoca text not null ${um("epoca", "verao", "safrinha", "inverno")},
    ano_agricola text not null check (
      ano_agricola glob '[0-9][0-9][0-9][0-9]/[0-9][0-9][0-9][0-9]'
      and cast(substr(ano_agricola, 6) as integer) = cast(substr(ano_agricola, 1, 4) as integer) + 1
    ),
    preco_saca_previsto real check (preco_saca_previsto > 0),
    ${DATAS}
  ) strict, without rowid;
  create table plantios (
    id text primary key,
    safra_id text not null references safras (id),
    talhao_id text not null references talhoes (id),
    area_plantada_ha real not null check (area_plantada_ha > 0),
    data_plantio text not null ${data("data_plantio")},
    cultivar ${cheio("cultivar")},
    sementes_por_ha integer check (sementes_por_ha > 0),
    espacamento_cm real check (espacamento_cm > 0),
    populacao_ha integer check (populacao_ha > 0),
    adubacao text ${curto("adubacao")},
    fertilizante_kg_ha real check (fertilizante_kg_ha >= 0),
    previsao_colheita text ${data("previsao_colheita")},
    produtividade_esperada_sc_ha real check (produtividade_esperada_sc_ha > 0),
    observacoes ${longo("observacoes")},
    ${DATAS},
    check (previsao_colheita > data_plantio)
  ) strict, without rowid;
  create table insumos (
    id text primary key,
    nome ${cheio("nome")},
    categoria text not null ${um("categoria", "semente", "fertilizante", "defensivo", "tratamento_semente", "combustivel", "outro")},
    unidade text not null ${um("unidade", "kg", "g", "t", "L", "mL", "saco", "dose", "un")},
    estoque_inicial real not null default 0 check (estoque_inicial >= 0),
    estoque_minimo real check (estoque_minimo >= 0),
    preco_compra real check (preco_compra >= 0),
    fornecedor text ${curto("fornecedor")},
    ${DATAS}
  ) strict, without rowid;
  create table diario (
    id text primary key,
    tipo text not null ${um("tipo", "preparo_solo", "plantio", "adubacao", "defensivo", "pragas_doencas", "irrigacao", "chuva", "tratos", "mao_de_obra", "maquinas")},
    situacao text not null default 'feita' ${um("situacao", "planejada", "feita")},
    data text not null ${data("data")},
    talhao_id text not null references talhoes (id),
    safra_id text references safras (id),
    descricao ${cheio("descricao")},
    insumo_id text references insumos (id),
    quantidade real check (quantidade >= 0),
    unidade text ${curto("unidade")},
    observacoes ${longo("observacoes")},
    ${FOTOS},
    ${DATAS}
  ) strict, without rowid;
  create table despesas (
    id text primary key,
    data text not null ${data("data")},
    categoria text not null ${um("categoria", "sementes", "adubacao", "defensivos", "combustiveis", "maquinas", "mao_de_obra", "terceirizados", "fretes", "outras")},
    descricao ${cheio("descricao")},
    valor real not null check (valor > 0),
    fazenda_id text not null references fazendas (id),
    safra_id text not null references safras (id),
    talhao_id text, -- nulo = gasto da fazenda toda, dividido entre os talhões plantados
    insumo_id text references insumos (id), -- preenchido = compra que entra no estoque
    quantidade real check (quantidade > 0),
    fornecedor text ${curto("fornecedor")},
    observacoes ${longo("observacoes")},
    ${DATAS},
    foreign key (talhao_id, fazenda_id) references talhoes (id, fazenda_id) -- talhão da própria fazenda
  ) strict, without rowid;
  create table acompanhamentos (
    id text primary key,
    plantio_id text not null references plantios (id),
    estagio text not null ${um("estagio", "emergencia", "vegetativo", "florescimento", "espigas", "enchimento", "maturacao", "colheita")},
    data text not null ${data("data")},
    ocorrencia text ${um("ocorrencia", "praga", "doenca", "daninhas", "falta_chuva", "excesso_chuva", "vento", "granizo", "geada", "outra")},
    observacoes ${longo("observacoes")},
    ${FOTOS},
    ${DATAS}
  ) strict, without rowid;
  create table colheitas (
    id text primary key,
    safra_id text not null references safras (id),
    talhao_id text not null references talhoes (id),
    data text not null ${data("data")},
    area_colhida_ha real not null check (area_colhida_ha > 0),
    quantidade_kg real not null check (quantidade_kg >= 0), -- zero = lavoura perdida
    peso_saca_kg real not null default 60 check (peso_saca_kg between 1 and 1000),
    preco_saca real check (preco_saca > 0), -- nulo = ainda não vendida
    encerrada integer not null default 0 check (encerrada in (0, 1)), -- 1 = não sobrou milho no talhão, mesmo com área perdida
    observacoes ${longo("observacoes")},
    ${DATAS}
  ) strict, without rowid;
  create table fotos (nome text primary key, dados blob not null) strict;
  create table sessoes (id text primary key, n integer not null, usada_em integer not null) strict, without rowid;
  create table codigos (resumo text primary key, desafio text not null, vence integer not null) strict, without rowid;
  `,
  // A lista de categorias da despesa sai da tabela e passa para CATEGORIAS_DESPESA. O SQLite só troca uma regra refazendo a tabela.
  `
  create table despesas_nova (
    id text primary key,
    data text not null ${data("data")},
    categoria text not null,
    descricao ${cheio("descricao")},
    valor real not null check (valor > 0),
    fazenda_id text not null references fazendas (id),
    safra_id text not null references safras (id),
    talhao_id text,
    insumo_id text references insumos (id),
    quantidade real check (quantidade > 0),
    fornecedor text ${curto("fornecedor")},
    observacoes ${longo("observacoes")},
    ${DATAS},
    foreign key (talhao_id, fazenda_id) references talhoes (id, fazenda_id)
  ) strict, without rowid;
  insert into despesas_nova select * from despesas;
  drop table despesas;
  alter table despesas_nova rename to despesas;
  `,
  // Vendas separadas da colheita, contas a pagar, fotos de comprovante e mais de uma ocorrência por vistoria.
  `
  create table vendas (
    id text primary key,
    fazenda_id text not null references fazendas (id),
    safra_id text not null references safras (id),
    data text not null ${data("data")},
    situacao text not null default 'entregue' ${um("situacao", "contrato", "entregue")},
    sacas real not null check (sacas > 0),
    preco_saca real not null check (preco_saca > 0),
    comprador text ${curto("comprador")},
    observacoes ${longo("observacoes")},
    ${DATAS}
  ) strict, without rowid;
  alter table despesas add column ${FOTOS};
  alter table despesas add column pago integer not null default 1 check (pago in (0, 1));
  alter table despesas add column vencimento text ${data("vencimento")};
  alter table despesas add column sacas real check (sacas > 0); -- preenchido = combinada em sacas de milho
  alter table colheitas add column ${FOTOS};
  alter table acompanhamentos add column outras_ocorrencias text not null default '[]' check (json_array_length(outras_ocorrencias) <= 8);
  `,
  `
  create index if not exists idx_talhoes_fazenda on talhoes (fazenda_id);
  create index if not exists idx_plantios_safra on plantios (safra_id);
  create index if not exists idx_plantios_talhao on plantios (talhao_id);
  create index if not exists idx_diario_talhao_data on diario (talhao_id, data);
  create index if not exists idx_despesas_safra_data on despesas (safra_id, data);
  create index if not exists idx_acompanhamentos_plantio_data on acompanhamentos (plantio_id, data);
  create index if not exists idx_colheitas_safra_data on colheitas (safra_id, data);
  create index if not exists idx_vendas_safra_data on vendas (safra_id, data);
  `,
  `
  create table sessoes_email (
    id text primary key references sessoes(id) on delete cascade,
    firebase_refresh text not null
  ) strict, without rowid;
  alter table esquema add column excluindo integer not null default 0;
  `,
  migracao,
]

const CATEGORIAS_DESPESA = [
  "analise_solo", "preparo_solo", "sementes", "adubacao", "defensivos", "combustiveis", "maquinas", "mao_de_obra",
  "colheita", "terceirizados", "fretes", "outras",
]

const OCORRENCIAS = ["praga", "doenca", "daninhas", "falta_chuva", "excesso_chuva", "vento", "granizo", "geada", "outra"]

const DO_PRODUTOR = ["fazendas", "talhoes", "safras", "plantios", "insumos", "diario", "despesas", "acompanhamentos", "colheitas", "vendas"]
const DO_SERVIDOR = ["criado_em", "atualizado_em", "termos_aceitos_em"]

// Valores -----------------------------------------------------------------------

/** Total de algarismos e casas decimais, como numeric(12, 2). Integer é a exceção: não arredonda. */
const NUMEROS = {
  peso_saca_kg: [6, 2], area_total_ha: [12, 2], area_ha: [12, 2], preco_saca_previsto: [10, 2], area_plantada_ha: [12, 2],
  espacamento_cm: [6, 1], fertilizante_kg_ha: [10, 2], produtividade_esperada_sc_ha: [8, 2], estoque_inicial: [14, 3],
  estoque_minimo: [14, 3], preco_compra: [12, 2], quantidade: [14, 3], valor: [14, 2], area_colhida_ha: [12, 2],
  quantidade_kg: [14, 2], preco_saca: [10, 2], sacas: [12, 2],
}
const INTEIROS = ["sementes_por_ha", "populacao_ha"]
const LOGICOS = ["encerrada", "pago"]
const LISTAS = ["fotos", "outras_ocorrencias"]

/** Arredonda pelo texto do número, porque 1.005 * 100 dá 100.49999999999999. */
function arredondar(n, casas) {
  const texto = String(Math.abs(n))
  if (texto.includes("e")) return Math.abs(n) < 1 ? 0 : n
  return Math.sign(n) * Number(`${Math.round(Number(`${texto}e${casas}`))}e-${casas}`)
}

function paraGuardar(coluna, valor) {
  const recusar = () => new Erro(400, "22P02", `Valor inválido em ${coluna}`)
  if (valor === null) return null
  if (NUMEROS[coluna]) {
    const [total, casas] = NUMEROS[coluna]
    if (typeof valor !== "number") throw recusar()
    const n = arredondar(valor, casas)
    if (Math.abs(n) >= 10 ** (total - casas)) throw recusar()
    return n
  }
  if (INTEIROS.includes(coluna)) {
    if (!Number.isInteger(valor) || Math.abs(valor) > 2_147_483_647) throw recusar()
    return valor
  }
  if (LOGICOS.includes(coluna)) {
    if (typeof valor !== "boolean") throw recusar()
    return Number(valor)
  }
  if (LISTAS.includes(coluna)) {
    if (!Array.isArray(valor) || valor.some((f) => typeof f !== "string" || f.length > 200)) throw recusar()
    if (coluna === "outras_ocorrencias" && valor.some((o) => !OCORRENCIAS.includes(o))) throw recusar()
    if (coluna === "fotos" && !valor.every((f) => f[36] === "/" && UUID.test(f.slice(0, 36)) && UUID.test(f.slice(37, -4)) && f.endsWith(".jpg"))) throw recusar()
    return JSON.stringify(valor)
  }
  if (typeof valor !== "string" || valor.includes("\0")) throw recusar()
  return valor
}

function paraMostrar(linha, dono) {
  for (const c of LISTAS) if (c in linha) linha[c] = JSON.parse(linha[c])
  for (const c of LOGICOS) if (c in linha) linha[c] = Boolean(linha[c])
  return dono ? { ...linha, user_id: dono } : linha
}

/** O que o banco recusou vira a mesma resposta do Supabase. O que não for recusa segue como falha do servidor. */
function traduzir(e) {
  if (e instanceof Erro) return e
  const m = String(e?.message)
  if (/FOREIGN KEY constraint/.test(m)) return new Erro(409, "23503", "violates foreign key constraint")
  if (/CHECK constraint/.test(m)) return new Erro(400, "23514", "violates check constraint")
  if (/NOT NULL constraint/.test(m)) return new Erro(400, "23502", "violates not-null constraint")
  if (/cannot store|non-deterministic/.test(m)) return new Erro(400, "22P02", "invalid input syntax")
  return null
}

const SESSOES = 20 // aparelhos conectados por conta
const FOTO_MAXIMA = 5 * 1024 * 1024
// shortcut: o plano gratuito dá 5 GB para todas as contas juntas. Levar as fotos para o R2 quando isso apertar.
const CONTA_MAXIMA = 500 * 1024 * 1024

export class Conta {
  constructor(ctx, env) {
    this.env = env
    this.banco = ctx.storage
    // Conta que nunca entrou, ou que foi excluída, não tem estrutura. Todo acesso a ela responde 401.
    this.pronta = this.sql("select 1 from sqlite_master where name = 'esquema'").length > 0
    if (this.pronta) this.atualizarEstrutura()
    this.excluindo = this.pronta && this.sql("select excluindo from esquema")[0].excluindo === 1
  }

  sql(texto, ...valores) {
    return this.banco.sql.exec(texto, ...valores).toArray()
  }

  atualizarEstrutura() {
    const [{ versao }] = this.sql("select versao from esquema")
    if (versao >= PASSOS.length) return
    this.banco.transactionSync(() => {
      for (const passo of PASSOS.slice(versao)) this.sql(passo)
      this.sql("update esquema set versao = ?", PASSOS.length)
    })
  }

  async fetch(req) {
    try {
      const { pathname, searchParams } = new URL(req.url)
      const [, area, , alvo, ...resto] = pathname.split("/")
      if (this.excluindo && pathname !== "/rest/v1/rpc/excluir_minha_conta") {
        if (area === "interno") return json({})
        throw new Erro(401, "PGRST301", "Exclusão em andamento")
      }
      // O endereço /interno só existe entre o Worker e a conta. O Worker não repassa pedido de fora para ele.
      if (area === "interno") return json(await this.interno(alvo, await lerJson(req)))
      this.conferirPronta()
      if (!this.sql("select 1 from sessoes where id = ?", req.headers.get("x-sessao") ?? "").length) throw new Erro(401, "PGRST301", "Sessão encerrada")
      if (area === "android") return await baixarAndroid(this.env, this.perfil().id, pathname === "/android/versao")
      if (area === "storage") return await this.fotos(req, resto)
      const resposta = alvo === "rpc" ? await this.funcao(resto[0], req) : await this.tabela(req, alvo, searchParams)
      return resposta ? json(resposta) : new Response(null, { status: 204 })
    } catch (e) {
      const erro = traduzir(e)
      if (!erro) throw e
      return emJson(erro)
    }
  }

  conferirPronta() {
    if (!this.pronta) throw new Erro(401, "PGRST301", "Conta não encontrada")
  }

  // Login -----------------------------------------------------------------------

  async interno(acao, corpo) {
    if (acao === "verificar") return this.sql("select 1 as ok")[0]
    if (acao === "email") {
      this.inicializarPerfil(corpo)
      return this.novaSessao(corpo.refresh)
    }
    if (acao === "entrar") return this.entrar(corpo)
    if (!this.pronta) return {}
    if (acao === "mfa") return completar(this, corpo)
    if (acao === "trocar") return this.trocar(corpo)
    if (acao === "renovar") return this.renovar(corpo)
    if (acao === "sair") this.sql("delete from sessoes where id = ?", corpo.sessao)
    return {}
  }

  inicializarPerfil({ id, nome, aceite }) {
    if (this.pronta) return
    this.banco.transactionSync(() => {
      this.sql("create table esquema (versao integer not null) strict")
      this.sql("insert into esquema values (0)")
      this.atualizarEstrutura()
      const data = new Date().toISOString()
      const chamado = [...String(nome ?? "").replaceAll("\0", "").trim()].slice(0, 200).join("") || "Produtor"
      const aceitou = aceite?.versao === termos
      this.sql("insert into perfis (id, nome, criado_em, atualizado_em, termos_versao, termos_aceitos_em) values (?, ?, ?, ?, ?, ?)",
        id, chamado, data, data, aceitou ? termos : null, aceitou ? aceite.aceito_em : null)
    })
    this.pronta = true
  }

  /** O Google confirmou a pessoa. Cria a conta, se for nova, e guarda o código que o app troca pela sessão. */
  async entrar({ id, nome, desafio }) {
    const codigo = crypto.getRandomValues(new Uint8Array(32)).toHex()
    const guardado = await resumo(codigo)
    this.inicializarPerfil({ id, nome })
    this.sql("delete from codigos where vence < ?", agora())
    this.sql("insert into codigos values (?, ?, ?)", guardado, desafio, agora() + 600)
    return { codigo }
  }

  /** O código vale uma vez, e só para o aparelho que começou o login (PKCE). */
  async trocar({ codigo, verificador }) {
    const [guardado, desafio] = await Promise.all([resumo(codigo), resumo(verificador)])
    const [pedido] = this.sql("delete from codigos where resumo = ? returning desafio, vence", guardado)
    if (!pedido || pedido.vence < agora() || pedido.desafio !== desafio) return {}
    return this.novaSessao()
  }

  novaSessao(refresh = null, confirmada = false) {
    if (!confirmada && ativo(this)) return desafiar(this, refresh)
    const sessao = crypto.randomUUID()
    this.banco.transactionSync(() => {
      this.sql("insert into sessoes (id, n, usada_em) values (?, 1, ?)", sessao, agora())
      this.sql("insert into inicio_sessao values (?, ?)", sessao, agora())
      if (refresh) this.sql("insert into sessoes_email (id, firebase_refresh) values (?, ?)", sessao, refresh)
      this.sql("delete from sessoes where id not in (select id from sessoes order by usada_em desc, id = ? desc limit ?)", sessao, SESSOES)
    })
    return { sessao, n: 1 }
  }

  /**
   * Cada renovação troca o número da sessão. O número anterior ainda vale, porque no campo a resposta pode se perder.
   * Um mais antigo só aparece se alguém copiou o acesso: a sessão é encerrada.
   */
  async renovar({ sessao, n, uid, email }) {
    const [atual] = this.sql("select n, firebase_refresh from sessoes left join sessoes_email using (id) where id = ?", sessao)
    if (!atual || (atual.n !== n && atual.n !== n + 1) || Boolean(uid) !== Boolean(atual.firebase_refresh)) {
      this.sql("delete from sessoes where id = ?", sessao)
      return {}
    }
    const refresh = uid ? await renovarIdentidade(this.env, atual.firebase_refresh, uid, email) : null
    if (uid && !refresh) {
      this.sql("delete from sessoes where id = ?", sessao)
      return {}
    }
    // O produtor pode ter saído em outro aparelho durante a consulta ao provedor.
    return this.banco.transactionSync(() => {
      if (this.excluindo || !this.pronta) return {}
      if (!this.sql("update sessoes set n = ?, usada_em = ? where id = ? and n in (?, ?) returning id",
        n + 1, agora(), sessao, n, n + 1).length) return {}
      if (refresh) this.sql("update sessoes_email set firebase_refresh = ? where id = ?", refresh, sessao)
      return { sessao, n: n + 1 }
    })
  }

  // Tabelas ---------------------------------------------------------------------

  perfil() {
    return this.sql("select id, termos_aceitos_em, termos_versao from perfis")[0]
  }

  /** Os termos são aceitos uma vez, com a data do servidor. Antes disso, nada além do perfil é gravado. */
  exigirAceite(perfil) {
    if (!perfil.termos_aceitos_em) throw new Erro(403, "42501", "Falta aceitar os termos")
  }

  async tabela(req, tabela, busca) {
    const metodo = req.method
    const gravavel = tabela === "perfis" ? metodo !== "DELETE" : DO_PRODUTOR.includes(tabela)
    if (metodo === "GET" && ["planos", "assinaturas", "pagamentos"].includes(tabela)) return this.cobranca(tabela)
    if (!["GET", "POST", "PATCH", "DELETE"].includes(metodo) || (!gravavel && metodo === "GET")) throw new Erro(404, "PGRST205", "Tabela desconhecida")
    if (!gravavel) throw new Erro(403, "42501", "permission denied")

    if (metodo === "GET") {
      const numero = (nome, padrao) => {
        const n = Number(busca.get(nome) ?? padrao)
        if (!Number.isInteger(n) || n < 0) throw new Erro(400, "PGRST103", "Página inválida")
        return n
      }
      const dono = tabela === "perfis" ? null : this.perfil().id
      return this.sql(`select * from ${tabela} order by id limit ? offset ?`, Math.min(numero("limit", 1000), 1000), numero("offset", 0))
        .map((linha) => paraMostrar(linha, dono))
    }

    const alvo = metodo === "POST" ? null : busca.get("id")?.replace("eq.", "")
    if (metodo !== "POST" && !UUID.test(alvo)) throw new Erro(400, "22P02", "Falta o id")
    if (metodo === "DELETE") {
      this.exigirAceite(this.perfil())
      if (this.sql(`delete from ${tabela} where id = ? returning id`, alvo).length) auditar("registro_excluido", this.perfil().id)
      return
    }

    if (this.banco.sql.databaseSize > CONTA_MAXIMA) throw new Erro(413, "conta_cheia")
    const corpo = await lerJson(req)
    const limite = metodo === "POST" ? await this.limite(tabela) : null
    return this.banco.transactionSync(() => {
      const perfil = this.perfil()
      if (tabela !== "perfis") this.exigirAceite(perfil)
      else if ((corpo.id ?? alvo ?? perfil.id) !== perfil.id) throw new Erro(403, "42501", "Este registro pertence a outra conta")
      if (tabela !== "perfis" && "user_id" in corpo && corpo.user_id !== perfil.id) throw new Erro(403, "42501", "Este registro pertence a outra conta")

      const { id = alvo ?? (tabela === "perfis" ? perfil.id : crypto.randomUUID()), user_id: _dono, ...campos } = corpo
      if (!UUID.test(id) || (alvo && id !== alvo)) throw new Erro(400, "22P02", "Id inválido")
      const existentes = new Set(this.sql(`pragma table_info(${tabela})`).map((c) => c.name))
      const linha = {}
      for (const [coluna, valor] of Object.entries(campos)) {
        if (!existentes.has(coluna)) throw new Erro(400, "PGRST204", "Coluna desconhecida")
        if (!DO_SERVIDOR.includes(coluna)) linha[coluna] = paraGuardar(coluna, valor)
      }
      if (campos.fotos?.some((f) => !f.startsWith(`${perfil.id}/`)))
        throw new Erro(403, "42501", "Esta foto pertence a outra conta")
      if (tabela === "despesas" && linha.categoria != null && !CATEGORIAS_DESPESA.includes(linha.categoria))
        throw new Erro(400, "23514", "Categoria desconhecida")
      const data = new Date().toISOString()
      if ("termos_versao" in linha) {
        if (linha.termos_versao === termos && (!perfil.termos_aceitos_em || perfil.termos_versao !== termos)) linha.termos_aceitos_em = data
        else delete linha.termos_versao
      }
      linha.atualizado_em = data

      const colunas = Object.keys(linha)
      const mudar = colunas.map((c) => `${c} = ?`).join(", ")
      const valores = Object.values(linha)
      if (metodo === "PATCH") return this.sql(`update ${tabela} set ${mudar} where id = ? returning id`, ...valores, id)

      const novo = !this.sql(`select 1 from ${tabela} where id = ?`, id).length
      if (!novo && /ignore-duplicates/.test(req.headers.get("prefer"))) return []
      const nomes = ["id", "criado_em", ...colunas]
      const gravado = this.sql(
        `insert into ${tabela} (${nomes.join(", ")}) values (${nomes.map(() => "?").join(", ")})
         on conflict (id) do update set ${colunas.map((c) => `${c} = excluded.${c}`).join(", ")} returning id`,
        id, data, ...valores
      )
      // Só cadastro novo conta para o plano. Quem passou do limite por mudar de plano continua editando.
      if (novo && limite !== null && this.sql(`select count(*) as total from ${tabela}`)[0].total > limite) throw new Erro(400, "P0001", "limite_do_plano")
      return gravado
    })
  }

  // Plano -----------------------------------------------------------------------

  async cobranca(tabela) {
    if (tabela === "pagamentos") {
      if (!this.env.MP_AMBIENTE) return []
      return (await this.env.DB.prepare(`select id, 'produtor' as plano_id, centavos/100.0 as valor, coalesce(fim,substr(expira_em,1,10)) as vencimento, pago_em,
        case estado when 'pago' then 'pago' when 'cancelado' then 'cancelado' else 'pendente' end as situacao
        from pedidos where conta_id=? and ambiente=? and (pago_em is not null or aguardando is not null) order by criado_em desc limit 100`).bind(this.perfil().id, this.env.MP_AMBIENTE).all()).results
    }
    const consulta = tabela === "planos"
      ? this.env.DB.prepare("select id, nome, ordem, max_fazendas, max_talhoes, preco_mensal from planos order by id")
      : this.env.DB.prepare("select id, plano_id, situacao, vence_em, criado_em, atualizado_em from contas where id = ?").bind(this.perfil().id)
    const { results } = await consulta.all()
    if (tabela === "assinaturas" && results[0]) {
      const conta = results[0]
      conta.vendas_ativas = this.env.VENDAS_WEB === "sim"
      conta.android_liberado = conta.plano_id === "produtor" && await podeBaixarAndroid(this.env, conta.id)
    }
    return results
  }

  /** Plano vencido ou cancelado volta ao limite do Básico, sem bloquear o que já foi cadastrado. */
  async limite(tabela) {
    if (tabela !== "fazendas" && tabela !== "talhoes") return null
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })
    const plano = await this.env.DB.prepare(
      `select max_${tabela} as limite from planos where id = coalesce((select plano_id from contas
       where id = ? and situacao in ('teste', 'ativa') and (vence_em is null or vence_em >= ?)), 'basico')`
    ).bind(this.perfil().id, hoje).first()
    if (!plano) throw new Error("Plano Básico não cadastrado")
    return plano.limite
  }

  async funcao(nome, req) {
    if (nome === "autenticador" && req.method === "POST")
      return configurar(this, req.headers.get("x-sessao"), await lerJson(req))
    if (nome === "comprar_produtor" && req.method === "POST") {
      const perfil = this.perfil()
      this.exigirAceite(perfil)
      const pedido = await lerJson(req)
      if (perfil.termos_versao !== pedido.termos) throw new Erro(409, "confira_oferta")
      return iniciarPagamento(this.env, perfil.id, pedido)
    }
    return nome === "carimbos" && req.method === "POST" ? this.carimbos() : this.excluir(nome, req)
  }

  /** Um resumo por tabela, que muda a cada gravação ou exclusão. O app só baixa de novo as tabelas em que ele mudou. */
  carimbos() {
    return Object.fromEntries(["perfis", ...DO_PRODUTOR].map((t) => {
      const [{ n, ultimo, soma }] = this.sql(
        `select count(*) as n, max(atualizado_em) as ultimo,
         sum(cast(strftime('%s', atualizado_em) as integer) % 100000000 * 1000 + cast(substr(atualizado_em, 21, 3) as integer)) as soma from ${t}`
      )
      return [t, `${n}|${ultimo}|${soma}`]
    }))
  }

  /** LGPD: o próprio produtor apaga a conta. O app apaga as fotos antes, e aqui se confere que não sobrou nenhuma. */
  async excluir(rpc, req) {
    if (rpc !== "excluir_minha_conta" || req.method !== "POST") throw new Erro(404, "PGRST202", "Rota desconhecida")
    const { conta_confirmada, senha, codigo } = await lerJson(req)
    const { id } = this.perfil()
    if (conta_confirmada !== id) throw new Erro(400, "P0001", "conta_mudou")
    const [sessao] = this.sql("select firebase_refresh from sessoes left join sessoes_email using (id) where id = ?", req.headers.get("x-sessao") ?? "")
    if (!sessao) throw new Erro(401, "PGRST301", "Sessão encerrada")
    const confirmar = () => confirmarExclusao(this, req.headers.get("x-sessao"), codigo)
    if (sessao.firebase_refresh) {
      // Verifique a senha antes de apagar qualquer foto. deleteAll remove também os anexos.
      if (!this.excluindo) {
        await apagarIdentidade(this.env, id, senha, confirmar)
        this.excluindo = true
        this.sql("update esquema set excluindo = 1")
      }
      // A senha já deixou de funcionar. A limpeza precisa terminar mesmo que a pessoa feche o app.
      await this.banco.setAlarm(Date.now() + 60_000)
    } else if (!await confirmar() && this.sql("select 1 from fotos limit 1").length) throw new Erro(400, "P0001", "fotos_restantes")
    return this.concluirExclusao(id)
  }

  async alarm() {
    if (this.pronta && this.excluindo) await this.concluirExclusao(this.perfil().id)
  }

  async concluirExclusao(id) {
    // Primeiro a lista central: se algo falhar no meio, a pessoa ainda consegue pedir de novo.
    await this.env.DB.prepare("delete from contas where id = ?").bind(id).run()
    this.pronta = false // nada mais entra enquanto apaga
    try {
      await this.banco.deleteAll()
    } catch (e) {
      this.pronta = true
      throw e
    }
    auditar("conta_excluida", id)
    if (this.excluindo) await this.banco.deleteAlarm()
  }

  // Fotos -----------------------------------------------------------------------

  async fotos(req, partes) {
    const perfil = this.perfil()
    const minha = (nome) => typeof nome === "string" && nome.startsWith(`${perfil.id}/`) && UUID.test(nome.slice(37, -4)) && nome.endsWith(".jpg")

    if (partes[0] === "list" && req.method === "POST") {
      const { prefix, limit = 100 } = await lerJson(req)
      if (prefix !== perfil.id) return json([])
      return json(this.sql("select nome from fotos limit ?", Math.min(Number(limit) || 100, 1000)).map((f) => ({ id: f.nome, name: f.nome.slice(37) })))
    }
    if (req.method === "DELETE") {
      const { prefixes } = await lerJson(req)
      if (!Array.isArray(prefixes) || prefixes.length > 1000) throw new Erro(400, "22P02", "Lista inválida")
      return json(prefixes.filter(minha).flatMap((nome) => this.sql("delete from fotos where nome = ? returning nome as name", nome)))
    }

    const nome = partes.slice(partes[0] === "authenticated" ? 2 : 1).join("/")
    if (req.method === "GET") {
      const [foto] = minha(nome) ? this.sql("select dados from fotos where nome = ?", nome) : []
      if (!foto) throw new Erro(404, "not_found", "Object not found")
      return new Response(foto.dados, { headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "private, no-store" } })
    }
    if (req.method !== "POST") throw new Erro(405, "metodo_invalido")
    if (!minha(nome)) throw new Erro(403, "42501", "Esta foto pertence a outra conta")
    this.exigirAceite(perfil)
    const dados = await lerBytes(req, FOTO_MAXIMA)
    if (dados[0] !== 0xff || dados[1] !== 0xd8 || dados[2] !== 0xff) throw new Erro(415, "invalid_mime_type", "A foto precisa ser JPEG")
    if (this.banco.sql.databaseSize + dados.length > CONTA_MAXIMA) throw new Erro(413, "conta_cheia")
    this.conferirPronta() // a conta pode ter sido excluída enquanto a foto chegava
    this.sql("insert into fotos values (?, ?) on conflict (nome) do update set dados = excluded.dados", nome, dados)
    return json({ Id: nome, Key: `fotos/${nome}` })
  }
}
