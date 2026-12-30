// Guarda no aparelho os arquivos do app, para ele abrir sem internet. O vite.config.ts preenche a versão e a lista.
// Dados e fotos do produtor nunca passam por aqui: quem cuida deles é o armazem.ts.
const CAIXA = "milhogestor-__VERSAO__"
const ARQUIVOS = __ARQUIVOS__

self.addEventListener("install", (e) =>
  e.waitUntil(
    // Enquanto há uma edição em andamento, a tela ainda precisa dos arquivos da versão anterior.
    caches.open(CAIXA).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: "reload" }))))
  )
)

self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith("milhogestor-") && n !== CAIXA).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  )
)

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== "GET" || url.origin !== location.origin) return
  if (url.pathname.startsWith("/android/")) return
  if (url.pathname.startsWith("/auth/v1/")) return // no servidor local, o login fica no mesmo endereço do app
  const alvo = e.request.mode === "navigate" ? ARQUIVOS[0] : url.pathname
  if (!ARQUIVOS.includes(alvo)) return
  e.respondWith(caches.match(alvo, { cacheName: CAIXA }).then((guardado) => guardado ?? fetch(e.request)))
})

// A pessoa tocou em "Atualizar" no aviso de versão nova.
self.addEventListener("message", (e) => {
  if (e.data === "atualizar") e.waitUntil(self.skipWaiting())
})
