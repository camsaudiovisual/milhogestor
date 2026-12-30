# Decisões de design do MilhoGestor

29 de dezembro de 2026

A abertura **Safra em foco** mostra o Diário, o painel e o Financeiro da Fazenda Santa Rita. Uma pergunta liga a página ao aplicativo. Quanto custa produzir cada saca de milho? A demonstração mostra como tarefas e lançamentos chegam a esse número. No simulador, o visitante pode usar os próprios valores.

## Apresentação

| Elemento | Decisão | Referência observada |
| --- | --- | --- |
| Título e ação | Duas linhas de DM Sans, destaque em DM Serif Display itálica, amarelo milho sobre verde mata. A máscara de cada linha sobe 125% em 1,15 s. A segunda começa 105 ms depois da primeira. | [Baseline](https://baseline-template.modulify.website/) usa recorte por linha, curva `cubic-bezier(.22,.8,.2,1)` e setas que se alternam na diagonal. |
| Lavoura e composição | Foto de plantio do acervo, linhas de cultivo e três aparelhos em profundidades diferentes. O painel fica à frente. Os aparelhos laterais convergem enquanto a paisagem se desloca mais devagar. | [Nexagent](https://nexagent-template.modulify.website/) apresenta as telas em leque, com deslocamento de fundo e revelação radial da interface. |
| Navegação | A barra se compacta em 500 ms, cede espaço à demonstração e reaparece para navegação pelo teclado. O menu menor aceita Escape. | [Rythm](https://rythm-template.modulify.website/) reduz o cabeçalho na rolagem e sobrepõe seções com cantos arredondados. A página mantém margens próprias de 4 a 5,3% nas larguras intermediárias. |
| Acesso | “Abrir o app” leva aos meios de entrada disponíveis na versão atual. A ilustração do trator acompanha a rolagem. O simulador e as perguntas podem ser acessados sem passar pela reprodução. | A espiga, os verdes, a lavoura e as ilustrações são do MilhoGestor. |
| Distribuição | A página recebe do fluxo de entrada a oferta, os contatos e os links das páginas legais. Só há atalhos de planos quando há uma oferta. A demonstração pública não distribui instaladores. | [MilhoGestor no Cloudflare Pages](https://milhogestor.pages.dev/), com os recursos web servidos na raiz. |

## Demonstração e simulador

O palco usa `position: sticky` e mede 100 svh. Sua seção mede 345 svh no computador e 310 svh no celular em pé. A distância útil corresponde à altura da seção menos a altura do palco. O progresso é a distância percorrida desde o início da seção, dividida pela distância útil e limitada ao intervalo de 0 a 1.

| Etapa | O que muda no aparelho | Como conferir |
| --- | --- | --- |
| Diário, primeiro terço | A indicação de toque aponta para “Marcar feita”. A tarefa de fungicida no Cerrado sai da lista e o app confirma o registro. | Volte a roda antes e depois da confirmação. A tarefa deve reaparecer. |
| Gastos, segundo terço | O formulário de diesel entra pela direita. A tela de gastos sobe e o recorte amplia Combustíveis, R$ 7.320. | Pare entre as duas capturas. A legenda visível deve pertencer ao capítulo selecionado. |
| Resultado, último terço | O painel aparece por uma máscara circular. O recorte amplia o custo de R$ 15,63 por saca. | Avance até o simulador e volte. A ordem se inverte sem iniciar outro ciclo. |

O navegador continua responsável pela rolagem, inclusive por toque. `requestAnimationFrame` atualiza as transformações e máscaras, sem renderizar a página React a cada quadro. O relógio da barra também permite assistir em três intervalos de cinco segundos. Um gesto devolve o controle a quem navega. A pausa, a troca de aba e a ampliação mantêm o quadro. Os botões aceitam setas laterais, Home e End. Escape fecha a ampliação.

Com movimento reduzido, as cenas ficam em fluxo normal, sem reprodução automática. Em janelas muito baixas, o usuário tem controles diretos e pode seguir pela página. A simulação fica separada da demonstração. Editar um valor não cria perfil nem modifica os registros da safra. O cadastro rápido só recebe valores ao escolher “Começar com essa safra”.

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

## Referências da versão de 27 de dezembro

- [Chop](https://trychop.dev/), [Zoes](https://zoes.dev/) e [Glyph](https://tryglyph.app/) inspiraram a abertura com uma cena em volta do texto.
- [T3](https://t3.codes/) e [VBASE](https://vbase.studio/) orientaram o movimento reversível das camadas e a chegada da tela de produto.
- [abble](https://abble.si/) inspirou o contraste entre letras retas e itálicas. [Cal.com](https://cal.com/pt-BR) orientou o tamanho do título e a demonstração direta.
- O controle da reprodução veio de [Skimbly](https://skimbly.com/). As etapas selecionáveis seguem o princípio usado em [Zoes](https://zoes.dev/).
- Os painéis [mobile](https://refcat.app/dashboard?scope=mobile) e [desktop](https://refcat.app/dashboard?scope=desktop) do Refcat pediram login. A pesquisa usou o [site público](https://refcat.app/pt-br), o [catálogo de fluxos](https://refcat.app/en/library/apps/revolut-1nidw2) e telas públicas de [Uber](https://refcat.app/uber/reserving.webp) e [Airbnb](https://refcat.app/airbnb-2.webp).
- O [Land-book](https://land-book.com/) pediu verificação de segurança. Reutilizei as capturas da pesquisa anterior de Collie, Halter, Arva e Harvestra. As fotos em tela cheia e a composição em duas colunas orientaram a seção de dúvidas.

## Manutenção

A cena de Diário mostra “Marcar feita” antes e depois do toque. A de Gastos usa a despesa “Diesel do plantio”, de R$ 7.320. A de Resultado usa R$ 228.910 de gastos e 14.650 sacas previstas. A fazenda é fictícia.

As capturas têm 780 × 1.520 pixels, com a interface em 390 × 760. Ao mudar as telas do app, confira as cinco imagens `app-*.webp` em `public/fotos` e as posições dos destaques. A moldura em `aparelho.css` serve tanto à abertura quanto à demonstração. Os recortes em `vitrine.css` partem das coordenadas das capturas reais. Confira o enquadramento novamente se o app mudar.

Os testes TST-E2E-58, 59, 66, 78 e 118 cobrem a reprodução, a ampliação, o teclado, os temas, o simulador e a entrada no app. Os testes 134 a 136 verificam o percurso nos dois sentidos, o foco ao sair da demonstração, a recarga por âncora e o avanço contínuo entre capítulos.

<details>
<summary>Notas de enquadramento da versão anterior, com o celular na mão</summary>

Estas medidas identificam o recorte da fotografia antiga de 1.122 × 1.402 px. A capa atual usa a moldura desenhada em CSS.

- A borda mantém o amarelo legível sobre o céu claro.
- Só o enquadramento externo varia. A foto, o vidro e a câmera compartilham a mesma escala.
- O vidro vai de (366, 82) a (858, 1122) na imagem de 1122 × 1402 px.

</details>
