import { Compass, X } from "lucide-react";
import type { SceneModel } from "./model-data";
import { compareNorth, degrees, northLabel } from "./north";

export function NorthReport({
  models,
  reference,
  applied,
  onReference,
  onAlign,
  onClose,
}: {
  models: SceneModel[];
  reference?: SceneModel;
  applied: Record<string, number>;
  onReference: (id: string) => void;
  onAlign: () => void;
  onClose: () => void;
}) {
  const canAlign =
    reference &&
    models.some(
      (model) =>
        model.id !== reference.id &&
        Math.abs(compareNorth(reference, model)?.correction ?? 0) >= 0.05,
    );
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="north-title"
        className="help-modal north-report"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <button
          type="button"
          className="icon-button close-modal"
          aria-label="Fechar revisão de norte"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        <h2 id="north-title">
          <Compass size={18} /> Alinhamento dos nortes
        </h2>
        <p>
          Confira a referência de cada IFC e a rotação em torno da âncora. A
          posição da âncora fica fixa.
        </p>
        <label>
          Modelo de referência
          <select
            autoFocus
            value={reference?.id ?? ""}
            onChange={(e) => onReference(e.target.value)}
          >
            <option value="" disabled>
              Nenhum norte disponível
            </option>
            {models
              .filter(
                (model) =>
                  model.manualNorth != null ||
                  model.north.trueNorth != null ||
                  model.north.gridNorth,
              )
              .map((model) => (
                <option key={model.id} value={model.id}>
                  {model.file.name}
                </option>
              ))}
          </select>
        </label>
        <ul className="north-results">
          {models.map((model) => {
            const comparison = reference && compareNorth(reference, model);
            return (
              <li key={model.id}>
                <strong>{model.file.name}</strong>
                <span>{northLabel(model)}</span>
                <span>
                  {reference?.id === model.id
                    ? "Modelo de referência"
                    : comparison
                      ? Math.abs(comparison.correction) < 0.05
                        ? `Alinhado pelo ${comparison.source}`
                        : `Ajuste disponível de ${degrees(comparison.correction)} · ${comparison.source}`
                      : "Sem referência de norte compatível para alinhar"}
                </span>
                {model.id in applied && (
                  <b>Rotação aplicada de {degrees(applied[model.id])}</b>
                )}
              </li>
            );
          })}
        </ul>
        <p>
          Se os dados do IFC estiverem ausentes ou incorretos, use{" "}
          <strong>Indicar norte</strong> na aba Modelos e clique em dois pontos
          que definam a direção.
        </p>
        <div className="north-actions">
          <button className="button light" onClick={onClose}>
            Fechar revisão
          </button>
          <button
            className="button primary"
            disabled={!canAlign}
            onClick={onAlign}
          >
            Alinhar agora
          </button>
        </div>
      </section>
    </div>
  );
}
