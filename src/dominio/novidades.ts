// Histórico mostrado em Novidades. A mais nova vem primeiro.
// O número é o do APK: 0.1 mais a quantidade de commits da main. Confira antes de publicar.

export type Versao = { versao: string; data: string; novo?: string[]; melhor?: string[]; corrigido?: string[] }

export const NOVIDADES: Versao[] = [
  {
    versao: "0.1.25",
    data: "2026-12-27",
    corrigido: ["Sair da conta com o app aberto em duas abas não abre mais a conta de novo na outra", "Um e-mail comprido com letra grande não sai mais da tela do aceite"],
  },
  {
    versao: "0.1.23",
    data: "2026-12-27",
    melhor: ["Ao sair da conta, o acesso deste aparelho é encerrado na hora no servidor", "O limite de espaço da conta vale também para os registros, com aviso quando acabar"],
    corrigido: ["O servidor recusa endereço de foto inválido"],
  },
  {
    versao: "0.1.20",
    data: "2026-12-27",
    novo: ["O app pergunta se pode usar sua localização na previsão do tempo"],
    corrigido: ["A previsão do tempo se atualiza com o app aberto e tenta de novo quando a busca falha"],
  },
  { versao: "0.1.19", data: "2026-12-27", melhor: ["Ícone do app redesenhado, com a espiga maior e em destaque"] },
  {
    versao: "0.1.18",
    data: "2026-12-27",
    novo: [
      "Vendas em lotes e contratos, com estoque, preço médio e simulação do que falta vender",
      "Contas a pagar com vencimento, alerta e custo combinado em sacas",
      "Previsão do tempo da fazenda, com a condição para pulverizar",
      "Chuva acumulada na safra, por talhão e por mês",
      "Romaneio com desconto de umidade, impureza e grãos ardidos",
      "Lançamento por voz: você fala, o app preenche e você confere",
      "Lembretes do ciclo na hora de lançar o plantio",
      "Resumo da safra e ocorrências com foto pelo WhatsApp",
      "Backup com fotos e planilhas de despesas, colheitas e vendas",
      "Aparência Sol forte, em Mais",
      "Avisos com o app fechado, no Android",
    ],
    melhor: [
      "Diário lança em vários talhões de uma vez e aceita quantidade por hectare",
      "Página do talhão reúne estágio, chuva, custo e linha do tempo",
      "Fotos abrem em tela cheia, com zoom",
      "Marcar feita e Marcar paga podem ser desfeitos",
      "Mais de uma ocorrência na mesma vistoria",
      "Fazenda, talhões e safra em uma tela só, para quem está começando",
      "Só baixa do servidor o que mudou",
    ],
  },
  { versao: "0.1.17", data: "2026-12-27", novo: ["Análise de solo, preparo do solo e colheita mecanizada nas despesas"] },
  { versao: "0.1.15", data: "2026-12-27", melhor: ["Painel destaca o resultado e o custo de cada saca"] },
  { versao: "0.1.12", data: "2026-12-26", novo: ["Conta do Google para abrir os registros em outro aparelho", "Cópia de Meus registros para a conta, com as fotos"] },
  { versao: "0.1.10", data: "2026-12-26", novo: ["O app se atualiza sozinho, sem interromper um registro"] },
  { versao: "0.1.9", data: "2026-12-26", novo: ["Preço da saca no estado da fazenda, pela Conab", "Preço do dia em Campinas, pelo CEPEA"] },
  { versao: "0.1.7", data: "2026-12-26", novo: ["Modo escuro", "Faixa da semana no diário"] },
]

export const VERSAO = NOVIDADES[0].versao
