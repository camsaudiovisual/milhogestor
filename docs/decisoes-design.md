# Decisões de design do MilhoGestor

27 de dezembro de 2026

A página acompanha uma pergunta do produtor. Quanto custa cada saca de milho? A demonstração responde com uma safra fictícia. O simulador permite refazer a conta com outros números, e o painel mostra o custo da safra escolhida.

Os pedidos de tirar o sublinhado, mostrar o celular na mão de um homem no campo e projetar sombra nos três botões definiram a direção. As escolhas de composição, ritmo e interação estão abaixo.

## Apresentação

| Área | Escolha | Alternativas consideradas | Motivo |
| --- | --- | --- | --- |
| Primeira tela | Título central sobre uma lavoura ilustrada | Foto ao lado do acesso, painel inclinado ou colheitadeira em tela cheia | O visitante entende o benefício e consegue experimentar o app logo na entrada. |
| Título | “Saiba quanto custa cada saca de milho” | Começar pelo slogan da marca ou por uma lista de funções | A frase liga a página ao valor que o produtor encontra no painel. |
| Cores | Verde mata, amarelo milho e céu claro, com versão escura | Fundo preto, tons neutros ou verde em toda a primeira tela | As cores aproximam a página do app e deixam espaço para ler o título e as ações. |
| Tipografia do site | DM Sans e DM Serif Display em itálico, com “saca de milho” em verde | Inter com Instrument Serif, Plus Jakarta Sans, Outfit com Fraunces, Cal Sans ou Figtree sozinha | A serifa destaca o que se produz. A fonte sem serifa mantém os números e controles fáceis de ler. |
| Entrada do título | Duas linhas com movimento breve e sem sublinhado | Desenhar um traço amarelo, trocar palavras ou animar letra por letra | O texto aparece por inteiro, sem mexer na posição dos botões. |
| Sombras dos três botões | Sombra curta junto à base e sombra ampla esverdeada sob Google, fazenda de exemplo e Android | Uma única sombra preta, contorno ou brilho colorido | A base dá relevo. A sombra se expande quando o ponteiro passa e encurta quando a pessoa pressiona. |
| Uso sem conta | Uma frase curta ligando “Meus registros” ao armazenamento no navegador | Terceiro botão de igual destaque ou aviso separado do link | A pessoa distingue a conta do Google, a fazenda fictícia e os dados que ficam apenas neste navegador. |
| Download no celular | “Baixar app” com nome acessível que identifica o Android | Ícone sozinho ou repetir “Baixar para Android” em todas as larguras | A marca, o tema e o botão cabem na mesma linha em 320 px. |
| Rolagem | Trator, rodas, sol, nuvens, aves e folhas acompanham a rolagem nos dois sentidos | Paisagem estática, vídeo de fundo ou travar a rolagem por vários trechos | O visitante conduz o movimento e pode ir direto ao trecho que interessa. |
| Dúvidas | Foto da colheita com deslocamento discreto e perguntas expansíveis | Outra ilustração, respostas sempre abertas ou foto panorâmica mais estreita | O recorte preserva o topo da máquina no celular. Cada resposta abre sem tirar o visitante da página. |

## Demonstração e simulador

| Área | Escolha | Alternativas consideradas | Motivo |
| --- | --- | --- | --- |
| Cena no campo | Mão com manga xadrez, milharal desfocado e aparelho quase de frente | Celular isolado, inclinação acentuada ou pasto ao fundo | A manga e o enquadramento seguem a referência enviada. A posição deixa os números legíveis. |
| Tela do aparelho | Cinco capturas do próprio MilhoGestor sobre a imagem gerada por IA | Desenhar uma réplica, gerar letras na foto ou usar vídeo gravado | O visor preserva os textos, os botões e os números que aparecem no app. |
| Sequência | Concluir uma tarefa, registrar diesel e mostrar o custo por saca | Abrir com o resultado ou percorrer todos os menus | A sequência liga a atividade no talhão ao custo estimado de R$ 15,63 por saca da Fazenda Santa Rita. |
| Gestos | Marcar o toque, revelar o valor da despesa, preencher o gráfico e circular o custo | Cursor de computador ou transição entre imagens estáticas | O olhar acompanha cada ação sem que o toque cubra o texto do botão ou os algarismos. |
| Ritmo | Uma passagem de 15 segundos, cinco por cena, com pausa e repetição a pedido | Repetição infinita, vídeo com som ou troca apenas manual | A sequência pausa ao sair da tela ou da aba. Escolher uma etapa permite examiná-la no próprio ritmo. |
| Movimento reduzido | Cenas estáticas selecionáveis, sem rolagem animada nem deslocamento dos botões | Apenas acelerar as animações ou retirar a demonstração | A preferência do aparelho preserva o conteúdo e o acesso a cada etapa. |
| Ampliação | “Ampliar tela” mostra o app centralizado e mantém a cena e a pausa | Janela separada, zoom da página ou abrir o arquivo da imagem | A pessoa pode ler os valores e voltar à foto no mesmo ponto. |
| Controles | Etapas e controles acima da cena no celular, ao lado no computador e no celular deitado | Miniaturas, deslizar sem botões ou controles sobre a foto | O botão de pausa fica previsível e a mão ou a legenda não cobrem o app. |
| Simulador | Campos editáveis abaixo da demonstração, com acesso pelo menu | Inserir os campos na última cena ou mostrar apenas um resultado fixo | Trocar de cena mantém a conta digitada. A simulação não cria perfil, salva dados nem altera a safra. |

## Aplicativo

| Área | Escolha | Alternativas consideradas | Motivo |
| --- | --- | --- | --- |
| Entrada no Android | Escolha direta de perfil sob a paisagem compacta | Repetir a página comercial inteira | Quem instalou o app chega à conta, ao exemplo e aos registros locais sem percorrer a apresentação. |
| Painel | Custo por saca com acesso ao Financeiro e percentual da área colhida | Manter o custo apenas no Financeiro ou recolher os seis indicadores | O painel responde à pergunta da entrada e preserva os números da safra para comparação. |
| Prioridade no celular | Alertas graves e atalhos antes do resultado | Mostrar três alertas sempre ou colocar os atalhos depois dos indicadores | O produtor vê o aviso urgente e alcança os quatro registros frequentes sem percorrer todo o painel. |
| Registrar | Busca sem acentos, atalhos compactos e contexto de fazenda e safra | Só grade de ícones ou ação para repetir o último registro | A busca ajuda com texto ampliado. Repetir um lançamento poderia duplicar dados ou usar o talhão errado. |
| Cabeçalho | Sincronização e sino no celular, com a aparência em Mais. O computador mantém o botão de tema | Manter os três controles no topo do celular | A aparência muda pouco. O nome da fazenda ganha espaço, e a nuvem usa cor para mostrar o que falta enviar. |
| Sol forte | Terceira aparência, com fundo branco e texto quase preto | Aumentar o contraste do tema claro para todos | Quem lê ao sol escolhe, e o tema claro conserva as cores da marca. |
| Previsão do tempo | Cartão no painel com o agora e tela com dez dias em barras na mesma escala | Tabela por hora ou mapa de chuva | O produtor compara os dias e vê a janela para pulverizar sem ler números soltos. |
| Voz | Preenche o formulário e para ali | Salvar direto da fala | Um talhão ou valor mal entendido é corrigido antes de entrar na conta. |
| Texto do app | Manter Figtree nos formulários, botões internos e indicadores | Trocar toda a interface por DM Sans | A largura dos números e os alvos de toque já estavam validados com texto ampliado. |

## Referências consultadas

- [Chop](https://trychop.dev/), [Zoes](https://zoes.dev/) e [Glyph](https://tryglyph.app/) inspiraram a abertura com uma cena em volta do texto.
- [T3](https://t3.codes/) e [VBASE](https://vbase.studio/) orientaram o movimento reversível das camadas e a chegada da tela de produto.
- [abble](https://abble.si/) inspirou o contraste entre letras retas e itálicas. [Cal.com](https://cal.com/pt-BR) orientou o tamanho do título e a demonstração direta.
- O controle da reprodução veio de [Skimbly](https://skimbly.com/). As etapas selecionáveis seguem o princípio usado em [Zoes](https://zoes.dev/).
- Os painéis [mobile](https://refcat.app/dashboard?scope=mobile) e [desktop](https://refcat.app/dashboard?scope=desktop) do Refcat pediram login. A pesquisa usou o [site público](https://refcat.app/pt-br), o [catálogo de fluxos](https://refcat.app/en/library/apps/revolut-1nidw2) e telas públicas de [Uber](https://refcat.app/uber/reserving.webp) e [Airbnb](https://refcat.app/airbnb-2.webp).
- O [Land-book](https://land-book.com/) pediu verificação de segurança. Reutilizei as capturas da pesquisa anterior de Collie, Halter, Arva e Harvestra. As fotos em tela cheia e a composição em duas colunas orientaram a seção de dúvidas.

## Manutenção

A cena de Diário mostra “Marcar feita” antes e depois do toque. A de Gastos usa a despesa “Diesel do plantio”, de R$ 7.320. A de Resultado usa R$ 228.910 de gastos e 14.650 sacas previstas. A fazenda é fictícia.

As capturas têm 780 × 1.520 pixels, com a interface em 390 × 760. Ao mudar as telas do app, confira as cinco imagens `app-*.webp` em `public/fotos` e as posições dos destaques. O enquadramento do visor em `vitrine.css` acompanha a imagem `celular-no-campo.webp` de 1.122 × 1.402 pixels.

Os testes TST-E2E-58, 59, 66 e 78 cobrem a reprodução, a ampliação, a rolagem, a navegação por teclado, os botões nos dois temas, o simulador e o caminho até o app.
