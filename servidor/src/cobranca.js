import { auditar } from "./seguranca.js"
import { Erro, json } from "./http.js"

// O preço vem do banco. A tela confirma a mesma oferta e a mesma versão dos termos.
export const termos = "2026-12-29"
const dia = (instante) => new Date(instante).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })
const agora = () => new Date().toISOString()
const configurada = (env) => ["teste", "producao"].includes(env.MP_AMBIENTE) && env.MP_TOKEN && env.MP_ASSINATURA && /^\d+$/.test(env.MP_RECEBEDOR)

async function api(env, caminho, corpo) {
  const resposta = await fetch("https://api.mercadopago.com" + caminho, {
    method: corpo ? "POST" : "GET",
    headers: { Authorization: "Bearer " + env.MP_TOKEN, "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  })
  if (!resposta.ok) throw new Erro(503, "pagamento_indisponivel")
  return resposta.json()
}

// O ambiente de teste só pode ler um arquivo de ensaio, mesmo se o bucket real estiver vinculado.
function canalAndroid(env) {
  const bucket = env.MP_AMBIENTE === "producao" ? env.ANDROID_APK : env.MP_AMBIENTE === "teste" ? env.ANDROID_APK_TESTE : null
  const versao = env.ANDROID_VERSAO
  if (!bucket || !/^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(versao)) throw new Erro(503, "download_indisponivel")
  return { bucket, versao, chave: "MilhoGestor-" + versao + ".apk" }
}

async function arquivoAndroid(env, consultar) {
  const { bucket, versao, chave } = canalAndroid(env)
  const arquivo = consultar ? await bucket.head(chave) : await bucket.get(chave)
  if (!arquivo || !Number.isSafeInteger(arquivo.size) || arquivo.size < 1 || arquivo.size > 60_000_000 || (!consultar && !arquivo.body))
    throw new Erro(503, "download_indisponivel")
  return { arquivo, versao }
}

export async function podeBaixarAndroid(env, conta) {
  if (!["producao", "teste"].includes(env.MP_AMBIENTE)) return false
  // Mesma decisão na tela, na consulta de versão e no download. A pausa bloqueia só novas vendas.
  return Boolean(await env.DB.prepare(`select 1 from contas c join pedidos p on p.id=c.pedido_atual and p.conta_id=c.id
    where c.id=? and c.plano_id='produtor' and c.situacao='ativa' and c.vence_em=p.fim
      and date(p.fim)=p.fim and p.fim>=? and p.ambiente=? and p.estado='pago' and p.aguardando is null
      and length(p.pagamento)>0 and length(p.liberacao)>0 and datetime(p.pago_em) is not null
      and not exists(select 1 from estornos where pagamento=p.pagamento)`)
    .bind(conta, dia(agora()), env.MP_AMBIENTE).first())
}

export async function baixarAndroid(env, conta, consultar) {
  if (!await podeBaixarAndroid(env, conta)) throw new Erro(403, "compra_necessaria", "O download exige uma compra confirmada e vigente")
  const { arquivo, versao } = await arquivoAndroid(env, consultar)
  if (consultar) return json({ versao, tamanho: arquivo.size })
  return new Response(arquivo.body, { headers: {
    "cache-control": "private, no-store",
    "content-type": "application/vnd.android.package-archive",
    "content-disposition": 'attachment; filename="MilhoGestor.apk"',
    "content-length": String(arquivo.size),
  } })
}

async function oferta(env) {
  if (!configurada(env)) throw new Erro(503, "pagamento_indisponivel")
  const site = new URL(env.SITE_VENDAS)
  if (site.protocol !== "https:" || !env.ORIGENS.includes(site.origin) || site.href !== site.origin + "/")
    throw new Erro(503, "site_invalido")
  const { DB } = env
  const plano = await DB.prepare(`select p.preco_mensal from planos p, planos b
    where p.id='produtor' and p.max_fazendas=3 and p.max_talhoes=30
      and b.id='basico' and b.max_fazendas=1 and b.max_talhoes=5 and coalesce(b.preco_mensal,0)=0`).first()
  const centavos = Math.round(plano?.preco_mensal * 100)
  if (!Number.isSafeInteger(centavos) || centavos < 100 || centavos > 999999) throw new Erro(409, "confira_oferta")
  // Não emitir checkout se não houver instalador para entregar.
  await arquivoAndroid(env, true)
  return { site, centavos }
}

export async function conferirVendas(env) {
  if (!env.MP_AMBIENTE && env.VENDAS_WEB !== "sim") return
  if (!configurada(env)) throw new Erro(503, "pagamento_indisponivel")
  await env.DB.prepare("select pedido_atual, pedidos.ambiente from contas, pedidos, divergencias, estornos limit 0").all()
  if (env.VENDAS_WEB === "sim") await oferta(env)
  else await arquivoAndroid(env, true)
}

export async function iniciarPagamento(env, conta, pedido) {
  if (env.VENDAS_WEB !== "sim") throw new Erro(404, "vendas_fechadas")
  const { DB } = env
  const { site, centavos } = await oferta(env)
  if (centavos !== pedido.centavos ||
      pedido.termos !== termos || pedido.conta !== conta) throw new Erro(409, "confira_oferta")
  const inicio = agora()
  const expira = new Date(Date.now() + 86400000).toISOString()
  const id = crypto.randomUUID()
  const abandono = new Date(Date.now() - 120000).toISOString()
  // Uma única reserva por conta, inclusive se dois dispositivos tocarem em pagar juntos.
  await DB.batch([
    DB.prepare("update pedidos set estado='expirado' where conta_id=? and estado='aberto' and aguardando is null and (expira_em<=? or (checkout is null and criado_em<?) or centavos<>? or termos<>? or ambiente is not ?)").bind(conta, inicio, abandono, centavos, termos, env.MP_AMBIENTE),
    DB.prepare(`insert or ignore into pedidos(id, conta_id, centavos, termos, criado_em, expira_em, ambiente)
      select ?,id,?,?,?,?,? from contas where id=? and not exists(select 1 from pedidos where conta_id=contas.id and estado='revisao') and (plano_id='basico' or
        (plano_id='produtor' and vence_em<?)) and situacao in ('teste','ativa')`)
      .bind(id, centavos, termos, inicio, expira, env.MP_AMBIENTE, conta, dia(inicio)),
  ])
  const reserva = await DB.prepare(`select p.* from pedidos p join contas c on c.id=p.conta_id
    where p.conta_id=? and p.estado='aberto' and c.situacao in ('teste','ativa')
    and (c.plano_id='basico' or (c.plano_id='produtor' and c.vence_em<?))
    and not exists(select 1 from pedidos where conta_id=c.id and estado='revisao')`).bind(conta, dia(inicio)).first()
  if (!reserva || reserva.ambiente !== env.MP_AMBIENTE || reserva.centavos !== centavos || reserva.termos !== termos) throw new Erro(409, "confira_oferta")
  if (reserva.aguardando) throw new Erro(409, "processando")
  if (reserva.id !== id) {
    if (!reserva.checkout) throw new Erro(409, "processando")
    return { checkout: reserva.checkout }
  }
  const retorno = site.origin + "/plano?retorno=1"
  try {
    const pref = await api(env, "/checkout/preferences", {
      items: [{ id: "produtor-30", title: "MilhoGestor Produtor • 30 dias", quantity: 1, currency_id: "BRL", unit_price: centavos / 100 }],
      external_reference: id, expires: true, expiration_date_from: inicio, expiration_date_to: expira,
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }], installments: 1 },
      back_urls: { success: retorno, pending: retorno, failure: retorno },
      auto_return: "approved",
    })
    const checkout = env.MP_AMBIENTE === "teste" ? pref.sandbox_init_point : pref.init_point
    const dominio = env.MP_AMBIENTE === "teste" ? "sandbox" : "www"
    if (typeof checkout !== "string" || !checkout.startsWith(`https://${dominio}.mercadopago.com.br/`) || String(pref.collector_id) !== env.MP_RECEBEDOR)
      throw new Erro(503, "preferencia_invalida")
    const resultado = await DB.prepare("update pedidos set checkout=? where id=? and estado='aberto'").bind(checkout, id).run()
    if (!resultado.meta.changes) throw new Erro(409, "confira_oferta")
    return { checkout }
  } catch (e) {
    await DB.prepare("delete from pedidos where id=? and estado='aberto' and checkout is null").bind(id).run()
    throw e
  }
}

async function autentica(req, id, segredo) {
  const pedido = req.headers.get("x-request-id")
  const { ts, v1 } = Object.fromEntries((req.headers.get("x-signature") ?? "").split(",").map((par) => par.trim().split("=")))
  if (!/^[a-zA-Z0-9-]{1,128}$/.test(pedido ?? "") || !/^\d{10}(\d{3})?$/.test(ts) || !/^[a-f0-9]{64}$/i.test(v1)) return false
  if (Math.abs(Date.now() - Number(ts) * (ts.length === 10 ? 1000 : 1)) > 300000) return false
  const bytes = new TextEncoder()
  const chave = await crypto.subtle.importKey("raw", bytes.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["verify"])
  return crypto.subtle.verify("HMAC", chave, Uint8Array.from(v1.match(/../g), (s) => parseInt(s, 16)),
    bytes.encode(`id:${id};request-id:${pedido};ts:${ts};`))
}

// Nunca confiar no retorno do navegador ou no corpo enviado ao webhook. Buscar a transação na origem.
export async function notificacao(req, env, url) {
  if (!configurada(env) || req.method !== "POST") throw new Erro(404, "indisponivel")
  if (url.searchParams.get("type") !== "payment") return json({ ok: true })
  const id = url.searchParams.get("data.id")
  if (!/^\d{1,24}$/.test(id) || !(await autentica(req, id, env.MP_ASSINATURA))) throw new Erro(401, "assinatura_invalida")
  const p = await api(env, "/v1/payments/" + id)
  if (String(p.id) !== id || String(p.collector_id) !== env.MP_RECEBEDOR || p.live_mode !== (env.MP_AMBIENTE === "producao"))
    throw new Erro(403, "recebedor_invalido")
  const { DB } = env
  const ref = p.external_reference
  const compra = typeof ref === "string" && await DB.prepare("select * from pedidos where id=?").bind(ref).first()
  if (!compra) return json({ ok: true }) // Outra integração ou conta excluída.
  if (compra.ambiente !== env.MP_AMBIENTE) throw new Erro(403, "ambiente_invalido")
  async function revisar(motivo) {
    await DB.prepare("insert or ignore into divergencias(pedido_id,pagamento,motivo,criado_em) values(?,?,?,?)")
      .bind(ref, id, motivo, agora()).run()
    throw new Erro(409, motivo)
  }
  if (p.currency_id !== "BRL" || p.transaction_amount !== compra.centavos / 100) return revisar("valor_divergente")
  const atualizado = Number.isFinite(Date.parse(p.date_last_updated)) ? new Date(p.date_last_updated).toISOString() : agora()
  const estorno = ["refunded", "charged_back", "in_mediation", "cancelled"].includes(p.status) || p.transaction_amount_refunded > 0
  if (["pending", "in_process", "authorized"].includes(p.status) && !estorno) {
    await DB.prepare(`update pedidos set aguardando=?, atualizado_mp=? where id=? and estado='aberto'
      and (atualizado_mp is null or atualizado_mp<?) and (aguardando is null or aguardando=?)
      and not exists(select 1 from estornos where pagamento=?)`)
      .bind(id, atualizado, ref, atualizado, id, id).run()
  } else if (p.status === "rejected" && !estorno) {
    await DB.prepare(`update pedidos set aguardando=null, atualizado_mp=? where id=? and estado='aberto'
      and aguardando=? and atualizado_mp<=?`).bind(atualizado, ref, id, atualizado).run()
  } else if (estorno) {
    const [, , plano] = await DB.batch([
      DB.prepare("insert or ignore into estornos(pagamento,pedido_id) values(?,?)").bind(id, ref),
      // Uma tentativa cancelada não invalida outro pagamento da mesma preferência.
      DB.prepare(`update pedidos set estado=case when pagamento is null and ?='cancelled' then 'aberto' else 'cancelado' end,
        aguardando=null, atualizado_mp=? where id=? and (pagamento=? or
        (pagamento is null and estado='aberto' and (aguardando is null or aguardando=?)))`)
        .bind(p.status, atualizado, ref, id, id),
      DB.prepare(`update contas set plano_id='basico', vence_em=null, pedido_atual=null, atualizado_em=?
        where pedido_atual=? and plano_id='produtor' and exists(select 1 from pedidos where id=? and estado='cancelado')`)
        .bind(agora(), ref, ref),
    ])
    if (plano.meta.changes) auditar("plano_basico", compra.conta_id)
  } else if (p.status === "approved") {
    if (compra.pagamento && compra.pagamento !== id) return revisar("revisar_duplicidade")
    if (!Number.isFinite(Date.parse(p.date_approved)) || Date.parse(p.date_approved) > Date.now() + 300000 ||
        Date.parse(p.date_approved) < Date.parse(compra.criado_em) - 300000) return revisar("data_invalida")
    const pago = new Date(p.date_approved).toISOString()
    const limite = new Date(Date.now() - 29 * 86400000).toISOString()
    const hoje = dia(pago)
    const liberacao = crypto.randomUUID()
    // 30 dias de calendário, incluindo o da aprovação. Uma repetição nunca prorroga o acesso.
    const [, plano] = await DB.batch([
      DB.prepare(`update pedidos set aguardando=null, liberacao=?, pagamento=?, atualizado_mp=?, pago_em=?, fim=date(?, '+29 days'),
        estado=case when estado='aberto' and ?<=expira_em and ?>=? and checkout is not null and exists(select 1 from contas where id=pedidos.conta_id and
          (plano_id='basico' or (plano_id='produtor' and vence_em<?)) and situacao in ('teste','ativa'))
          then 'pago' else 'revisao' end
        where id=? and pagamento is null and estado in ('aberto','expirado') and not exists(select 1 from estornos where pagamento=?)`).bind(liberacao, id, atualizado, pago, hoje, pago, hoje, dia(limite), hoje, ref, id),
      DB.prepare(`update contas set plano_id='produtor', situacao='ativa', vence_em=date(?, '+29 days'), pedido_atual=?, atualizado_em=?
        where id=? and exists(select 1 from pedidos where id=? and estado='pago' and liberacao=?)`)
        .bind(hoje, ref, agora(), compra.conta_id, ref, liberacao),
    ])
    if (plano.meta.changes) auditar("plano_produtor", compra.conta_id)
    const final = await DB.prepare("select estado, pagamento from pedidos where id=?").bind(ref).first()
    if (final && (final.estado === "revisao" || (final.pagamento && final.pagamento !== id) ||
        (final.estado === "cancelado" && !await DB.prepare("select 1 from estornos where pagamento=?").bind(id).first()))) return revisar("revisar_pagamento")
  }
  return json({ ok: true })
}
