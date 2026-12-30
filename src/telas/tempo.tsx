import { useState } from "react"
import type { CSSProperties } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import type { IconSvgElement } from "@hugeicons/react"
import {
  Alert02Icon, ArrowRight01Icon, Cancel01Icon, CheckmarkCircle02Icon, CloudAngledRainIcon, CloudAngledRainZapIcon, CloudFogIcon, CloudIcon, CloudLittleRainIcon, CloudOffIcon,
  CloudSnowIcon, Location01Icon, Moon02Icon, MoonCloudIcon, Refresh01Icon, Sun03Icon, SunCloud02Icon,
} from "@hugeicons/core-free-icons"
import { cn } from "cn"
import { BotaoLink } from "@/components/botao-link"
import { Vazio } from "@/components/lista"
import { Pagina } from "@/components/pagina"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { toast, useToastManager } from "@/components/ui/toast"
import { useDados } from "@/dados/armazem"
import { useRecorte } from "@/dados/recorte"
import { dispensarLocalizacao, ehAtual, usarMinhaLocalizacao, usarMunicipio, usePrevisao } from "@/dados/tempo"
import { condicaoDePulverizacao } from "@/dominio/campo"
import { DIAS_DA_SEMANA, dataBR, hoje, numero, semanaDe } from "@/dominio/formato"
import { condicaoDoCeu, fraseDaSemana } from "@/dominio/tempo"
import type { Ceu, Dia, Previsao } from "@/dominio/tempo"
import type { Fazenda } from "@/dominio/tipos"
import { INICIO_APP, Link } from "@/lib/rotas"

const CEU: Record<Ceu, { icone: IconSvgElement; cor: string }> = {
  limpo: { icone: Sun03Icon, cor: "text-pendente" },
  poucas: { icone: SunCloud02Icon, cor: "text-pendente" },
  nublado: { icone: CloudIcon, cor: "text-muted-foreground" },
  neblina: { icone: CloudFogIcon, cor: "text-muted-foreground" },
  garoa: { icone: CloudLittleRainIcon, cor: "text-agua" },
  chuva: { icone: CloudAngledRainIcon, cor: "text-agua" },
  frio: { icone: CloudSnowIcon, cor: "text-agua" },
  raios: { icone: CloudAngledRainZapIcon, cor: "text-agua" },
}

function IconeDoCeu({ codigo, dia = true, className }: { codigo: number; dia?: boolean; className?: string }) {
  const { ceu } = condicaoDoCeu(codigo, dia)
  const icone = dia ? CEU[ceu].icone : ceu === "limpo" ? Moon02Icon : ceu === "poucas" ? MoonCloudIcon : CEU[ceu].icone
  return <HugeiconsIcon icon={icone} strokeWidth={1.8} className={cn("shrink-0", CEU[ceu].cor, className)} aria-hidden="true" />
}

const graus = (n: number) => `${numero(n, 0)}°`
const horario = (iso: string) => {
  const quando = new Date(iso)
  const hora = quando.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  return hoje(quando) === hoje() ? `às ${hora}` : `em ${dataBR(hoje(quando))}, às ${hora}`
}
const nomeDoDia = (data: string) => (data === hoje() ? "Hoje" : DIAS_DA_SEMANA[semanaDe(data).indexOf(data)].slice(0, 3).replace(/^./, (l) => l.toUpperCase()))

/** Fazenda do filtro ou, com todas na tela, a primeira cadastrada. */
function useFazendaDoTempo() {
  const { fazendas } = useDados()
  return useRecorte().fazenda ?? fazendas[0] ?? null
}

function useLocalizar(fazenda: Fazenda | null) {
  const [localizando, setLocalizando] = useState(false)
  async function localizar() {
    setLocalizando(true)
    try {
      await usarMinhaLocalizacao(fazenda!)
    } catch (e) {
      toast.add({ type: "warning", title: (e as Error).message })
    }
    setLocalizando(false)
  }
  return { localizando, localizar }
}

/** Pergunta uma vez, no painel. A permissão do aparelho só aparece depois do toque em Usar minha localização. */
export function PedirLocalizacao() {
  // Ao voltar de um cadastro, deixe a pessoa ler a confirmação e seguir para o próximo passo.
  const { toasts } = useToastManager()
  const [adiar] = useState(() => toasts.some((aviso) => aviso.type === "success"))
  const fazenda = useFazendaDoTempo()
  const { perguntarLocalizacao } = usePrevisao(fazenda)
  const { localizando, localizar } = useLocalizar(fazenda)
  return (
    <AlertDialog open={perguntarLocalizacao && !adiar} onOpenChange={(aberto) => !aberto && dispensarLocalizacao()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Usar sua localização na previsão do tempo?</AlertDialogTitle>
          <AlertDialogDescription>
            O app busca o clima de onde você está agora, com precisão de cerca de 1 km. Se preferir, a previsão continua pelo município da fazenda{fazenda && `: ${fazenda.municipio}, ${fazenda.uf}`}.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Agora não</AlertDialogCancel>
          <AlertDialogAction disabled={localizando} onClick={() => void localizar()}>
            {localizando && <Spinner data-icon="inline-start" />}
            Usar minha localização
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Tempo de agora, no painel. Tocar abre os próximos dias. */
export function CartaoDoTempo() {
  const fazenda = useFazendaDoTempo()
  const { previsao, falha, local } = usePrevisao(fazenda)
  if (!fazenda) return null
  if (!previsao) {
    if (!falha) return <Skeleton className="h-28 rounded-2xl" />
    return (
      <Link para="/tempo" className="flex min-h-14 items-center gap-3 rounded-2xl bg-card px-4 py-3 leading-snug shadow-papel">
        <HugeiconsIcon icon={CloudOffIcon} strokeWidth={2} className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">{falha === "nao_encontrado" ? `Sem previsão para ${local}` : "A previsão do tempo aparece quando houver internet"}</span>
        <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    )
  }
  const { agora, dias } = previsao
  const atual = ehAtual(previsao)
  return (
    <Link para="/tempo" aria-label={`Previsão do tempo: ${atual ? `agora ${graus(agora.temperatura)}, ${condicaoDoCeu(agora.codigo, agora.dia).nome}` : "ver os próximos dias"}`} className="block rounded-2xl bg-card p-4 shadow-papel">
      <span className="flex items-center justify-between gap-3 text-[0.9375rem] text-muted-foreground">
        <span className="min-w-0 truncate">{local}</span>
        <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-5 shrink-0" aria-hidden="true" />
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2">
          <strong className="text-[2.75rem] leading-none font-bold tracking-tight tabular-nums">{graus(atual ? agora.temperatura : dias[0].maxima)}</strong>
          <IconeDoCeu codigo={atual ? agora.codigo : dias[0].codigo} dia={!atual || agora.dia} className="size-10" />
        </span>
        <span className="ml-auto text-right leading-snug">
          <span className="block font-semibold">{condicaoDoCeu(atual ? agora.codigo : dias[0].codigo, !atual || agora.dia).nome}</span>
          <span className="block text-[0.9375rem] text-muted-foreground">Sensação térmica: {graus(atual ? agora.sensacao : dias[0].sensacao)}</span>
          <span className="block text-[0.9375rem] font-medium text-agua">Chance de chuva hoje: {numero(dias[0].chance, 0)}%</span>
        </span>
      </span>
      {!atual && <span className="mt-2 block text-sm text-muted-foreground">Última previsão, buscada {horario(previsao.buscadaEm)}</span>}
    </Link>
  )
}

const NIVEIS = {
  boa: { titulo: "Boa hora para pulverizar", icone: CheckmarkCircle02Icon, cor: "bg-folha text-card" },
  atencao: { titulo: "Pulverize com atenção", icone: Alert02Icon, cor: "bg-milho text-tinta" },
  ruim: { titulo: "Evite pulverizar agora", icone: Cancel01Icon, cor: "bg-destructive text-card" },
}

function CondicaoDePulverizar({ previsao, local }: { previsao: Previsao; local: string }) {
  const { agora } = previsao
  const { nivel, motivos } = condicaoDePulverizacao(agora)
  const { titulo, icone, cor } = NIVEIS[nivel]
  return (
    <Card size="sm">
      <CardContent className="flex items-start gap-3 leading-snug" role="status">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-full", cor)}>
          <HugeiconsIcon icon={icone} strokeWidth={2} className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-bold">{titulo}</h2>
          {motivos.length > 0 && <p className="font-medium">{motivos.join(", ").replace(/^./, (l) => l.toUpperCase())}.</p>}
          <p className="text-[0.9375rem] text-muted-foreground">
            {local}: vento de {numero(agora.vento, 0)} km/h, umidade de {numero(agora.umidade, 0)}% e {graus(agora.temperatura)}, {horario(previsao.buscadaEm)}. Meça no talhão e siga a bula.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

/** Semáforo no lançamento de defensivo. Sem medida recente, não diz nada: palpite velho seria pior. */
export function SemaforoDePulverizacao({ fazenda }: { fazenda: Fazenda | undefined }) {
  const { previsao, local } = usePrevisao(fazenda, true)
  if (!previsao || !ehAtual(previsao)) return null
  return <div className="mb-4"><CondicaoDePulverizar previsao={previsao} local={local} /></div>
}

function LinhaDoDia({ dia, menor, maior, agora }: { dia: Dia; menor: number; maior: number; agora: number | null }) {
  const escala = Math.max(1, maior - menor)
  const parte = (t: number) => Math.min(1, Math.max(0, (t - menor) / escala))
  const [de, ate] = [parte(dia.minima), parte(dia.maxima)]
  const largura = Math.max(0.06, ate - de)
  // O degradê é o da escala toda: a mesma temperatura tem a mesma cor em todos os dias.
  const faixa: CSSProperties = { left: `${Math.min(de, 1 - largura) * 100}%`, width: `${largura * 100}%`, backgroundSize: `${100 / largura}% 100%`, backgroundPosition: `${largura < 1 ? (Math.min(de, 1 - largura) / (1 - largura)) * 100 : 0}% 0` }
  return (
    <li className="grid min-h-14 grid-cols-[2.75rem_2.75rem_2.25rem_minmax(2rem,1fr)_2.25rem] items-center gap-2 py-1.5 tabular-nums">
      <span className="font-semibold">{nomeDoDia(dia.data)}</span>
      <span className="grid justify-items-center">
        <IconeDoCeu codigo={dia.codigo} className="size-6" />
        <span className="sr-only">{condicaoDoCeu(dia.codigo).nome}, chance de chuva de </span>
        <span className="text-sm leading-tight font-semibold text-agua">{numero(dia.chance, 0)}%</span>
      </span>
      <span className="text-right text-muted-foreground"><span className="sr-only">Mínima </span>{graus(dia.minima)}</span>
      <span aria-hidden="true" className="relative h-1.5 rounded-full bg-muted">
        <span className="absolute inset-y-0 rounded-full bg-linear-to-r from-milho to-[#d9480f] bg-no-repeat" style={faixa} />
        {agora != null && <span className="absolute top-1/2 size-3 -translate-1/2 rounded-full bg-foreground ring-2 ring-card" style={{ left: `${parte(agora) * 100}%` }} />}
      </span>
      <span className="text-right font-semibold"><span className="sr-only">Máxima </span>{graus(dia.maxima)}</span>
    </li>
  )
}

export function TempoDaFazenda() {
  const fazenda = useFazendaDoTempo()
  const { previsao, falha, buscando, local, pelaLocalizacao, atualizar } = usePrevisao(fazenda)
  const { localizando, localizar } = useLocalizar(fazenda)
  if (!fazenda)
    return (
      <Pagina titulo="Previsão do tempo" voltarPara={INICIO_APP} estreita>
        <Vazio icone={CloudIcon} titulo="Cadastre a fazenda para ver a previsão" texto="O app usa o município dela.">
          <BotaoLink para="/fazendas/nova">Nova fazenda</BotaoLink>
        </Vazio>
      </Pagina>
    )
  const lugar = (
    <div className="flex flex-wrap gap-2">
      {pelaLocalizacao ? (
        <Button variant="outline" onClick={usarMunicipio}>Usar o município da fazenda</Button>
      ) : (
        <Button variant="outline" disabled={localizando} onClick={() => void localizar()}>
          {localizando ? <Spinner data-icon="inline-start" /> : <HugeiconsIcon icon={Location01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />}
          Usar minha localização
        </Button>
      )}
      <Button variant="ghost" disabled={buscando || localizando} onClick={() => (pelaLocalizacao ? void localizar() : atualizar())}>
        {buscando ? <Spinner data-icon="inline-start" /> : <HugeiconsIcon icon={Refresh01Icon} strokeWidth={2} data-icon="inline-start" aria-hidden="true" />}
        Atualizar
      </Button>
    </div>
  )
  const fonte = (
    <p className="text-sm text-muted-foreground">
      Previsão do{" "}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">Open-Meteo</a>, com licença CC BY 4.0
      {previsao && `, buscada ${horario(previsao.buscadaEm)}`}. O serviço recebe a localização aproximada do município ou do aparelho, sem seus registros.
    </p>
  )
  if (!previsao)
    return (
      <Pagina titulo="Previsão do tempo" voltarPara={INICIO_APP} estreita>
        <div className="flex flex-col gap-4">
          {!falha || buscando ? (
            <div role="status" aria-label="Buscando a previsão"><Skeleton className="h-72 rounded-2xl" /></div>
          ) : (
            <Vazio
              icone={CloudOffIcon}
              titulo={falha === "nao_encontrado" ? `Não achamos ${local}` : falha === "sem_internet" ? "Sem internet" : "A previsão não respondeu"}
              texto={falha === "nao_encontrado" ? "Confira o nome do município na fazenda ou use sua localização." : falha === "sem_internet" ? "Conecte uma vez para guardar a previsão neste aparelho." : "Tente de novo em alguns minutos."}
            >
              {falha === "nao_encontrado" && <BotaoLink para={`/fazendas/${fazenda.id}`}>Corrigir o município</BotaoLink>}
            </Vazio>
          )}
          {lugar}
          {fonte}
        </div>
      </Pagina>
    )
  const { agora, dias } = previsao
  const atual = ehAtual(previsao)
  const [primeiro] = dias
  const menor = Math.min(...dias.map((d) => d.minima))
  const maior = Math.max(...dias.map((d) => d.maxima))
  return (
    <Pagina titulo="Previsão do tempo" voltarPara="/" estreita>
      <div className="flex flex-col gap-4">
        <section className="flex items-center justify-between gap-4">
          <div>
            <p className="text-muted-foreground">{local}</p>
            <p className="mt-1 text-6xl leading-none font-bold tracking-tighter tabular-nums">{graus(atual ? agora.temperatura : primeiro.maxima)}</p>
            <p className="mt-2 text-lg font-semibold">{condicaoDoCeu(atual ? agora.codigo : primeiro.codigo, !atual || agora.dia).nome}</p>
            <p className="text-muted-foreground tabular-nums">
              Máxima de {graus(primeiro.maxima)} e mínima de {graus(primeiro.minima)}. Sensação térmica: {graus(atual ? agora.sensacao : primeiro.sensacao)}
            </p>
          </div>
          <IconeDoCeu codigo={atual ? agora.codigo : primeiro.codigo} dia={!atual || agora.dia} className="size-20 @min-[40rem]/app:size-24" />
        </section>
        {!atual && <p role="status" className="rounded-xl bg-milho-claro px-4 py-3 font-medium">Esta é a última previsão guardada, buscada {horario(previsao.buscadaEm)}.</p>}
        {atual && <CondicaoDePulverizar previsao={previsao} local={local} />}
        <Card className="gap-2">
          <CardHeader>
            <CardTitle>Próximos dias</CardTitle>
            <p className="text-muted-foreground">{fraseDaSemana(dias)}</p>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {dias.map((d) => (
                <LinhaDoDia key={d.data} dia={d} menor={menor} maior={maior} agora={atual && d.data === hoje() ? agora.temperatura : null} />
              ))}
            </ul>
          </CardContent>
        </Card>
        {lugar}
        {fonte}
      </div>
    </Pagina>
  )
}
