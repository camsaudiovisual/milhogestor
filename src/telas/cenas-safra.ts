/** O mesmo tempo normalizado dirige a rolagem, o modo de assistir e a volta. */
const limitar = (n: number) => Math.max(0, Math.min(1, n))
const arredondar = (n: number) => Math.round(n * 10000) / 10000

function curva(p: number, inicio: number, fim: number) {
  const t = limitar((p - inicio) / (fim - inicio))
  return t * t * (3 - 2 * t)
}

export function prepararCenas(secao: HTMLElement) {
  const legendas = secao.querySelector<HTMLElement>(".legendas-safra")!
  const telas = secao.querySelectorAll<HTMLElement>(".cena .captura")
  const custo = secao.querySelector<HTMLElement>(".foco-saca")!
  const diesel = secao.querySelector<HTMLElement>(".foco-diesel")!
  const toque = secao.querySelector<HTMLElement>(".toque-demo")!
  const aparelho = secao.querySelector<HTMLElement>(".celular")!
  const cenario = secao.querySelector<HTMLElement>(".cenario-safra")!

  function destacar(elemento: HTMLElement, quantidade: number) {
    elemento.style.opacity = String(arredondar(Math.min(1, quantidade * 3)))
    elemento.style.transform = `translate(-50%, -50%) scale(${arredondar(1 + quantidade * .56)})`
  }

  return (p: number, estatico: boolean) => {
    const plantio = curva(p, .296, .371)
    const resultado = curva(p, .628, .705)
    // Título e descrição se deslocam juntos. Parar entre duas telas sempre deixa uma legenda inteira.
    const troca = plantio + resultado
    const cena = Math.min(2, Math.floor(p * 3))
    const desvio = arredondar((cena - troca) * 18)
    legendas.style.transform = estatico || !desvio ? "none" : `translateY(${desvio}px)`

    // Cada camada conserva a anterior atrás da máscara, mesmo ao inverter a roda no meio da passagem.
    const etapas = [1, curva(p, .152, .206), plantio, curva(p, .438, .545), resultado]
    telas.forEach((tela, i) => {
      const v = arredondar(etapas[i])
      tela.style.opacity = String(i < 2 ? v : Math.min(v * 10, 1))
      if (v === 0 || v === 1) {
        tela.style.transform = "none"
        tela.style.clipPath = "none"
        return
      }
      const falta = 1 - v
      tela.style.transform = `translate(${i === 2 ? falta * 8 : 0}%, ${falta * (i === 3 ? 5 : 1.6)}%) scale(${1 + falta * .035})`
      if (i === 2) tela.style.clipPath = `inset(0 0 0 ${falta * 100}% round ${falta * 22}px)`
      if (i === 3) tela.style.clipPath = `inset(${falta * 100}% 0 0 round ${falta * 18}px)`
      if (i === 4) tela.style.clipPath = `circle(${v * 100}% at 74% 37%)`
    })

    const marcar = curva(p, .07, .131) * (1 - curva(p, .15, .191))
    const salvar = curva(p, .37, .418) * (1 - curva(p, .431, .489))
    const acao = estatico ? 0 : Math.max(marcar, salvar)
    toque.style.opacity = String(arredondar(acao))
    toque.style.transform = `translate(-50%, -50%) scale(${arredondar(.6 + acao * .5)})`
    const alvo = p < .30 ? "tarefa" : "despesa"
    if (toque.dataset.alvo !== alvo) toque.dataset.alvo = alvo
    destacar(diesel, estatico ? 0 : curva(p, .50, .56) * (1 - curva(p, .625, .669)))
    destacar(custo, estatico ? 0 : curva(p, .738, .839) * (1 - curva(p, .957, 1)))
    aparelho.style.transform = estatico ? "none" :
      `perspective(1100px) rotateY(${arredondar(7 - 12 * p)}deg) rotateZ(${arredondar(-3 + 5 * p)}deg)`
    cenario.style.transform = estatico ? "none" : `translateY(${arredondar(-5 * p)}%)`
  }
}
