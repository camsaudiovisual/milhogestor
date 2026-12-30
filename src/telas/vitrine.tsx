import { useState } from "react"
import type { KeyboardEvent } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown02Icon, ArrowRight01Icon, PauseIcon, PlayIcon, RefreshIcon, ZoomInIcon, ZoomOutIcon } from "@hugeicons/core-free-icons"
import { enderecoDe } from "@/lib/rotas"
import { CapturaApp, Aparelho } from "./aparelho"
import { useDemonstracao } from "./use-demonstracao"
import "./vitrine.css"

/** Capturas do app com os dados da fazenda de exemplo. */
const telas = [
  {
    nome: "Diário",
    titulo: "O dia no",
    destaque: "talhão.",
    texto: "Confira as tarefas da semana. No Cerrado, marque a aplicação de fungicida como feita.",
    descricao: "No Diário, a tarefa de aplicar fungicida no Cerrado sai da lista ao tocar em Marcar feita.",
  },
  {
    nome: "Gastos",
    titulo: "O custo do",
    destaque: "plantio.",
    texto: "Registre R$ 7.320 de diesel. Veja o lançamento em Combustíveis e compare os gastos da safra.",
    descricao: "A despesa de R$ 7.320 com diesel aparece em Combustíveis. A adubação responde por 56% do gasto.",
  },
  {
    nome: "Resultado",
    titulo: "Quanto custa",
    destaque: "cada saca?",
    texto: <>Com R$ 228.910 em gastos e 14.650 sacas previstas, o custo estimado é de <strong>R$ 15,63 por saca.</strong></>,
    descricao: "Com 14.650 sacas previstas e R$ 228.910 em gastos, o custo estimado fica em R$ 15,63 por saca.",
  },
]

function Tela() {
  return (
    <div className="quadro-safra">
      <div className="cenario-safra" aria-hidden="true" />
      <div className="celular">
        <Aparelho>
          <div className="cena">
            <CapturaApp nome="diario" />
            <CapturaApp nome="feita" />
            <CapturaApp nome="despesa" />
            <CapturaApp nome="gastos" />
            <CapturaApp nome="resultado" />
            <span className="toque-demo" />
          </div>
        </Aparelho>
        <div aria-hidden="true" className="foco-diesel" style={{ backgroundImage: `url("${enderecoDe("/fotos/app-gastos.webp")}")` }} />
        <div aria-hidden="true" className="foco-saca" style={{ backgroundImage: `url("${enderecoDe("/fotos/app-resultado.webp")}")` }} />
      </div>
    </div>
  )
}

export function Vitrine({ porAtalho }: { porAtalho: boolean }) {
  const { secao, indice, modo, rodada, rodando, reduzido, pausa, controlar, escolher, avancar } = useDemonstracao(porAtalho)
  const [ampliada, ampliar] = useState(false)
  const proximo = (indice + 1) % telas.length
  const rever = modo === "fim"
  const controle = rever ? "Rever" : modo === "rolagem" ? "Assistir" : pausa ? "Continuar" : "Pausar"

  function navegar(e: KeyboardEvent<HTMLDivElement>) {
    const botoes = e.currentTarget.querySelectorAll("button")
    const i = Array.from(botoes).findIndex(botao => botao === e.target)
    const atalhos: Record<string, number> = {
      Home: 0, End: telas.length - 1,
      ArrowRight: (i + 1) % telas.length, ArrowLeft: (i + telas.length - 1) % telas.length,
    }
    const alvo = atalhos[e.key]
    if (alvo === undefined) return
    e.preventDefault()
    botoes[alvo].focus({ preventScroll: true })
    escolher(alvo)
  }

  return (
    <section
      id="vitrine"
      aria-label="O que o MilhoGestor faz"
      className="mostruario"
      tabIndex={-1}
      ref={secao}
      data-rodando={rodando}
      data-modo={modo}
      data-etapa={indice}
      onKeyDown={e => { if (e.key === "Escape") ampliar(false) }}
    >
      <div className="demo-pin">
        <figure className="palco-safra" data-ampliada={ampliada}>
          <div className="roteiro">
            <p className="nome-fazenda">Fazenda Santa Rita <span aria-hidden="true">/</span> Exemplo</p>
            <div className="legendas-safra">
              {telas.map(({ nome, titulo, destaque, texto }, i) => (
                <div key={nome} className="legenda-cena" aria-hidden={i !== indice}>
                  <h2>{titulo} <em className="destaque-editorial">{destaque}</em></h2>
                  <p id={`etapa-${i}`}>{texto}</p>
                </div>
              ))}
            </div>
            <div role="group" aria-label="Telas da fazenda de exemplo" className="escolha-tela" onKeyDown={navegar}>
              {telas.map(({ nome }, i) => (
                <button key={nome} aria-label={nome} aria-pressed={i === indice} aria-describedby={`etapa-${i}`} onClick={() => escolher(i)}>
                  <span aria-hidden="true">0{i + 1}</span>{nome}
                  {i === indice && !reduzido && <i key={rodada} data-rodada={rodada} onAnimationEnd={avancar} />}
                </button>
              ))}
            </div>
            <div className="acoes-demo">
              <div className="controle-demo">
                {!reduzido && (
                  <button aria-label={`${controle} demonstração`} onClick={controlar}>
                    <HugeiconsIcon icon={rever ? RefreshIcon : rodando ? PauseIcon : PlayIcon} size={18} aria-hidden="true" />
                    {controle}
                  </button>
                )}
                <button className="proxima-tela" onClick={() => escolher(proximo)}>
                  Ver {telas[proximo].nome}
                  <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden="true" />
                </button>
              </div>
              <button type="button" className="ampliar-tela" aria-controls="aparelho-demo" onClick={() => ampliar(!ampliada)}>
                <HugeiconsIcon icon={ampliada ? ZoomOutIcon : ZoomInIcon} size={18} aria-hidden="true" />
                {ampliada ? "Reduzir tela" : "Ampliar tela"}
              </button>
            </div>
            <a className="pular-simulador" href="#simulador">
              Ir para o simulador <HugeiconsIcon icon={ArrowDown02Icon} size={16} aria-hidden="true" />
            </a>
          </div>
          <div className="dispositivo-safra" id="aparelho-demo">
            <Tela />
          </div>
          <figcaption className="sr-only" aria-live="polite" aria-atomic="true">{telas[indice].descricao}</figcaption>
        </figure>
      </div>
    </section>
  )
}
