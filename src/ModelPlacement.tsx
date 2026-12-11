import { northLabel } from "./north";
import { useState } from "react";
import { Anchor, Eye, EyeOff, Maximize, Move, Trash2 } from "lucide-react";
import type { ModelPose, SceneModel, Vec3 } from "./model-data";

export function ModelPlacement({
  model,
  alignmentModels,
  onAlignFaces,
  onUndoAlignment,
  onChange,
  onFreeMove,
  canRestore,
  onRestore,
  onReplace,
  onOpacity,
  onColor,
  onAnchor,
  onMove,
  onFocus,
  onNorth,
  onClearNorth,
  onRemove,
  picking,
}: {
  model: SceneModel;
  alignmentModels: SceneModel[];
  onAlignFaces: (id: string) => void;
  onUndoAlignment?: () => void;
  onChange: (pose: ModelPose) => void;
  onFreeMove: () => void;
  canRestore: boolean;
  onRestore: () => void;
  onReplace: () => void;
  onOpacity: (opacity: number) => void;
  onColor: (color?: string) => void;
  onAnchor: () => void;
  onMove: () => void;
  onRemove: () => void;
  onFocus: () => void;
  onNorth: () => void;
  onClearNorth: () => void;
  picking: string | null;
}) {
  const { pose } = model;
  const [reference, setReference] = useState("");
  const target = alignmentModels.find((m) => m.id === reference)?.id ?? alignmentModels[0]?.id ?? "";
  const [draft, setDraft] = useState<Record<string, string>>({});
  const fields = [
    { name: "X", value: pose.position[0], axis: 0 },
    { name: "Y", value: pose.position[2], axis: 2 },
    { name: "Z", value: pose.position[1], axis: 1 },
    { name: "Rotação", value: pose.angle, axis: null },
  ];
  return (
    <section className="placement-panel">
      <h2>Posicionamento do modelo</h2>
      <p title={model.file.name}>{model.file.name}</p>
      <small>{northLabel(model)}</small>
      <fieldset className="model-highlight">
        <legend>Destacar IFC</legend>
        <p>Escolha a cor deste modelo. O preenchimento dos cortes usa a mesma cor.</p>
        <label>
          Cor do modelo
          <input type="color" aria-label="Cor do modelo" value={model.color ?? "#ff0000"}
            onChange={(event) => onColor(event.target.value)} />
        </label>
        <label className="transparency-field">Transparência · {Math.round((1 - (model.opacity ?? 1)) * 100)}%
          <input type="range" min="0" max="100" step="1" aria-label="Transparência do IFC" value={Math.round((1 - (model.opacity ?? 1)) * 100)} onChange={(e) => onOpacity(1 - Number(e.target.value) / 100)} />
        </label>
        <div className="placement-actions">
          <button className="button light" onClick={() => onColor(model.color ?? "#ff0000")}>Aplicar cor</button>
          <button className="button light" disabled={!model.color} onClick={() => onColor(undefined)}>Restaurar cores IFC</button>
        </div>
      </fieldset>
      <fieldset className="model-highlight face-alignment-controls">
        <legend>Alinhar modelos por faces</legend>
        <p>Selecione uma face lateral neste IFC e a mesma face no IFC de referência. O modelo será rotacionado em planta e movido para coincidir os centros das faces.</p>
        <label>IFC de referência
          <select aria-label="IFC de referência para faces" value={target} onChange={(e) => setReference(e.target.value)} disabled={!alignmentModels.length}>
            {!alignmentModels.length && <option value="">Importe outro IFC visível</option>}
            {alignmentModels.map((m) => <option key={m.id} value={m.id}>{m.file.name}</option>)}
          </select>
        </label>
        <button className="button primary full" disabled={!target || !pose.visible} onClick={() => onAlignFaces(target)}>Alinhar por faces</button>
        {onUndoAlignment && <button className="button light full" onClick={onUndoAlignment}>Desfazer alinhamento</button>}
      </fieldset>
      <details>
        <summary>Ajuste manual do norte</summary>
      <div className="placement-actions">
        <button
          className="button light"
          onClick={onNorth}
          disabled={!pose.visible}
        >
          Indicar norte
        </button>
        {model.manualNorth != null && (
          <button className="button light" onClick={onClearNorth}>
            Usar norte IFC
          </button>
        )}
      </div>
      </details>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const position = [...pose.position] as Vec3;
          let angle = pose.angle;
          for (const field of fields) {
            if (!(field.name in draft)) continue;
            const value = Number(draft[field.name]);
            if (field.axis === null) angle = value;
            else position[field.axis] = value;
          }
          if (![...position, angle].every(Number.isFinite)) return;
          onChange({ ...pose, position, angle: ((angle % 360) + 360) % 360 });
          setDraft({});
        }}
      >
        <div className="placement-fields">
          {fields.map(({ name, value, axis }) => (
            <label key={name}>
              {name} ({axis === null ? "°" : "m"})
              <input
                type="number"
                step="any"
                required
                aria-label={
                  axis === null ? "Rotação do modelo" : `Posição ${name}`
                }
                value={draft[name] ?? String(Number(value.toFixed(4)))}
                onChange={(e) => setDraft({ ...draft, [name]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <button type="submit" className="button primary full">
          Aplicar posição e rotação
        </button>
      </form>
      <div className="placement-actions">
        <button className="button light" onClick={onFreeMove} disabled={!pose.visible}><Move size={14} />Mover IFC</button>
        <button className="button light" onClick={onRestore} disabled={!canRestore}>Restaurar posição</button>
        <button className="button light" onClick={onReplace}>Atualizar / substituir IFC</button>
        <button
          className="button light"
          aria-pressed={picking === "source"}
          onClick={onAnchor}
        >
          <Anchor size={14} />
          Definir âncora
        </button>
        <button
          className="button light"
          aria-pressed={picking === "target"}
          onClick={onMove}
        >
          <Move size={14} />
          Mover até ponto
        </button>
        <button
          className="button light"
          onClick={() => onChange({ ...pose, visible: !pose.visible })}
        >
          {pose.visible ? <EyeOff size={14} /> : <Eye size={14} />}
          {pose.visible ? "Ocultar modelo" : "Mostrar modelo"}
        </button>
        <button
          className="button light"
          onClick={onFocus}
          disabled={!pose.visible}
        >
          <Maximize size={14} />
          Enquadrar IFC
        </button>
        <button className="button light" onClick={onRemove}>
          <Trash2 size={14} />
          Remover
        </button>
      </div>
    </section>
  );
}
