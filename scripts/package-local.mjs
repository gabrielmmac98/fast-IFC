import { cp, mkdir, readFile, writeFile, rm, readdir } from "node:fs/promises";
const destination = new URL("../delivery/Fast-IFC-Local-v2.7.0/", import.meta.url);
await mkdir(destination, { recursive: true });
await cp(new URL("../LICENSE", import.meta.url), new URL("LICENSE", destination));
await cp(new URL("../README.md", import.meta.url), new URL("README.md", destination));
await rm(new URL("app/", destination), { recursive: true, force: true });
await cp(new URL("../dist/", import.meta.url), new URL("app/", destination), {
  recursive: true,
});
await cp(
  new URL("local-server.mjs", import.meta.url),
  new URL("iniciar.mjs", destination),
);
const index = new URL("app/index.html", destination);
await writeFile(
  index,
  (await readFile(index, "utf8")).replace(
    /<link[^>]*href="https:\/\/fonts\.[^"]*"[^>]*>/g,
    "",
  ),
);
await writeFile(
  new URL("Iniciar-Windows.bat", destination),
  '@echo off\r\ncd /d "%~dp0"\r\nwhere node >nul 2>nul\r\nif errorlevel 1 (\r\n  echo Instale o Node.js LTS em https://nodejs.org e execute este arquivo novamente.\r\n  pause\r\n  exit /b 1\r\n)\r\nnode iniciar.mjs\r\nif errorlevel 1 pause\r\n',
);
await writeFile(
  new URL("Iniciar-Mac-Linux.command", destination),
  '#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nif ! command -v node >/dev/null 2>&1; then\n  echo "Instale o Node.js LTS em https://nodejs.org e tente novamente."\n  exit 1\nfi\nnode iniciar.mjs\n',
  { mode: 0o755 },
);
await writeFile(
  new URL("LEIA-ME.txt", destination),
  `FAST IFC 2.7.0 - VERSAO LOCAL

REQUISITO
Node.js 22 ou mais recente (LTS recomendado): https://nodejs.org
Instale uma vez. O pacote funciona sem internet e sem npm install.

WINDOWS
1. Extraia todo o ZIP para uma NOVA pasta.
2. Feche o terminal da versao anterior, caso esteja aberto.
3. Execute Iniciar-Windows.bat com dois cliques.
4. O navegador abrira automaticamente. Mantenha o terminal aberto.

MAC / LINUX
Na pasta extraida: node iniciar.mjs
Ou: sh Iniciar-Mac-Linux.command

O endereco padrao e http://127.0.0.1:3210. Se ocupado, outra porta sera usada.
Abra o endereco mostrado no terminal. Nao abra app/index.html diretamente.
Encerre com Ctrl+C ou fechando o terminal.

NAVEGACAO
Botao esquerdo + arrastar: girar.
Botao do meio (scroll) pressionado + arrastar: pan.
Roda do mouse: zoom.
Duplo clique esquerdo num elemento: define o centro de rotacao desse elemento.
O marcador dourado indica o pivo. F reenquadra todo o modelo.
As ferramentas de precisao usam clique esquerdo; arrastar continua girando.

MEDICAO
M ativa a ferramenta. Aproxime de vertices (quadrado) e arestas (losango).
Pontos de face usam um circulo pequeno. A tolerancia de snap e 10 pixels.
Clique no ponto inicial e no final. As cotas e deltas aparecem sobre o modelo.
Escolha Livre, Ortogonal automatico, X, Y, Z, plano XY ou plano da primeira face.
Segure Shift para ortogonal automatico durante a medicao.
X e Y sao horizontais no referencial de trabalho; Z e sempre vertical.
Restricoes projetam o ponto final e sao identificadas como projetada na cota e no CSV.
O asterisco na vista indica uma medida projetada. Os deltas ficam no painel.
Cotas existentes preservam seu alinhamento original mesmo se voce mudar o angulo depois.
Use Desfazer, excluir cota individual, exportar CSV ou salvar imagem com cotas.
Medidas nao sao salvas automaticamente ao fechar o navegador.

ALINHAMENTO E CORTES
Na aba Cortes: informe o angulo e clique em Aplicar, ou use Alinhar pela parede
clicando numa face vertical. A vista, as medidas e os eixos de corte seguem esse referencial.
Isso nao altera as coordenadas nem o norte geografico do IFC.
Criar corte pela face: clique numa face, inclusive inclinada.
O plano fica paralelo a ela; 50% passa pelo ponto clicado. Ajuste a posicao e inverta o lado.
A selecao e o snap ignoram a geometria removida pelo corte.
O snap encontra vertices e arestas da secao mesmo com o preenchimento desligado.
Em modo livre, uma cota iniciada na secao segue o plano do corte.
Preencher o corte cobre contornos fechados e preserva furos internos.
Bordas dos elementos e uma opcao independente em Configuracoes de exibicao.

DESEMPENHO
Geometria agrupada por pavimento e opacidade, cores por vertice e BVH em Web Worker.
Identificacao dos elementos e visibilidade por pavimento sao preservadas.
Normais sao comprimidas em 16 bits; coordenadas locais em 32 bits.
Economico: iluminacao Lambert, materiais opacos, resolucao 75% (50% ao mover).
Equilibrado: resolucao 100% (75% ao mover), com os mesmos materiais do Economico.
Qualidade: iluminacao Standard, transparencias e resolucao 150-200%.
Ambos desenham sob demanda. A grade fica abaixo da base real do modelo.
Configuracoes mostram chamadas de desenho, triangulos, resolucao e tempo CPU por quadro.
O tempo nao e uma medida de FPS nem de tempo da GPU.

PRIVACIDADE E LIMITES
Sem login, telemetria ou upload. Os arquivos IFC ficam no navegador.
O servidor aceita somente conexoes do proprio computador.
Requer navegador com WebGL. Nao exige GPU dedicada; modelos complexos ainda podem ser lentos.
IFC 2x3 e IFC 4; nao aceita IFCZIP nem IFCXML.
Snap usa vertices, arestas geometricas e o contorno visivel do corte.
Nao inclui centros de arcos ou pontos medios. Faces abertas podem nao gerar preenchimento.
As cotas usam a triangulacao importada; nao substituem a conferenca no projeto original.
O agrupamento nao reduz o numero de triangulos nem a memoria proporcionalmente ao numero de pecas.
A compatibilidade e os artefatos de cada exportador exigem validacao com arquivos reais.

Este pacote usa fontes do sistema para funcionar sem internet.
`,
);
const notices = new URL("Licencas/", destination);
await mkdir(notices, { recursive: true });
for (const name of [
  "three",
  "three-mesh-bvh",
  "web-ifc",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
]) {
  const directory = new URL("../node_modules/" + name + "/", import.meta.url);
  for (const file of await readdir(directory)) {
    if (/^(license|licence|notice)/i.test(file))
      await cp(new URL(file, directory), new URL(name + "-" + file, notices));
  }
}
console.log("Pacote preparado em delivery/Fast-IFC-Local-v2.7.0");
