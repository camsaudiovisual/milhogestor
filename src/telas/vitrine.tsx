import { useEffect, useRef, useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowRight01Icon, PauseIcon, PlayIcon, RefreshIcon, ZoomInIcon, ZoomOutIcon } from "@hugeicons/core-free-icons"
import { acompanharRolagem } from "@/components/rolagem"
import { enderecoDe } from "@/lib/rotas"
import "./vitrine.css"

/** Capturas do app com os dados da fazenda de exemplo. */
const telas = [
  {
    nome: "Diário",
    texto: "Veja as tarefas da semana e marque o que já fez no talhão.",
    imagem: "diario",
    descricao: "No Diário, a tarefa de aplicar fungicida no Cerrado sai da lista ao tocar em Marcar feita.",
  },
  {
    nome: "Gastos",
    texto: "Lance o diesel do plantio e compare os gastos por categoria.",
    imagem: "gastos",
    descricao: "A despesa de R$ 7.320 com diesel aparece em Combustíveis. A adubação responde por 56% do gasto.",
  },
  {
    nome: "Resultado",
    texto: "Confira o lucro previsto e o custo de cada saca no painel.",
    imagem: "resultado",
    descricao: "Com 14.650 sacas previstas e R$ 228.910 em gastos, o custo estimado fica em R$ 15,63 por saca.",
  },
]

/** As capturas têm 390 × 760 pontos. O recorte do vidro deixa visível a câmera da foto. */
function Tela({ tela, rodada }: { tela: (typeof telas)[number]; rodada: number }) {
  return (
    <div className="campo-demo" aria-hidden="true">
      <div className="fotografia">
        <div className="celular">
          <svg className="estado-aparelho" viewBox="0 0 390 50" fill="currentColor">
            <text x="46" y="33" fontSize="16" fontWeight="700">
              9:41
            </text>
            <path d="M284 32v-4h3v4zm5 0v-7h3v7zm5 0V22h3v10zm5 0V19h3v13z" />
            <path d="M307 23q8-7 16 0m-13 3q5-4 10 0m-7 3q2-2 4 0" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <rect x="328" y="20" width="22" height="11" rx="3" fill="none" stroke="currentColor" />
            <rect x="330" y="22" width="18" height="7" rx="1.5" />
            <path d="M352 24v3q2-1.5 0-3" />
          </svg>
          <div className={`cena cena-${tela.imagem}`} key={`${tela.imagem}-${rodada}`}>
            <img src={enderecoDe(`/fotos/app-${tela.imagem}.webp`)} alt="" />
            {tela.imagem === "diario" && (
              <>
                <img alt="" className="feita" src={enderecoDe("/fotos/app-feita.webp")} />
                <i className="toque" />
              </>
            )}
            {tela.imagem === "gastos" && (
              <>
                <div className="barras">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <i key={n} />
                  ))}
                </div>
                <div className="lancamento">
                  <img alt="" src={enderecoDe("/fotos/app-despesa.webp")} />
                  <i className="digitar" />
                  <i className="toque" />
                </div>
              </>
            )}
            {tela.imagem === "resultado" && (
              <svg className="circulo-custo" viewBox="0 0 192 74" fill="none">
                <path
                  pathLength="1"
                  d="M158 10C110-5 5 8 5 39C5 75 172 81 186 39C196 8 105-2 38 16"
                  stroke="#e8a00c"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

const preferencia = "(prefers-reduced-motion: reduce)"

export function Vitrine() {
  const figura = useRef<HTMLElement>(null)
  const [visivel, mostrar] = useState(false)
  const [reduzido, reduzir] = useState(() => matchMedia(preferencia).matches)
  const [atual, definirAtual] = useState(0)
  const [sequencia, encadear] = useState(true)
  const [pausa, pausar] = useState(false)
  const [fim, terminar] = useState(false)
  const [ampliada, ampliar] = useState(false)
  const [rodada, repetir] = useState(0)
  const tela = telas[atual]
  const proximo = (atual + 1) % telas.length
  const controle = fim ? "Rever" : pausa ? "Continuar" : "Pausar"

  useEffect(() => {
    const movimento = matchMedia(preferencia)
    let emTela = false
    const atualizar = () => mostrar(emTela && !document.hidden)
    const preferir = () => reduzir(movimento.matches)
    const vigia = new IntersectionObserver(
      ([entrada]) => {
        emTela = entrada.intersectionRatio >= 0.5
        atualizar()
      },
      { threshold: 0.5 }
    )
    vigia.observe(figura.current!)
    document.addEventListener("visibilitychange", atualizar)
    movimento.addEventListener("change", preferir)
    return () => {
      vigia.disconnect()
      movimento.removeEventListener("change", preferir)
      document.removeEventListener("visibilitychange", atualizar)
    }
  }, [])

  // A seleção manual mostra só a cena pedida. O botão Rever volta a encadear as três.
  function escolher(indice: number, todas = false) {
    definirAtual(indice)
    encadear(todas)
    repetir((n) => n + 1)
    terminar(false)
    pausar(false)
  }

  function avancar() {
    if (sequencia && proximo !== 0) definirAtual(proximo)
    else terminar(true)
  }

  return (
    <section
      id="vitrine"
      aria-label="O que o MilhoGestor faz"
      className="mostruario"
      ref={acompanharRolagem}
      data-rodando={visivel && !reduzido && !pausa && !fim}
    >
      <div className="roteiro">
        <h2>
          Do campo ao <em className="destaque-editorial">custo por saca.</em>
        </h2>
        <div role="group" aria-label="Telas da fazenda de exemplo" className="escolha-tela">
          {telas.map(({ nome, texto }, i) => (
            <button key={nome} aria-pressed={i === atual} aria-label={nome} aria-describedby={`etapa-${i}`} onClick={() => escolher(i)}>
              <span aria-hidden="true">0{i + 1}</span>
              <strong>{nome}</strong>
              <span id={`etapa-${i}`}>{texto}</span>
              {i === atual && !reduzido && <i key={rodada} onAnimationEnd={avancar} />}
            </button>
          ))}
        </div>
        <p className="etapa-resumo">
          {telas.map(({ nome, texto }, i) => (
            <span key={nome} aria-hidden={i !== atual}>
              {texto}
            </span>
          ))}
        </p>
        <div className="controle-demo">
          {!reduzido && (
            <button
              aria-label={`${controle} demonstração`}
              title={`${controle} demonstração`}
              onClick={() => (fim ? escolher(0, true) : pausar(!pausa))}
            >
              <HugeiconsIcon icon={fim ? RefreshIcon : pausa ? PlayIcon : PauseIcon} aria-hidden="true" size={19} strokeWidth={2.2} />
              <span>{controle}</span>
            </button>
          )}
          <button className="proxima-tela" onClick={() => escolher(proximo)}>
            Ver {telas[proximo].nome}
            <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" size={18} />
          </button>
        </div>
      </div>
      <figure ref={figura} data-ampliada={ampliada}>
        <Tela tela={tela} rodada={rodada} />
        <figcaption>
          <span>
            <span className="nome-fazenda">Fazenda Santa Rita · </span>Exemplo
          </span>
          <span className="sr-only">{tela.descricao}</span>
          <button type="button" onClick={() => ampliar(!ampliada)}>
            <HugeiconsIcon icon={ampliada ? ZoomOutIcon : ZoomInIcon} size={18} aria-hidden="true" />
            {ampliada ? "Ver foto" : "Ampliar tela"}
          </button>
        </figcaption>
      </figure>
    </section>
  )
}
