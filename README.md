# Fast IFC 2.7.0

Visualizador IFC em português com importação local, cortes orientados por faces e cotas com snap. React, Three.js, three-mesh-bvh e web-ifc (WebAssembly).

## Executar

```sh
npm install
npm run dev
```

Porta 3000. `npm run build` gera `dist/`, que deve ser servido por HTTP junto com `web-ifc.wasm`. O leitor não funciona abrindo `index.html` diretamente.

## Aplicativo Windows

Abra `Fast-IFC-2.7.0-Windows-x64.exe` no Windows 10/11 de 64 bits. O executável é portátil e inclui o visualizador e o leitor IFC. Usa o Microsoft Edge WebView2 Runtime em uma janela própria e funciona offline com o runtime instalado. Se precisar instalar o runtime, use o [instalador oficial da Microsoft](https://aka.ms/webview2). O executável não tem assinatura Authenticode.

Para compilar, instale Node.js 22.12+ e Go 1.25+, depois execute `npm ci` e `npm run package:windows`. O pacote é gerado em `delivery/Fast-IFC-2.7.0-Windows-x64.exe`. O comando aceita compilação cruzada no Linux. O visualizador embutido é servido somente em loopback enquanto a janela está aberta, para o worker IFC e o WebAssembly compartilharem a origem. A porta preferida é `127.0.0.1:32150`; se estiver ocupada, o sistema reserva outra automaticamente, permitindo abrir várias instâncias. O perfil principal do WebView2 fica na pasta local de cache do usuário; instâncias adicionais usam pastas temporárias separadas para evitar bloqueio de perfil.

## Versão local

`npm run package:local` prepara `delivery/Fast-IFC-Local-v2.7.0/`. Requer Node.js 22+ no computador do usuário, mas não requer instalar dependências, internet nem login. Extraia para uma pasta nova, feche o terminal da versão anterior e execute `Iniciar-Windows.bat`. No macOS/Linux, execute `node iniciar.mjs` na pasta extraída.

O servidor usa somente módulos internos do Node.js e escuta em `127.0.0.1`. Abre o navegador automaticamente na porta 3210, ou numa porta livre até 3220. Mantenha o terminal aberto durante o uso; feche-o para encerrar. O pacote remove fontes externas e inclui as licenças das bibliotecas.

## Múltiplos IFCs e arquivos de trabalho

O aplicativo inicia com a cena vazia. **Importar IFCs** aceita vários arquivos e acrescenta modelos à cena. Em **Opções de importação**, mantenha coordenadas relativas para modelos da mesma base ou sobreponha as origens locais.

**Alinhar pelo norte do IFC** prioriza TrueNorth e considera a orientação do sistema de coordenadas do contexto. Se necessário, usa o norte de grade de MapConversion quando ambos os IFCs declaram o mesmo EPSG. A janela **Revisar nortes** mostra a referência, a origem de cada direção, os ajustes aplicados e os IFCs que precisam de conferência. Também permite escolher a referência e alinhar os IFCs já abertos. O visualizador ajusta a orientação e preserva a posição das âncoras. Para ajustar os modelos visualmente, use **Alinhar por faces** na aba Modelos. A indicação manual de norte permanece em **Ajuste manual do norte**, como opção avançada.

Quando faltar uma referência compatível, **Alinhar por pontos correspondentes** fica disponível na revisão. Escolha um IFC de referência, clique em A e B no IFC a mover e depois nos mesmos pontos A e B no IFC de referência. O ajuste gira no plano horizontal e leva A até A, inclusive na altura. O modelo mantém sua escala. O aviso final informa a diferença entre os comprimentos horizontais escolhidos. A pose resultante é armazenada no trabalho salvo.

O relatório apresenta a direção TrueNorth em relação ao +Y do IFC, a rotação atual do modelo na cena e a correção de alinhamento separadamente. Sem metadados compatíveis, o botão de alinhamento por norte explica a indisponibilidade. O alinhamento por pontos permanece disponível.

A árvore à esquerda ativa a edificação inteira. Na vista 3D, o clique seleciona um elemento visível do IFC ativo. Troque de IFC na árvore. Cotas e cortes continuam operando sobre a cena. Na aba **Modelos**, ajuste a posição da âncora e a rotação em torno do eixo vertical. **Definir âncora** escolhe um ponto sem deslocar o modelo e **Levar âncora ao ponto** desloca a âncora até outro ponto. As duas ferramentas mostram uma prévia sob o cursor, com os mesmos snaps da medição: quadrado para vértice, losango para aresta e círculo para face, incluindo contornos e preenchimentos de corte. O indicador exibe o tipo de snap e as coordenadas X/Y/Z do ponto. Ao definir a âncora, somente o IFC ativo participa da seleção. Ao mover, uma linha tracejada da âncora ao destino mostra a distância antes da confirmação. O clique confirma o ponto indicado; **Esc** cancela e clicar fora da geometria não altera o modelo. Arrastar continua orbitando, sem confirmar o ponto. **Enquadrar IFC** traz o modelo ativo para a vista.

**Novo trabalho** abre uma cena vazia. Se houver alterações pendentes, você pode salvar o trabalho atual, descartar as alterações ou cancelar.

Trabalhos antigos com extensão `.ifcflow` continuam podendo ser abertos; novos trabalhos são salvos como `.fastifc`.

O arquivo `.fastifc` inclui os IFCs originais, posições, rotações, âncoras, visibilidade, cores de destaque por modelo, câmera, cortes, cotas e preferências. **Salvar trabalho** abre a janela nativa **Salvar como** no Windows para escolher pasta e nome, com confirmação em caso de substituição. No navegador, usa o seletor de arquivos quando disponível. Nos demais navegadores, o aplicativo pede o nome e a pasta segue as preferências do navegador. Ao fechar a janela Windows com alterações pendentes, escolha **Salvar e sair**, **Sair sem salvar** ou **Cancelar**. Cancelar o seletor de arquivos mantém a janela aberta.

As cotas livres com pontos sobre elementos acompanham esses pontos ao mover o IFC. Cotas projetadas e pontos de corte permanecem no referencial da cena. Arraste a barra pela alça lateral ou use as setas com a alça em foco. Um duplo clique na alça repõe a posição inicial.

## Alinhar modelos por faces

Na aba **Modelos**, selecione o IFC a mover, escolha o **IFC de referência** e clique em **Alinhar por faces**. Clique em uma face lateral da parede no modelo a mover e, depois, na face correspondente no modelo de referência. A vista enquadra cada IFC automaticamente e a instrução informa o arquivo esperado em cada etapa. A seleção usa o mesmo raycast de faces dos cortes e ignora os outros IFCs durante cada etapa.

O programa calcula a rotação em planta pelas normais das faces e move o IFC nos três eixos para coincidir seus centros. O centro é calculado pela área da superfície plana conectada do elemento, mesmo que ela contenha vários triângulos; clicar em posições diferentes da mesma face dá o mesmo resultado. Escolha a mesma face física, do mesmo lado da parede e com a mesma extensão nos dois modelos. Os modelos permanecem em pé, sem escala nem inclinação. Faces horizontais não definem a orientação em planta e são recusadas; faces com inclinações incompatíveis também são recusadas.

O IFC de referência permanece fixo. **Desfazer alinhamento** restaura a posição e a rotação anteriores do IFC movido. **Esc** ou o botão de cancelamento interrompem a seleção sem mover o modelo. As novas posições e rotações são preservadas em **Salvar trabalho**; o alinhamento não altera os dados de norte do IFC.

## Navegação e precisão

- Botão esquerdo + arrastar: orbitar. Botão do meio pressionado + arrastar: pan. Roda: zoom.
- Duplo clique esquerdo num elemento: pivô no centro de sua caixa envolvente, mantendo a posição da câmera. O marcador dourado indica o pivô. F reenquadra o modelo.
- M ativa medição. Clique inicial e final geram cotas diretamente na tela, com o comprimento. O painel de medições exibe ΔX, ΔY e ΔZ.
- Snap a vértices e arestas/vincos próximos da face atingida, com tolerância de 10 pixels. Diagonais coplanares internas são excluídas. Marcadores mantêm tamanho em pixels durante o zoom.
- Restrições: livre 3D, ortogonal automático, eixo X/Y/Z, plano horizontal XY ou plano da primeira face. Shift aplica eixo dominante automaticamente.
- X e Y são horizontais no referencial de trabalho; Z é vertical. Restrições projetam o ponto final, e a cota/CSV identificam a projeção. Um asterisco na cota sinaliza projeções.
- Desfazer ponto/última cota, excluir individualmente, limpar e exportar CSV com deltas, restrição e ângulo. A exportação PNG inclui as cotas. Não há salvamento automático de sessão.
- V: seleção, C: corte, Esc: sair da ferramenta. Arrastar continua orbitando durante ferramentas de precisão e não confirma um ponto.

## Alinhamento e cortes

Na aba Cortes, informe um ângulo e aplique, ou use **Alinhar pela parede** e clique numa face vertical. A câmera frontal, vistas e eixos de medida/corte passam a usar esse referencial. O IFC e seu norte geográfico permanecem intactos. As cotas anteriores preservam seu referencial de criação.

**Criar corte pela face** define um plano paralelo à face clicada, incluindo faces inclinadas. A posição 50% passa pelo ponto escolhido; há ajuste contínuo, inversão do lado e visualização do plano. Eixos X/Y/Z usam o alinhamento de trabalho. Seleção e snap respeitam a geometria remanescente. Há um plano de corte ativo. **Preencher o corte** cobre contornos fechados e preserva vazios. **Bordas dos elementos**, em Configurações de exibição, mostra vincos, contornos e arestas do corte. As opções são independentes.

## Desempenho e estabilidade visual

O worker reutiliza geometrias de origem, agrupa por pavimento/opacidade em blocos de até 160 mil vértices e constrói uma BVH para seleção. Índices indiretos preservam a identidade dos triângulos e elementos. A interface recebe blocos prontos com buffers transferidos; os metadados são indexados sem filtrar todos os elementos a cada renderização da árvore.

Cores de 8 bits e normais normalizadas de 16 bits reduzem o tamanho dos buffers. Coordenadas são recentralizadas antes da conversão para Float32. São tratados os índices de transformações espelhadas. A câmera ajusta seus planos próximo/distante e usa profundidade logarítmica. A grade fica abaixo da base calculada do modelo. Isso reduz problemas comuns de precisão e de grade atravessando a edificação, mas não corrige automaticamente superfícies sobrepostas ou inconsistências do IFC.

**Econômico** usa resolução de 75% em repouso e 50% durante a navegação. **Equilibrado** usa 100% e 75%, respectivamente. Ambos usam materiais Lambert opacos. **Alta qualidade** usa iluminação Standard, transparência e 150–200% de resolução. Todos desenham sob demanda. A seleção de perfil fica no topo da vista. O tema claro/escuro e o perfil são lembrados entre sessões. As configurações mostram chamadas de desenho, triângulos, resolução e tempo de CPU dos últimos quadros.

O agrupamento reduz chamadas de desenho, não a quantidade de triângulos. Modelos muito complexos ainda podem exigir bastante memória e ser lentos em renderização por software. Requer WebGL; GPU dedicada não é necessária. Não foi medido em hardware real do usuário.

## Limites e compatibilidade

IFC 2x3 e IFC 4 via web-ifc. A compatibilidade com Archicad, Revit e AltoQi Eberick precisa ser validada com arquivos representativos desses exportadores. IFCZIP e IFCXML não são aceitos. O painel exibe identificação e dimensões de caixa envolvente, não todos os conjuntos de propriedades IFC.

Snaps usam a triangulação importada. Pontos e arestas gerados pelo corte continuam disponíveis com o preenchimento desligado. Uma medição livre iniciada na seção usa o plano do corte. Faces abertas ou contornos ambíguos podem ficar sem preenchimento. Uma cota restrita pode terminar num ponto projetado fora da superfície, identificado na interface e CSV. Confira medidas críticas no projeto original.

Sem telemetria ou upload de modelos. A versão de desenvolvimento usa Google Fonts; o pacote local usa fontes do sistema e funciona offline.

## Verificação

`npm test` gera um IFC sintético com 15.360 peças em 40 pavimentos e uma parede girada 17°, depois executa Playwright em Chromium com SwiftShader. A configuração usa `/usr/bin/chromium`; ajuste para outra instalação.

Os testes cobrem importação IFC2x3/IFC4, conversão de milímetros, arquivo inválido, navegação, pivô, visibilidade, snap de vértice/aresta e exclusão de diagonais, projeções em referencial girado, cotas na tela, exportação PNG, corte por face inclinada, alinhamento, diferença de resolução e agrupamento em menos de 100 chamadas de desenho. O teste sintético resultou em 40 grupos e 41 chamadas, sem seleção nem plano ativo; isso não constitui um benchmark de desempenho de um prédio real.

`npm run test:local` recompila o pacote e verifica importação, cotas e corte no servidor local com requisições externas bloqueadas. As amostras não foram exportadas pelos três softwares comerciais; o IFC mostrado pelo usuário não está disponível neste workspace.

### Destaque por disciplina

Selecione um IFC na lista de modelos e, no painel do modelo, use **Destacar IFC** para escolher qualquer cor. **Aplicar cor** ativa a cor exibida no seletor; alterações no seletor são aplicadas imediatamente apenas ao modelo selecionado. É possível manter, por exemplo, estrutural vermelho, hidráulico azul e arquitetônico amarelo. A lista mostra uma amostra das cores ativas.

O preenchimento do corte acompanha a cor de cada modelo destacado, inclusive ao cortar vários IFCs simultaneamente. Modelos sem destaque mantêm o preenchimento padrão. **Restaurar cores IFC** recupera as cores originais do modelo. Destaques são preservados ao mudar o perfil de renderização e ao salvar/reabrir o trabalho.

## Mover IFC livremente e restaurar

O botão **Mover IFC** da barra flutuante (ou do painel Modelos) move o IFC ativo sem redefinir a âncora local. Selecione o ponto de origem nesse IFC e aponte o destino: snaps e indicadores são os mesmos da medição. Uma cópia translúcida mostra a posição proposta sem alterar o IFC até a confirmação. O destino pode estar em outro modelo ou no plano de movimento no espaço livre.

Selecione **Livre**, **Ortho**, um eixo **X/Y/Z**, plano horizontal ou plano da face. **Shift** usa ortho enquanto aponta; **X**, **Y** e **Z** travam os eixos do referencial de trabalho. A distância aparece em um campo sobre a própria cota na vista 3D. Comece a digitar para editar esse campo e confirme com **Enter** ou pelo ícone de confirmação ao lado da medida: são aceitos `0,05m`, `0.05`, `5 cm`, `50 mm` e valores negativos. O campo vazio usa a distância até o cursor. Ao começar a digitar, a direção indicada e a posição do campo ficam travadas até confirmar ou cancelar, mesmo que o cursor se mova. A janela de opções mantém apenas a escolha de direção e o cancelamento. É possível começar a digitar diretamente após escolher o ponto inicial. **Esc** ou **Cancelar movimento** removem a prévia sem alterar a posição nem criar cotas.

**Restaurar posição**, no painel da âncora, devolve a âncora ao último ponto confirmado por **Definir âncora** ou **Levar âncora ao ponto**; se nenhum ponto foi definido, usa a posição anterior ao primeiro movimento livre. A rotação atual e a âncora local são mantidas. A posição de restauração também fica no trabalho salvo.

## Transparência e atualização do arquivo

Em **Destacar IFC**, o controle **Transparência do IFC** ajusta cada modelo separadamente, de 0% a 100%, em todos os perfis de renderização. A cor de destaque e a transparência do preenchimento dos cortes acompanham o modelo. As abas **Modelos / Propriedades / Medições / Cortes** permanecem visíveis durante a rolagem do painel.

Use **Atualizar / substituir IFC** para escolher a nova revisão do arquivo do modelo ativo. O arquivo é lido antes da substituição, e falhas ou cancelamentos mantêm o IFC anterior. A atualização mantém o identificador do modelo, rotação, posição relativa, âncora, ponto de restauração, cor e transparência. A diferença entre origens de normalização dos arquivos é compensada na âncora local, preservando o referencial configurado mesmo que a primeira peça do novo IFC seja diferente. Cotas já existentes mantêm seus pontos no referencial da cena; seus vínculos locais recebem a mesma compensação de origem. A geometria nova e as configurações passam a compor o próximo trabalho salvo.

## Interface e tutorial

A logo Fast IFC é apenas uma identificação visual, sem link nem ação de navegação. O painel Modelos organiza as ações em Movimento, Âncora de referência, Ajuste numérico, Aparência do IFC, Alinhamento por faces, Visualização e Arquivo do modelo. **Mover IFC** move livremente sem redefinir a âncora; **Levar âncora ao ponto** posiciona a referência escolhida no destino com snap. A rolagem fica contida nos painéis e modais; a página não rola nem encadeia o gesto do trackpad para fora da área apropriada. A roda e o trackpad sobre a vista 3D continuam controlando o zoom.

O botão **Tutorial** no cabeçalho abre um guia de oito etapas sobre importação, navegação, aparência, medição, movimento, âncoras/alinhamento, cortes e salvamento. É possível avançar, voltar ou escolher uma etapa. Esc fecha o tutorial e devolve o foco ao botão sem modificar o trabalho.

As cores importadas receberam um ajuste discreto de saturação de 1.00 para 1.08, sem alterar luz, exposição, cinzas ou as cores de destaque escolhidas manualmente. A memória completa da configuração anterior e as instruções de reversão estão em [docs/COLOR_BASELINE.md](docs/COLOR_BASELINE.md), com referência à versão 2.6.1.
