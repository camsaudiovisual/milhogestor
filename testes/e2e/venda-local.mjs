// Só para o teste de navegador. Nenhuma chamada a serviços de pagamento reais.
import { abrirNuvem, iniciarServidor } from "../../scripts/nuvem-local.mjs"

const nuvem = await abrirNuvem(null)
const apk = new Blob(["APK de ensaio local"])
Object.assign(nuvem.env, {
  ANDROID_VERSAO: "0.1.29",
  ANDROID_APK_TESTE: {
    head: async () => ({ size: apk.size }),
    get: async () => ({ body: apk.stream(), size: apk.size }),
  },
  MP_TOKEN: "teste", MP_ASSINATURA: "teste", MP_RECEBEDOR: "42",
  MP_AMBIENTE: "teste", SITE_VENDAS: "https://site.exemplo/", VENDAS_WEB: "sim",
})
await nuvem.DB.exec("update planos set max_fazendas=1,max_talhoes=5 where id='basico';update planos set preco_mensal=29.9 where id='produtor'")
let referencia
const local = globalThis.fetch
globalThis.fetch = (url, opcoes) => {
  if (url === "https://api.mercadopago.com/checkout/preferences") {
    const { external_reference } = JSON.parse(opcoes.body)
    referencia = external_reference
    return Response.json({ collector_id: 42, sandbox_init_point: "https://sandbox.mercadopago.com.br/checkout/?teste=" + external_reference })
  }
  if (url === "https://api.mercadopago.com/v1/payments/123" && referencia) {
    const data = new Date().toISOString()
    return Response.json({ id: 123, status: "approved", date_approved: data, date_last_updated: data,
      external_reference: referencia, currency_id: "BRL", transaction_amount: 29.9, collector_id: 42, live_mode: false })
  }
  if (String(url).startsWith("https://api.mercadopago.com/")) throw new Error("Acesso externo bloqueado")
  return local(url, opcoes)
}
iniciarServidor(nuvem)
