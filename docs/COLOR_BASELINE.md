# Memória das cores anteriores ao ajuste de saturação

Pedido do usuário em 12/12/2026: guardar as configurações anteriores para poder retornar se o novo aspecto não agradar.

Referência exata: Fast IFC 2.6.1, commit `f6181e40535048ad6e09344a8adfa740282fae9d`.

Antes: cada canal RGB do IFC era convertido diretamente para `Uint8Array` com `Math.round(canal * 255)`. Saturação equivalente: **1.00**, sem correção de cor.

Agora: saturação **1.08** em `src/color-settings.ts`, ao redor da luminância Rec.709 (`0.2126 R + 0.7152 G + 0.0722 B`), com clamp de 0 a 1. Cinzas e transparências são preservados. O ajuste afeta somente cores importadas; cores escolhidas manualmente para destacar IFCs não passam por ele. Não houve alteração de iluminação ou exposição para este ajuste.

Para reverter: alterar `IFC_SATURATION` de `1.08` para `ORIGINAL_IFC_SATURATION` (`1`) e recompilar. O caminho de saturação 1 reproduz a conversão RGB original. Reabrir/reimportar os IFCs recalcula os buffers.

Configurações de renderização preservadas:

- `renderer.outputColorSpace = THREE.SRGBColorSpace`.
- Exposição padrão 1, sem tone mapping adicional (NoToneMapping).
- Inicialização das luzes: o construtor usa intensidades 1.6/1.8; a rotina de qualidade só as atualiza ao trocar entre Lambert e Standard (ou ao forçar atualização). Esse comportamento também foi preservado.
- Valores aplicados pela rotina de qualidade — luz hemisférica: céu `0xffffff`, solo `0xb1b8af`; intensidade 0.75 em Econômico/Equilibrado e 1.6 em Alta qualidade.
- Valores aplicados pela rotina de qualidade — luz direcional: `0xffffff`, posição `(-15, 30, 20)`; intensidade 0.65 em Econômico/Equilibrado e 1.8 em Alta qualidade.
- Materiais: MeshLambertMaterial em Econômico/Equilibrado; MeshStandardMaterial em Alta qualidade, roughness 0.85 e metalness 0.
- Fundo claro `#eef1f1`; fundo escuro `#1d2424`.
- Escalas de renderização: Econômico 0.75 (0.5 em interação), Equilibrado 1 (0.75 em interação), Alta qualidade conforme o pixel ratio da tela.
