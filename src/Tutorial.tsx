import { useEffect, useRef, useState } from "react";
import { Anchor, ArrowLeft, ArrowRight, Check, FolderOpen, Hand, Layers, Move, Ruler, Save, Scissors, X } from "lucide-react";

const steps = [
  { title: "Abra seus modelos", icon: FolderOpen, subtitle: "Comece com um ou vários arquivos IFC.", instructions: ["Clique em Importar IFCs ou arraste os arquivos para a vista 3D.", "Importações adicionais acrescentam modelos à mesma cena.", "Arquivos .fastifc reabrem um trabalho já salvo, com suas configurações."], tip: "O processamento é local. O IFC não precisa ser enviado para um servidor." },
  { title: "Navegue pela vista 3D", icon: Hand, subtitle: "Encontre um enquadramento confortável antes de conferir o projeto.", instructions: ["Arraste com o botão esquerdo para orbitar. Use o botão do meio ou Mover vista para deslocar a câmera.", "Use a roda ou o trackpad sobre a vista 3D para aproximar e afastar.", "F enquadra a cena. Um duplo clique em um elemento define o pivô da órbita."], tip: "Rolagem nos painéis percorre os controles; sobre o modelo, aproxima e afasta a vista." },
  { title: "Escolha o IFC e sua aparência", icon: Layers, subtitle: "Cada modelo tem seus próprios controles.", instructions: ["Clique no nome do IFC na lista à esquerda para ativá-lo.", "Na aba Modelos, Aparência do IFC oferece cor de destaque e transparência.", "Em Visualização, enquadre ou oculte o modelo. Você também pode ocultar pavimentos na árvore."], tip: "Use cores diferentes por disciplina. O preenchimento dos cortes acompanha as cores dos modelos." },
  { title: "Meça com precisão", icon: Ruler, subtitle: "Os marcadores mostram exatamente onde o clique será aplicado.", instructions: ["Ative Medir distância na barra ou pressione M. Clique no início e no fim da medida.", "Quadrado indica vértice; losango indica aresta; círculo indica face.", "Use Shift para ortho ou escolha uma restrição na aba Medições. Esc cancela o ponto em andamento."], tip: "Cotas confirmadas podem ser removidas individualmente ou exportadas pelo painel." },
  { title: "Mova sem redefinir a âncora", icon: Move, subtitle: "Escolha dois pontos ou informe uma distância na própria cota.", instructions: ["Selecione o IFC e ative Mover IFC. Clique em um ponto de origem no modelo.", "Aponte a direção: a cópia translúcida mostra a posição proposta. Use Shift para ortho ou X/Y/Z para travar um eixo.", "Comece a digitar, por exemplo 0,05m, no campo da cota. Enter confirma; Esc cancela."], tip: "Restaurar posição retorna ao último ponto ancorado. Mover vista altera só a câmera; Mover IFC desloca o modelo." },
  { title: "Use uma referência para posicionar", icon: Anchor, subtitle: "Âncora e alinhamento por faces têm funções diferentes do movimento livre.", instructions: ["Definir âncora escolhe um ponto de referência no IFC sem deslocá-lo.", "Levar âncora ao ponto desloca essa referência até o destino escolhido na cena, com snap.", "Alinhar por faces ajusta posição e rotação: escolha o IFC de referência e clique em faces correspondentes do mesmo lado da parede."], tip: "Desfazer alinhamento recupera a posição anterior ao alinhamento por faces." },
  { title: "Confira o projeto por cortes", icon: Scissors, subtitle: "Veja o interior e compare as disciplinas.", instructions: ["Abra Cortes pela barra e ative o corte. Ajuste eixo, posição e lado mantido.", "Criar corte pela face permite selecionar uma parede ou outra superfície como plano de corte.", "Preencher o corte e Mostrar plano de referência são opções independentes."], tip: "Destaques por modelo ajudam a identificar cada disciplina nas superfícies cortadas." },
  { title: "Salve e atualize seu trabalho", icon: Save, subtitle: "Preserve a conferência entre sessões.", instructions: ["Salvar trabalho cria um .fastifc com os IFCs, posições, âncoras, cores, transparências, cortes e cotas.", "Em Arquivo do modelo, Atualizar / substituir IFC carrega uma nova revisão preservando o posicionamento configurado.", "Novo trabalho inicia uma cena vazia. Se houver alterações, você poderá salvar, descartar ou cancelar."], tip: "Você pode reabrir este tutorial a qualquer momento pelo botão Tutorial no cabeçalho." },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const step = steps[index], Icon = step.icon;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus();
  }, []);
  useEffect(() => { if (content.current) content.current.scrollTop = 0; }, [index]);
  return (
    <div className="modal-backdrop tutorial-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="tutorial-title" className="tutorial-modal" ref={dialog} tabIndex={-1}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") { event.preventDefault(); onClose(); }
          if (event.key === "ArrowRight") { event.preventDefault(); setIndex((old) => Math.min(steps.length - 1, old + 1)); }
          if (event.key === "ArrowLeft") { event.preventDefault(); setIndex((old) => Math.max(0, old - 1)); }
          if (event.key === "Tab") {
            const buttons = [...(dialog.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
            const first = buttons[0], last = buttons.at(-1);
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus(); }
          }
        }}>
        <header><div><span className="tutorial-eyebrow">GUIA RÁPIDO</span><h2 id="tutorial-title">Conheça o Fast IFC</h2></div><button className="icon-button" aria-label="Fechar tutorial" onClick={onClose}><X size={20} /></button></header>
        <div className="tutorial-progress" aria-label={"Passo " + (index + 1) + " de " + steps.length}><span style={{ width: ((index + 1) / steps.length * 100) + "%" }} /></div>
        <div className="tutorial-layout">
          <nav aria-label="Etapas do tutorial">{steps.map((item, i) => <button key={item.title} aria-current={index === i ? "step" : undefined} onClick={() => setIndex(i)}><span>{i + 1}</span>{item.title}</button>)}</nav>
          <div className="tutorial-content" ref={content} aria-live="polite">
            <div className="tutorial-illustration"><Icon size={38} strokeWidth={1.4} /><span>Passo {index + 1} de {steps.length}</span></div>
            <h3>{step.title}</h3><p className="tutorial-subtitle">{step.subtitle}</p>
            <ol>{step.instructions.map((instruction) => <li key={instruction}>{instruction}</li>)}</ol>
            <aside className="tutorial-tip">{step.tip}</aside>
          </div>
        </div>
        <footer><button className="button light" onClick={() => setIndex((old) => old - 1)} disabled={!index}><ArrowLeft size={15} />Anterior</button>
          <span>{index + 1} / {steps.length}</span>
          <button className="button primary" onClick={() => index === steps.length - 1 ? onClose() : setIndex((old) => old + 1)}>{index === steps.length - 1 ? "Concluir" : "Próximo"}{index === steps.length - 1 ? <Check size={15} /> : <ArrowRight size={15} />}</button></footer>
      </section>
    </div>
  );
}
