import { ModelPlacement } from "./ModelPlacement";
import { stageIFC } from "./model-import";
import { readProject, writeProject, type ProjectSettings } from "./project";
import {
  floorKey,
  type ModelPose,
  type SceneModel,
  type StagedModel,
} from "./model-data";
import {
  initialRenderProfile,
  initialTheme,
  renderProfiles,
  type RenderProfile,
} from "./preferences";
import { useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import {
  Viewer,
  type Item,
  type Measurement,
  type RenderStats,
} from "./engine";
import {
  Box,
  ChevronRight,
  ChevronDown,
  Plus,
  FolderOpen,
  Search,
  Layers,
  Eye,
  EyeOff,
  MousePointer2,
  Hand,
  Ruler,
  Scissors,
  Maximize,
  Undo2,
  Settings2,
  HelpCircle,
  Leaf,
  Check,
  ArrowUpRight,
  Download,
  X,
  Building2,
  FileBox,
  MoveUpRight,
  Trash2,
  Camera,
  RotateCcw,
  PanelLeftClose,
  Info,
  LoaderCircle,
  CheckCheck,
  Keyboard,
  SlidersHorizontal,
  Grid2X2,
  GripVertical,
  Save,
  Square,
  Sun,
  Moon,
  Command,
} from "lucide-react";
import type { Constraint } from "./precision";
type Measure = Measurement;
export default function App() {
  const viewport = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null),
    input = useRef<HTMLInputElement>(null),
    projectInput = useRef<HTMLInputElement>(null),
    loadController = useRef<AbortController | null>(null),
    toolbarDrag = useRef<{ dx: number; dy: number } | null>(null),
    cancelLoad = useRef<() => void>(() => {});
  const [items, setItems] = useState<Item[]>([]),
    [selected, setSelected] = useState<Item | null>(null),
    [name, setName] = useState("Edifício Aurora"),
    [fileName, setFileName] = useState("Edifício Aurora.ifc"),
    [schema, setSchema] = useState("Modelo de demonstração"),
    [size, setSize] = useState("Gerado localmente"),
    [mode, setMode] = useState("select"),
    [tab, setTab] = useState("properties"),
    [cut, setCut] = useState(false),
    [axis, setAxis] = useState("Z"),
    [level, setLevel] = useState(65),
    [profile, setProfile] = useState(initialRenderProfile),
    [theme, setTheme] = useState(initialTheme),
    [settings, setSettings] = useState(false),
    [help, setHelp] = useState(false),
    [search, setSearch] = useState(""),
    [hidden, setHidden] = useState<string[]>([]),
    [expanded, setExpanded] = useState<string[]>(["Térreo"]),
    [measurements, setMeasurements] = useState<Measure[]>([]),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(""),
    [view, setView] = useState("iso"),
    [left, setLeft] = useState(true),
    [error, setError] = useState("");
  const [snap, setSnap] = useState(true),
    [constraint, setConstraint] = useState<Constraint>("free"),
    [yaw, setYaw] = useState(0),
    [yawDraft, setYawDraft] = useState("0"),
    [progress, setProgress] = useState(""),
    [stats, setStats] = useState<RenderStats | null>(null),
    [pivot, setPivot] = useState(""),
    [reversed, setReversed] = useState(false),
    [showPlane, setShowPlane] = useState(true),
    [showFill, setShowFill] = useState(true),
    [showEdges, setShowEdges] = useState(false),
    [placements, setPlacements] = useState(0);
  const [models, setModels] = useState<SceneModel[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [picking, setPicking] = useState<"source" | "target" | null>(null);
  const [alignNorth, setAlignNorth] = useState(false);
  const [importPosition, setImportPosition] = useState("shared");
  const [importOptions, setImportOptions] = useState(false);
  const [toolbar, setToolbar] = useState<ProjectSettings["toolbar"]>(null);
  useEffect(() => {
    if (!viewport.current) return;
    try {
      const v = new Viewer(viewport.current);
      viewer.current = v;
      setItems([...v.items]);
      v.onSelect = (item) => {
        setSelected(item);
        if (item?.modelId) setActiveId(item.modelId);
      };
      v.onMeasure = (m) => setMeasurements((old) => [...old, m]);
      v.onInfo = setToast;
      v.onStats = setStats;
      v.onPivot = setPivot;
      v.onView = setView;
      v.onAlignment = (deg) => {
        setYaw(deg);
        setYawDraft(deg.toFixed(2));
        setMode("select");
      };
      v.onFaceCut = () => {
        setAxis("face");
        setLevel(50);
        setCut(true);
        setReversed(false);
        setMode("select");
      };
      return () => {
        loadController.current?.abort();
        v.dispose();
      };
    } catch {
      setError(
        "Não foi possível iniciar o WebGL. Ative a aceleração gráfica do navegador ou use um navegador compatível.",
      );
    }
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ifc-flow.theme", theme);
    viewer.current?.setTheme(theme);
  }, [theme]);
  useEffect(() => {
    localStorage.setItem("ifc-flow.profile", profile);
    viewer.current?.quality(profile);
  }, [profile]);
  useEffect(() => {
    if (toast) {
      let t = setTimeout(() => setToast(""), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    if (viewer.current) {
      viewer.current.mode = mode;
      viewer.current.controls.mouseButtons.LEFT =
        mode === "pan" ? T.MOUSE.PAN : T.MOUSE.ROTATE;
    }
  }, [mode]);
  useEffect(() => {
    viewer.current?.cut(cut, axis, level);
  }, [cut, axis, level]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input,select,textarea")) return;
      if (e.key === "Escape") {
        setMode("select");
        setPicking(null);
        viewer.current?.cancelMeasure();
        setHelp(false);
        setSettings(false);
      }
      if (e.key.toLowerCase() === "v") setMode("select");
      if (e.key.toLowerCase() === "m") {
        setMode("measure");
        setTab("measure");
      }
      if (e.key.toLowerCase() === "c") {
        setCut((p) => !p);
        setTab("cuts");
      }
      if (e.key.toLowerCase() === "f") viewer.current?.fit();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const activeModel = models.find((model) => model.id === activeId);
  const chooseModel = (id: string) => {
    setActiveId(id);
    setTab("models");
    setMode("model");
    viewer.current?.highlightModel(id);
  };
  const applyPose = (id: string, pose: ModelPose) => {
    const v = viewer.current;
    if (!v || !models.some((model) => model.id === id)) return;
    v.transformModel(id, pose);
    setModels((current) =>
      current.map((model) => (model.id === id ? { ...model, pose } : model)),
    );
    setMeasurements(v.measurementData());
  };

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.onModelPick = chooseModel;
    v.onAnchorPick = (id, point) => {
      if (!activeModel || !picking) return;
      if (picking === "source" && id !== activeModel.id) {
        setToast("Clique em um ponto do modelo selecionado.");
        return;
      }
      const pose = activeModel.pose;
      const anchor =
        picking === "source"
          ? new T.Vector3()
              .fromArray(point)
              .applyMatrix4(v.poseMatrix(pose).invert())
              .toArray()
          : pose.anchor;
      applyPose(activeModel.id, { ...pose, anchor, position: point });
      setPicking(null);
      setMode("model");
    };
  });

  function describe(next: SceneModel[]) {
    const single = next.length === 1 ? next[0] : null;
    setName(single ? single.file.name.replace(/\.ifc$/i, "") : "Trabalho IFC");
    setFileName(single?.file.name ?? `${next.length} modelos`);
    setSchema(single?.schema ?? `${next.length} IFCs`);
    setSize(
      `${(next.reduce((bytes, model) => bytes + model.file.size, 0) / 1024 / 1024).toFixed(1)} MB`,
    );
    setPlacements(next.reduce((total, model) => total + model.placements, 0));
  }

  function restoreSettings(v: Viewer, saved: ProjectSettings) {
    v.setYaw(saved.yaw);
    v.reverse = saved.cut.reverse;
    v.facePlane = saved.cut.face
      ? new T.Plane(
          new T.Vector3().fromArray(saved.cut.face.normal).normalize(),
          saved.cut.face.constant,
        )
      : null;
    v.showCutPlane = saved.showPlane;
    v.cut(saved.cut.active, saved.cut.axis, saved.cut.percent);
    v.setFill(saved.showFill);
    v.setEdges(saved.showEdges);
    v.snapEnabled = saved.snap;
    v.setConstraint(saved.constraint);
    v.restoreMeasurements(saved.measurements);
    v.camera.position.fromArray(saved.camera);
    v.controls.target.fromArray(saved.target);
    v.controls.update();
    v.pivot = saved.pivot ? new T.Vector3().fromArray(saved.pivot) : null;
    setPivot(saved.pivotName);
    setCut(saved.cut.active);
    setAxis(saved.cut.axis);
    setLevel(saved.cut.percent);
    setReversed(saved.cut.reverse);
    setShowPlane(saved.showPlane);
    setShowFill(saved.showFill);
    setShowEdges(saved.showEdges);
    setSnap(saved.snap);
    setConstraint(saved.constraint);
    setMeasurements(saved.measurements);
    setHidden(saved.hidden);
    setProfile(saved.profile);
    setTheme(saved.theme);
    setToolbar(saved.toolbar);
    setView(saved.view);
    setExpanded(saved.expanded);
    setTab(saved.tab);
    setLeft(saved.left);
    setAlignNorth(saved.alignNorth);
    setImportPosition(saved.importPosition);
    v.render();
  }

  async function load(files: File[], restoring = false) {
    const v = viewer.current;
    if (!v || !files.length || loadController.current) return;
    if (!restoring && files.some((file) => !/\.ifc$/i.test(file.name))) {
      setToast("Selecione arquivos no formato .ifc.");
      return;
    }
    const controller = new AbortController();
    loadController.current = controller;
    cancelLoad.current = () => controller.abort();
    setBusy(true);
    setProgress(
      restoring ? "Lendo arquivo de trabalho…" : "Iniciando leitor IFC…",
    );
    const staged: StagedModel[] = [];
    try {
      const project = restoring ? await readProject(files[0]) : null;
      const incoming = project?.files ?? files;
      for (const [index, file] of incoming.entries()) {
        controller.signal.throwIfAborted();
        const label = `${index + 1}/${incoming.length} · ${file.name}`;
        setProgress(label);
        staged.push(
          await stageIFC(v, file, controller.signal, (progress) =>
            setProgress(`${label} · ${progress}`),
          ),
        );
      }
      controller.signal.throwIfAborted();
      const next = project ? [] : [...models];
      const firstOrigin = next[0]?.origin ?? staged[0].origin;
      const reference = next.find((model) => model.north !== null);
      const north =
        reference?.north != null
          ? reference.north + reference.pose.angle
          : staged.find((model) => model.north !== null)?.north;
      const additions = staged.map((model, index): SceneModel => {
        const restored = project?.models[index];
        const pose: ModelPose = restored?.pose ?? {
          anchor: [0, 0, 0],
          position:
            importPosition === "shared"
              ? new T.Vector3()
                  .fromArray(model.origin)
                  .sub(new T.Vector3().fromArray(firstOrigin))
                  .toArray()
              : [0, 0, 0],
          angle:
            alignNorth && north != null && model.north != null
              ? (((north - model.north) % 360) + 360) % 360
              : 0,
          visible: true,
        };
        return {
          id: restored?.id ?? crypto.randomUUID(),
          file: incoming[index],
          pose,
          schema: model.schema,
          north: model.north,
          origin: model.origin,
          placements: model.placements,
        };
      });
      const reset = Boolean(project || !models.length);
      if (reset) {
        v.clear();
        v.reverse = false;
        v.facePlane = null;
        v.showCutPlane = showPlane;
        v.cut(false, "Z", 65);
        v.setYaw(0);
        setCut(false);
        setAxis("Z");
        setLevel(65);
        setReversed(false);
        setMeasurements([]);
        setHidden([]);
        setExpanded([]);
      }
      if (project) v.hidden = new Set(project.settings.hidden);
      for (const [index, model] of additions.entries())
        v.appendModel(model.id, staged[index], model.pose);
      next.push(...additions);
      v.refreshModels(true);
      if (project) restoreSettings(v, project.settings);
      setModels(next);
      setItems([...v.items]);
      describe(next);
      const savedId = project?.settings.activeModel;
      setActiveId(
        next.find((model) => model.id === savedId)?.id ??
          (reset ? next[0].id : (activeId ?? next[0].id)),
      );
      setPicking(null);
      const macro = project?.settings.tab === "models";
      if (macro && savedId && next.some((model) => model.id === savedId))
        v.highlightModel(savedId);
      setMode(macro ? "model" : "select");
      const missing = additions.filter((model) => model.north === null).length;
      const northNotice =
        alignNorth && missing
          ? ` ${missing} sem norte informado, com orientação original.`
          : next.length > 1 && !alignNorth
            ? " Norte não realinhado. Confira as opções de importação e o posicionamento dos modelos."
            : "";
      setToast(
        project
          ? "Trabalho restaurado."
          : `${additions.length} IFC(s) importado(s).${northNotice}`,
      );
    } catch (error) {
      if (!controller.signal.aborted)
        setToast(
          `Não foi possível abrir: ${error instanceof Error ? error.message : String(error)}`,
        );
      else setToast("Importação cancelada. A cena anterior foi preservada.");
    } finally {
      for (const model of staged) v.disposeGroup(model.group);
      loadController.current = null;
      setBusy(false);
    }
  }

  function saveWork() {
    const v = viewer.current;
    if (!v || !models.length) return;
    try {
      const file = writeProject(models, {
        activeModel: activeId,
        camera: v.camera.position.toArray(),
        target: v.controls.target.toArray(),
        pivot: v.pivot?.toArray() ?? null,
        pivotName: pivot,
        yaw,
        view: view as ProjectSettings["view"],
        profile,
        theme,
        snap,
        constraint,
        toolbar,
        hidden,
        showPlane,
        showFill,
        showEdges,
        expanded,
        left,
        alignNorth,
        tab: tab as ProjectSettings["tab"],
        importPosition: importPosition as ProjectSettings["importPosition"],
        cut: {
          active: cut,
          reverse: reversed,
          axis: axis as ProjectSettings["cut"]["axis"],
          percent: level,
          face: v.facePlane
            ? {
                normal: v.facePlane.normal.toArray(),
                constant: v.facePlane.constant,
              }
            : null,
        },
        measurements: v.measurementData(),
      });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${name}.ifcflow`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setToast("Trabalho exportado com os IFCs e as configurações.");
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o trabalho.",
      );
    }
  }

  function removeModel(id: string) {
    const v = viewer.current;
    if (!v) return;
    const next = models.filter((model) => model.id !== id);
    v.removeModel(id);
    if (!next.length) {
      v.cut(false, "Z", 65);
      v.demo();
      v.reindex();
      v.setEdges(showEdges);
      setCut(false);
      setAxis("Z");
      setReversed(false);
      setMeasurements([]);
      setHidden([]);
      setExpanded(["Térreo"]);
      setName("Edifício Aurora");
      setFileName("Edifício Aurora.ifc");
      setSize("Gerado localmente");
      setSchema("Modelo de demonstração");
      setPlacements(0);
    } else {
      describe(next);
      setMeasurements(v.measurementData());
    }
    setModels(next);
    setItems([...v.items]);
    setActiveId(next[0]?.id ?? null);
    setPicking(null);
    setMode("select");
  }
  const groups = useMemo(() => {
    const result = new Map<
      string,
      { floor: string; key: string; categories: Map<string, Item[]> }
    >();
    for (const item of items) {
      if (item.modelId && item.modelId !== activeId) continue;
      const key = floorKey(item.floor, item.modelId);
      let group = result.get(key);
      if (!group) {
        group = { key, floor: item.floor, categories: new Map() };
        result.set(key, group);
      }
      const category = group.categories.get(item.type) || [];
      category.push(item);
      group.categories.set(item.type, category);
    }
    return [...result.values()];
  }, [items, activeId]);
  const floors = useMemo(() => groups.map((g) => g.floor), [groups]),
    count = items.length;
  const visibleGroups = useMemo(() => {
    const query = search.toLocaleLowerCase();
    return groups
      .map((g) => ({
        ...g,
        categories: [...g.categories].filter(
          ([type, list]) =>
            !query ||
            g.floor.toLocaleLowerCase().includes(query) ||
            type.toLocaleLowerCase().includes(query) ||
            list.some((i) => i.name.toLocaleLowerCase().includes(query)),
        ),
      }))
      .filter((g) => g.categories.length);
  }, [groups, search]);
  const chooseMode = (m: string) => {
    setMode(m);
    setPicking(null);
    if (m === "model") setTab("models");
    if (m === "select") {
      viewer.current?.highlightModel(null);
      setTab("properties");
    }
    if (m === "measure") setTab("measure");
    if (m === "align" || m === "cut-face") setTab("cuts");
  };
  function saveCSV() {
    if (!measurements.length) {
      setToast("Faça uma medição para exportar.");
      return;
    }
    const rows = [
      "Medição;Distância (m);Delta X (m);Delta Y (m);Delta Z (m);Restrição;Alinhamento (graus);Projetada",
      ...measurements.map((m, i) =>
        [
          i + 1,
          m.value.toFixed(3),
          m.dx.toFixed(3),
          m.dy.toFixed(3),
          m.dz.toFixed(3),
          m.constraint,
          m.yaw.toFixed(2),
          m.projected ? "Sim" : "Não",
        ].join(";"),
      ),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + rows.join("\n")], {
        type: "text/csv;charset=utf-8;",
      }),
    );
    a.download = "medicoes.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const alignmentControls = (
    <div className="alignment-controls">
      <strong>Alinhamento de trabalho</strong>
      <p>Corrige a direção de vistas, eixos e cortes, sem alterar o IFC.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          viewer.current?.setYaw(Number(yawDraft));
          viewer.current?.view("front");
        }}
      >
        <label>
          Ângulo{" "}
          <input
            aria-label="Ângulo do alinhamento"
            type="number"
            step="0.1"
            value={yawDraft}
            onChange={(e) => setYawDraft(e.target.value)}
          />
          °
        </label>
        <button className="button light" type="submit">
          Aplicar
        </button>
      </form>
      <button
        className={`button light full ${mode === "align" ? "tool-active" : ""}`}
        onClick={() => {
          chooseMode("align");
          setToast(
            "Clique numa face vertical de parede para definir a orientação.",
          );
        }}
      >
        <MousePointer2 size={14} />
        Alinhar pela parede
      </button>
      <div className="alignment-actions">
        <button
          onClick={() => {
            viewer.current?.view("front");
            setView("front");
          }}
        >
          Vista alinhada
        </button>
        <button onClick={() => viewer.current?.setYaw(0)}>Restaurar 0°</button>
      </div>
    </div>
  );
  const toggle = (f: string) => {
    viewer.current?.toggleFloor(f);
    setHidden([...viewer.current!.hidden]);
  };
  return (
    <div className="app">
      <header className="header">
        <a className="brand" href="/" aria-label="IFC Flow início">
          <span className="brand-icon">
            <Box size={23} strokeWidth={1.6} />
          </span>
          <span>
            ifc<span className="brand-light">flow</span>
            <i>•</i>
          </span>
        </a>
        <span className="header-divider" />
        <span className="workspace">
          Workspace pessoal <ChevronRight size={13} />
          <strong>Visualizador</strong>
        </span>
        <div className="header-right">
          <span className="local-tag">
            <span />
            100% local e privado
          </span>
          <button
            className="icon-button theme-button"
            title={
              theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"
            }
            aria-label={
              theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"
            }
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            className="icon-button"
            title="Ajuda"
            onClick={() => setHelp(true)}
          >
            <HelpCircle size={19} />
          </button>
          <div className="avatar">AR</div>
        </div>
      </header>
      <section className="projectbar">
        <div className="project-title">
          <div className="project-icon">
            <Building2 size={23} />
          </div>
          <div>
            <div className="title-line">
              <h1>{name}</h1>
              <span className="version">
                {schema.includes("demonstração") ? "EXEMPLO" : schema}
              </span>
            </div>
            <p>Explore seu modelo. Entenda cada detalhe.</p>
          </div>
        </div>
        <div className="project-actions">
          <button
            className="button light reset-view"
            onClick={() => viewer.current?.fit()}
          >
            <RotateCcw size={15} />
            Redefinir vista
          </button>
          <button
            className="button light work-action"
            disabled={busy}
            onClick={() => projectInput.current?.click()}
          >
            <FolderOpen size={15} />
            Abrir trabalho
          </button>
          <button
            className="button light work-action"
            disabled={busy || !models.length}
            onClick={saveWork}
          >
            <Save size={15} />
            Salvar trabalho
          </button>
          <input
            ref={projectInput}
            type="file"
            accept=".ifcflow"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void load([file], true);
              e.target.value = "";
            }}
          />
          <button
            className="button primary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <FolderOpen size={17} />
            {busy ? "Importando…" : "Importar IFCs"}
          </button>
          <input
            ref={input}
            type="file"
            accept=".ifc"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void load(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
          <button
            className="button light import-settings-button"
            aria-label="Opções de importação"
            aria-expanded={importOptions}
            onClick={() => setImportOptions(!importOptions)}
          >
            <Settings2 size={16} />
          </button>
          {importOptions && (
            <div className="import-options settings-popover">
              <strong>Importação IFC</strong>
              <label>
                <span>Alinhar pelo norte do IFC</span>
                <input
                  type="checkbox"
                  checked={alignNorth}
                  onChange={(e) => setAlignNorth(e.target.checked)}
                />
              </label>
              <p>
                Usa o TrueNorth do primeiro IFC que informar o norte. Arquivos
                sem esse dado mantêm sua orientação.
              </p>
              <label htmlFor="import-position">Posição inicial</label>
              <select
                id="import-position"
                value={importPosition}
                onChange={(e) => setImportPosition(e.target.value)}
              >
                <option value="shared">Manter coordenadas relativas</option>
                <option value="overlap">Sobrepor origens locais</option>
              </select>
              <p>
                Use coordenadas relativas para modelos exportados na mesma base.
                Você pode ajustar cada modelo depois.
              </p>
            </div>
          )}
        </div>
      </section>
      <main className={`main ${!left ? "no-left" : ""}`}>
        <aside className="left-panel">
          <div className="panel-heading">
            <span>Estrutura do modelo</span>
            <button
              className="icon-button"
              title="Recolher painel"
              onClick={() => setLeft(false)}
            >
              <PanelLeftClose size={16} />
            </button>
          </div>
          <label className="search">
            <Search size={15} />
            <input
              placeholder="Buscar no modelo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span>⌕</span>
          </label>
          {models.length > 0 ? (
            <div className="model-list" aria-label="Modelos carregados">
              {models.map((model) => (
                <button
                  className={activeId === model.id ? "active" : ""}
                  key={model.id}
                  aria-label={`Selecionar modelo ${model.file.name}`}
                  onClick={() => chooseModel(model.id)}
                >
                  {model.pose.visible ? (
                    <Box size={15} />
                  ) : (
                    <EyeOff size={15} />
                  )}
                  <span title={model.file.name}>{model.file.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="tree-root">
              <Box size={17} />
              <strong>{fileName}</strong>
            </div>
          )}
          <div className="tree">
            <div className="tree-site">
              <ChevronDown size={13} />
              <Layers size={15} />
              <span>Edificação</span>
              <span className="count">{count}</span>
            </div>
            {visibleGroups.map((g) => (
              <div className="floor-group" key={g.key}>
                <div
                  className={`floor ${expanded.includes(g.key) ? "open" : ""}`}
                >
                  <button
                    className="floor-label"
                    onClick={() =>
                      setExpanded((old) =>
                        old.includes(g.key)
                          ? old.filter((x) => x !== g.key)
                          : [...old, g.key],
                      )
                    }
                  >
                    {expanded.includes(g.key) ? (
                      <ChevronDown size={13} />
                    ) : (
                      <ChevronRight size={13} />
                    )}
                    <Layers size={15} />
                    <span>{g.floor}</span>
                  </button>
                  <button
                    className="tree-eye"
                    aria-label={`${hidden.includes(g.key) ? "Mostrar" : "Ocultar"} ${g.floor}`}
                    onClick={() => toggle(g.key)}
                  >
                    {hidden.includes(g.key) ? (
                      <EyeOff size={14} />
                    ) : (
                      <Eye size={14} />
                    )}
                  </button>
                </div>
                {expanded.includes(g.key) && (
                  <div className="categories">
                    {g.categories.map(([type, list]) => (
                      <button
                        key={type}
                        className={`category ${selected?.type === type && selected?.floor === g.floor ? "selected" : ""}`}
                        onClick={() => {
                          viewer.current?.select(list[0]);
                          setTab("properties");
                        }}
                      >
                        <span className="category-icon">
                          <Square size={12} />
                        </span>
                        <span>{type.replace(/^IFC/, "")}</span>
                        <span className="count">{list.length}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {!visibleGroups.length && (
              <p className="empty-search">Nenhum elemento encontrado.</p>
            )}
          </div>
        </aside>
        <section
          className="canvas-panel"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const files = Array.from(e.dataTransfer.files);
            void load(
              files,
              files.length === 1 && /\.ifcflow$/i.test(files[0].name),
            );
          }}
        >
          <div className={`viewport ${mode}`} ref={viewport} />
          {error && (
            <div className="error-overlay">
              <Info />
              <p>{error}</p>
            </div>
          )}
          {!left && (
            <button
              className="restore-panel icon-button"
              title="Mostrar estrutura"
              onClick={() => setLeft(true)}
            >
              <Layers size={18} />
            </button>
          )}
          <div className="canvas-top">
            <span className="model-badge">
              <span />
              {busy ? "Processando IFC" : "Modelo 3D"}
              <span className="badge-separator" />
              {count} elementos
            </span>
            <label className="economy">
              <Leaf size={13} />
              <select
                aria-label="Perfil de renderização"
                value={profile}
                onChange={(e) => setProfile(e.target.value as RenderProfile)}
              >
                {Object.entries(renderProfiles).map(([id, option]) => (
                  <option key={id} value={id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            className="floating-toolbar"
            style={
              toolbar
                ? {
                    left: `clamp(148px, ${toolbar[0] * 100}%, calc(100% - 148px))`,
                    top: `clamp(4px, ${toolbar[1] * 100}%, calc(100% - 48px))`,
                  }
                : undefined
            }
          >
            <button
              className="toolbar-grip"
              aria-label="Mover barra de ferramentas"
              title="Arraste · duplo clique para repor"
              onDoubleClick={() => setToolbar(null)}
              onPointerDown={(e) => {
                const bar =
                  e.currentTarget.parentElement!.getBoundingClientRect();
                toolbarDrag.current = {
                  dx: e.clientX - (bar.left + bar.width / 2),
                  dy: e.clientY - bar.top,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const drag = toolbarDrag.current;
                if (!drag) return;
                const panel =
                  e.currentTarget.parentElement!.parentElement!.getBoundingClientRect();
                if (!panel.width || !panel.height) return;
                const clamp = (value: number) =>
                  Math.max(0, Math.min(1, value));
                setToolbar([
                  clamp((e.clientX - panel.left - drag.dx) / panel.width),
                  clamp((e.clientY - panel.top - drag.dy) / panel.height),
                ]);
              }}
              onLostPointerCapture={() => {
                toolbarDrag.current = null;
              }}
              onKeyDown={(e) => {
                const delta: Record<string, [number, number]> = {
                  ArrowLeft: [-0.03, 0],
                  ArrowRight: [0.03, 0],
                  ArrowUp: [0, -0.03],
                  ArrowDown: [0, 0.03],
                };
                if (e.key === "Home") {
                  e.preventDefault();
                  setToolbar(null);
                }
                if (!delta[e.key]) return;
                e.preventDefault();
                const [x, y] = toolbar ?? [0.5, 0.08];
                setToolbar([
                  Math.max(0, Math.min(1, x + delta[e.key][0])),
                  Math.max(0, Math.min(1, y + delta[e.key][1])),
                ]);
              }}
            >
              <GripVertical size={16} />
            </button>
            {[
              { id: "select", icon: MousePointer2, label: "Selecionar (V)" },
              { id: "model", icon: Box, label: "Selecionar modelo inteiro" },
              {
                id: "pan",
                icon: Hand,
                label: "Mover vista (ou botão do meio)",
              },
              { id: "measure", icon: Ruler, label: "Medir distância (M)" },
            ].map((t) => (
              <button
                key={t.id}
                className={mode === t.id ? "active" : ""}
                title={t.label}
                aria-label={t.label}
                onClick={() => chooseMode(t.id)}
              >
                <t.icon size={19} />
              </button>
            ))}
            <i />
            <button
              title="Planos de corte (C)"
              aria-label="Planos de corte (C)"
              className={cut || tab === "cuts" ? "active" : ""}
              onClick={() => {
                setTab(tab === "cuts" ? "properties" : "cuts");
              }}
            >
              <Scissors size={19} />
            </button>
            <button
              title="Enquadrar modelo (F)"
              onClick={() => {
                viewer.current?.fit();
                setView("iso");
              }}
            >
              <Maximize size={18} />
            </button>
            <i />
            <button
              title="Configurações de exibição"
              className={settings ? "active" : ""}
              onClick={() => setSettings(!settings)}
            >
              <SlidersHorizontal size={18} />
            </button>
          </div>
          {settings && (
            <div className="settings-popover">
              <strong>Exibição</strong>
              <label>
                <span>Tema escuro</span>
                <input
                  type="checkbox"
                  checked={theme === "dark"}
                  onChange={(e) =>
                    setTheme(e.target.checked ? "dark" : "light")
                  }
                />
              </label>
              <label>
                <span>Bordas dos elementos</span>
                <input
                  type="checkbox"
                  checked={showEdges}
                  onChange={(e) => {
                    setShowEdges(e.target.checked);
                    viewer.current?.setEdges(e.target.checked);
                  }}
                />
              </label>
              <p>
                Econômico 75% (50% em movimento). Equilibrado 100% (75% em
                movimento). Alta qualidade 150–200%, com transparências e
                iluminação detalhada.
              </p>
              <div className="render-stats">
                {stats && (
                  <>
                    <b>{stats.calls} chamadas de desenho</b>
                    <span>
                      {stats.triangles.toLocaleString("pt-BR")} triângulos ·
                      resolução {Math.round(stats.ratio * 100)}%
                    </span>
                    <span>{stats.ms.toFixed(1)} ms de CPU por quadro</span>
                    {placements > 0 && (
                      <span>
                        {placements.toLocaleString("pt-BR")} peças →{" "}
                        {stats.meshes} grupos
                      </span>
                    )}
                  </>
                )}
              </div>
              <button
                onClick={async () => {
                  try {
                    const a = document.createElement("a");
                    a.download = "modelo-ifc-com-cotas.png";
                    a.href = await viewer.current!.screenshot();
                    a.click();
                    setSettings(false);
                    setToast("Imagem com cotas salva.");
                  } catch {
                    setToast("Não foi possível salvar a imagem.");
                  }
                }}
              >
                <Camera size={15} />
                Salvar imagem com cotas
              </button>
              <button
                onClick={() => {
                  setTab("cuts");
                  setSettings(false);
                }}
              >
                <RotateCcw size={15} />
                Alinhamento de trabalho
              </button>
            </div>
          )}
          <div className="orientation live-views">
            <span>VISTAS</span>
            {[
              ["top", "Topo"],
              ["front", "Frente"],
              ["side", "Lado"],
            ].map(([id, label]) => (
              <button
                key={id}
                className={view === id ? "active" : ""}
                title={`Vista ${label.toLowerCase()} no alinhamento de trabalho`}
                onClick={() => viewer.current?.view(id)}
              >
                {label}
              </button>
            ))}
            <small>{yaw.toFixed(1)}°</small>
          </div>
          {busy && (
            <div className="loading">
              <LoaderCircle className="spin" size={30} />
              <strong>Abrindo seu modelo</strong>
              <span>{progress}</span>
              <button
                className="button light"
                onClick={() => cancelLoad.current()}
              >
                Cancelar importação
              </button>
            </div>
          )}
          {mode === "measure" && (
            <div className="mode-hint">
              <Ruler size={15} />
              {snap ? "Snap ativo" : "Snap desligado"} ·{" "}
              {constraint === "free"
                ? "Distância 3D"
                : constraint === "face"
                  ? "Plano da face"
                  : constraint === "horizontal"
                    ? "Plano XY"
                    : constraint === "ortho"
                      ? "Ortogonal automático"
                      : "Eixo " + constraint}{" "}
              · Shift: ortogonal
              <button onClick={() => setMode("select")}>
                <X size={14} />
              </button>
            </div>
          )}
          {cut && (
            <div className="cut-badge">
              <Scissors size={13} />
              Corte {axis === "face" ? "pela face" : axis} ativo · {level}%
            </div>
          )}
          {(mode === "align" || mode === "cut-face") && (
            <div className="mode-hint alignment-hint">
              <MousePointer2 size={15} />
              {mode === "align"
                ? "Clique numa face vertical para alinhar o trabalho."
                : "Clique numa face para criar um corte paralelo a ela."}
              <button onClick={() => setMode("select")}>
                <X size={14} />
              </button>
            </div>
          )}
          {pivot && (
            <div className="pivot-badge">
              Pivô: {pivot}
              <button
                title="Restaurar pivô"
                onClick={() => viewer.current?.fit()}
              >
                <X size={12} />
              </button>
            </div>
          )}
          <div className="canvas-bottom">
            <div className="view-switch">
              {[
                ["iso", "3D"],
                ["front", "Frontal"],
                ["side", "Lateral"],
                ["top", "Superior"],
              ].map(([id, label]) => (
                <button
                  className={view === id ? "active" : ""}
                  key={id}
                  onClick={() => {
                    viewer.current?.view(id);
                    setView(id);
                  }}
                >
                  {id === "iso" && <Box size={13} />} {label}
                </button>
              ))}
            </div>
            <div className="zoom-controls">
              <button
                title="Afastar"
                onClick={() => {
                  viewer.current?.zoom(1.2);
                }}
              >
                −
              </button>
              <button title="Enquadrar" onClick={() => viewer.current?.fit()}>
                <Maximize size={13} />
              </button>
              <button
                title="Aproximar"
                onClick={() => {
                  viewer.current?.zoom(0.8);
                }}
              >
                +
              </button>
            </div>
          </div>
          <div className="navigation-hint">
            <MousePointer2 size={12} />
            <span>Arraste para orbitar · duplo clique para definir o pivô</span>
            <i />
            Botão do meio para mover
            <i />
            Roda para zoom
          </div>
          {picking && mode === "anchor" && (
            <div className="mode-hint alignment-hint">
              <MousePointer2 size={14} />
              {picking === "source"
                ? "Clique no ponto de ancoragem do modelo."
                : "Clique no destino da âncora."}
            </div>
          )}
        </section>
        <aside
          className={`right-panel ${tab !== "properties" ? "active-tool" : ""}`}
        >
          <div className="right-tabs">
            {models.length > 0 && (
              <button
                className={tab === "models" ? "active" : ""}
                onClick={() => {
                  if (activeId) chooseModel(activeId);
                  else chooseMode("model");
                }}
              >
                Modelos
              </button>
            )}

            <button
              className={tab === "properties" ? "active" : ""}
              onClick={() => setTab("properties")}
            >
              Propriedades
            </button>
            <button
              className={tab === "measure" ? "active" : ""}
              onClick={() => setTab("measure")}
            >
              Medições
              {measurements.length > 0 && <span>{measurements.length}</span>}
            </button>
            <button
              className={tab === "cuts" ? "active" : ""}
              onClick={() => setTab("cuts")}
            >
              Cortes
            </button>
          </div>
          {tab === "models" && (
            <div className="tool-panel">
              {activeModel ? (
                <ModelPlacement
                  key={activeModel.id}
                  model={activeModel}
                  picking={mode === "anchor" ? picking : null}
                  onChange={(pose) => applyPose(activeModel.id, pose)}
                  onAnchor={() => {
                    setPicking("source");
                    setMode("anchor");
                  }}
                  onMove={() => {
                    setPicking("target");
                    setMode("anchor");
                  }}
                  onFocus={() => viewer.current?.focusModel(activeModel.id)}
                  onRemove={() => removeModel(activeModel.id)}
                />
              ) : (
                <p>Importe um IFC para posicionar um modelo.</p>
              )}
            </div>
          )}
          {tab === "properties" && (
            <>
              <div className="object-card">
                <span className="object-icon">
                  {selected ? <Square size={24} /> : <Building2 size={26} />}
                </span>
                <div>
                  <span className="eyebrow">
                    {selected
                      ? "ELEMENTO SELECIONADO"
                      : "VISÃO GERAL DO MODELO"}
                  </span>
                  <h2>{selected ? selected.name : name}</h2>
                  <span className="object-type">
                    {selected ? selected.type : "Modelo arquitetônico"}
                  </span>
                </div>
              </div>
              <div className="property-section">
                <h3>
                  <ChevronDown size={14} />
                  Informações gerais
                </h3>
                <dl>
                  <div>
                    <dt>Nome</dt>
                    <dd title={selected?.name || name}>
                      {selected?.name || name}
                    </dd>
                  </div>
                  <div>
                    <dt>Tipo</dt>
                    <dd>{selected?.type || "Edificação"}</dd>
                  </div>
                  <div>
                    <dt>{selected ? "Pavimento" : "Formato"}</dt>
                    <dd>{selected?.floor || "IFC"}</dd>
                  </div>
                  <div>
                    <dt>{selected ? "Express ID" : "Esquema"}</dt>
                    <dd>
                      {selected
                        ? `#${selected.expressId ?? selected.id}`
                        : schema.includes("demonstração")
                          ? "Demonstração"
                          : schema}
                    </dd>
                  </div>
                  <div>
                    <dt>{selected ? "Visibilidade" : "Tamanho"}</dt>
                    <dd>{selected ? "Visível" : size}</dd>
                  </div>
                </dl>
              </div>
              <div className="property-section">
                <h3>
                  <ChevronDown size={14} />
                  {selected ? "Geometria" : "Resumo do modelo"}
                </h3>
                <dl>
                  {selected ? (
                    ["x", "y", "z"].map((a, i) => (
                      <div key={a}>
                        <dt>{["Largura", "Altura", "Profundidade"][i]}</dt>
                        <dd>
                          {viewer
                            .current!.elementSize(selected)
                            [a as "x" | "y" | "z"].toFixed(2)}{" "}
                          <span className="unit">m</span>
                        </dd>
                      </div>
                    ))
                  ) : (
                    <>
                      <div>
                        <dt>Elementos</dt>
                        <dd>{count}</dd>
                      </div>
                      <div>
                        <dt>Pavimentos / grupos</dt>
                        <dd>{floors.length}</dd>
                      </div>
                      <div>
                        <dt>Unidade de medida</dt>
                        <dd>
                          Metros <span className="unit">m</span>
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </div>
              <div className="selection-tip">
                <MousePointer2 size={17} />
                <p>
                  {selected
                    ? "Selecione outro elemento para consultar sua geometria."
                    : "Selecione um elemento no modelo para explorar suas propriedades."}
                </p>
              </div>
            </>
          )}
          {tab === "measure" && (
            <div className="tool-panel precision-panel">
              <div className="tool-heading">
                <span className="object-icon">
                  <Ruler size={24} />
                </span>
                <h2>Medição de precisão</h2>
              </div>
              <p>Cotas em metros na vista. Os deltas ficam neste painel.</p>
              <label className="snap-toggle">
                <input
                  type="checkbox"
                  checked={snap}
                  onChange={(e) => {
                    setSnap(e.target.checked);
                    if (viewer.current)
                      viewer.current.snapEnabled = e.target.checked;
                  }}
                />
                Snap em vértices e arestas <span>10 px</span>
              </label>
              <label className="field-label" htmlFor="measure-constraint">
                Restrição de medição
              </label>
              <select
                id="measure-constraint"
                value={constraint}
                onChange={(e) => {
                  const c = e.target.value as Constraint;
                  setConstraint(c);
                  viewer.current?.setConstraint(c);
                }}
              >
                <option value="free">Livre · distância 3D</option>
                <option value="ortho">Ortogonal automático · X / Y / Z</option>
                <option value="X">Eixo X · alinhamento de trabalho</option>
                <option value="Y">Eixo Y · alinhamento de trabalho</option>
                <option value="Z">Eixo Z · vertical</option>
                <option value="horizontal">Plano horizontal · XY</option>
                <option value="face">Plano da primeira face</option>
              </select>
              <p className="constraint-note">
                {constraint === "free"
                  ? "Mede entre pontos de superfície. Segure Shift para restringir ao eixo dominante."
                  : constraint === "face"
                    ? "O primeiro clique define o plano. O ponto final é projetado nesse plano."
                    : constraint === "horizontal"
                      ? "A altura do ponto inicial fica fixa. A cota mostra a distância projetada no plano XY."
                      : "A cota mostra a distância projetada no eixo escolhido, com ΔX, ΔY e ΔZ."}
              </p>
              <button
                className="button primary full"
                onClick={() => {
                  viewer.current?.cancelMeasure();
                  chooseMode("measure");
                }}
              >
                <Plus size={16} />
                Nova medição
              </button>
              <button
                className="text-button"
                onClick={() => {
                  const id = viewer.current?.undoMeasure();
                  if (id)
                    setMeasurements((old) => old.filter((m) => m.id !== id));
                }}
              >
                <Undo2 size={14} />
                Desfazer ponto / última cota
              </button>
              <div className="measurement-list">
                {measurements.map((m, i) => (
                  <div className="measurement-entry" key={m.id}>
                    <div className="measurement">
                      <span>
                        <Ruler size={15} />
                        Distância {i + 1}
                      </span>
                      <strong>
                        {m.value.toFixed(3)} <small>m</small>
                      </strong>
                      <button
                        title={`Excluir medição ${i + 1}`}
                        onClick={() => {
                          viewer.current?.deleteMeasure(m.id);
                          setMeasurements((old) =>
                            old.filter((x) => x.id !== m.id),
                          );
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <p>
                      ΔX {m.dx.toFixed(3)} · ΔY {m.dy.toFixed(3)} · ΔZ{" "}
                      {m.dz.toFixed(3)} m
                    </p>
                    <small>
                      {m.constraint === "free" ? "3D" : m.constraint} ·{" "}
                      {m.yaw.toFixed(1)}°{m.projected ? " · projetada" : ""}
                    </small>
                  </div>
                ))}
                {!measurements.length && (
                  <div className="empty-measures">
                    <MoveUpRight size={28} />
                    <strong>Vértice □ · aresta ◇ · face ○</strong>
                    <p>
                      Aproxime o cursor para ver o snap. As cotas ficam
                      desenhadas sobre o modelo.
                    </p>
                  </div>
                )}
              </div>
              <button className="button light full" onClick={saveCSV}>
                <Download size={15} />
                Exportar cotas e deltas
              </button>
              {measurements.length > 0 && (
                <button
                  className="text-button"
                  onClick={() => {
                    setMeasurements([]);
                    viewer.current?.clearMeasures();
                  }}
                >
                  <Trash2 size={14} />
                  Limpar medições
                </button>
              )}
              {alignmentControls}
              <div className="measure-note">
                <Info size={14} />
                <p>
                  O asterisco na cota indica projeção. Veja os detalhes aqui e
                  no CSV. Os deltas de cada cota preservam o referencial usado
                  na criação.
                </p>
              </div>
            </div>
          )}
          {tab === "cuts" && (
            <div className="tool-panel precision-panel">
              <div className="tool-heading">
                <span className="object-icon">
                  <Scissors size={24} />
                </span>
                <h2>Cortes e alinhamento</h2>
              </div>
              <p>
                Corte pelos eixos de trabalho ou escolha uma face do modelo.
              </p>
              <label className="toggle-row">
                <strong>Ativar corte</strong>
                <button
                  className={`switch ${cut ? "checked" : ""}`}
                  role="switch"
                  aria-checked={cut}
                  onClick={() => setCut(!cut)}
                >
                  <span />
                </button>
              </label>
              <label className="field-label">
                Eixo no alinhamento de trabalho
              </label>
              <div className="axis-switch">
                {["X", "Y", "Z"].map((a) => (
                  <button
                    className={axis === a ? "active" : ""}
                    key={a}
                    onClick={() => {
                      setAxis(a);
                      setCut(true);
                    }}
                  >
                    {a}
                    <small>{a === "Z" ? "Horizontal" : "Vertical"}</small>
                  </button>
                ))}
              </div>
              <button
                className={`button light full face-cut-button ${mode === "cut-face" ? "tool-active" : ""}`}
                onClick={() => {
                  chooseMode("cut-face");
                  setToast(
                    "Clique numa face. O plano de corte seguirá sua orientação, inclusive em superfícies inclinadas.",
                  );
                }}
              >
                <MousePointer2 size={14} />
                Criar corte pela face
              </button>
              {axis === "face" && (
                <p className="face-cut-note">
                  Plano paralelo à face escolhida. 50% passa pelo ponto clicado.
                </p>
              )}
              <label className="field-label">
                Posição do plano <b>{level}%</b>
              </label>
              <input
                className="range"
                aria-label="Posição do corte"
                type="range"
                min="0"
                max="100"
                step="0.1"
                value={level}
                onChange={(e) => {
                  setLevel(+e.target.value);
                  setCut(true);
                }}
              />
              <div className="range-label">
                <span>0%</span>
                <span>100%</span>
              </div>
              <div className="cut-actions">
                <button
                  className="button light"
                  onClick={() => {
                    viewer.current?.flipCut();
                    setReversed(!reversed);
                  }}
                >
                  <RotateCcw size={13} />
                  {reversed ? "Lado invertido" : "Inverter lado"}
                </button>
                <button
                  aria-label="Remover corte"
                  className="button light"
                  onClick={() => {
                    setCut(false);
                    setLevel(65);
                  }}
                >
                  <Undo2 size={13} />
                  Remover
                </button>
              </div>
              <label className="snap-toggle plane-toggle">
                <input
                  type="checkbox"
                  checked={showPlane}
                  onChange={(e) => {
                    setShowPlane(e.target.checked);
                    const v = viewer.current;
                    if (v) {
                      v.showCutPlane = e.target.checked;
                      v.cut(cut, axis, level);
                    }
                  }}
                />
                Mostrar plano de referência
              </label>
              <label className="snap-toggle plane-toggle">
                <input
                  type="checkbox"
                  checked={showFill}
                  onChange={(e) => {
                    setShowFill(e.target.checked);
                    viewer.current?.setFill(e.target.checked);
                  }}
                />
                Preencher o corte
              </label>
              {alignmentControls}
              <div className="measure-note">
                <Info size={14} />
                <p>
                  O snap reconhece vértices e linhas do corte, mesmo com o
                  preenchimento desligado. Em modo livre, uma cota iniciada no
                  corte segue o plano do corte.
                </p>
              </div>
            </div>
          )}
          <div className="right-bottom">
            <button className="help-link" onClick={() => setHelp(true)}>
              <HelpCircle size={14} />
              Primeiros passos
              <ArrowUpRight size={13} />
            </button>
          </div>
        </aside>
      </main>
      <footer className="statusbar">
        <span className="ready">
          <span />
          {busy ? "Carregando modelo" : "Pronto para explorar"}
        </span>
        <span className="footer-file">
          <FileBox size={12} />
          {fileName}
        </span>
        <div className="status-right">
          <span>
            <Box size={12} />
            WebAssembly + WebGL
          </span>
          <span className="draw-status">
            {stats
              ? `${stats.calls} desenhos · ${Math.round(stats.ratio * 100)}%`
              : "Otimizando"}
          </span>
          <span>Unidades: m</span>
          <span className="keyboard" onClick={() => setHelp(true)}>
            <Keyboard size={14} />
            Atalhos
          </span>
          <b>v2.3</b>
        </div>
      </footer>
      {toast && (
        <div className="toast">
          <Check size={17} />
          {toast}
          <button onClick={() => setToast("")}>
            <X size={14} />
          </button>
        </div>
      )}
      {help && (
        <div className="modal-backdrop" onClick={() => setHelp(false)}>
          <section className="help-modal" onClick={(e) => e.stopPropagation()}>
            <button
              className="close-modal icon-button"
              onClick={() => setHelp(false)}
            >
              <X size={19} />
            </button>
            <span className="object-icon">
              <Box size={28} />
            </span>
            <h2>Seu modelo, em detalhe.</h2>
            <p>
              Abra um arquivo .ifc ou explore o modelo de demonstração. Todo o
              processamento acontece no seu navegador.
            </p>
            <div className="help-keys">
              {[
                ["V", "Selecionar elementos"],
                ["M", "Cotas com snap · Shift: ortogonal"],
                ["C", "Ativar ou remover corte"],
                ["F", "Enquadrar o modelo"],
                ["2×", "Duplo clique: pivô do elemento"],
                ["Esc", "Voltar à seleção"],
              ].map(([k, v]) => (
                <div key={k}>
                  <kbd>{k}</kbd>
                  <span>{v}</span>
                </div>
              ))}
            </div>
            <p className="help-foot">
              IFC 2x3 e IFC 4 via web-ifc. A fidelidade depende das geometrias
              exportadas. Vídeo integrado com WebGL é suficiente; modelos
              grandes podem exigir mais memória.
            </p>
            <button
              className="button primary full"
              onClick={() => setHelp(false)}
            >
              Vamos explorar
              <ArrowUpRight size={16} />
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
