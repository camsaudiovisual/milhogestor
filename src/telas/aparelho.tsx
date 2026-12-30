import type { ReactNode } from "react"
import { enderecoDe } from "@/lib/rotas"
import "./aparelho.css"

type Captura = "diario" | "feita" | "despesa" | "gastos" | "resultado"

export function CapturaApp({ nome, destaque = false }: { nome: Captura; destaque?: boolean }) {
  return (
    <img
      className={`captura captura-${nome}`}
      src={enderecoDe(`/fotos/app-${nome}.webp`)}
      width={780}
      height={1520}
      alt=""
      decoding="async"
      fetchPriority={destaque ? "high" : "auto"}
      loading={nome === "feita" || nome === "despesa" ? "lazy" : "eager"}
    />
  )
}

/** As capturas têm 390 × 760 pontos. O recorte do vidro deixa visível a câmera da foto. */
export function Aparelho({ children }: { children: ReactNode }) {
  return (
    <div className="moldura-app" aria-hidden="true">
      <div className="vidro-app">
        <svg className="estado-aparelho" viewBox="0 0 390 50" fill="currentColor">
          <text x="41" y="32" fontSize="16" fontWeight="700">9:41</text>
          <rect x="140" y="12" width="110" height="26" rx="13" fill="#10130f" />
          <circle cx="230" cy="25" r="6" fill="#18242a" />
          <path d="M284 32v-4h3v4zm5 0v-7h3v7zm5 0V22h3v10zm5 0V19h3v13z" />
          <path d="M307 23q8-7 16 0m-13 3q5-4 10 0m-7 3q2-2 4 0" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <rect x="328" y="20" width="22" height="11" rx="3" fill="none" stroke="currentColor" />
          <rect x="330" y="22" width="18" height="7" rx="1.5" />
          <path d="M352 24v3q2-1.5 0-3" />
        </svg>
        <div className="visor-app">{children}</div>
      </div>
    </div>
  )
}

export function LequeDaSafra() {
  return (
    <div className="leque-safra" role="img" aria-label="Diário, painel e Financeiro da Fazenda Santa Rita. Na safra de exemplo, cada saca custa R$ 15,63.">
      {(["diario", "gastos", "resultado"] as const).map((nome) => (
        <div className={`previa-${nome}`} key={nome}>
          <Aparelho>
            <CapturaApp nome={nome} destaque={nome === "resultado"} />
          </Aparelho>
        </div>
      ))}
    </div>
  )
}
