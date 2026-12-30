import { useEffect, useId, useRef, useState } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, ArrowRight02Icon, ArrowUp01Icon, ArrowUpRight01Icon, Cancel01Icon, Menu01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { dinheiro, porcento } from "@/dominio/formato"
import { guardarSimulacao, lerSimulacao, validarSimulacao } from "@/lib/simulacao"
import { Marca } from "@/components/marca"
import { Paisagem } from "@/components/paisagem"
import { acompanharRolagem } from "@/components/rolagem"
import { LequeDaSafra } from "./aparelho"
import { Vitrine } from "./vitrine"
import { BotaoDeTema } from "@/components/tema"
import { INICIO_APP, Link, enderecoDe } from "@/lib/rotas"
import "./apresentacao.css"

/** Simulação isolada dos perfis e da safra aberta. */
export function Simulador({ comecar }: { /** Abre o cadastro com os valores simulados. */ comecar?: () => void }) {
  const [valores, mudar] = useState(() => lerSimulacao() ?? { gastos: "228.910,00", sacas: "14.650", preco: "62,00" })
  const [falha, setFalha] = useState(false)
  const { gastos, sacas, preco, mensagem, erros } = validarSimulacao(valores)
  const custo = gastos / sacas
  const receita = sacas * preco
  const resultado = receita - gastos
  const saida = useId()
  const campo = (nome: keyof typeof valores) => (
    <Input inputMode="decimal" value={valores[nome]} aria-invalid={!!erros[nome]} aria-describedby={erros[nome] ? saida : undefined}
      onChange={(e) => {
        mudar({ ...valores, [nome]: e.target.value })
        setFalha(false)
      }} />
  )

  function continuar() {
    if (mensagem || !comecar) return
    if (guardarSimulacao(valores)) comecar()
    else setFalha(true)
  }

  return (
    <section id="simulador" className="simulador" tabIndex={-1} ref={acompanharRolagem}>
      <div>
        <h2>
          E na <em className="destaque-editorial">sua lavoura?</em>
        </h2>
        <p>Troque os valores da Fazenda Santa Rita pelos seus.</p>
        {comecar && <p>Ao continuar, a simulação fica nesta aba por 30 minutos. Você pode usar os gastos e o preço no cadastro da primeira fazenda.</p>}
      </div>
      <div className="conta-saca">
        <label>Gastos (R$){campo("gastos")}</label>
        <span aria-hidden="true">÷</span>
        <label>Sacas previstas{campo("sacas")}</label>
        <label className="preco-simulado">Preço da saca (R$){campo("preco")}</label>
        <output id={saida} aria-label="Simulação do custo por saca">
          {mensagem ? <span className="text-destructive">{mensagem}</span> : (
            <>
              <strong key={custo}>{custo > 0 && custo < 0.01 ? "Menos de R$ 0,01" : dinheiro(custo)}</strong> por saca
              <span className="lucro-simulado">
                {resultado < 0 ? "Prejuízo" : "Lucro"} de {dinheiro(Math.abs(resultado))}, margem de {porcento(resultado / receita)}
              </span>
            </>
          )}
        </output>
        {comecar && (
          <Button size="lg" className="comecar-safra" disabled={!!mensagem} onClick={continuar}>
            Começar com essa safra
          </Button>
        )}
        {falha && <p role="alert" className="col-span-full">O navegador bloqueou o rascunho. Para criar uma conta sem esses valores, use o acesso abaixo.</p>}
      </div>
    </section>
  )
}

function Duvida({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details>
      <summary>
        {titulo}
        <HugeiconsIcon icon={Add01Icon} aria-hidden="true" />
      </summary>
      <p>{children}</p>
    </details>
  )
}

type Atalhos = { comConta: boolean; recomecar: () => void; temPlanos: boolean }

function Navegacao({ recomecar, temPlanos, comConta }: Atalhos) {
  const [menu, abrir] = useState(false)
  const topo = useRef<HTMLDivElement>(null)
  const barra = useRef<HTMLElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const links = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const vigia = new IntersectionObserver(([entrada]) => {
      barra.current?.toggleAttribute("data-compacta", !entrada.isIntersecting)
    })
    vigia.observe(topo.current!)
    return () => vigia.disconnect()
  }, [])

  useEffect(() => {
    if (!menu) return
    links.current?.querySelector("a")?.focus({ preventScroll: true })
    const fechar = (e: Event) => {
      if (!barra.current?.contains(e.target as Node)) abrir(false)
    }
    document.addEventListener("pointerdown", fechar)
    document.addEventListener("focusin", fechar)
    return () => {
      document.removeEventListener("pointerdown", fechar)
      document.removeEventListener("focusin", fechar)
    }
  }, [menu])

  return (
    <>
      <div ref={topo} className="marco-inicial" aria-hidden="true" />
      <nav
        className="barra-site"
        ref={barra}
        aria-label="Apresentação"
        onClick={e => { if ((e.target as Element).closest("a")) abrir(false) }}
        onKeyDown={e => {
          if (menu && e.key === "Escape") {
            abrir(false)
            botao.current?.focus()
          }
        }}
      >
        <div className="miolo-barra">
          <a className="marca-site" href="#inicio" aria-label="MilhoGestor, início"><Marca fundo="escuro" /></a>
          <div id="links-site" ref={links} data-aberto={menu}>
            <a href="#vitrine" onClick={recomecar}>Conheça o app</a>
            <a href="#simulador">Simulador</a>
            {temPlanos && <a href="#planos" className="atalho-planos">Planos</a>}
            <a href="#duvidas">Dúvidas</a>
          </div>
          <div className="utilidades-site">
            <BotaoDeTema className="tema-site" />
            {comConta ? (
              <Link className="abrir-app" para={INICIO_APP} aria-label="Voltar ao painel"><span className="max-[374px]:hidden">Voltar ao painel</span><span className="min-[375px]:hidden">Painel</span> <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} aria-hidden="true" /></Link>
            ) : (
              <a className="abrir-app" href="#acesso">Abrir o app <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} aria-hidden="true" /></a>
            )}
            {temPlanos && <a href="#planos" className="ver-planos">Ver planos</a>}
            <button
              type="button"
              aria-label={menu ? "Fechar menu" : "Abrir menu"}
              aria-expanded={menu}
              aria-controls="links-site"
              className="menu-site"
              ref={botao}
              onClick={() => abrir(!menu)}
            >
              <HugeiconsIcon icon={menu ? Cancel01Icon : Menu01Icon} size={22} aria-hidden="true" />
            </button>
          </div>
        </div>
      </nav>
    </>
  )
}

function Abertura({ recomecar, temPlanos }: Atalhos) {
  const id = useId()
  return (
    <section className="abertura-safra" aria-labelledby="titulo-site" ref={acompanharRolagem}>
      <div className="plantio-site" aria-hidden="true">
        <img src={enderecoDe("/fotos/plantio.webp")} decoding="async" alt="" />
        <svg viewBox="0 0 1600 820" preserveAspectRatio="none" fill="none">
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#bded7a" stopOpacity=".02" />
              <stop offset=".52" stopColor="#acde71" stopOpacity=".48" />
              <stop offset="1" stopColor="#6dc375" stopOpacity=".13" />
            </linearGradient>
          </defs>
          <g stroke={`url(#${id})`} strokeWidth="1.15">
            {Array.from({ length: 34 }, (_, n) => (
              <path key={n} d={`M-20 ${285 + n * 18}C265 ${655 + n * 10},545 ${570 + n * 9},866 ${580 + n * 15}S1320 ${270 + n * 15},1620 ${386 + n * 19}`} />
            ))}
          </g>
        </svg>
      </div>
      <div className="promessa">
        <h1 id="titulo-site">
          <span><span>Do plantio ao custo</span></span>{" "}
          <span><span>por <em className="destaque-editorial">saca de milho</em><b>.</b></span></span>
        </h1>
        <p>Registre o plantio, os gastos e a colheita por talhão. Acompanhe o resultado da safra, mesmo sem sinal.</p>
        <div className="acoes-capa">
          <a href="#vitrine" className="ver-telas" onClick={recomecar}>
            Ver como funciona
            <span aria-hidden="true">
              <HugeiconsIcon icon={ArrowUpRight01Icon} size={22} />
              <HugeiconsIcon icon={ArrowUpRight01Icon} size={22} />
            </span>
          </a>
          <a href="#simulador" className={temPlanos ? "simular-desktop" : undefined}>
            Simular custo <HugeiconsIcon icon={ArrowRight02Icon} size={19} aria-hidden="true" />
          </a>
          {temPlanos && (
            <a href="#planos" className="planos-celular">
              Ver planos <HugeiconsIcon icon={ArrowRight02Icon} size={19} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
      <LequeDaSafra />
    </section>
  )
}

function AcessoSite({ children }: { children: ReactNode }) {
  const secao = useRef<HTMLElement>(null)
  // Se o provedor devolver um erro, ele precisa ser visto no retorno da autenticação.
  useEffect(() => {
    if (secao.current?.querySelector('[role="alert"]')) secao.current.scrollIntoView({ block: "center", behavior: "instant" })
  }, [children])

  return (
    <section className="ceu acesso-site" id="acesso" ref={secao} aria-labelledby="titulo-acesso" tabIndex={-1}>
      <h2 id="titulo-acesso">Abra o <em className="destaque-editorial">MilhoGestor.</em></h2>
      {children}
      <Paisagem />
    </section>
  )
}

type ConteudoSite = {
  comConta: boolean
  comecar: Parameters<typeof Simulador>[0]["comecar"]
  children: ReactNode
  oferta?: ReactNode
  suporte?: ReactNode
  linksLegais?: ReactNode
}

export function Apresentacao({ comConta, comecar, children, oferta, suporte, linksLegais }: ConteudoSite) {
  const [exibicao, mudarExibicao] = useState(0)
  const atalhos = { comConta, recomecar: () => mudarExibicao(vez => vez + 1), temPlanos: Boolean(oferta) }

  // Em um link compartilhado o navegador pode procurar o destino antes de o React montar a página.
  useEffect(() => {
    const hash = location.hash
    if (!["#vitrine", "#simulador", "#planos", "#acesso", "#duvidas"].includes(hash)) return
    const destino = document.getElementById(hash.slice(1))
    if (!destino || document.querySelector('#acesso [role="alert"]')) return
    let cancelado = false
    void document.fonts.ready.then(() => {
      if (cancelado || location.hash !== hash) return
      destino.focus({ preventScroll: true })
      destino.scrollIntoView({ block: "start", behavior: "instant" })
    })
    return () => { cancelado = true }
  }, [])
  return (
    <main className="acesso apresentacao" id="inicio" ref={acompanharRolagem}>
      {import.meta.env.MODE === "teste" && atalhos.temPlanos && <p className="aviso-previa bg-milho px-4 py-2 text-center font-bold text-[#073e29]">Prévia local. Use dados fictícios. Nenhum pagamento real.</p>}
      <Navegacao {...atalhos} />
      <Abertura {...atalhos} />
      <Vitrine key={exibicao} porAtalho={exibicao > 0} />
      <Simulador comecar={comecar} />
      {oferta}
      <AcessoSite>{children}</AcessoSite>
      <section id="duvidas" tabIndex={-1} className="duvidas" ref={acompanharRolagem}>
        <div className="colheita">
          <img src={enderecoDe("/fotos/colheitadeira.webp")} alt="" fetchPriority="low" decoding="async" />
        </div>
        <div>
          <h2>
            Antes de <em className="destaque-editorial">começar.</em>
          </h2>
          <Duvida titulo="Posso testar sem cadastrar a fazenda?">
            Sim. Escolha “Explorar fazenda de exemplo” para consultar uma safra fictícia. Para sair, toque em “Voltar à página inicial”.
          </Duvida>
          <Duvida titulo="Funciona sem internet?">
            Entre na sua conta com internet e aguarde a primeira sincronização. Depois você pode registrar atividades sem sinal no mesmo navegador.
            Quando a conexão voltar, abra o painel para enviar os registros pendentes.
          </Duvida>
          <Duvida titulo="Onde ficam meus registros?">
            No site, entre na sua conta e aguarde a sincronização para consultar os registros em outro aparelho.
            A fazenda de exemplo é só para leitura. No app Android, se você escolher “Meus registros”, os dados ficam só no aparelho. Faça um backup em “Meu perfil”.
          </Duvida>
          <Duvida titulo="Preciso instalar o aplicativo?">
            Você pode usar o navegador no computador ou no celular.
            {atalhos.temPlanos && " O download para Android fica em Meu plano enquanto a compra do plano Produtor estiver confirmada e válida."}
          </Duvida>
          {suporte && <Duvida titulo="Como falo com o suporte?">
            Informe o aparelho e o que aconteceu. Não envie senha nem códigos de acesso.
          </Duvida>}
          {suporte}
          {comConta
            ? <Link className="acao-abrir" para={INICIO_APP}>Voltar ao painel <HugeiconsIcon icon={ArrowUpRight01Icon} size={20} aria-hidden="true" /></Link>
            : <a className="acao-abrir" href="#acesso">Abrir o MilhoGestor <HugeiconsIcon icon={ArrowUpRight01Icon} size={20} aria-hidden="true" /></a>}
          <a className="voltar-inicio" href="#inicio">
            Voltar ao início
            <HugeiconsIcon icon={ArrowUp01Icon} aria-hidden="true" size={18} />
          </a>
        </div>
      </section>
      <footer>
        <Marca />
        <span>Planeje • Controle • Produza Mais.</span>
        {linksLegais}
        <Link para="/privacidade">Política de privacidade</Link>
      </footer>
    </main>
  )
}
