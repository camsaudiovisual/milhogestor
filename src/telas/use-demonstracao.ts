import { useLayoutEffect, useRef, useState } from "react"
import { prepararCenas } from "./cenas-safra"

const preferencia = "(prefers-reduced-motion: reduce)"
const duracao = 5000
const cenas = 3

type Modo = "sequencia" | "individual" | "rolagem" | "fim"
type Quadro = {
  indice: number
  modo: Modo
  pausa: boolean
  rodando: boolean
  reduzido: boolean
  rodada: number
}

function inicio(): Quadro {
  return { indice: 0, modo: "sequencia", pausa: false, rodando: false, reduzido: matchMedia(preferencia).matches, rodada: 0 }
}

/** O React só troca os textos acessíveis e controles. A posição entre dois quadros não causa renderização. */
export function useDemonstracao(porAtalho: boolean) {
  const secao = useRef<HTMLElement>(null)
  const [quadro, mostrar] = useState(inicio)
  const comando = useRef<ReturnType<typeof montar>>(null)

  useLayoutEffect(() => {
    const controlador = montar(secao.current!, mostrar, porAtalho)
    comando.current = controlador
    return () => controlador.desmontar()
  }, [porAtalho])

  return {
    secao, ...quadro,
    escolher: (indice: number) => comando.current?.escolher(indice),
    controlar: () => comando.current?.controlar(),
    avancar: () => comando.current?.avancar(),
  }
}

function montar(secao: HTMLElement, mostrar: (quadro: Quadro) => void, porAtalho: boolean) {
  const movimento = matchMedia(preferencia)
  const palco = secao.querySelector<HTMLElement>(".demo-pin")!
  const figura = secao.querySelector("figure")!
  const etapas = secao.querySelector<HTMLElement>(".escolha-tela")!
  etapas.style.setProperty("--duracao-cena", `${duracao}ms`)
  const desenhar = prepararCenas(secao)
  let estado = inicio()
  let tempo = 0
  let quadro = 0
  let topo = 0
  let percurso = 0
  let emTela = false
  let acompanhar = false
  let chegando = porAtalho && !movimento.matches
  let destino: number | null = null
  let ultimoY = scrollY
  let gesto = false
  let barra: Animation | undefined

  function publicar(alteracao: Partial<Quadro>) {
    const novo = { ...estado, ...alteracao }
    novo.rodando = emTela && !chegando && !document.hidden && !novo.reduzido && !novo.pausa &&
      (novo.modo === "sequencia" || novo.modo === "individual")
    if (novo.rodando) agendar()
    if ((Object.keys(novo) as (keyof Quadro)[]).some(campo => novo[campo] !== estado[campo])) {
      estado = novo
      mostrar(novo)
    }
  }

  function pintar(valor: number) {
    tempo = valor
    const local = Math.min(1, Math.max(0, valor * cenas - estado.indice))
    if (estado.modo === "rolagem") etapas.style.setProperty("--fracao", String(local))
    desenhar(valor, estado.reduzido)
  }

  function seguir(p: number) {
    if (percurso <= 0 || estado.reduzido) return
    destino = Math.round(topo + percurso * p)
    if (Math.abs(scrollY - destino) > .5) window.scrollTo({ top: destino, behavior: "instant" })
    ultimoY = scrollY
  }

  function medir() {
    topo = secao.getBoundingClientRect().top + scrollY
    percurso = Math.max(0, secao.offsetHeight - palco.offsetHeight)
    agendar()
  }

  function porRolagem(y: number) {
    const p = Math.max(0, Math.min(1, (y - topo) / percurso))
    acompanhar = false
    destino = null
    publicar({ modo: "rolagem", indice: Math.min(cenas - 1, Math.floor(p * cenas)), pausa: false })
    pintar(p)
  }

  function atualizar() {
    quadro = 0
    const y = scrollY
    const local = y - topo
    const deslocou = y !== ultimoY
    ultimoY = y
    const fixo = percurso > 0 && local > -42 && local < percurso + 26
    secao.toggleAttribute("data-fixa", fixo)
    if (estado.reduzido) return

    // Voltar pelo menu também atravessa as últimas cenas. A reprodução começa no destino.
    if (chegando) {
      if (percurso && Math.abs(local) > 1) return
      chegando = false
      acompanhar = true
      publicar({})
    }

    // O navegador sempre recebe a roda e o toque. Um gesto interrompe a reprodução imediatamente.
    const naPista = percurso > 0 && local > 1 && local < percurso + innerHeight
    const voltando = estado.modo === "rolagem" && tempo > 0 && local <= 1 && percurso > 0
    const entrada = gesto && local > -innerHeight && local <= 1 && percurso > 0
    if ((deslocou || gesto) && (naPista || voltando || entrada) && (destino === null || Math.abs(y - destino) > 1 || gesto)) {
      porRolagem(y)
    }
    gesto = false
    if (!estado.rodando) return

    // O animationend anterior pode preceder a montagem da nova barra em um quadro.
    barra ??= etapas.querySelector(`i[data-rodada="${estado.rodada}"]`)?.getAnimations()[0]
    if (barra) {
      const fracao = barra.effect?.getComputedTiming().progress ?? 0
      const ponto = estado.modo === "individual" ? .12 + .75 * fracao : fracao
      pintar((estado.indice + ponto) / cenas)
      if (acompanhar && fixo) seguir(tempo)
    }
    agendar()
  }

  function agendar() {
    if (!quadro) quadro = requestAnimationFrame(atualizar)
  }

  function interromper() {
    chegando = false
    if (estado.reduzido || !percurso) return
    acompanhar = false
    gesto = true
    destino = null
    agendar()
  }
  function teclado(e: KeyboardEvent) {
    if (e.key === " " && e.target instanceof HTMLElement && e.target.closest("button, summary, input, select, textarea")) return
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key) && !e.defaultPrevented) interromper()
  }
  // Uma âncora ou o Tab pode levar o foco para fora antes de o navegador começar a rolar.
  function liberar(e: FocusEvent) {
    if (acompanhar && !secao.contains(e.target as Node)) interromper()
  }
  function irParaAncora() {
    if (location.hash !== "#vitrine") interromper()
  }
  function visibilidade() { publicar({}) }

  function preferir() {
    chegando = false
    publicar({ reduzido: movimento.matches, pausa: false, modo: "rolagem" })
    acompanhar = false
    destino = null
    barra = undefined
    gesto = false
    medir()
    if (!estado.reduzido && percurso) porRolagem(scrollY)
    else pintar((estado.indice + .71) / cenas)
  }

  function iniciar(indice: number, modo: Modo, fracao = 0) {
    chegando = false
    barra = undefined
    etapas.style.setProperty("--inicio-cena", `${-fracao * duracao}ms`)
    publicar({ indice, modo, pausa: false, rodada: estado.rodada + 1 })
    pintar((indice + (modo === "individual" ? .12 : fracao)) / cenas)
  }

  function escolher(indice: number) {
    if (estado.reduzido) {
      publicar({ indice })
      pintar((indice + .71) / cenas)
    } else {
      acompanhar = true
      iniciar(indice, "individual")
      seguir(tempo)
    }
  }

  function controlar() {
    if (estado.modo === "fim" || estado.modo === "rolagem") {
      const p = estado.modo === "fim" || tempo >= .997 ? 0 : tempo
      const indice = Math.floor(p * cenas)
      acompanhar = true
      iniciar(indice, "sequencia", p * cenas - indice)
      seguir(p)
    } else {
      publicar({ pausa: !estado.pausa })
    }
  }

  // A seleção manual mostra só a cena pedida. O botão Rever volta a encadear as três.
  function avancar() {
    if (!estado.rodando) return
    if (estado.modo === "sequencia" && estado.indice + 1 < cenas) {
      iniciar(estado.indice + 1, "sequencia")
    } else {
      publicar({ modo: "fim" })
      pintar(estado.indice === cenas - 1 ? 1 : (estado.indice + .86) / cenas)
      if (acompanhar) seguir(tempo)
    }
  }

  const vigia = new IntersectionObserver(([entrada]) => {
    emTela = entrada.intersectionRatio >= .5
    if (emTela && location.hash === "#vitrine" && estado.modo === "sequencia") acompanhar = true
    visibilidade()
  }, { threshold: .5 })
  const tamanho = new ResizeObserver(medir)
  vigia.observe(figura)
  tamanho.observe(secao)
  tamanho.observe(palco)
  if (secao.previousElementSibling) tamanho.observe(secao.previousElementSibling)
  movimento.addEventListener("change", preferir)
  document.addEventListener("visibilitychange", visibilidade)
  document.addEventListener("focusin", liberar)
  window.addEventListener("hashchange", irParaAncora)
  window.addEventListener("scroll", agendar, { passive: true })
  window.addEventListener("resize", medir)
  window.addEventListener("wheel", interromper, { passive: true })
  window.addEventListener("touchmove", interromper, { passive: true })
  window.addEventListener("keydown", teclado)
  medir()
  if (!chegando && !estado.reduzido && percurso > 0 && scrollY > topo + 1) porRolagem(scrollY)
  else pintar(estado.reduzido ? .71 / cenas : 0)

  function desmontar() {
    vigia.disconnect()
    tamanho.disconnect()
    movimento.removeEventListener("change", preferir)
    document.removeEventListener("visibilitychange", visibilidade)
    document.removeEventListener("focusin", liberar)
    window.removeEventListener("hashchange", irParaAncora)
    window.removeEventListener("scroll", agendar)
    window.removeEventListener("resize", medir)
    window.removeEventListener("wheel", interromper)
    window.removeEventListener("touchmove", interromper)
    window.removeEventListener("keydown", teclado)
    cancelAnimationFrame(quadro)
  }
  return { controlar, escolher, avancar, desmontar }
}
