/** Progresso de entrada e saída na janela, sem trocar a rolagem do navegador nem renderizar o React a cada quadro. */
export function acompanharRolagem(elemento: HTMLElement | null) {
  if (!elemento) return
  const reduzir = matchMedia("(prefers-reduced-motion: reduce)")
  let quadro = 0
  let visivel = false

  function medir() {
    quadro = 0
    if (!elemento) return
    const { top, height } = elemento.getBoundingClientRect()
    const janela = window.innerHeight
    const limitar = (n: number) => Math.min(1, Math.max(0, n)).toFixed(4)
    const chegada = limitar(1 - (janela - top) / (Math.min(janela, height) * 0.72))
    elemento.style.setProperty("--chegada", chegada)
    elemento.style.setProperty("--partida", limitar(-top / height))
    elemento.toggleAttribute("data-entrada-rolando", Number(chegada) > 0)
  }

  function agendar() {
    if (!quadro) quadro = requestAnimationFrame(medir)
  }

  function observar() {
    if (visivel && !reduzir.matches) {
      window.addEventListener("scroll", agendar, { passive: true })
      window.addEventListener("resize", agendar)
      agendar()
    } else {
      window.removeEventListener("scroll", agendar)
      window.removeEventListener("resize", agendar)
      cancelAnimationFrame(quadro)
      quadro = 0
      elemento?.toggleAttribute("data-entrada-rolando", false)
    }
  }

  const vigia = new IntersectionObserver(
    ([entrada]) => {
      visivel = entrada.isIntersecting
      observar()
    },
    { rootMargin: "100px" }
  )
  vigia.observe(elemento)
  reduzir.addEventListener("change", observar)
  return () => {
    visivel = false
    observar()
    vigia.disconnect()
    reduzir.removeEventListener("change", observar)
  }
}
