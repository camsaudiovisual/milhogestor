import { jsPDF } from "jspdf"
import { autoTable } from "jspdf-autotable"
import type { Bloco, Relatorio } from "../dominio/relatorios.ts"

const VERDE = "#075b25"
const MILHO = "#ffc928"
const CLARO = "#f3f5f3"
const BORDA = "#c9d4cc"
const TINTA = "#14251a"
const SUAVE = "#4b5d52"
const MARGEM = 14
const FAIXA = 26

/** As letras do PDF são só as latinas. Traços e aspas viram os do teclado; emoji e outros símbolos saem. */
const limpo = (t: string) =>
  t
    .normalize("NFC")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[^\n\u0020-\u007e\u00a1-\u00ff]/g, " ")
    .replace(/ {2,}/g, " ")
    .trim()

/** Rótulo em cima e valor embaixo, quatro por linha. */
function emGrade(itens: [string, string][]) {
  const linhas: string[][] = []
  for (let i = 0; i < itens.length; i += 4) {
    const quatro = itens.slice(i, i + 4)
    const completar = (lista: string[]) => [...lista.map(limpo), ...Array<string>(4 - lista.length).fill("")]
    linhas.push(completar(quatro.map(([rotulo]) => rotulo)), completar(quatro.map(([, valor]) => valor)))
  }
  return linhas
}

export function gerarPdf(r: Relatorio, { produtor, emitidoEm, logo, exemplo = false }: { produtor: string; emitidoEm: string; logo?: Uint8Array; exemplo?: boolean }) {
  const deitado = r.blocos.some((b) => b.tipo === "tabela" && b.colunas.length > 6)
  const doc = new jsPDF({ orientation: deitado ? "landscape" : "portrait", format: "a4", compress: true })
  const aviso = "Exemplo • Dados fictícios"
  doc.setProperties({ title: `${exemplo ? aviso + " - " : ""}${r.titulo} - MilhoGestor`, creator: "MilhoGestor" })
  doc.setLanguage("pt-BR")
  const largura = doc.internal.pageSize.getWidth()
  const altura = doc.internal.pageSize.getHeight()

  doc.setFillColor(VERDE)
  doc.rect(0, 0, largura, FAIXA, "F")
  if (logo) doc.addImage(logo, "PNG", MARGEM - 2, 4, 18, 18)
  const x = MARGEM + (logo ? 19 : 0)
  doc.setFont("helvetica", "bold").setFontSize(17).setTextColor("#ffffff").text(limpo(r.titulo), x, 13)
  doc.setFontSize(10).text("Milho", x, 19.5)
  doc.setTextColor(MILHO).text("Gestor", x + doc.getTextWidth("Milho"), 19.5)
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor("#ffffff").text(`Emitido em ${emitidoEm}`, largura - MARGEM, 19.5, { align: "right" })

  if (exemplo) doc.setFont("helvetica", "bold").setTextColor(MILHO).text(aviso, largura / 2, 19.5, { align: "center" })

  let y = FAIXA + 5
  const grade = (itens: [string, string][]) => {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGEM, right: MARGEM, bottom: 18 },
      theme: "plain",
      body: emGrade(itens),
      pageBreak: "avoid",
      styles: { textColor: TINTA, cellWidth: (largura - 2 * MARGEM) / 4, overflow: "linebreak" },
      didParseCell: ({ cell, row }) => {
        const rotulo = row.index % 2 === 0
        cell.styles.fontSize = rotulo ? 8.5 : 11
        cell.styles.fontStyle = rotulo ? "normal" : "bold"
        cell.styles.textColor = rotulo ? SUAVE : TINTA
        cell.styles.cellPadding = rotulo ? { top: 1.5, right: 3, bottom: 0, left: 0 } : { top: 0.5, right: 3, bottom: 1.5, left: 0 }
      },
      didDrawPage: ({ cursor }) => void (y = cursor!.y),
    })
  }
  const tabela = (b: Extract<Bloco, { tipo: "tabela" }>) =>
    autoTable(doc, {
      startY: y,
      margin: { top: MARGEM, left: MARGEM, right: MARGEM, bottom: 18 },
      theme: "plain",
      head: [b.colunas.map((c) => limpo(c.titulo))],
      body: b.linhas.map((l) => l.map(limpo)),
      foot: b.total && [b.total.map(limpo)],
      showFoot: "lastPage",
      rowPageBreak: "avoid",
      styles: { fontSize: 9, textColor: TINTA, cellPadding: { vertical: 1.8, horizontal: 2 }, lineColor: BORDA, lineWidth: { bottom: 0.2 }, valign: "top" },
      // A linha na cor do fundo tampa a fresta que aparece entre as células.
      headStyles: { fillColor: VERDE, textColor: "#ffffff", fontStyle: "bold", lineColor: VERDE, lineWidth: 0.1, valign: "bottom" },
      footStyles: { fillColor: CLARO, fontStyle: "bold", lineColor: CLARO, lineWidth: 0.1 },
      didParseCell: ({ cell, column, section }) => {
        if (!b.colunas[column.index].numero) return
        cell.styles.halign = "right"
        // Número não quebra de linha: "R$" ficaria longe do valor.
        if (section !== "head") cell.styles.cellWidth = "wrap"
      },
      didDrawPage: ({ cursor }) => void (y = cursor!.y),
    })

  const espaco = (precisa: number) => {
    if (y + precisa <= altura - 18) return
    doc.addPage()
    y = MARGEM
  }

  grade([["Produtor", produtor], ...r.filtros])
  for (const b of r.blocos) {
    // O título nunca fica sozinho no pé da página.
    espaco(32)
    y += 9
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(VERDE).text(limpo(b.titulo), MARGEM, y)
    y += 2.5
    if (b.tipo === "resumo") grade(b.itens)
    else if (b.linhas.length) tabela(b)
    else {
      doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(SUAVE).text(limpo(b.vazio), MARGEM, y + 4)
      y += 5
    }
  }

  doc.setFont("helvetica", "normal").setFontSize(9)
  for (const nota of r.notas) {
    const linhas = doc.splitTextToSize(limpo(nota), largura - 2 * MARGEM) as string[]
    espaco(linhas.length * 4 + 6)
    doc.setTextColor(SUAVE).text(linhas, MARGEM, y + 8)
    y += linhas.length * 4 + 2
  }

  const paginas = doc.getNumberOfPages()
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i)
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(SUAVE)
    if (exemplo) doc.setFont("helvetica", "bold").setTextColor(VERDE)
    doc.text(exemplo ? aviso : limpo(`${r.titulo} - ${produtor}`), MARGEM, altura - 9)
    doc.text(`Página ${i} de ${paginas}`, largura - MARGEM, altura - 9, { align: "right" })
  }
  return doc
}
