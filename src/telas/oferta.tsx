import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons"
import { Marca } from "@/components/marca"
import { Button } from "@/components/ui/button"
import { acompanharRolagem } from "@/components/rolagem"
import { sincronizar } from "@/dados/armazem"
import { VERSAO_DOS_TERMOS } from "@/dados/conta"
import { comEmail, supabase } from "@/dados/supabase"
import { dinheiro } from "@/dominio/formato"
import { CONTATO, IDENTIFICACAO, PLAY, PRECO, RESPONSAVEL, SUPORTE, WHATSAPP } from "@/lib/distribuicao"
import { Link, enderecoDe } from "@/lib/rotas"

const link = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 wrap-anywhere"

export function Suporte() {
  if (!SUPORTE) return null
  return (
    <div className="flex flex-wrap items-center gap-x-5">
      <a className={link} href={`mailto:${SUPORTE}?subject=MilhoGestor`}>{SUPORTE}</a>
      {!PLAY && WHATSAPP && (
        <a className={link} href={`https://wa.me/${WHATSAPP}?text=Quero%20conhecer%20o%20MilhoGestor`} target="_blank" rel="noopener noreferrer">Falar no WhatsApp</a>
      )}
    </div>
  )
}

export function Oferta({ comConta }: { comConta: boolean }) {
  const seta = <HugeiconsIcon icon={ArrowUpRight01Icon} size={20} aria-hidden="true" />
  return (
    <section id="planos" className="oferta" aria-labelledby="titulo-oferta" tabIndex={-1} ref={acompanharRolagem}>
      <div>
        <div>
          <h2 id="titulo-oferta">Quantos talhões <em className="destaque-editorial">você cultiva?</em></h2>
          <p>Comece com uma fazenda. Para contratar o Produtor, entre na conta neste site e abra Meu plano.</p>
          {comConta ? <Link className="acao-oferta" para="/plano">Meu plano {seta}</Link> : comEmail ? <Link className="acao-oferta" para="/criar-conta">Criar conta grátis {seta}</Link> : <a className="acao-oferta" href="#acesso">Começar grátis {seta}</a>}
        </div>
        <div>
          <dl>
            <div><dt>Básico</dt><dd>Grátis</dd><dd>1 fazenda e até 5 talhões</dd></div>
            <div><dt>Produtor</dt><dd>{dinheiro(PRECO / 100)} por 30 dias</dd><dd>Até 3 fazendas e 30 talhões no total</dd></div>
          </dl>
          <p>Pagamento único pelo Mercado Pago. Sem renovação automática. Ao vencer, você mantém os registros e volta aos limites do Básico.</p>
          <p>Após a confirmação, baixe o aplicativo para Android em Meu plano. As atualizações estão incluídas durante os 30 dias.</p>
          <Link para="/termos">Condições de uso e reembolso</Link>
        </div>
      </div>
    </section>
  )
}

export function Comprar({ conta }: { conta: string }) {
  const [ocupado, mudar] = useState(false)
  const [erro, avisar] = useState("")
  const [retorno, alterarRetorno] = useState(() => new URLSearchParams(location.search).has("retorno"))
  async function pagar() {
    if (ocupado) return
    mudar(true)
    avisar("")
    try {
      const { data, error } = await supabase.rpc("comprar_produtor", { conta, termos: VERSAO_DOS_TERMOS, centavos: PRECO })
      if (error || !/^https:\/\/(www|sandbox)\.mercadopago\.com\.br\//.test(data?.checkout)) {
        avisar(error?.code === "vendas_fechadas" ? "Novas compras estão pausadas. Você não precisa pagar agora." :
          error?.code === "confira_oferta" ? "O plano ou a oferta mudou. Atualize os dados antes de tentar de novo." :
          "Não conseguimos abrir o pagamento. Confira a conexão e tente novamente. Se já pagou, verifique o plano antes de repetir.")
        return
      }
      location.assign(data.checkout)
    } catch {
      avisar("Não foi possível abrir o pagamento. Confira a conexão e tente novamente.")
    } finally {
      mudar(false)
    }
  }
  return (
    <div className="mt-3 flex flex-col gap-3">
      <p>Pagamento único pelo Mercado Pago. O período inclui o dia da aprovação. Sem renovação automática.</p>
      <p>Ao vencer, volta o Básico. Você continua vendo e editando o que já cadastrou.</p>
      <p>Ao continuar, você aceita as condições deste plano. Confira os dados antes de concluir.</p>
      <a className={link} href={enderecoDe("/termos")} target="_blank" rel="noopener noreferrer">Condições de uso e reembolso</a>
      {retorno && <p role="status">O plano ainda não consta como ativo. Se já pagou, aguarde a confirmação e atualize os dados. Evite pagar de novo.</p>}
      {erro && <p role="alert">{erro}</p>}
      {(erro || retorno) && <Button variant="outline" disabled={ocupado} onClick={async () => {
        mudar(true)
        try { await sincronizar({ baixar: true }) } finally { mudar(false) }
      }}>Atualizar dados</Button>}
      {retorno ? <Button variant="outline" disabled={ocupado} onClick={() => alterarRetorno(false)}>Não concluí a compra</Button>
        : import.meta.env.MODE === "teste" && import.meta.env.VITE_PREVIA_LOCAL === "sim" ? <p className="font-semibold">Pagamento desativado nesta prévia.</p> : <Button className="h-auto min-h-12 whitespace-normal" disabled={ocupado} onClick={pagar}>
        {ocupado ? "Aguarde…" : `Ir para o pagamento de ${dinheiro(PRECO / 100)}`}
      </Button>}
    </div>
  )
}

export function RetornoSemConta({ local }: { local: boolean }) {
  return (
    <main className="mx-auto max-w-lg space-y-5 px-5 py-10">
      <Marca />
      <h1 className="text-2xl font-bold">Confira a conta da compra</h1>
      <p>O retorno do pagamento não confirma a aprovação. Se já pagou, evite repetir a compra.</p>
      {local && <p>Este perfil só tem dados do aparelho. Em Mais, escolha Trocar de perfil.</p>}
      <p>Entre com a mesma conta usada no pagamento e abra Meu plano para conferir a situação.</p>
      <Link className={link} para={local ? "/mais" : "/"}>{local ? "Abrir Mais" : "Ir para a entrada"}</Link>
      <Suporte />
    </main>
  )
}

export function Informacoes({ excluir = false }: { excluir?: boolean }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-8 leading-relaxed wrap-anywhere">
      <Link para="/" className="inline-flex min-h-12 items-center"><Marca className="text-2xl" /></Link>
      <h1 className="mt-8 mb-4 text-3xl font-bold">{excluir ? "Excluir conta do MilhoGestor" : "Termos de uso"}</h1>
      <div className="space-y-4 [&_h2]:mt-7 [&_h2]:text-xl [&_h2]:font-bold">
        {excluir ? <>
          <p>Para guardar uma cópia, salve o backup com as fotos em Meu perfil antes de excluir a conta.</p>
          <h2>Pelo navegador ou aplicativo</h2>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Entre com a conta que deseja remover. Abra Meu perfil no menu ou em Mais.</li>
            <li>Em Privacidade, escolha Excluir minha conta. Digite EXCLUIR e informe a senha se for solicitada.</li>
            <li>Confirme em Excluir conta. A operação é definitiva.</li>
          </ol>
          <h2>Sem acesso ao app</h2>
          <p>Solicite a exclusão pelo e-mail cadastrado. Para proteger seus dados, precisamos confirmar que a conta é sua. Nunca envie sua senha, códigos de acesso ou documentos de pagamento.</p>
          {CONTATO && <a className={link} href={`mailto:${CONTATO}?subject=Excluir%20conta%20MilhoGestor`}>Solicitar exclusão a {CONTATO}</a>}
          <h2>O que é apagado</h2>
          <p>Removemos a conta, os registros da lavoura, as fotos e o histórico de pedidos do banco ativo. Arquivos exportados e perfis locais precisam ser apagados em cada aparelho. Em Meus registros, use Meu perfil e Apagar este perfil.</p>
          <p>Backups podem conservar cópias temporárias. Dados de pagamentos mantidos pelo processador seguem os prazos dele e as obrigações legais aplicáveis. Excluir a conta não solicita reembolso.</p>
        </> : <>
          <p>Versão {VERSAO_DOS_TERMOS}. {RESPONSAVEL} {IDENTIFICACAO}</p>
          <h2>Registros e estimativas</h2>
          <p>O MilhoGestor organiza os dados que você informa. Confira área, unidade, peso da saca e valores. Custos e resultados estimados não garantem renda nem substituem orientação agronômica ou contábil.</p>
          <h2>Conta e trabalho sem internet</h2>
          <p>Use informações que você tem autorização para registrar. Proteja seu acesso. Com uma conta, abra o app com internet e espere “Tudo enviado” antes de sair ou trocar de aparelho. Mantenha cópias de segurança. Sem conta, limpar os dados do app ou navegador pode apagar os registros.</p>
          {PRECO > 0 && <>
            <h2>Plano Produtor</h2>
            <p>O Básico é gratuito e permite 1 fazenda e 5 talhões. Por {dinheiro(PRECO / 100)}, o Produtor permite até 3 fazendas e 30 talhões no total por 30 dias corridos, incluindo a data da aprovação, pelo horário de Brasília.</p>
            <p>O Mercado Pago mostra as formas de pagamento disponíveis. Confira o valor e a conta antes de confirmar. Não há cobrança automática. Ao vencer, você volta ao Básico. É possível consultar, editar e exportar os registros existentes. Para criar novos talhões ou fazendas, respeite os limites vigentes.</p>
            <h2>Desistência e suporte</h2>
            <p>Para desistir da compra, escreva ao suporte com o e-mail da conta e a data do pagamento. Solicite em até 7 dias da contratação ou do recebimento do serviço, conforme aplicável, sem prejuízo dos demais direitos previstos em lei. O estorno retorna pelo meio de pagamento utilizado. Não envie dados do cartão.</p>
          </>}
          <h2>Atendimento e encerramento</h2>
          <p>Para comunicar um erro, informe o aparelho e a etapa em que ocorreu. Você pode pedir a exclusão da conta a qualquer momento.</p>
          <Suporte />
          <Link className={link} para="/excluir-conta">Como excluir a conta</Link>
        </>}
      </div>
      <div className="mt-7 flex flex-wrap gap-x-6 border-t pt-3">
        <Link className={link} para="/privacidade">Política de privacidade</Link>
        <Link className={link} para="/">Voltar ao MilhoGestor</Link>
      </div>
    </main>
  )
}
