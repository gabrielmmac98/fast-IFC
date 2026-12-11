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
  onPoints,
  onFaces,
}: {
  models: SceneModel[];
  reference?: SceneModel;
  applied: Record<string, number>;
  onReference: (id: string) => void;
  onAlign: () => void;
  onClose: () => void;
  onFaces: (sourceId: string, referenceId: string) => void;
  onPoints: (sourceId: string, referenceId: string) => void;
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
          A direção de norte do arquivo e a rotação aplicada ao modelo aparecem
          separadamente. A orientação das paredes pode diferir do norte
          declarado.
        </p>
        <label>
          Modelo de referência
          <select
            autoFocus
            value={reference?.id ?? models[0]?.id ?? ""}
            onChange={(e) => onReference(e.target.value)}
          >
            <option value="" disabled>
              Nenhum norte disponível
            </option>
            {models.map((model) => (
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
                  Rotação do modelo na cena · {degrees(model.pose.angle)}
                </span>
                <span>
                  {reference?.id === model.id
                    ? "Modelo de referência"
                    : comparison
                      ? Math.abs(comparison.correction) < 0.05
                        ? `Alinhado pelo ${comparison.source}`
                        : `Ajuste disponível de ${degrees(comparison.correction)} · ${comparison.source}`
                      : "Sem referência de norte compatível para alinhar"}
                </span>
                {model.id !== reference?.id && reference && (
                  <button
                    className="button light"
                    disabled={!model.pose.visible || !reference.pose.visible}
                    onClick={() => onFaces(model.id, reference.id)}
                  >
                    Alinhar por faces correspondentes
                  </button>
                )}
                {model.id !== reference?.id && reference && (
                  <details><summary>Outras opções</summary><button className="button light" disabled={!model.pose.visible || !reference.pose.visible} onClick={() => onPoints(model.id, reference.id)}>Alinhar por pontos correspondentes</button></details>
                )}
                {model.id in applied && (
                  <b>Rotação aplicada de {degrees(applied[model.id])}</b>
                )}
              </li>
            );
          })}
        </ul>
        <p>
          Para ajustar posição e rotação sem depender do norte, use
          <strong> Alinhar por faces</strong>: selecione a mesma face de parede nos dois IFCs.
        </p>
        {!canAlign && (
          <p role="status">
            {models.some(
              (model) =>
                reference &&
                model.id !== reference.id &&
                !compareNorth(reference, model),
            )
              ? "O alinhamento por norte está indisponível para os IFCs sem metadados compatíveis. Use faces correspondentes para ajustar posição e rotação."
              : "Os modelos com norte compatível já estão alinhados."}
          </p>
        )}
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
