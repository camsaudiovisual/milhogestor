import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import "@/lib/tema"
import { ConfirmarEntrada } from "@/telas/seguranca"
import App from "./App.tsx"
import { Toaster } from "@/components/ui/toast"
import { iniciarConta } from "@/dados/conta"
import { iniciarServico } from "@/lib/versao"
import { ANDROID } from "@/lib/android"

// O site também é publicado em hospedagens sem configuração de cabeçalhos HTTP.
if (window.top !== window.self) throw new Error("Abra o MilhoGestor diretamente.")

iniciarConta()
if (!ANDROID) void iniciarServico().catch(console.error)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Toaster>
      <App />
      <ConfirmarEntrada />
    </Toaster>
  </StrictMode>
)
