// Gera um APK universal com as ferramentas oficiais do SDK Android, sem dependências nativas.
import { execFileSync } from "node:child_process"
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { build } from "vite"

process.chdir(resolve(import.meta.dirname, ".."))
const sdk = process.env.ANDROID_HOME
const jdk = process.env.JAVA_HOME
const numero = process.argv[2]
if (!jdk || !sdk) throw new Error("Informe JAVA_HOME e ANDROID_HOME.")
if (!/^(0|[1-9][0-9]{0,8})$/.test(numero)) throw new Error("Use npm run android -- NUMERO, com um inteiro de 0 a 999999999.")
const ferramentas = join(sdk, "build-tools", "36.0.0")
const plataforma = join(sdk, "platforms", "android-36", "android.jar")
const destino = resolve("android/build")
const apk = join(destino, "MilhoGestor-sem-assinatura.apk")
// Além dos dois preços do milho e da previsão do tempo, o único endereço da internet que a página do app pode acessar. Sem o login do Google, nenhum.
const servidor = process.env.VITE_LOGIN_GOOGLE === "sim" ? new URL(process.env.VITE_SUPABASE_URL).origin : ""
const executar = (programa, ...args) => execFileSync(programa + (process.platform === "win32" ? ".exe" : ""), args, { stdio: "inherit" })
const java = (nome, ...args) => executar(join(jdk, "bin", nome), ...args)
const android = (nome, ...args) => executar(join(ferramentas, nome), ...args)

await build({ mode: "android", build: { outDir: "dist-android" } })
mkdirSync(destino, { recursive: true })
const tmp = mkdtempSync(join(destino, "montagem-"))
try {
  for (const pasta of ["res/drawable-nodpi", "res/drawable", "classes", "dex"]) mkdirSync(join(tmp, pasta), { recursive: true })
  copyFileSync("public/icones/icone-512.png", join(tmp, "res/drawable-nodpi/icone.png"))
  copyFileSync("android/aviso.xml", join(tmp, "res/drawable/aviso.xml"))
  cpSync("dist-android", join(tmp, "assets/web"), { recursive: true, filter: arquivo => !["_headers", "_redirects"].includes(basename(arquivo)) })
  writeFileSync(join(tmp, "assets/servidor.txt"), servidor)
  const recursos = join(tmp, "recursos.zip")
  const base = join(tmp, "base.apk")
  const classes = join(tmp, "classes.jar")
  android("aapt2", "compile", "--dir", join(tmp, "res"), "-o", recursos)
  android("aapt2", "link", "-o", base, "-I", plataforma, "--manifest", resolve("android/AndroidManifest.xml"),
    "--version-code", String(1000 + Number(numero)), "--version-name", "0.1." + numero,
    "--min-sdk-version", "26", "--target-sdk-version", "36", recursos)
  const fontes = readdirSync("android").filter(arq => arq.endsWith(".java")).map(arq => join("android", arq))
  java("javac", "--release", "8", "-encoding", "UTF-8", "-classpath", plataforma, "-d", join(tmp, "classes"), ...fontes)
  java("jar", "cf", classes, "-C", join(tmp, "classes"), ".")
  java("java", "-cp", join(ferramentas, "lib/d8.jar"), "com.android.tools.r8.D8",
    "--min-api", "26", "--lib", plataforma, "--output", join(tmp, "dex"), classes)
  // O aapt2 no Windows grava subpastas de assets com barras invertidas. O jar usa caminhos ZIP em ambos os sistemas.
  java("jar", "uf", base, "-C", join(tmp, "dex"), "classes.dex", "-C", tmp, "assets")
  const entradas = execFileSync(join(jdk, "bin", process.platform === "win32" ? "jar.exe" : "jar"), ["tf", base], { encoding: "utf8" }).split(/\r?\n/)
  if (!entradas.includes("assets/web/index.html") || entradas.some(nome => nome.includes("\\"))) throw new Error("Caminhos do app inválidos no APK.")
  android("zipalign", "-f", "-P", "16", "4", base, apk)
  android("zipalign", "-c", "-P", "16", "4", apk)
  console.log("APK sem assinatura gerado em", apk)
} finally {
  if (dirname(tmp) === destino && basename(tmp).startsWith("montagem-")) rmSync(tmp, { recursive: true, force: true })
}
