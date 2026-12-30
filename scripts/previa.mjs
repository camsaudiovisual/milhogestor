// Prévia comercial sem serviço de pagamento, conta real, .env local ou gravação no servidor.
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { build } from "vite"

const pasta = mkdtempSync(join(tmpdir(), "milhogestor-previa-"))
process.once("exit", () => rmSync(pasta, { recursive: true, force: true }))
for (const chave of Object.keys(process.env))
  if (chave.startsWith("VITE_") || chave === "FIREBASE_AUTH_EMULATOR_HOST") delete process.env[chave]
Object.assign(process.env, {
  VITE_COMERCIAL: "sim", VITE_PREVIA_LOCAL: "sim", VITE_PRECO_PRODUTOR_CENTAVOS: "2990",
  VITE_RESPONSAVEL: "Demonstração local", VITE_CONTATO_PRIVACIDADE: "privacidade@example.com",
  VITE_SUPORTE: "suporte@example.com", DIST: pasta, PORTA: process.env.PORTA || "4174",
})
await build({ mode: "teste", build: { outDir: pasta } })
const { abrirNuvem, iniciarServidor } = await import("./nuvem-local.mjs")
const nuvem = await abrirNuvem(null)
await nuvem.DB.exec("update planos set max_fazendas=1,max_talhoes=5 where id='basico'; update planos set preco_mensal=29.90 where id='produtor'")
const servidor = iniciarServidor(nuvem)
for (const sinal of ["SIGINT", "SIGTERM"]) process.once(sinal, () => {
  servidor.close()
  servidor.closeAllConnections()
  process.exit(0)
})
