import { useState, useSyncExternalStore } from "react"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FieldLabel } from "@/components/ui/field"
import { desafioAtual, observarDesafio } from "@/dados/desafio"
import { supabase } from "@/dados/supabase"

function Codigo({ valor, mudar, reserva = false }: { valor: string; mudar: (v: string) => void; reserva?: boolean }) {
  return (
    <Field>
      <FieldLabel htmlFor="codigo-mfa">{reserva ? "Código de recuperação" : "Código de 6 dígitos"}</FieldLabel>
      <Input id="codigo-mfa" autoComplete="one-time-code" inputMode={reserva ? "text" : "numeric"} spellCheck={false}
        value={valor} maxLength={reserva ? 40 : 8} onChange={(e) => mudar(e.target.value.replace(/\s/g, ""))} />
    </Field>
  )
}

export function ConfirmarEntrada() {
  const pedido = useSyncExternalStore(observarDesafio, desafioAtual)
  return pedido && <Entrada confirmar={pedido.confirmar} cancelar={pedido.cancelar} />
}

function Entrada({ confirmar, cancelar }: { confirmar: (v: string) => Promise<string>; cancelar: () => void }) {
  const [codigo, mudar] = useState("")
  const [reserva, usarReserva] = useState(false)
  const [erro, falha] = useState("")
  const [ocupado, esperar] = useState(false)
  async function enviar() {
    if (ocupado || codigo.length !== (reserva ? 32 : 6)) return
    esperar(true)
    falha(await confirmar(codigo))
    esperar(false)
  }
  return (
    <AlertDialog open onOpenChange={(abrir) => { if (!abrir && !ocupado) cancelar() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirme sua entrada</AlertDialogTitle>
          <AlertDialogDescription>
            {reserva ? "Use a chave de recuperação salva na ativação. Isso desativa a verificação e encerra as outras sessões. Ative novamente em Meu perfil."
              : "Abra o aplicativo autenticador e digite o código do MilhoGestor."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
          <Codigo valor={codigo} mudar={mudar} reserva={reserva} />
          {erro && <p role="alert" className="text-destructive">{erro}</p>}
          <Button type="submit" disabled={ocupado || codigo.length !== (reserva ? 32 : 6)}>{ocupado ? "Conferindo…" : "Confirmar entrada"}</Button>
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => { usarReserva(!reserva); mudar(""); falha("") }}>
            {reserva ? "Usar autenticador" : "Usar código de recuperação"}
          </Button>
          <Button type="button" variant="ghost" disabled={ocupado} onClick={cancelar}>Cancelar</Button>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}

type Estado = { ativa?: boolean; disponivel?: boolean; segredo?: string; reserva?: string }
export function Seguranca() {
  const [aberto, abrir] = useState(false)
  const [estado, definir] = useState<Estado>({})
  const [codigo, mudar] = useState("")
  const [salvo, guardar] = useState(false)
  const [ciente, confirmarAcesso] = useState(false)
  const [erro, falha] = useState("")
  const [ocupado, esperar] = useState(false)
  const [aviso, informar] = useState("")
  function fechar() {
    abrir(false)
    definir({})
    guardar(false)
    confirmarAcesso(false)
    mudar("")
    falha("")
    informar("")
  }
  async function agir(acao: "estado" | "preparar" | "ativar" | "desativar") {
    if (ocupado) return
    abrir(true)
    esperar(true)
    falha("")
    try {
      const { data, error } = await supabase.rpc("autenticador", { acao, codigo })
      if (error) {
        if (error.code === "entre_novamente") throw new Error("Para ativar, saia e entre novamente. Antes de sair, confira se os registros foram enviados.")
        if (error.code === "codigo_invalido") throw new Error("Código inválido ou já usado. Tente o próximo código.")
        if (error.code === "configuracao_expirada") throw new Error("O prazo acabou. Feche e recomece a ativação.")
        if (error.code === "limite_mfa") throw new Error("Muitas tentativas. Aguarde cinco minutos.")
        throw new Error("Não foi possível consultar a segurança da conta. Confira a conexão e a versão do app.")
      }
      definir(data)
      mudar("")
      if (acao === "ativar" || acao === "desativar") informar(acao === "ativar" ? "Verificação ativada" : "Verificação desativada")
    } catch (e) { falha((e as Error).message) }
    finally { esperar(false) }
  }
  const preparou = !!estado.segredo
  return (
    <>
      <Button type="button" variant="outline" onClick={() => void agir("estado")}>Verificação em duas etapas</Button>
      <AlertDialog open={aberto} onOpenChange={(v) => { if (!v && !ocupado) fechar() }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{aviso || "Verificação em duas etapas"}</AlertDialogTitle>
            <AlertDialogDescription>
              {aviso ? "As outras sessões foram encerradas." : preparou ? "No seu autenticador, adicione MilhoGestor com uma chave baseada em tempo. Use a chave abaixo."
                : estado.ativa ? "Ativada. Para desativar, digite um código novo do autenticador."
                : estado.disponivel === false ? "A ativação ainda não está disponível neste servidor."
                : "Você precisará do autenticador a cada nova entrada. O aplicativo Android antigo e o site anterior não aceitam o código. Se depende deles, aguarde a atualização."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {preparou && (
            <div className="grid min-w-0 gap-3">
              <code className="select-all break-all font-bold">{estado.segredo}</code>
              <p>Guarde este código de recuperação fora do celular. Ele só aparece agora e permite entrar se perder o aparelho.</p>
              <code className="select-all break-all font-bold">{estado.reserva}</code>
              <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={salvo} onChange={(e) => guardar(e.target.checked)} />Guardei o código de recuperação</label>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" checked={ciente} onChange={(e) => confirmarAcesso(e.target.checked)} />
                Entendi que, enquanto a verificação estiver ativa, não poderei entrar pelas versões antigas.
              </label>
            </div>
          )}
          {!aviso && (preparou || estado.ativa) && <>
            <Codigo valor={codigo} mudar={mudar} />
            <p className="text-sm text-muted-foreground">Ao confirmar, os outros aparelhos sairão da conta. Confira se já enviaram os registros.</p>
          </>}
          {erro && <p className="text-destructive" role="alert">{erro}</p>}
          <AlertDialogFooter>
            <Button type="button" variant="outline" disabled={ocupado} onClick={fechar}>Fechar</Button>
            {!aviso && (preparou || estado.ativa || estado.disponivel) && (
              <Button type="button" disabled={ocupado || (preparou && (!salvo || !ciente)) || ((preparou || estado.ativa) && codigo.length !== 6)}
                onClick={() => void agir(preparou ? "ativar" : estado.ativa ? "desativar" : "preparar")}>
                {ocupado ? "Conferindo…" : preparou ? "Ativar" : estado.ativa ? "Desativar" : "Configurar"}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
