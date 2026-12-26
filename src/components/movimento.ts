// O gráfico já está legível antes da animação. Cada grupo anima só na primeira vez em tela.
let observador: IntersectionObserver | undefined

export function aoAparecer(elemento: HTMLElement | null) {
  if (!elemento || matchMedia("(prefers-reduced-motion: reduce)").matches) return
  observador ??= new IntersectionObserver((entradas, vigia) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue
      entrada.target.setAttribute("data-em-tela", "")
      vigia.unobserve(entrada.target)
    }
  })
  observador.observe(elemento)
  return () => observador?.unobserve(elemento)
}
