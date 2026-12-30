// Gera um APK universal com as ferramentas oficiais do SDK Android, sem dependências nativas.
import { execFileSync } from "node:child_process"
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { build } from "vite"

process.chdir(resolve(import.meta.dirname, ".."))
const sdk = process.env.ANDROID_HOME
const jdk = process.env.JAVA_HOME
const play = process.argv[2] === "--play"
const numero = process.argv[play ? 3 : 2]
const bundletool = process.env.BUNDLETOOL_JAR
if (play && !bundletool) throw new Error("Informe BUNDLETOOL_JAR com o caminho do bundletool oficial.")
process.env.VITE_PLAY = play ? "sim" : "nao"
if (play) process.env.VITE_COMERCIAL = "sim"
if (!jdk || !sdk) throw new Error("Informe JAVA_HOME e ANDROID_HOME.")
if (!/^(0|[1-9][0-9]{0,8})$/.test(numero)) throw new Error("Use npm run android -- NUMERO, com um inteiro de 0 a 999999999.")
const ferramentas = join(sdk, "build-tools", "36.0.0")
const plataforma = join(sdk, "platforms", "android-36", "android.jar")
const destino = resolve(process.env.ANDROID_OUTPUT_DIR || "android/build")
const apk = join(destino, "MilhoGestor-sem-assinatura.apk")
// Além dos dois preços do milho e da previsão do tempo, o único endereço da internet que a página do app pode acessar. Sem o login do Google, nenhum.
const servidor = process.env.VITE_LOGIN_GOOGLE === "sim" ? new URL(process.env.VITE_SUPABASE_URL).origin : ""
const executar = (programa, ...args) => execFileSync(programa + (process.platform === "win32" ? ".exe" : ""), args, { stdio: "inherit" })
const java = (nome, ...args) => executar(join(jdk, "bin", nome), ...args)
const android = (nome, ...args) => executar(join(ferramentas, nome), ...args)

mkdirSync(destino, { recursive: true })
const tmp = mkdtempSync(join(destino, "montagem-"))
try {
  const web = join(tmp, "web")
  await build({ mode: "android", build: { outDir: web } })
  for (const pasta of ["res/drawable-nodpi", "res/drawable", "classes", "dex"]) mkdirSync(join(tmp, pasta), { recursive: true })
  copyFileSync("public/icones/icone-512.png", join(tmp, "res/drawable-nodpi/icone.png"))
  copyFileSync("android/aviso.xml", join(tmp, "res/drawable/aviso.xml"))
  cpSync(web, join(tmp, "assets/web"), { recursive: true, filter: arquivo => !["_headers", "_redirects"].includes(basename(arquivo)) })
  writeFileSync(join(tmp, "assets/servidor.txt"), servidor)
  const recursos = join(tmp, "recursos.zip")
  const base = join(tmp, "base.apk")
  const classes = join(tmp, "classes.jar")
  android("aapt2", "compile", "--dir", join(tmp, "res"), "-o", recursos)
  const manifesto = join(tmp, "AndroidManifest.xml")
  const original = readFileSync("android/AndroidManifest.xml", "utf8")
  const permissoes = process.env.VITE_COMERCIAL === "sim" ? original.replace(/^.*android\.permission\.ACCESS_COARSE_LOCATION.*$/gm, "") : original
  writeFileSync(manifesto, play ? permissoes.replace(/^.*android\.permission\.(REQUEST_INSTALL_PACKAGES|UPDATE_PACKAGES_WITHOUT_USER_ACTION).*$/gm, "") : permissoes)
  android("aapt2", "link", ...(play ? ["--proto-format"] : []), "-o", base, "-I", plataforma, "--manifest", manifesto,
    "--version-code", String(1000 + Number(numero)), "--version-name", "0.1." + numero,
    "--min-sdk-version", "26", "--target-sdk-version", "36", recursos)
  const fontes = readdirSync("android").filter(arq => arq.endsWith(".java")).map(arq => join("android", arq))
  if (play) {
    fontes.splice(fontes.indexOf(join("android", "Atualizacoes.java")), 1, join("android", "play", "Atualizacoes.java"))
  }
  const canal = join(tmp, "Distribuicao.java")
  writeFileSync(canal, `package br.com.camsaudiovisual.milhogestor;
    final class Distribuicao { static final boolean COMERCIAL = ${process.env.VITE_COMERCIAL === "sim"}; }`)
  fontes.push(canal)
  java("javac", "--release", "8", "-encoding", "UTF-8", "-classpath", plataforma, "-d", join(tmp, "classes"), ...fontes)
  java("jar", "cf", classes, "-C", join(tmp, "classes"), ".")
  java("java", "-cp", join(ferramentas, "lib/d8.jar"), "com.android.tools.r8.D8",
    "--min-api", "26", "--lib", plataforma, "--output", join(tmp, "dex"), classes)
  if (play) {
    const modulo = join(tmp, "modulo.zip")
    const recursosPlay = join(tmp, "play")
    mkdirSync(join(recursosPlay, "manifest"), { recursive: true })
    execFileSync(join(jdk, "bin", process.platform === "win32" ? "jar.exe" : "jar"),
      ["xf", base, "AndroidManifest.xml", "resources.pb", "res"], { cwd: recursosPlay })
    copyFileSync(join(recursosPlay, "AndroidManifest.xml"), join(recursosPlay, "manifest/AndroidManifest.xml"))
    java("jar", "cMf", modulo, "-C", recursosPlay, "manifest", "-C", recursosPlay, "resources.pb",
      "-C", recursosPlay, "res", "-C", tmp, "dex", "-C", tmp, "assets")
    const pacote = join(tmp, "MilhoGestor.aab")
    java("java", "-jar", bundletool, "build-bundle", "--modules=" + modulo, "--output=" + pacote)
    java("java", "-jar", bundletool, "validate", "--bundle=" + pacote)
    const entrega = join(destino, servidor ? "MilhoGestor-sem-assinatura.aab" : "MilhoGestor-ensaio-local.aab")
    copyFileSync(pacote, entrega)
    console.log("AAB sem assinatura gerado em", entrega)
  } else {
    // O aapt2 no Windows grava subpastas de assets com barras invertidas. O jar usa caminhos ZIP em ambos os sistemas.
    java("jar", "uf", base, "-C", join(tmp, "dex"), "classes.dex", "-C", tmp, "assets")
    const entradas = execFileSync(join(jdk, "bin", process.platform === "win32" ? "jar.exe" : "jar"), ["tf", base], { encoding: "utf8" }).split(/\r?\n/)
    if (!entradas.includes("assets/web/index.html") || entradas.some(nome => nome.includes("\\"))) throw new Error("Caminhos do app inválidos no APK.")
    android("zipalign", "-f", "-P", "16", "4", base, apk)
    android("zipalign", "-c", "-P", "16", "4", apk)
    console.log("APK sem assinatura gerado em", apk)
  }
} finally {
  if (dirname(tmp) === destino && basename(tmp).startsWith("montagem-")) rmSync(tmp, { recursive: true, force: true })
}
