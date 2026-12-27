import { useState } from "react"
import type { ReactNode } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, ArrowUp01Icon, Download04Icon, PlayCircleIcon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { dividir } from "@/dominio/calculos"
import { dinheiro, lerNumero, porcento } from "@/dominio/formato"
import { Marca } from "@/components/marca"
import { Paisagem } from "@/components/paisagem"
import { acompanharRolagem } from "@/components/rolagem"
import { Vitrine } from "./vitrine"
import { BotaoDeTema } from "@/components/tema"
import { Link, enderecoDe } from "@/lib/rotas"
import "./apresentacao.css"

/** Simulação isolada dos perfis e da safra aberta. */
export function Simulador({ comecar }: { /** Abre o cadastro com os valores simulados. */ comecar?: (valores: { gastos: string; preco: string }) => void }) {
  const [gastos, mudarGastos] = useState("228.910,00")
  const [sacas, mudarSacas] = useState("14.650")
  const [preco, mudarPreco] = useState("62,00")
  const valor = lerNumero(gastos)
  const producao = lerNumero(sacas)
  const custo = valor != null && producao != null ? dividir(valor, producao) : null
  const venda = lerNumero(preco)
  const receita = custo != null && venda != null && venda > 0 ? producao! * venda : null
  return (
    <section id="simulador" className="simulador" ref={acompanharRolagem}>
      <div>
        <h2>
          E na <em className="destaque-editorial">sua lavoura?</em>
        </h2>
        <p>Troque os valores da fazenda de exemplo pelos seus. A simulação não salva dados.</p>
      </div>
      <div className="conta-saca">
        <label>
          Gastos (R$)
          <Input inputMode="decimal" value={gastos} onChange={(e) => mudarGastos(e.target.value)} />
        </label>
        <span aria-hidden="true">÷</span>
        <label>
          Sacas previstas
          <Input inputMode="decimal" value={sacas} onChange={(e) => mudarSacas(e.target.value)} />
        </label>
        <label className="preco-simulado">
          Preço da saca (R$)
          <Input inputMode="decimal" value={preco} onChange={(e) => mudarPreco(e.target.value)} />
        </label>
        <output aria-label="Simulação do custo por saca">
          {valor == null || !Number.isFinite(valor) || valor < 0 ? (
            "Informe os gastos em reais, a partir de zero."
          ) : !Number.isFinite(producao) || custo == null || !Number.isFinite(custo) ? (
            "Informe uma quantidade de sacas maior que zero."
          ) : (
            <>
              <strong key={dinheiro(custo)}>{dinheiro(custo)}</strong> por saca
              {receita != null && Number.isFinite(receita) ? (
                <span className="lucro-simulado">
                  {receita < valor ? "Prejuízo" : "Lucro"} de {dinheiro(Math.abs(receita - valor))}, margem de {porcento((receita - valor) / receita)}
                </span>
              ) : (
                <span className="lucro-simulado">Informe o preço da saca para ver o lucro.</span>
              )}
            </>
          )}
        </output>
        {comecar && (
          <Button size="lg" className="comecar-safra" onClick={() => comecar({ gastos: valor != null && valor > 0 ? gastos : "", preco: receita != null ? preco : "" })}>
            Começar com essa safra
          </Button>
        )}
      </div>
    </section>
  )
}

const apk = "https://github.com/camsaudiovisual/milhogestor/releases/latest/download/MilhoGestor.apk"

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

export function Apresentacao({ google, comecar, children }: { google: boolean; comecar: Parameters<typeof Simulador>[0]["comecar"]; children: ReactNode }) {
  const [exibicao, recomecar] = useState(0)
  return (
    <main className="acesso apresentacao">
      <div className="ceu" id="inicio" ref={acompanharRolagem}>
        <nav aria-label="Apresentação">
          <Marca />
          <a className="atalho-site" href="#vitrine">
            Conheça o app
          </a>
          <a className="atalho-site" href="#simulador">
            Simular custo
          </a>
          <a className="atalho-site" href="#duvidas">
            Dúvidas
          </a>
          <div className="ml-auto flex items-center gap-2">
            <BotaoDeTema />
            <a href={apk} aria-label="Baixar app para Android" className="instalar" title="Baixar para Android">
              <HugeiconsIcon icon={Download04Icon} size={19} aria-hidden="true" />
              <span>
                Baixar <span className="versao-longa">para Android</span>
                <span className="versao-curta">app</span>
              </span>
            </a>
          </div>
        </nav>
        <div className="promessa">
          <h1>
            <span>Saiba quanto custa</span>{" "}
            <span>
              cada <em className="destaque-editorial">saca de milho</em>
            </span>
          </h1>
          <p>Registre o plantio, os gastos e a colheita por talhão. Acompanhe o resultado da safra, mesmo sem sinal.</p>
          {children}
          <a href="#vitrine" className="ver-telas" onClick={() => recomecar((vez) => vez + 1)}>
            <HugeiconsIcon icon={PlayCircleIcon} aria-hidden="true" size={22} />
            Ver como funciona <span aria-hidden="true">15 s</span>
          </a>
        </div>
        <Paisagem />
      </div>
      <Vitrine key={exibicao} />
      <Simulador comecar={comecar} />
      <section id="duvidas" className="duvidas" ref={acompanharRolagem}>
        <div className="colheita">
          <img src={enderecoDe("/fotos/colheitadeira.webp")} alt="" loading="lazy" />
        </div>
        <div>
          <h2>
            Antes de <em className="destaque-editorial">começar</em>
          </h2>
          <Duvida titulo="Posso testar sem cadastrar a fazenda?">
            Sim. Escolha “Explorar fazenda de exemplo” e experimente uma safra fictícia. Para sair dela, abra Mais e escolha Trocar de perfil.
          </Duvida>
          <Duvida titulo="Funciona sem internet?">
            Abra o site uma vez com internet. Depois você pode registrar atividades sem sinal no mesmo navegador.
            {google && " Se entrou pelo Google, abra o app com internet para enviar os registros pendentes."}
          </Duvida>
          <Duvida titulo="Onde ficam meus registros?">
            {google && "Ao entrar com o Google, você cria ou acessa sua conta e pode abrir os registros em outro aparelho. "}
            Em “Meus registros”, os dados ficam só neste navegador. Limpar os dados do site apaga os registros. Salve um backup em Meu perfil,
            com ou sem as fotos.
          </Duvida>
          <Duvida titulo="Preciso instalar o aplicativo?">
            Você pode usar o navegador no computador e no celular. No Android, também pode{" "}
            <a className="font-bold text-primary underline" href={apk}>
              baixar o aplicativo
            </a>
            .
          </Duvida>
          <a className="voltar-inicio" href="#inicio">
            Voltar ao início
            <HugeiconsIcon icon={ArrowUp01Icon} aria-hidden="true" size={18} />
          </a>
        </div>
      </section>
      <footer>
        <Marca />
        <span>Planeje • Controle • Produza Mais.</span>
        <Link para="/privacidade">Política de privacidade</Link>
      </footer>
    </main>
  )
}
