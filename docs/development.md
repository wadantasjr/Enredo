# Guia de desenvolvimento do Enredo

## Como retomar

1. Leia [AGENTS.md](../AGENTS.md) e rode `git status --short --branch` e `git log -8 --oneline` na raiz. Preserve as alterações locais e use o pedido atual para definir a tarefa.
2. Abra [index.html](../index.html) diretamente no navegador, com `web/` ao lado. O editor usa HTML, CSS e JavaScript locais e funciona offline. Para explorar os principais recursos, mude o idioma para Português e use **Meu espaço → Adicionar exemplo** para criar uma cópia de **Depois do sinal**.
3. Use a tabela abaixo para localizar a implementação, reproduza o fluxo que será alterado e execute as verificações correspondentes antes de entregar.

## Estado do editor

Base consultada em 10 de dezembro de 2026. A branch `main` está no merge `4da5e7a`, que incorpora a Enciclopédia do Universo de `fc21337`. Esse código é posterior à tag `v1.10.0`. O manifesto Android ainda declara `1.10.0`. Use o histórico local para conferir mudanças posteriores.

- O editor organiza projetos em grupos, capítulos, situações e caminhos. Inclui resumo formatado com links internos, capas e galerias, estrutura narrativa, personagens com fases e relacionamentos, e gestão de tarefas e sprints.
- A navegação do projeto agrupa resumo, estrutura e Timeline em **Narrativa**. **Revisão** reúne História inteira e Mapa. **Referências** reúne Personagens e Universo. **Produção** abre a Gestão de projeto. Grupos e capítulos continuam disponíveis na navegação lateral.
- Em **Referências → Universo**, cadastre locais, organizações, itens e fatos da história do universo, com notas, etiquetas, imagens e documentos. Cada registro pode apontar para personagens, grupos, capítulos, situações e outros registros do Universo. O exemplo **Depois do sinal** traz dois locais, usados como local principal das situações.
- **Timeline** mostra as situações do capítulo. **História inteira** e **Mapa** têm posições e agrupamentos independentes. O Mapa pode exibir uma imagem de fundo com o diagrama sobreposto ou apenas a imagem.
- **Arquivos → Exportar projeto (.json)** gera um backup para reimportar no navegador ou no Android. A exportação em PDF gera um relatório A4 com índice e links internos, História inteira, Mapa quando há imagem de fundo, a Timeline de cada capítulo, o grafo de relacionamentos e, quando houver registros, a seção Universo com referências e informações dos anexos.
- O navegador e o APK executam a mesma interface. O Android acrescenta seleção e gravação de documentos, impressão em PDF e integração com o botão Voltar por uma ponte JavaScript.

O [README](../README.md) descreve os fluxos de uso em inglês e português. O [guia de modelos narrativos](narrative-models.md) documenta a área **Estrutura**.

## Onde mexer

| Área | Ponto de entrada |
| --- | --- |
| Inicialização, HTML e idioma | [index.html](../index.html) carrega os módulos `Enredo` na ordem de dependência. [main.js](../web/js/main.js) inicializa estado e eventos. [messages.js](../web/js/messages.js) contém os textos em inglês e português brasileiro. |
| Projetos, navegação e estado da interface | [projects.js](../web/js/projects.js) trata operações de projeto. [chapter-groups.js](../web/js/chapter-groups.js) trata grupos e capítulos. [workspace.js](../web/js/workspace.js) faz a navegação e controla os painéis. [session.js](../web/js/session.js) mantém o estado da sessão e [preferences.js](../web/js/preferences.js) cuida das preferências do dispositivo. |
| Diagramas e painel de detalhes | [diagram.js](../web/js/diagram.js) monta e desenha os diagramas. [diagram-input.js](../web/js/diagram-input.js) trata as interações, [diagram-editing.js](../web/js/diagram-editing.js) cuida da criação e edição direto no diagrama (duplo clique, arraste da porta, rótulos, atalhos e menu de contexto), [diagram-layout.js](../web/js/diagram-layout.js) cuida do layout e [map-grouping.js](../web/js/map-grouping.js) controla os agrupamentos. [cast-panel.js](../web/js/cast-panel.js) monta as abas Elenco e Mundo do painel lateral, a ficha resumida no painel de detalhes e o soltar de personagens, registros e etapas nos cartões. [stage-strip.js](../web/js/stage-strip.js) desenha a faixa de etapas da Estrutura sob o diagrama. [beat-data.js](../web/js/beat-data.js) normaliza os campos de cada situação (estado e local principal, mantido em sincronia com a referência de relação `location` do Universo) e as notas adesivas em `canvasNotes`; ele roda em todo `store.edit` e ao abrir projetos e backups antigos. `renderCards` em diagram.js só substitui os cartões cujo HTML mudou. [story-index.js](../web/js/story-index.js) monta em memória, a cada renderização, os mapas personagem → situações e lugar → situações, a ordem de leitura e a busca; nada dele vai para o JSON. [story-lens.js](../web/js/story-lens.js) cuida da barra de destaque e dos caminhos até um desfecho, [story-reading.js](../web/js/story-reading.js) desenha a tela Leitura e [quick-search.js](../web/js/quick-search.js) abre a busca com Ctrl+K. As raias de personagens são montadas em `lanesLayout` em diagram.js e não salvam posições. Os estilos dessas áreas ficam em `diagram-workspace.css`. [story-beats.js](../web/js/story-beats.js) e [paths.js](../web/js/paths.js) editam situações e caminhos. Os estilos ficam em [web/css/](../web/css/), incluindo `diagram.css`, `inspector.css`, `fullscreen.css` e `responsive.css`. |
| Persistência e backup | [store.js](../web/js/store.js) carrega e grava projetos e mantém o histórico de desfazer/refazer. [story-data.js](../web/js/story-data.js) valida e normaliza os dados. [project-files.js](../web/js/project-files.js) importa e exporta o JSON. |
| Imagens, capas e documentos | [image-store.js](../web/js/image-store.js) gerencia originais, miniaturas e documentos. [image-editor.js](../web/js/image-editor.js) trata a seleção e o recorte. [media-gallery.js](../web/js/media-gallery.js) trata as galerias. |
| Resumo, estrutura e exemplo | [project-summary.js](../web/js/project-summary.js) trata o resumo formatado e seus vínculos. [narrative-models.js](../web/js/narrative-models.js) define os modelos e [structure.js](../web/js/structure.js) monta a tela Estrutura. [sample-project.js](../web/js/sample-project.js) define o projeto de exemplo. |
| Universo | [universe.js](../web/js/universe.js) trata busca, filtros, edição, referências e navegação contextual. [universe-data.js](../web/js/universe-data.js) define categorias e tipos de vínculo e valida, normaliza e remove referências sem destino. A tela usa [universe.css](../web/css/universe.css) e reaproveita a galeria e os links do resumo. |
| Personagens e gestão | [character-data.js](../web/js/character-data.js) e [characters.js](../web/js/characters.js) cuidam dos dados e da interface de personagens. [project-management-data.js](../web/js/project-management-data.js) e [project-management.js](../web/js/project-management.js) fazem o mesmo para tarefas e sprints. |
| PDF e Android | [project-pdf.js](../web/js/project-pdf.js) monta o relatório e [project-pdf.css](../web/css/project-pdf.css) define o estilo de impressão. [platform.js](../web/js/platform.js) conecta o editor à ponte `EnredoAndroid`. As classes em [app/enredo/editor/](../android/app/src/main/java/app/enredo/editor/) cuidam da atividade, janela, WebView, ponte, seletor de documentos e impressão. |

## Dados e compatibilidade

- O estado dos projetos fica em `localStorage`, na chave `enredo.story-planner.v1`. Preferências do editor, como idioma, tema e aparência dos diagramas, têm armazenamento separado. Os originais de imagens e arquivos das galerias ficam no IndexedDB, no banco `enredo-original-images`.
- O JSON tem `format: "enredo"`, `version` e `project`. A versão 1 é usada quando não há originais de imagem nem documentos de galeria a incluir. A versão 2 inclui essas mídias em `images` e/ou `documents`, conforme o conteúdo. A importação cria uma cópia do projeto e atribui novos IDs aos originais importados.
- O projeto registra as situações em `nodes` e as conexões em `edges`. Na Timeline, as coordenadas ficam em `x` e `y`. História inteira e Mapa usam `wholeStoryPosition` e `storyMapPosition`. A migração de `mapPosition` e `mapCollapsed` fica em `story-data.js`. Quando o projeto antigo tem imagem de fundo, as posições e os recolhimentos antigos são preservados no Mapa. Sem imagem de fundo, vão para História inteira. Para posições de situações sem layout próprio, a normalização usa as coordenadas da Timeline como base.
- A Enciclopédia fica em `project.worldEntries`. Backups anteriores ao recurso abrem com a lista vazia. Um vínculo usa `kind`, `id` e `relation` e é resolvido dentro do projeto. `store.edit()` remove referências sem destino após edições. A união de personagens reaponta seus vínculos para a ficha mantida, e a exclusão de uma entrada do Universo também limpa seus links no resumo. A galeria de cada registro usa o mesmo armazenamento e fluxo de backup das demais galerias.
- No Android, mantenha a origem `https://appassets.androidplatform.net` definida em [EditorWebViewClient.java](../android/app/src/main/java/app/enredo/editor/EditorWebViewClient.java). Os recursos dessa origem são servidos localmente pelo WebView e o armazenamento do editor depende dela.

## Verificação por tipo de alteração

| Alteração | O que conferir |
| --- | --- |
| Editor compartilhado | Abra `index.html` como arquivo local, em modo offline. Crie ou abra uma cópia do exemplo, faça uma edição, recarregue a página e verifique se a alteração foi salva. Confira os rótulos afetados nos dois idiomas. |
| Diagramas e detalhes | Confira Timeline, História inteira e Mapa em janelas estreitas e largas e em tela cheia. Selecione uma situação e confira se a barra do diagrama e os controles dos painéis continuam acessíveis. Para mudanças de layout, mova um cartão em cada modo e confira as posições ao trocar de modo e reabrir o projeto. |
| Universo | Na cópia do exemplo, crie dois registros, vincule um deles a um personagem, a uma situação e ao outro registro. Confira a navegação pelos vínculos nos dois sentidos e um link criado pelo resumo. Anexe uma imagem e um documento, exporte em JSON e reimporte. Exclua um registro referenciado e confira os vínculos restantes. Se a mudança afetar personagens, confira os vínculos após unir fichas. |
| Dados ou backup | Exporte e reimporte um projeto simples e outro com originais e anexos. Abra um backup de uma versão anterior. Se a mudança tocar o layout, teste a migração de projetos antigos com e sem imagem de fundo. Confira também as referências afetadas, como links do resumo, tarefas ligadas a situações e anexos. |
| PDF | Exporte o exemplo. Confira índice e links, diagramas e legibilidade em A4. Adicione um registro do Universo com uma referência e confirme a seção no índice e o destino do link no relatório. Se a mudança afetar o Mapa, confira o relatório com e sem fundo e com o diagrama sobreposto ativado e desativado. |
| Recursos compartilhados ou empacotamento | Rode `pwsh -File ./scripts/build-html.ps1` e abra `dist/Enredo.html` offline. O HTML gerado é um artefato de distribuição. |
| Android | Siga as condições de build em [AGENTS.md](../AGENTS.md). `pwsh -File ./android/build.ps1` usa JDK 11 ou 17, Android SDK com plataforma 36 e Build Tools 34.0.0, e gera `android/Enredo.apk`. Em aparelho ou emulador, confira o fluxo afetado, como seleção de arquivos, impressão, gestos ou botão Voltar. |

## Pendências do Android (redesenho centrado no diagrama)

As quatro fases do redesenho foram testadas só no desktop (Chrome, mouse e teclado). Antes de publicar o APK, revise no Android:

- [ ] **Teste geral das quatro fases no APK**: Capítulo, História inteira e Mapa, tela cheia, os dois idiomas, tema escuro, backup JSON antigo e PDF.
- [ ] **Arrastar do painel lateral para um cartão** (Elenco, Mundo e etapas da faixa Estrutura): usa arrastar e soltar do HTML, que não funciona com toque. Criar uma alternativa por toque, por exemplo tocar no item e depois no cartão, ou um botão "Adicionar à situação selecionada".
- [ ] **Menus de contexto do cartão, da nota e do fundo**: abrem com o botão direito. Confirmar que o toque longo abre o mesmo menu e não compete com o arraste do cartão nem com o movimento do mapa.
- [ ] **Duplo clique no fundo para criar situação** e **duplo clique no cartão ou na nota para editar**: verificar o toque duplo, que pode ser lido como zoom.
- [ ] **Arrastar a porta de saída para conectar**: a porta é pequena para o dedo; aumentar a área de toque e conferir que não inicia o arraste do cartão.
- [ ] **Atalhos de teclado** (Tab, Shift+Enter, Enter, F2, Delete, Esc, Ctrl+K): não existem sem teclado. Garantir que tudo tenha caminho por toque (menu do cartão, botões do painel, botão Buscar no topo e o × da barra de destaque).
- [ ] **Editores no próprio cartão** (título, rótulo da conexão, nota adesiva): conferir teclado virtual, foco e rolagem; a nota salva com Ctrl+Enter, então no celular depende de tocar fora para salvar.
- [ ] **Arrastar notas adesivas** com o dedo sem selecionar nem mover o mapa.
- [ ] **Raias de personagens**: legibilidade em tela pequena, zoom inicial e movimento lateral; os cartões não são arrastáveis nesse modo.
- [ ] **Busca rápida**: abrir pelo botão Buscar (o atalho Ctrl+K não existe), teclado virtual e escolha do resultado por toque.
- [ ] **Leitura**: tamanho da fonte e rolagem em tela estreita.
- [ ] **Barra de ferramentas e painéis em telas estreitas**: os painéis laterais devem virar gavetas, e a barra do diagrama quebra em várias linhas abaixo de 1280 px.
