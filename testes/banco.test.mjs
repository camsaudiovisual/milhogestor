import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, test } from "node:test"
import { abrirBanco, comoUsuario } from "../scripts/banco-local.mjs"
import { CATEGORIAS_DESPESA } from "../src/dominio/listas.ts"

let db, ana, beto

const criarUsuario = async (email, dados = { nome: "Produtor", termos_versao: "1" }) =>
  (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [email, dados])).rows[0].id

const inserir = (tx, tabela, linha) => {
  const colunas = Object.keys(linha)
  return tx.query(
    `insert into public.${tabela} (${colunas.join(",")}) values (${colunas.map((_, i) => `$${i + 1}`).join(",")})`,
    Object.values(linha)
  )
}

const fazenda = (id = randomUUID()) => ({ id, nome: "Santa Rita", municipio: "Sorriso", uf: "MT", area_total_ha: 100 })
const talhao = (fazenda_id, id = randomUUID()) => ({ id, fazenda_id, nome: "Talhão 1", area_ha: 10 })

const guardarFoto = (tx, nome) => tx.query("insert into storage.objects (bucket_id, name) values ('fotos', $1)", [nome])

/** Cria uma linha em cada tabela do produtor. */
async function preencher(userId) {
  const f = fazenda(), t = talhao(f.id), s = randomUUID(), p = randomUUID(), i = randomUUID()
  await comoUsuario(db, userId, async (tx) => {
    await inserir(tx, "fazendas", f)
    await inserir(tx, "talhoes", t)
    await inserir(tx, "safras", { id: s, epoca: "verao", ano_agricola: "2026/2027" })
    await inserir(tx, "plantios", { id: p, safra_id: s, talhao_id: t.id, area_plantada_ha: 10, data_plantio: "2026-10-01", cultivar: "Híbrido A" })
    await inserir(tx, "insumos", { id: i, nome: "Ureia", categoria: "fertilizante", unidade: "kg" })
    await inserir(tx, "diario", { tipo: "adubacao", data: "2026-10-20", talhao_id: t.id, safra_id: s, descricao: "Cobertura", insumo_id: i, quantidade: 5 })
    await inserir(tx, "despesas", { data: "2026-10-01", categoria: "adubacao", descricao: "Ureia", valor: 100, fazenda_id: f.id, safra_id: s, talhao_id: t.id, insumo_id: i, quantidade: 50 })
    await inserir(tx, "acompanhamentos", { plantio_id: p, estagio: "emergencia", data: "2026-10-08" })
    await inserir(tx, "colheitas", { safra_id: s, talhao_id: t.id, data: "2027-02-10", area_colhida_ha: 10, quantidade_kg: 90000 })
    await inserir(tx, "vendas", { fazenda_id: f.id, safra_id: s, data: "2027-03-01", sacas: 500, preco_saca: 62 })
    await guardarFoto(tx, `${userId}/${randomUUID()}.jpg`)
  })
  return { fazenda: f.id, talhao: t.id, safra: s, plantio: p, insumo: i }
}

const DO_PRODUTOR = ["fazendas", "talhoes", "safras", "plantios", "insumos", "diario", "despesas", "acompanhamentos", "colheitas", "vendas"]
let dadosDaAna

before(async () => {
  db = await abrirBanco()
  ana = await criarUsuario("ana@exemplo.com", { nome: "Ana", telefone: "65999990000", termos_versao: "2026-12" })
  beto = await criarUsuario("beto@exemplo.com")
  dadosDaAna = await preencher(ana)
})

after(() => db?.close())

test("TST-DB-01 toda tabela pública tem RLS ligado e alguma regra", async () => {
  const { rows } = await db.query(`
    select c.relname, c.relrowsecurity as rls, (select count(*)::int from pg_policy p where p.polrelid = c.oid) as regras
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'`)
  assert.equal(rows.length, 14)
  for (const t of rows) assert.ok(t.rls && t.regras > 0, `${t.relname} sem proteção`)
})

test("TST-DB-02 cadastro cria perfil com o aceite dos termos e assinatura Básico", async () => {
  const { rows } = await comoUsuario(db, ana, (tx) =>
    tx.query("select p.nome, p.telefone, p.termos_versao, p.termos_aceitos_em, a.plano_id, a.situacao from perfis p join assinaturas a using (id)"))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].nome, "Ana")
  assert.equal(rows[0].termos_versao, "2026-12")
  assert.ok(rows[0].termos_aceitos_em)
  assert.deepEqual([rows[0].plano_id, rows[0].situacao], ["basico", "ativa"])
})

test("TST-DB-03 um produtor não lê, altera nem apaga dados de outro", async () => {
  await db.query("insert into public.pagamentos (user_id, plano_id, valor, vencimento) values ($1, 'basico', 10, '2027-01-10')", [ana])
  assert.equal((await comoUsuario(db, ana, (tx) => tx.query("select * from public.pagamentos"))).rows.length, 1)
  for (const tabela of [...DO_PRODUTOR, "perfis", "assinaturas", "pagamentos"]) {
    const donos = await comoUsuario(db, beto, (tx) => tx.query(`select * from public.${tabela}`))
    assert.ok(donos.rows.every((l) => (l.user_id ?? l.id) === beto), `${tabela} vazou`)
  }
  for (const tabela of DO_PRODUTOR) {
    const alterou = await comoUsuario(db, beto, (tx) => tx.query(`update public.${tabela} set criado_em = now()`))
    const apagou = await comoUsuario(db, beto, (tx) => tx.query(`delete from public.${tabela}`))
    assert.equal(alterou.affectedRows, 0, `${tabela} alterada`)
    assert.equal(apagou.affectedRows, 0, `${tabela} apagada`)
    const { rows } = await comoUsuario(db, ana, (tx) => tx.query(`select 1 from public.${tabela}`))
    assert.equal(rows.length, 1, `${tabela} da Ana sumiu`)
  }
})

test("TST-DB-04 não dá para gravar em nome de outro nem apontar para a fazenda de outro", async () => {
  await assert.rejects(comoUsuario(db, beto, (tx) => inserir(tx, "fazendas", { ...fazenda(), user_id: ana })), /row-level security/)
  await assert.rejects(comoUsuario(db, beto, (tx) => inserir(tx, "talhoes", talhao(dadosDaAna.fazenda))), /foreign key/)
  await assert.rejects(
    comoUsuario(db, beto, (tx) => tx.query(
      `insert into fazendas (id, nome, municipio, uf, area_total_ha) values ($1, 'Invasão', 'X', 'MT', 1)
       on conflict (id) do update set nome = excluded.nome`, [dadosDaAna.fazenda])),
    /row-level security/)
})

test("TST-DB-05 o produtor não muda o próprio plano, limite ou pagamento", async () => {
  for (const sql of [
    "update assinaturas set plano_id = 'profissional'",
    "update planos set max_fazendas = 99",
    "insert into pagamentos (user_id, plano_id, valor, vencimento) values (auth.uid(), 'basico', 0, now())",
    "insert into assinaturas (id, plano_id) values (auth.uid(), 'profissional')",
    "insert into planos (id, nome, ordem) values ('gratis', 'Grátis', 9)",
    "update pagamentos set situacao = 'pago'",
    ...["planos", "assinaturas", "pagamentos"].map((t) => `delete from ${t}`),
  ]) await assert.rejects(comoUsuario(db, beto, (tx) => tx.query(sql)), /permission denied/, sql)
})

test("TST-DB-06 limite do plano barra cadastro novo, mas não edição", async () => {
  const carla = await criarUsuario("carla@exemplo.com")
  const primeira = fazenda()
  await comoUsuario(db, carla, (tx) => inserir(tx, "fazendas", primeira))
  await assert.rejects(comoUsuario(db, carla, (tx) => inserir(tx, "fazendas", fazenda())), /limite_do_plano/)

  // Edição chega do aplicativo como upsert e não pode contar como cadastro novo.
  await comoUsuario(db, carla, (tx) => tx.query(
    `insert into fazendas (id, nome, municipio, uf, area_total_ha) values ($1, 'Novo nome', 'Sinop', 'MT', 120)
     on conflict (id) do update set nome = excluded.nome, area_total_ha = excluded.area_total_ha`, [primeira.id]))

  const mudarPlano = (plano, situacao, vence) =>
    db.query("update assinaturas set plano_id = $2, situacao = $3, vence_em = $4 where id = $1", [carla, plano, situacao, vence])

  await mudarPlano("produtor", "ativa", "2000-01-01")
  await assert.rejects(comoUsuario(db, carla, (tx) => inserir(tx, "fazendas", fazenda())), /limite_do_plano/, "plano vencido")
  await mudarPlano("produtor", "cancelada", null)
  await assert.rejects(comoUsuario(db, carla, (tx) => inserir(tx, "fazendas", fazenda())), /limite_do_plano/, "plano cancelado")
  await mudarPlano("produtor", "ativa", "2999-01-01")
  await comoUsuario(db, carla, (tx) => inserir(tx, "fazendas", fazenda()))

  await mudarPlano("basico", "ativa", null)
  for (let n = 0; n < 5; n++) await comoUsuario(db, carla, (tx) => inserir(tx, "talhoes", talhao(primeira.id)))
  await assert.rejects(comoUsuario(db, carla, (tx) => inserir(tx, "talhoes", talhao(primeira.id))), /limite_do_plano/)
})

test("TST-DB-07 visitante sem login não lê nada nem chama a exclusão de conta", async () => {
  for (const tabela of [...DO_PRODUTOR, "perfis", "planos", "assinaturas", "pagamentos"])
    await assert.rejects(comoUsuario(db, null, (tx) => tx.query(`select * from public.${tabela}`)), /permission denied/, tabela)
  await assert.rejects(comoUsuario(db, null, (tx) => tx.query("select public.excluir_minha_conta($1)", [ana])), /permission denied/)
})

test("TST-DB-08 fotos ficam restritas à pasta do dono, sem subpastas", async () => {
  const foto = `${randomUUID()}.jpg`
  for (const nome of [`${ana}/${foto}`, foto, `${beto}/outra/${foto}`, `${beto}/../${ana}/${foto}`, `${beto}/pagina.html`])
    await assert.rejects(comoUsuario(db, beto, (tx) => guardarFoto(tx, nome)), /row-level security/, nome)
  const { rows } = await comoUsuario(db, beto, (tx) => tx.query("select * from storage.objects"))
  assert.equal(rows.length, 0)
  await comoUsuario(db, beto, (tx) => guardarFoto(tx, `${beto}/${foto}`))
})

test("TST-DB-09 valores impossíveis são recusados", async () => {
  await assert.rejects(comoUsuario(db, beto, (tx) => inserir(tx, "fazendas", { ...fazenda(), area_total_ha: -1 })), /check constraint/)
  await assert.rejects(comoUsuario(db, beto, (tx) => inserir(tx, "safras", { epoca: "verao", ano_agricola: "2026/2030" })), /check constraint/)
  await assert.rejects(comoUsuario(db, ana, (tx) => inserir(tx, "plantios", {
    safra_id: dadosDaAna.safra, talhao_id: dadosDaAna.talhao, area_plantada_ha: 1, data_plantio: "2026-10-01", cultivar: "A", previsao_colheita: "2026-09-01",
  })), /check constraint/)
})

test("TST-DB-17 o banco aceita as categorias de despesa que o app oferece e recusa as outras", async () => {
  const lancar = (tx, categoria) => inserir(tx, "despesas", { data: "2026-10-01", categoria, descricao: "X", valor: 1, fazenda_id: dadosDaAna.fazenda, safra_id: dadosDaAna.safra })
  const desfazer = new Error("desfazer")
  await assert.rejects(comoUsuario(db, ana, async (tx) => {
    for (const categoria of Object.keys(CATEGORIAS_DESPESA)) await lancar(tx, categoria)
    throw desfazer
  }), desfazer)
  await assert.rejects(comoUsuario(db, ana, (tx) => lancar(tx, "lazer")), /check constraint/)
})

test("TST-DB-10 excluir a conta apaga tudo do produtor e nada dos outros", async () => {
  const davi = await criarUsuario("davi@exemplo.com")
  await preencher(davi)
  const excluir = (confirmada = davi) => comoUsuario(db, davi, (tx) => tx.query("select public.excluir_minha_conta($1)", [confirmada]))
  await assert.rejects(excluir(), /fotos_restantes/, "sobraria foto sem dono")
  await comoUsuario(db, davi, (tx) => tx.query("delete from storage.objects"))
  await assert.rejects(excluir(ana), /conta_mudou/)
  await assert.rejects(excluir(null), /conta_mudou/)
  assert.equal((await db.query("select 1 from auth.users where id in ($1, $2)", [ana, davi])).rows.length, 2)
  await excluir()
  // Outro aparelho com o acesso ainda válido não consegue deixar foto de uma conta que não existe mais.
  await assert.rejects(comoUsuario(db, davi, (tx) => guardarFoto(tx, `${davi}/${randomUUID()}.jpg`)), /row-level security/)
  for (const tabela of DO_PRODUTOR) {
    const { rows } = await db.query(`select user_id from public.${tabela}`)
    assert.ok(rows.every((l) => l.user_id !== davi), `${tabela} ficou com dados`)
    assert.ok(rows.some((l) => l.user_id === ana), `${tabela} perdeu dados da Ana`)
  }
  assert.equal((await db.query("select 1 from public.perfis where id = $1", [davi])).rows.length, 0)
  assert.equal((await db.query("select 1 from auth.users where id = $1", [davi])).rows.length, 0)
})

test("TST-DB-11 o produtor não altera a prova do aceite dos termos", async () => {
  const ler = async () => (await db.query("select * from perfis where id = $1", [ana])).rows[0]
  const antes = await ler()
  await comoUsuario(db, ana, (tx) => tx.query("update perfis set nome = 'Ana Maria', termos_versao = 'x', termos_aceitos_em = now(), criado_em = now()"))
  const { atualizado_em: _antes, ...esperado } = { ...antes, nome: "Ana Maria" }
  const { atualizado_em: _depois, ...obtido } = await ler()
  assert.deepEqual(obtido, esperado)
})

test("TST-DB-15 conta do Google traz o nome e grava o aceite uma única vez, com a data do servidor", async () => {
  const gil = await criarUsuario("gil@exemplo.com", { full_name: "Gil Prado", name: "Gil" })
  const ler = async () => (await db.query("select nome, termos_versao, termos_aceitos_em, criado_em from perfis where id = $1", [gil])).rows[0]
  const mudar = (sql) => comoUsuario(db, gil, (tx) => tx.query(`update perfis set ${sql}`))
  const novo = await ler()
  assert.deepEqual([novo.nome, novo.termos_versao, novo.termos_aceitos_em], ["Gil Prado", null, null])
  for (const sql of ["termos_aceitos_em = now()", "termos_versao = ' ', termos_aceitos_em = now()"]) {
    await mudar(sql)
    assert.deepEqual(await ler(), novo, sql)
  }
  await mudar("termos_versao = 'v1', termos_aceitos_em = '2001-01-01', criado_em = '2001-01-01'")
  const aceito = await ler()
  assert.equal(aceito.termos_versao, "v1")
  assert.ok(Math.abs(Date.now() - aceito.termos_aceitos_em) < 60_000)
  assert.deepEqual(aceito.criado_em, novo.criado_em)
  await mudar("termos_versao = 'v2', termos_aceitos_em = null")
  assert.deepEqual(await ler(), aceito)
})

test("TST-DB-16 sem o aceite dos termos, a conta não grava registros nem fotos", async () => {
  const ivo = await criarUsuario("ivo@exemplo.com", { full_name: "Ivo" })
  await assert.rejects(comoUsuario(db, ivo, (tx) => inserir(tx, "fazendas", fazenda())), /row-level security/)
  await assert.rejects(comoUsuario(db, ivo, (tx) => guardarFoto(tx, `${ivo}/${randomUUID()}.jpg`)), /row-level security/)
  await comoUsuario(db, ivo, (tx) => tx.query("update perfis set termos_versao = 'v1'"))
  await preencher(ivo)
  // Conferido por tabela: preencher para na primeira recusa.
  const { rows } = await db.query("select tablename from pg_policies where policyname in ('dono', 'fotos_do_dono') and with_check like '%termos_aceitos_em%'")
  assert.deepEqual(rows.map((r) => r.tablename).sort(), [...DO_PRODUTOR, "objects"].sort())
})

test("TST-DB-12 a despesa de um talhão é sempre da fazenda dele", async () => {
  const eva = await criarUsuario("eva@exemplo.com")
  await db.query("update assinaturas set plano_id = 'produtor' where id = $1", [eva])
  const { talhao: t, safra } = await preencher(eva)
  const outra = fazenda()
  await comoUsuario(db, eva, (tx) => inserir(tx, "fazendas", outra))
  await assert.rejects(comoUsuario(db, eva, (tx) => inserir(tx, "despesas", {
    data: "2026-10-01", categoria: "outras", descricao: "Frete", valor: 1, fazenda_id: outra.id, safra_id: safra, talhao_id: t,
  })), /foreign key/)
  await assert.rejects(comoUsuario(db, eva, (tx) => tx.query("update talhoes set fazenda_id = $1", [outra.id])), /foreign key/)
})

test("TST-DB-13 lavoura perdida entra como colheita de zero quilo", async () => {
  await comoUsuario(db, ana, (tx) => inserir(tx, "colheitas", {
    safra_id: dadosDaAna.safra, talhao_id: dadosDaAna.talhao, data: "2027-02-10", area_colhida_ha: 1, quantidade_kg: 0, encerrada: true,
  }))
  await assert.rejects(comoUsuario(db, ana, (tx) => tx.query("update colheitas set quantidade_kg = -1")), /check constraint/)
})

test("TST-DB-14 nenhum registro aponta para dados de outra conta", async () => {
  const dora = await criarUsuario("dora@exemplo.com")
  const dela = await preencher(dora)
  const novas = {
    talhoes: talhao(dela.fazenda),
    plantios: { safra_id: dela.safra, talhao_id: dela.talhao, area_plantada_ha: 1, data_plantio: "2026-10-01", cultivar: "X" },
    diario: { tipo: "adubacao", data: "2026-10-20", talhao_id: dela.talhao, safra_id: dela.safra, descricao: "X", insumo_id: dela.insumo },
    despesas: { data: "2026-10-01", categoria: "adubacao", descricao: "X", valor: 1, fazenda_id: dela.fazenda, safra_id: dela.safra, insumo_id: dela.insumo }, // sem talhão: gasto da fazenda toda
    acompanhamentos: { plantio_id: dela.plantio, estagio: "vegetativo", data: "2026-10-20" },
    colheitas: { safra_id: dela.safra, talhao_id: dela.talhao, data: "2027-02-10", area_colhida_ha: 1, quantidade_kg: 1 },
    vendas: { fazenda_id: dela.fazenda, safra_id: dela.safra, data: "2027-03-01", sacas: 1, preco_saca: 60 },
  }
  for (const [tabela, linha] of Object.entries(novas)) {
    await comoUsuario(db, dora, (tx) => inserir(tx, tabela, linha))
    for (const coluna of Object.keys(linha).filter((c) => c.endsWith("_id"))) {
      const invasora = { ...linha, id: randomUUID(), [coluna]: dadosDaAna[coluna.replace("_id", "")] }
      await assert.rejects(comoUsuario(db, dora, (tx) => inserir(tx, tabela, invasora)), /foreign key/, `${tabela}.${coluna}`)
    }
  }
})

test("TST-DB-18 o resumo das tabelas é só da própria conta e muda com cada mudança", async () => {
  const rui = await criarUsuario("rui@exemplo.com")
  const carimbos = () => comoUsuario(db, rui, async (tx) => (await tx.query("select public.carimbos() as c")).rows[0].c)
  const vazio = await carimbos()
  assert.deepEqual(Object.keys(vazio).sort(), ["perfis", ...DO_PRODUTOR].sort())
  for (const t of DO_PRODUTOR) assert.match(vazio[t], /^0/, `${t} contou linha de outra conta`)
  await comoUsuario(db, rui, (tx) => inserir(tx, "fazendas", fazenda()))
  const comUma = await carimbos()
  assert.notEqual(comUma.fazendas, vazio.fazendas)
  assert.equal(comUma.safras, vazio.safras)
  await comoUsuario(db, rui, (tx) => tx.query("update fazendas set nome = 'Outra'"))
  assert.notEqual((await carimbos()).fazendas, comUma.fazendas)
  await assert.rejects(comoUsuario(db, null, (tx) => tx.query("select public.carimbos()")), /permission denied/)
})

test("TST-DB-19 conta a pagar, venda e ocorrências extras seguem as mesmas regras do servidor", async () => {
  const { fazenda: fazenda_id, safra: safra_id, plantio: plantio_id } = dadosDaAna
  const despesa = { data: "2026-10-01", categoria: "outras", descricao: "X", valor: 1, fazenda_id, safra_id }
  const venda = { fazenda_id, safra_id, data: "2027-03-01", sacas: 1, preco_saca: 60 }
  const casos = [
    ["despesas", { ...despesa, sacas: 0 }], ["despesas", { ...despesa, fotos: Array(7).fill("a") }],
    ["vendas", { ...venda, sacas: 0 }], ["vendas", { ...venda, preco_saca: 0 }], ["vendas", { ...venda, situacao: "doada" }],
    ["acompanhamentos", { plantio_id, estagio: "vegetativo", data: "2026-10-20", outras_ocorrencias: ["seca"] }],
  ]
  for (const [tabela, linha] of casos) await assert.rejects(comoUsuario(db, ana, (tx) => inserir(tx, tabela, linha)), /check constraint/, JSON.stringify(linha))
  const { rows } = await db.query("select pago from despesas where user_id = $1", [ana])
  assert.ok(rows.every((l) => l.pago === true), "despesa antiga continua paga")
})

test("TST-DB-20 a lista de fotos cabe seis endereços e recusa texto grande", async () => {
  const base = { tipo: "chuva", data: "2026-10-01", talhao_id: dadosDaAna.talhao, descricao: "Chuva" }
  const seis = Array.from({ length: 6 }, () => `${ana}/${randomUUID()}.jpg`)
  await comoUsuario(db, ana, (tx) => inserir(tx, "diario", { ...base, fotos: seis }))
  await assert.rejects(comoUsuario(db, ana, (tx) => inserir(tx, "diario", { ...base, fotos: ["x".repeat(1000)] })), /check constraint/)
})
