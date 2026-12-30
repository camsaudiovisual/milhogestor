import { Seguranca } from "./seguranca"
import { DEMO } from "@/lib/rotas"
import { useRef, useState } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon, CheckmarkCircle02Icon, Download01Icon, Image01Icon, InformationCircleIcon, Logout01Icon, Refresh01Icon, SmartPhone01Icon, Upload01Icon } from "@hugeicons/core-free-icons"
import { GESTAO, LAVOURA, menuDaConta } from "@/components/casca"
import type { ItemDeMenu } from "@/components/casca"
import { Detalhes } from "@/components/detalhes"
import { IconeDoEnvio, situacaoDoEnvio } from "@/components/envio"
import { Formulario } from "@/components/formulario"
import { LevarRegistros } from "@/components/levar-registros"
import { Vazio } from "@/components/lista"
import { Marca } from "@/components/marca"
import { Pagina } from "@/components/pagina"
import { Aparencia } from "@/components/tema"
import { AvisosDoCelular } from "@/components/avisos"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { BotaoLink } from "@/components/botao-link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { descartar, salvar, sincronizar, useArmazem, useDados } from "@/dados/armazem"
import { criarBackup, criarBackupComFotos, prepararRestauracao } from "@/dados/backup"
import { excluirConta, sair, useConta, verificarAtualizacao, VERSAO_DOS_TERMOS } from "@/dados/conta"
import type { Gravavel } from "@/dados/local"
import { comEmail, comGoogle, supabase, url as servidor } from "@/dados/supabase"
import { alertas, planoAtual } from "@/dominio/calculos"
import { dataBR, dinheiro, hoje, paraCampo, plural } from "@/dominio/formato"
import { NOVIDADES, VERSAO } from "@/dominio/novidades"
import type { Plano as TipoPlano } from "@/dominio/tipos"
import { baixarArquivo } from "@/lib/arquivos"
import { useInstalacao } from "@/lib/instalar"
import { INICIO_APP, Link } from "@/lib/rotas"
import { COMERCIAL, CONTATO, PLAY, PRECO, RESPONSAVEL } from "@/lib/distribuicao"
import { Comprar, Suporte } from "./oferta"
import { ANDROID } from "@/lib/android"
import { ListaDeAlertas } from "./painel"

// Menu "Mais" (celular) ------------------------------------------------------------

function Grupo({ titulo, itens }: { titulo: string; itens: ItemDeMenu[] }) {
  return (
    <section className="menu-grupo">
      <h2 className="mb-2 px-1 text-lg font-bold">{titulo}</h2>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {itens.map(({ rota, nome, icone }) => (
            <li key={rota}>
              <Link para={rota} className="flex min-h-14 items-center gap-4 px-4 font-semibold hover:bg-secondary/60 focus-visible:-outline-offset-3 active:bg-secondary">
                <HugeiconsIcon icon={icone} strokeWidth={2} className="size-6 shrink-0 text-folha" aria-hidden="true" />
                <span className="flex-1">{nome}</span>
                <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

export function BotaoDeInstalar() {
  const instalar = useInstalacao()
  if (ANDROID || !instalar) return null
  return (
    <Button variant="outline" onClick={() => void instalar()}>
      <HugeiconsIcon icon={SmartPhone01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Instalar no aparelho
    </Button>
  )
}

export function Mais() {
  const { usuario } = useConta()
  const { local } = useArmazem()
  return (
    <Pagina titulo="Mais">
      <div className="flex flex-col gap-5">
        <Grupo titulo="Lavoura" itens={LAVOURA} />
        <Grupo titulo="Gestão" itens={GESTAO} />
        {!DEMO && <Grupo titulo={local ? usuario?.email ?? "Perfil" : "Conta"} itens={menuDaConta(local)} />}
        <Aparencia />
        <AvisosDoCelular />
        <BotaoDeInstalar />
        {!ANDROID && !DEMO && <BotaoLink variant="outline" para="/">Voltar à página inicial</BotaoLink>}
        {!DEMO && <BotaoDeSair />}
        <Link para="/novidades" className="flex min-h-11 items-center justify-center text-sm font-medium text-muted-foreground underline underline-offset-4">
          Versão {versaoInstalada()}, ver novidades
        </Link>
      </div>
    </Pagina>
  )
}

export function Alertas() {
  const itens = alertas(useDados())
  return (
    <Pagina titulo="Alertas" voltarPara={INICIO_APP} estreita>
      {itens.length ? (
        <Card className="py-0">
          <CardContent>
            <ListaDeAlertas itens={itens} />
          </CardContent>
        </Card>
      ) : (
        <Vazio icone={CheckmarkCircle02Icon} titulo="Nenhum alerta" texto="Atrasos, estoque baixo e colheitas próximas aparecem aqui." />
      )}
    </Pagina>
  )
}

// Envio ------------------------------------------------------------------------------

const NOMES: Record<Gravavel, [nome: string, rota: string | null]> = {
  perfis: ["Meu perfil", "/perfil"],
  fazendas: ["Fazenda", "/fazendas"],
  safras: ["Safra", "/safras"],
  insumos: ["Insumo", "/insumos"],
  talhoes: ["Talhão", "/talhoes"],
  plantios: ["Plantio", "/plantios"],
  diario: ["Diário de campo", "/diario"],
  despesas: ["Despesa", "/despesas"],
  acompanhamentos: ["Estágio da lavoura", "/lavoura"],
  colheitas: ["Colheita", "/colheitas"],
  vendas: ["Venda", "/vendas"],
}

const versaoInstalada = () => window.MilhoGestor?.versao() ?? VERSAO

function VersaoDoApp() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>MilhoGestor {versaoInstalada()}</CardTitle>
        <CardDescription>{PLAY ? "As atualizações são distribuídas pelo Google Play."
          : ANDROID ? "Entre na conta da compra para receber atualizações enquanto o plano estiver ativo. O Android pode pedir confirmação."
          : "As atualizações entram sozinhas quando você sai do app."}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <BotaoLink variant="outline" para="/novidades">Ver novidades</BotaoLink>
        {ANDROID && !PLAY && (
          <Button variant="outline" onClick={() => void verificarAtualizacao().catch(() =>
            toast.add({ type: "error", title: "Não foi possível conferir a sessão. Verifique a conexão e tente de novo." }))}>
            <HugeiconsIcon icon={Refresh01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
            Verificar atualização
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

const MUDANCAS = { novo: "Novo", melhor: "Melhorou", corrigido: "Corrigido" } as const

export function Novidades() {
  return (
    <Pagina titulo="Novidades" voltarPara="/mais" estreita>
      <div className="flex flex-col gap-4">
        {NOVIDADES.map((v) => (
          <Card key={v.versao}>
            <CardHeader>
              <CardTitle className="flex flex-wrap justify-between gap-x-3">
                Versão {v.versao}
                <span className="text-base font-normal text-muted-foreground tabular-nums">{dataBR(v.data)}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {(["novo", "melhor", "corrigido"] as const).map((tipo) => v[tipo] && (
                <section key={tipo}>
                  <h3 className="font-semibold text-primary">{MUDANCAS[tipo]}</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-muted-foreground">
                    {v[tipo].map((m) => <li key={m}>{m}</li>)}
                  </ul>
                </section>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </Pagina>
  )
}

export function Envio() {
  const armazem = useArmazem()
  if (armazem.local) return (
    <Pagina titulo={ANDROID ? "Dados e atualizações" : "Dados neste aparelho"} voltarPara="/mais" estreita>
      <div className="flex flex-col gap-4">
        <VersaoDoApp />
        <Card>
          <CardHeader>
            <CardTitle>Armazenamento local</CardTitle>
            <CardDescription>{ANDROID ? "Desinstalar o app apaga os registros e as fotos." : "Os registros e as fotos ficam só neste navegador. Limpar os dados dele apaga tudo. Baixe um backup para guardar uma cópia dos registros."}</CardDescription>
          </CardHeader>
          <CardContent><BotaoLink variant="outline" para="/perfil">Abrir perfil e backup</BotaoLink></CardContent>
        </Card>
      </div>
    </Pagina>
  )
  const envio = situacaoDoEnvio(armazem)
  const semRede = armazem.conexao === "sem_conexao" && !navigator.onLine
  const nome = (tabela: Gravavel, id: string) => {
    const linha = (armazem.dados[tabela] as { id: string; nome?: string; descricao?: string }[]).find((l) => l.id === id)
    return [NOMES[tabela][0], linha?.nome ?? linha?.descricao].filter(Boolean).join(": ")
  }
  return (
    <Pagina titulo={ANDROID ? "Dados e atualizações" : "Envio"} voltarPara={INICIO_APP} estreita>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <p className="flex items-center gap-3 text-lg font-semibold [&_svg]:size-7 [&_svg]:shrink-0 [&_svg]:text-folha" role="status">
            <IconeDoEnvio />
            {envio.texto}
          </p>
          <p className="text-muted-foreground">
            Tudo o que você registra fica guardado no aparelho e é enviado sozinho quando há internet.
            {armazem.atualizadoEm && ` Última atualização: ${new Date(armazem.atualizadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.`}
          </p>
          <Button variant="outline" disabled={armazem.sincronizando || semRede} onClick={() => void sincronizar({ baixar: true })}>
            {armazem.sincronizando ? <Spinner data-icon="inline-start" /> : <HugeiconsIcon icon={Refresh01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />}
            {semRede ? "Aguardando conexão" : "Enviar e atualizar agora"}
          </Button>
        </CardContent>
      </Card>
      {(armazem.pendentes.length > 0 || armazem.fotosPendentes > 0) && (
        <Card className="mt-4 gap-0 py-0">
          <ul className="divide-y">
            {armazem.pendentes.map((p) => (
              <li key={p.chave} className="flex flex-col gap-2 px-4 py-3 leading-snug">
                <p className="font-semibold break-words">
                  {nome(p.tabela, p.id)}
                  {p.acao === "apagar" && " (apagado)"}
                </p>
                {p.desfazer ? (
                  <p className="text-muted-foreground">Vai ser desfeito quando houver internet</p>
                ) : p.erro ? (
                  <>
                    <p className="text-destructive">{p.erro}</p>
                    <div className="flex flex-wrap gap-2">
                      {p.acao === "salvar" && (
                        <BotaoLink size="sm" variant="outline" para={p.tabela === "perfis" ? "/perfil" : `${NOMES[p.tabela][1]}/${p.id}`}>
                          Abrir registro
                        </BotaoLink>
                      )}
                      <Button size="sm" variant="destructive" onClick={() => void descartar(p)}>
                        Descartar mudança
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground">Esperando envio</p>
                )}
              </li>
            ))}
            {armazem.fotosPendentes > 0 && <li className="px-4 py-3 font-semibold">{plural(armazem.fotosPendentes, "foto esperando envio", "fotos esperando envio")}</li>}
          </ul>
        </Card>
      )}
      <div className="mt-4"><VersaoDoApp /></div>
    </Pagina>
  )
}

// Perfil -------------------------------------------------------------------------------

function BotaoDeSair() {
  const armazem = useArmazem()
  const { fila } = situacaoDoEnvio(armazem)
  const [aberto, setAberto] = useState(false)
  const [saindo, setSaindo] = useState(false)
  if (armazem.local) return (
    <Button type="button" variant="outline" onClick={() => void sair()}>
      <HugeiconsIcon icon={Logout01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
      Trocar de perfil
    </Button>
  )

  // Com sinal fraco, avisar o servidor demora. O botão mostra que a saída está em andamento.
  function confirmar() {
    setSaindo(true)
    return sair().finally(() => setSaindo(false))
  }
  async function pedir() {
    if (!fila) return confirmar()
    setSaindo(true)
    await sincronizar()
    setSaindo(false)
    setAberto(true)
  }
  return (
    <>
      <Button variant="outline" disabled={saindo} onClick={() => void pedir()}>
        {saindo ? <Spinner data-icon="inline-start" /> : <HugeiconsIcon icon={Logout01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />}
        Sair da conta
      </Button>
      <AlertDialog open={aberto} onOpenChange={setAberto}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{fila ? "Sair sem enviar?" : "Sair da conta?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {fila
                ? `${plural(fila, "registro ainda não foi enviado", "registros ainda não foram enviados")}. Se você sair agora, isso se perde.`
                : "Tudo já foi enviado. Os dados saem deste aparelho e voltam quando você entrar de novo."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar no app</AlertDialogCancel>
            <AlertDialogAction variant={fila ? "destructive" : "default"} onClick={() => void confirmar()}>
              {fila ? "Sair e perder" : "Sair"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function ExcluirConta({ id, email }: { id: string; email: string }) {
  const [aberto, definirAberto] = useState(false)
  const [texto, setTexto] = useState("")
  const [codigo, setCodigo] = useState("")
  const [senha, setSenha] = useState("")
  const [falha, setFalha] = useState("")
  const porEmail = useConta().usuario?.porEmail
  const [excluindo, setExcluindo] = useState(false)
  const { local } = useArmazem()
  function setAberto(abrir: boolean) {
    if (excluindo) return
    setTexto("")
    setCodigo("")
    setSenha("")
    setFalha("")
    definirAberto(abrir)
  }
  async function confirmar() {
    setExcluindo(true)
    try {
      await excluirConta(id, porEmail ? senha : undefined, codigo)
      toast.add({ type: "success", title: local ? "Dados do perfil apagados" : "Conta excluída" })
    } catch (e) {
      setFalha((e as Error).message)
    }
    setExcluindo(false)
  }
  return (
    <>
      <Button variant="destructive" onClick={() => setAberto(true)}>
        {local ? "Apagar este perfil" : "Excluir minha conta"}
      </Button>
      <AlertDialog open={aberto} onOpenChange={setAberto}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{local ? "Apagar este perfil?" : "Excluir sua conta?"}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {local ? "Você vai apagar o perfil" : "Você vai apagar a conta de"} {email}, as fazendas, os registros e as fotos. Não dá para desfazer. Para guardar uma cópia, baixe antes o backup com fotos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="confirmar-exclusao">Digite EXCLUIR para confirmar</FieldLabel>
            <Input id="confirmar-exclusao" value={texto} disabled={excluindo} autoComplete="off" autoCapitalize="characters" onChange={(e) => setTexto(e.target.value)} />
          </Field>
          {porEmail && (
            <Field>
              <FieldLabel htmlFor="senha-exclusao">Senha atual</FieldLabel>
              <Input id="senha-exclusao" type="password" value={senha} disabled={excluindo} autoComplete="current-password"
                onChange={(e) => { setSenha(e.target.value); setFalha("") }} />
            </Field>
          )}
          {!local && (
            <Field>
              <FieldLabel htmlFor="codigo-exclusao">Código do autenticador, se ativado</FieldLabel>
              <Input id="codigo-exclusao" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={codigo}
                disabled={excluindo} onChange={(e) => { setCodigo(e.target.value.replace(/\s/g, "")); setFalha("") }} />
            </Field>
          )}
          {falha && <p role="alert" className="text-destructive">{falha}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindo}>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={texto.trim().toUpperCase() !== "EXCLUIR" || (!!porEmail && !senha) || excluindo} onClick={() => void confirmar()}>
              {excluindo && <Spinner data-icon="inline-start" />}
              {local ? "Apagar perfil" : "Excluir conta"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function Backup({ id }: { id: string }) {
  const dados = useDados()
  const entrada = useRef<HTMLInputElement>(null)
  const [copia, setCopia] = useState<Awaited<ReturnType<typeof prepararRestauracao>> | null>(null)
  const [restaurando, setRestaurando] = useState(false)
  const [juntando, setJuntando] = useState(false)
  async function baixar() {
    try {
      await baixarArquivo(criarBackup(dados, id), `milhogestor-backup-${hoje()}.json`)
      toast.add({ type: "success", title: "Backup baixado", description: ANDROID ? "Salvo na pasta escolhida." : "Está nos downloads do aparelho." })
    } catch (erro) {
      if ((erro as Error).name !== "AbortError") toast.add({ type: "error", title: "Não foi possível salvar o backup" })
    }
  }
  async function baixarComFotos() {
    setJuntando(true)
    try {
      const { partes, faltaram } = await criarBackupComFotos(dados, id)
      for (const [i, parte] of partes.entries())
        await baixarArquivo(parte, `milhogestor-backup-com-fotos-${hoje()}${partes.length > 1 ? `-parte-${i + 1}-de-${partes.length}` : ""}.zip`)
      toast.add({
        type: faltaram ? "warning" : "success",
        title: faltaram ? `${plural(faltaram, "foto ficou", "fotos ficaram")} fora do backup` : "Backup com fotos baixado",
        description: faltaram ? "Conecte à internet para buscar as fotos que não estão neste aparelho e baixe de novo." : partes.length > 1 ? `São ${partes.length} arquivos. Para recuperar tudo, restaure um de cada vez.` : undefined,
      })
    } catch (erro) {
      console.error(erro)
      if ((erro as Error).name !== "AbortError") toast.add({ type: "error", title: "Não foi possível salvar o backup" })
    }
    setJuntando(false)
  }
  async function restaurar(arquivo: File | undefined) {
    if (!arquivo) return
    try {
      setCopia(await prepararRestauracao(arquivo, id))
    } catch (e) {
      toast.add({ type: "error", title: "Backup não restaurado", description: (e as Error).message })
    }
  }
  async function confirmar() {
    if (!copia || restaurando) return
    setRestaurando(true)
    try {
      await copia.aplicar()
      toast.add({ type: "success", title: "Backup restaurado", description: plural(copia.total, "registro recuperado", "registros recuperados") })
    } catch (e) {
      toast.add({ type: "error", title: "Backup não restaurado", description: (e as Error).message })
    } finally {
      setCopia(null)
      setRestaurando(false)
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Seus dados</CardTitle>
        <CardDescription>Baixe uma cópia do perfil e dos registros da lavoura. O backup com fotos demora mais e ocupa mais espaço.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={baixar}>
          <HugeiconsIcon icon={Download01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
          Baixar backup
        </Button>
        <Button variant="outline" disabled={juntando} onClick={() => void baixarComFotos()}>
          {juntando ? <Spinner data-icon="inline-start" /> : <HugeiconsIcon icon={Image01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />}
          {juntando ? "Juntando as fotos" : "Baixar com fotos"}
        </Button>
        <Button variant="outline" onClick={() => entrada.current?.click()}>
          <HugeiconsIcon icon={Upload01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
          Restaurar backup
        </Button>
        <input ref={entrada} type="file" accept=".json,.zip,application/json,application/zip" className="hidden" aria-label="Arquivo de backup" onChange={(e) => { void restaurar(e.target.files?.[0]); e.target.value = "" }} />
        <AlertDialog open={!!copia} onOpenChange={(aberto) => { if (!aberto && !restaurando) setCopia(null) }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Restaurar os registros?</AlertDialogTitle>
              <AlertDialogDescription>
                O backup tem {plural(copia?.total ?? 0, "registro", "registros")}{copia && copia.fotos > 0 && ` e ${plural(copia.fotos, "foto", "fotos")}`}. Onde houver duas versões, a do arquivo vai substituir a atual. Os demais registros ficam como estão.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={restaurando}>Cancelar</AlertDialogCancel>
              <AlertDialogAction disabled={restaurando} onClick={() => void confirmar()}>
                {restaurando && <Spinner data-icon="inline-start" />}
                Restaurar registros
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}

export function Perfil() {
  const { local } = useArmazem()
  const { usuario } = useConta()
  const perfil = useDados().perfis[0]
  if (!perfil) return <Pagina titulo="Meu perfil" voltarPara="/mais" estreita>{null}</Pagina>
  return (
    <Formulario
      titulo="Meu perfil"
      voltarPara="/mais"
      inicial={{ nome: perfil.nome, telefone: perfil.telefone ?? "", peso_saca_kg: paraCampo(perfil.peso_saca_kg) }}
      campos={() => [
        { nome: "nome", rotulo: "Nome", tipo: "texto", obrigatorio: true },
        { nome: "telefone", rotulo: "Celular", tipo: "texto" },
        { nome: "peso_saca_kg", rotulo: "Peso da saca", tipo: "numero", obrigatorio: true, positivo: true, maximo: 1000, comum: [40, 70], unidade: "kg", ajuda: "Vale para as próximas colheitas. As já lançadas não mudam." },
      ]}
      gravar={(lido) => salvar("perfis", { ...perfil, ...(lido as Pick<typeof perfil, "nome" | "telefone" | "peso_saca_kg">) })}
      avisoDeSalvo="Perfil salvo"
    >
      <div className="mt-4 flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Acesso</CardTitle>
            <CardDescription className="break-words">{usuario?.email}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <BotaoDeInstalar />
            {!DEMO && !local && usuario && <Seguranca key={usuario.id} />}
            {!DEMO && <BotaoDeSair />}
          </CardContent>
        </Card>
        <Aparencia />
        <LevarRegistros />
        {usuario && <Backup key={usuario.id} id={usuario.id} />}
        <Card>
          <CardHeader>
            <CardTitle>Privacidade</CardTitle>
            {perfil.termos_aceitos_em && <CardDescription>Você aceitou a política em {dataBR(perfil.termos_aceitos_em)}.</CardDescription>}
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <BotaoLink variant="outline" para="/privacidade">
              Ler a política de privacidade
            </BotaoLink>
            <BotaoLink variant="outline" para="/termos">Termos de uso</BotaoLink>
            {usuario && <ExcluirConta key={usuario.id} id={usuario.id} email={usuario.email} />}
          </CardContent>
        </Card>
      </div>
    </Formulario>
  )
}

// Plano ------------------------------------------------------------------------------------

const limite = (n: number | null, um: string, varios: string) => (n == null ? `${varios[0].toUpperCase()}${varios.slice(1)} sem limite` : `Até ${plural(n, um, varios)}`)
const SITUACAO = { teste: "Em teste", ativa: "Ativo", atrasada: "Pagamento atrasado", cancelada: "Cancelado" }

function BaixarAndroid({ conta }: { conta: string }) {
  const [ocupado, mudar] = useState(false)
  const [erro, avisar] = useState("")
  async function baixar() {
    if (ocupado) return
    mudar(true)
    avisar("")
    try {
      const { data, error } = await supabase.auth.getSession()
      const entrar = "Entre na conta novamente para baixar o aplicativo."
      const indisponivel = "O download está indisponível agora. Tente novamente mais tarde."
      if (error || !servidor || data.session?.user.id !== conta) throw new Error(entrar)
      const resposta = await fetch(new URL("/android/download", servidor), {
        headers: { Authorization: "Bearer " + data.session.access_token },
        credentials: "omit", cache: "no-store", redirect: "error",
      })
      if (resposta.status === 401) throw new Error(entrar)
      if (resposta.status === 403) throw new Error("Confira se a compra do plano Produtor está confirmada e dentro do prazo.")
      if (resposta.status === 429) throw new Error("Aguarde um minuto antes de baixar novamente.")
      if (!resposta.ok || resposta.headers.get("content-type") !== "application/vnd.android.package-archive") throw new Error(indisponivel)
      const arquivo = await resposta.blob()
      if (!arquivo.size) throw new Error(indisponivel)
      await baixarArquivo(arquivo, "MilhoGestor.apk")
    } catch (e) {
      avisar(e instanceof TypeError ? "Confira a conexão e tente baixar novamente." : (e as Error).message)
    } finally {
      mudar(false)
    }
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <Button disabled={ocupado} onClick={() => void baixar()}>
        <HugeiconsIcon icon={Download01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />
        {ocupado ? "Preparando download…" : "Baixar para Android"}
      </Button>
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    </div>
  )
}

const PLANOS_PADRAO: TipoPlano[] = [
  { id: "basico", nome: "Básico", ordem: 1, max_fazendas: null, max_talhoes: null, preco_mensal: null },
  { id: "produtor", nome: "Produtor", ordem: 2, max_fazendas: 3, max_talhoes: 30, preco_mensal: null },
  { id: "profissional", nome: "Profissional", ordem: 3, max_fazendas: null, max_talhoes: null, preco_mensal: null },
]

export function Plano() {
  const d = useDados()
  const { local } = useArmazem()
  const assinatura = d.assinaturas[0]
  const planos = local && d.planos.length <= 1 ? PLANOS_PADRAO : d.planos
  const plano = planoAtual({ ...d, planos })
  const contratado = planos.find((p) => p.id === assinatura?.plano_id) ?? plano
  const vencido = Boolean(assinatura?.vence_em && assinatura.vence_em < hoje())
  const vendendo = PRECO > 0 && assinatura?.vendas_ativas === true
  const emAnalise = d.pagamentos.some((p) => p.situacao === "pendente")
  const uso = (n: number, max: number | null | undefined) => (max == null ? `${n}, sem limite` : `${n} de ${max}`)
  return (
    <Pagina titulo="Meu plano" voltarPara="/mais">
      <div className="flex flex-col gap-4">
        {local && (
          <Alert>
            <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} aria-hidden="true" />
            <AlertTitle>Fazenda de exemplo</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              Você está visualizando os dados fictícios. Crie uma conta para salvar sua lavoura na nuvem e acompanhar seu plano.
              <BotaoLink size="sm" para="/criar-conta">Criar conta</BotaoLink>
            </AlertDescription>
          </Alert>
        )}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Plano {contratado?.nome}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {contratado !== plano && (
              <Alert>
                <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} aria-hidden="true" />
                <AlertTitle>Agora valem os limites do plano {plano?.nome}</AlertTitle>
                <AlertDescription>O que você já cadastrou continua aqui.</AlertDescription>
              </Alert>
            )}
            <Detalhes
              itens={[
                ["Situação", !assinatura ? "Ativo" : vencido && assinatura.situacao !== "cancelada" ? "Vencido" : SITUACAO[assinatura.situacao]],
                ["Vencimento", assinatura?.vence_em ? dataBR(assinatura.vence_em) : "Não vence"],
                ["Fazendas", uso(d.fazendas.length, plano?.max_fazendas)],
                ["Talhões", uso(d.talhoes.length, plano?.max_talhoes)],
              ]}
            />
          </CardContent>
        </Card>
        <h2 className="mt-2 text-lg font-semibold">Planos</h2>
        <div className="grid gap-4 @3xl/app:grid-cols-3">
          {planos.filter((p) => !COMERCIAL || p.id !== "profissional" || p === contratado).sort((a, b) => a.ordem - b.ordem).map((p) => (
            <Card key={p.id} size="sm" className={p === contratado ? "ring-2 ring-primary" : undefined}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  {p.nome}
                  {p === plano && <Badge>Seu plano</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-1">
                <p>{limite(p.max_fazendas, "fazenda", "fazendas")}</p>
                <p>{limite(p.max_talhoes, "talhão", "talhões")}{COMERCIAL && p.max_talhoes != null && " no total"}</p>
                {!PLAY && (p.id === "basico" || vendendo) && <p className="mt-2 font-semibold">{p.id === "basico" ? "Grátis" : p.preco_mensal == null ? "Preço a definir" : `${dinheiro(p.preco_mensal)} por 30 dias`}</p>}
                {vendendo && p.id === "produtor" && plano?.id === "basico" && assinatura && !emAnalise &&
                  (p.preco_mensal != null && Math.round(p.preco_mensal * 100) === PRECO
                    ? <Comprar conta={assinatura.id} />
                    : <p>Oferta indisponível. Confira a sincronização antes de tentar novamente.</p>)}
              </CardContent>
            </Card>
          ))}
        </div>
        {!COMERCIAL && <p className="text-muted-foreground">O pagamento pelo app ainda não está disponível. Nada é cobrado.</p>}
        {COMERCIAL && plano?.id === "produtor" && <p role="status">Plano Produtor ativo. Não há renovação automática.</p>}
        {COMERCIAL && !ANDROID && assinatura?.android_liberado === true && plano?.id === "produtor" && (
          <Card>
            <CardHeader>
              <CardTitle>Aplicativo Android</CardTitle>
              <CardDescription>Compra confirmada. Use esta conta no app para receber atualizações durante a vigência do plano.</CardDescription>
            </CardHeader>
            <CardContent>
              <BaixarAndroid conta={assinatura.id} />
            </CardContent>
          </Card>
        )}
        {COMERCIAL && emAnalise && (
          <div className="space-y-3">
            <p role="status">Há um pagamento em análise. Não pague novamente. Aguarde a confirmação ou fale com o suporte.</p>
            <Button variant="outline" onClick={() => void sincronizar({ baixar: true })}>Atualizar dados</Button>
          </div>
        )}
        {COMERCIAL && !ANDROID && !vendendo && plano?.id === "basico" && !emAnalise && (
          <p role="status">Novas compras estão pausadas. Você pode continuar usando o plano Básico grátis.</p>
        )}
        {COMERCIAL && <Suporte />}
        {d.pagamentos.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Pagamentos</CardTitle>
            </CardHeader>
            <CardContent>
              {COMERCIAL ? d.pagamentos.map((p) => (
                <div className="border-b py-3 last:border-0" key={p.id}>
                  <p className="font-semibold">{dinheiro(p.valor)} · {{ pendente: "Em análise", pago: "Pago", cancelado: "Cancelado" }[p.situacao]}</p>
                  {p.pago_em && <p>Pagamento em {new Date(p.pago_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>}
                  {p.situacao === "pago" && <p>Válido até {dataBR(p.vencimento)}</p>}
                  <p className="mt-1 text-sm break-all">Referência do pedido <span className="select-all">{p.id}</span></p>
                </div>
              )) : <Detalhes itens={d.pagamentos.map((p) => [`${dataBR(p.vencimento)}, ${{ pendente: "em aberto", pago: "pago", cancelado: "cancelado" }[p.situacao]}`, dinheiro(p.valor)])} />}
            </CardContent>
          </Card>
        )}
      </div>
    </Pagina>
  )
}

// Privacidade ----------------------------------------------------------------------------------

const Topico = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="mt-6">
    <h2 className="text-lg font-semibold">{titulo}</h2>
    <div className="mt-1.5 flex flex-col gap-2">{children}</div>
  </section>
)


function TempoEVoz() {
  return (
    <>
      {!COMERCIAL && <p>Para mostrar a previsão do tempo, o app envia ao Open-Meteo o nome do município da fazenda e a localização aproximada dele. Se você tocar em Usar minha localização, o app envia a do aparelho, arredondada para cerca de 1 km. Ela fica guardada só no aparelho, e Usar o município da fazenda a apaga. O Open-Meteo também recebe o endereço IP da conexão.</p>}
      <p>Ao registrar por voz, quem transforma a fala em texto é o {ANDROID ? "serviço de voz do celular, em geral o do Google" : "navegador"}, que pode enviar o áudio para a empresa responsável por ele. O MilhoGestor recebe só o texto e não guarda o áudio.</p>
      {ANDROID && <p>Os avisos no celular são montados e guardados no próprio aparelho.</p>}
    </>
  )
}

export function Privacidade() {
  const { situacao } = useConta()
  const destinoVoltar = situacao === "dentro" ? INICIO_APP : "/"
  const local = import.meta.env.MODE === "teste"
  const hospedagem = !COMERCIAL && !ANDROID && (
    <p>{import.meta.env.MODE === "demonstracao" ? "O GitHub" : "A Cloudflare"} hospeda este site. A hospedagem recebe o endereço IP da conexão.</p>
  )
  if (!comGoogle) return (
    <main className="mx-auto max-w-2xl px-5 py-8 leading-relaxed">
      <Marca className="text-2xl" />
      <h1 className="mt-6 text-2xl font-bold">Política de privacidade</h1>
      <Topico titulo="Dados no aparelho">
        {ANDROID ? <>
          <p>Esta versão de teste salva perfil, registros e fotos no celular, sem sincronização na nuvem. Quem tiver acesso ao app pode abrir os dois perfis. Use dados fictícios.</p>
          <p>Em Meu perfil você pode salvar um backup, com ou sem as fotos, ou apagar o perfil. Desinstalar o app apaga os dois perfis. Cópias exportadas ficam onde você as salvou.</p>
        </> : <p>A fazenda de exemplo contém dados fictícios e serve apenas para consulta. Os relatórios e as planilhas que você baixar ficam onde você os salvar.</p>}
      </Topico>
      <Topico titulo={ANDROID ? "Atualizações e compartilhamento" : "Hospedagem e compartilhamento"}>
        {hospedagem}
        {!COMERCIAL && <p>O app busca o preço do milho no site do CEPEA e no GitHub. Esses serviços recebem o endereço IP da conexão. Nenhum registro da lavoura é enviado a eles.</p>}
        <TempoEVoz />
        <p>Você escolhe os arquivos que importa e o destino de cada relatório compartilhado.</p>
      </Topico>
      <BotaoLink className="mt-6" para={destinoVoltar}>Voltar ao início</BotaoLink>
    </main>
  )
  return (
    <main className="mx-auto max-w-2xl px-[min(1.25rem,20px)] py-8 leading-relaxed wrap-anywhere">
      <Link para="/" className="inline-block">
        <Marca className="text-[min(1.5rem,10vw)]" />
      </Link>
      <h1 className="mt-6 text-[min(1.875rem,13vw)] leading-tight font-bold">Política de privacidade</h1>
      <p className="mt-2 text-muted-foreground">Versão {VERSAO_DOS_TERMOS}{local && ". Esta é uma demonstração local. Use dados fictícios."}</p>
      <Topico titulo="Quem responde pelos seus dados">
        {RESPONSAVEL && CONTATO ? (
          <p className="break-words">
            {RESPONSAVEL}. Para falar sobre privacidade, escreva para {CONTATO}.
          </p>
        ) : (
          <p>O responsável e o contato ainda não foram informados.</p>
        )}
      </Topico>
      <Topico titulo="Quais dados guardamos">
        <p>Guardamos seu nome, e-mail, celular opcional e a data de aceite desta política. Também guardamos as fazendas, os talhões, os plantios, o diário, as fotos, os insumos, as despesas e as colheitas que você registra.</p>
        <p>Se você entrar com o Google, recebemos dele seu nome e seu e-mail. Não recebemos sua senha nem guardamos sua foto de perfil.</p>
        {comEmail && <p>No cadastro com senha, o servidor do MilhoGestor encaminha seu e-mail e sua senha ao Firebase Authentication, do Google. Esse serviço verifica sua identidade e envia os links de confirmação e recuperação. O MilhoGestor não guarda sua senha. Enquanto você confirma o e-mail, vinculamos a data e a versão do aceite ao cadastro por meio de um identificador codificado. Esse vínculo expira em sete dias. A fazenda e as fotos ficam fora do Firebase.</p>}
        {!ANDROID && <p>Ao continuar a partir do simulador, o navegador guarda os três valores nesta aba para uso por 30 minutos. Você escolhe se quer usá-los no cadastro da primeira fazenda. Os números da simulação não são enviados durante o login.</p>}
        <p>Para proteger a conta, registramos o identificador interno, o horário e a ação em eventos de acesso, exclusão e mudança de plano. Se ativar a verificação em duas etapas, guardamos a chave do autenticador cifrada e um resumo do código de recuperação.</p>
        <p>As fotos são reduzidas no aparelho antes do envio, e a localização gravada pela câmera é removida.</p>
      </Topico>
      <Topico titulo="Para que usamos">
        <p>Usamos esses dados para você entrar na conta, organizar a safra, acompanhar os custos e gerar relatórios.</p>
        {COMERCIAL && <p>Usamos os dados necessários para prestar o serviço contratado, atender pedidos de suporte e cumprir obrigações legais. O provedor do site recebe o endereço IP e informações técnicas da conexão. Ao abrir um atendimento externo, o canal escolhido recebe os dados que você enviar.</p>}
        {!COMERCIAL && <p>O app busca o preço do milho no site do CEPEA e no GitHub, que recebem o endereço IP da conexão. Nenhum registro seu vai para lá.</p>}
        {COMERCIAL && <p>Para administrar o plano, guardamos o identificador do pedido, valor, datas, versão dos termos e situação do pagamento. O Mercado Pago processa a transação e pode enviar os detalhes ao servidor para conferência. Não armazenamos o número do cartão nem o código de segurança.</p>}
        <TempoEVoz />
      </Topico>
      <Topico titulo="Quem pode ver">
        <p>Cada produtor vê os registros da própria conta. Quem administra o servidor pode ter acesso aos dados. Em aparelho compartilhado, confira se tudo foi enviado e saia da conta após o uso.</p>
      </Topico>
      <Topico titulo="Onde ficam">
        {comEmail && <p>O Firebase Authentication processa os dados de acesso por e-mail e senha e pode armazená-los fora do Brasil.</p>}
        <p>O {ANDROID ? "aplicativo" : "navegador"} guarda uma cópia no aparelho para você trabalhar sem internet. {local
          ? "Nesta demonstração, os registros e as fotos vão para o computador que está rodando o MilhoGestor."
          : "A Cloudflare hospeda as contas, os registros e as fotos. Eles podem ficar em servidores fora do Brasil."}</p>
      </Topico>
      <Topico titulo="Uso sem conta">
        {ANDROID ? (
          <p>A fazenda de exemplo e o perfil Meus registros ficam só no aparelho. Se você entrar em uma conta e tocar em Levar para a conta, o app envia para ela uma cópia de Meus registros, com as fotos. Quem tiver acesso ao app pode abrir os dois. Desinstalar o app apaga esses perfis.</p>
        ) : (
          <>
            <p>No site, a fazenda de exemplo usa dados fictícios e permite apenas consulta. Para registrar sua lavoura, entre na sua conta.</p>
            <p>Se você escolher “Começar com essa safra”, poderá usar a simulação nesta aba por até 30 minutos. Os valores só vão para a conta ao salvar o cadastro.</p>
          </>
        )}
        {ANDROID && !PLAY && <p>Para buscar e baixar atualizações, o app usa sua sessão no servidor do MilhoGestor. Ele confere se a compra está confirmada e dentro do prazo.</p>}
        {hospedagem}
      </Topico>
      <Topico titulo="Por quanto tempo">
        {comEmail && <p>Ao excluir a conta com senha, o MilhoGestor também exclui o cadastro de acesso no Firebase. Se você iniciou o cadastro sem confirmar o e-mail, pode receber ajuda pelo contato de privacidade.</p>}
        <p>Os registros ficam no servidor enquanto a conta existir. A exclusão remove a conta, os registros e as fotos. Cópias de segurança, arquivos baixados e outros aparelhos podem conservar dados após a exclusão.</p>
      </Topico>
      <Topico titulo="Seus direitos">
        <p>Em "Meu perfil" você corrige seus dados, baixa o perfil, os registros e as fotos ou exclui a conta. A exclusão não pode ser desfeita.</p>
        <Link className="inline-flex min-h-12 items-center font-semibold text-primary underline" para="/excluir-conta">Como excluir a conta sem o aplicativo</Link>
        <p>Você também pode perguntar quais dados temos e com quem são compartilhados, e reclamar na Autoridade Nacional de Proteção de Dados (ANPD).</p>
      </Topico>
      <BotaoLink variant="outline" className="mt-8" para={destinoVoltar}>
        Voltar para o app
      </BotaoLink>
    </main>
  )
}
