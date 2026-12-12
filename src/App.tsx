import { Tutorial } from "./Tutorial";
import { parseMoveDistance, replacementPose } from "./model-move";
import { alignCorrespondingFaces, type AlignmentFace } from "./face-alignment";
import { alignCorrespondingPoints } from "./point-alignment";
import { downloadWork, projectName, saveWorkAs } from "./save-work";
import { NorthReport } from "./NorthReport";
import { chooseNorthReference, compareNorth, normalizeAngle } from "./north";
import { ModelPlacement } from "./ModelPlacement";
import { stageIFC } from "./model-import";
import { readProject, writeProject, type ProjectSettings } from "./project";
import {
  floorKey,
  type ModelPose,
  type SceneModel,
  type StagedModel,
  type Vec3,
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
  FilePlus,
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
  Move,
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
  BookOpen,
  Compass,
} from "lucide-react";
import type { Constraint } from "./precision";
type Measure = Measurement;
type WorkAction = "exit" | "new";
type DesktopWindow = Window & {
  fastIFCWindowReady?: () => Promise<void>;
  fastIFCApproveClose?: () => Promise<void>;
};

export default function App() {
  const viewport = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null),
    input = useRef<HTMLInputElement>(null),
    projectInput = useRef<HTMLInputElement>(null),
    replacementInput = useRef<HTMLInputElement>(null),
    moveDistanceInput = useRef<HTMLInputElement>(null),
    moveDistanceLabel = useRef<HTMLFormElement>(null),
    loadController = useRef<AbortController | null>(null),
    toolbarDrag = useRef<{ dx: number; dy: number } | null>(null),
    cancelLoad = useRef<() => void>(() => {}),
    northStart = useRef<Vec3 | null>(null),
    savedSignature = useRef<string | null>(null),
    captureRestoredBaseline = useRef(false),
    closeCheck = useRef<() => boolean>(() => false);
  const [items, setItems] = useState<Item[]>([]),
    [selected, setSelected] = useState<Item | null>(null),
    [name, setName] = useState("Novo trabalho"),
    [fileName, setFileName] = useState("Nenhum IFC"),
    [schema, setSchema] = useState(""),
    [size, setSize] = useState("—"),
    [mode, setMode] = useState("select"),
    [tab, setTab] = useState("properties"),
    [cut, setCut] = useState(false),
    [axis, setAxis] = useState("Z"),
    [level, setLevel] = useState(65),
    [profile, setProfile] = useState(initialRenderProfile),
    [theme, setTheme] = useState(initialTheme),
    [settings, setSettings] = useState(false),
    [help, setHelp] = useState(false),
    [tutorial, setTutorial] = useState(false),
    [search, setSearch] = useState(""),
    [hidden, setHidden] = useState<string[]>([]),
    [expanded, setExpanded] = useState<string[]>([]),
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
  const [picking, setPicking] = useState<
    "source" | "target" | "north-start" | "north-end" | null
  >(null);
  const [alignNorth, setAlignNorth] = useState(
    () => (localStorage.getItem("fast-ifc.align-north") ?? localStorage.getItem("ifc-flow.align-north")) === "true",
  );
  const [pointAlignment, setPointAlignment] = useState<{
    sourceId: string;
    referenceId: string;
    points: Vec3[];
  } | null>(null);
  const [faceAlignment, setFaceAlignment] = useState<{ sourceId: string; referenceId: string; source?: AlignmentFace } | null>(null);
  const [undoAlignment, setUndoAlignment] = useState<{ id: string; pose: ModelPose } | null>(null);
  const [moveStarted, setMoveStarted] = useState(false);
  const [moveConstraint, setMoveConstraint] = useState<Constraint>("free");
  const [moveDistanceDraft, setMoveDistanceDraft] = useState("");
  const [moveDistanceError, setMoveDistanceError] = useState("");
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [northReport, setNorthReport] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState<WorkAction | null>(null);
  const [downloadDraft, setDownloadDraft] = useState<{
    file: Blob;
    name: string;
    signature: string;
    afterSave?: WorkAction;
  } | null>(null);
  const [referenceId, setReferenceId] = useState<string | null>(null);
  const [northApplied, setNorthApplied] = useState<Record<string, number>>({});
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
        if (item) setTab("properties");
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
    localStorage.setItem("fast-ifc.theme", theme);
    viewer.current?.setTheme(theme);
  }, [theme]);
  useEffect(() => {
    localStorage.setItem("fast-ifc.profile", profile);
    viewer.current?.quality(profile);
  }, [profile]);
  useEffect(() => {
    if (toast) {
      let t = setTimeout(() => setToast(""), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    if (mode !== "align-model-faces") setFaceAlignment(null);
    if (mode !== "move-model") setMoveStarted(false);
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
      if (e.key !== "Escape" && (e.target as HTMLElement).matches("input,select,textarea")) return;
      const v = viewer.current;
      if (v?.mode === "move-model" && e.key !== "Escape") {
        if (["x", "y", "z"].includes(e.key.toLowerCase())) {
          e.preventDefault(); setMoveConstraint(e.key.toUpperCase() as Constraint); return;
        }
        if (e.key === "Enter") { e.preventDefault(); v.confirmMove(); return; }
        if (v.start && /^[0-9.,+-]$/.test(e.key)) {
          e.preventDefault();
          v.moveDistanceLabel = moveDistanceLabel.current;
          v.drawOverlay();
          moveDistanceInput.current?.focus(); setMoveDistanceDraft(e.key); return;
        }
      }
      if (e.key === "Escape") {
        setMode("select");
        setPicking(null);
        setPointAlignment(null);
        setFaceAlignment(null);
        viewer.current?.cancelMeasure();
        setHelp(false);
        setNorthReport(false);
        setPendingAction(null);
        setDownloadDraft(null);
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
  const northReference =
    models.find((model) => model.id === referenceId) ??
    chooseNorthReference(models) ??
    models[0];
  useEffect(() => {
    localStorage.setItem("fast-ifc.align-north", String(alignNorth));
  }, [alignNorth]);
  const chooseModel = (id: string) => {
    setPointAlignment(null);
    setFaceAlignment(null);
    setActiveId(id);
    setTab("models");
    setMode("select");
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
    v.activeModelId = activeId;
    const anchorModelId = faceAlignment
      ? faceAlignment.source ? faceAlignment.referenceId : faceAlignment.sourceId
      : pointAlignment
      ? pointAlignment.points.length < 2
        ? pointAlignment.sourceId
        : pointAlignment.referenceId
      : mode === "anchor" && picking && picking !== "target" ? activeId : null;
    const anchorAction = picking === "source" ? "Âncora" : picking === "target" ? "Destino" : "Ponto";
    if (v.anchorModelId !== anchorModelId || v.anchorAction !== anchorAction) v.cancelMeasure();
    v.anchorModelId = anchorModelId;
    v.anchorAction = anchorAction;
    v.anchorPreviewFrom = mode === "anchor" && picking === "target" && activeModel
      ? activeModel.pose.position : null;
    v.moveModelId = activeId;
    v.onMoveStart = () => setMoveStarted(true);
    v.onModelMove = (delta) => {
      if (!activeModel) return;
      const position = new T.Vector3().fromArray(activeModel.pose.position).add(new T.Vector3().fromArray(delta)).toArray();
      const pose = { ...activeModel.pose, position };
      v.transformModel(activeModel.id, pose);
      setModels((old) => old.map((model) => model.id === activeModel.id
        ? { ...model, anchoredPosition: model.anchoredPosition ?? [...model.pose.position], pose } : model));
      setMeasurements(v.measurementData());
      setMode("select");
      setToast("IFC movido. Use Restaurar posição para voltar ao último ponto ancorado.");
    };
    v.onAlignmentFace = (face) => {
      if (!faceAlignment || mode !== "align-model-faces") return;
      const expected = faceAlignment.source ? faceAlignment.referenceId : faceAlignment.sourceId;
      if (face.modelId !== expected) return;
      if (!faceAlignment.source) {
        v.showAlignmentFace(face);
        setFaceAlignment({ ...faceAlignment, source: face });
        v.focusModel(faceAlignment.referenceId);
        return;
      }
      const source = models.find((model) => model.id === faceAlignment.sourceId);
      if (!source) return;
      try {
        const result = alignCorrespondingFaces(source.pose, faceAlignment.source, face);
        setUndoAlignment({ id: source.id, pose: source.pose });
        applyPose(source.id, result.pose);
        setActiveId(source.id);
        setFaceAlignment(null);
        setMode("select");
        v.fit();
        setToast(`Alinhamento por faces aplicado: rotação de ${result.correction.toFixed(2)}° e centros das faces coincidentes.`);
      } catch (error) {
        setToast(error instanceof Error ? error.message : "Não foi possível alinhar as faces.");
      }
    };
    v.onAnchorPick = (id, point) => {
      if (pointAlignment) {
        const step = pointAlignment.points.length;
        const expected =
          step < 2 ? pointAlignment.sourceId : pointAlignment.referenceId;
        if (id !== expected) {
          setToast("Clique no IFC indicado na instrução da vista.");
          return;
        }
        const points = [...pointAlignment.points, point];
        if (
          (step === 1 || step === 3) &&
          Math.hypot(
            point[0] - points[step - 1][0],
            point[2] - points[step - 1][2],
          ) < 0.001
        ) {
          setToast("Escolha um ponto diferente no plano horizontal.");
          return;
        }
        if (points.length < 4) {
          setPointAlignment({ ...pointAlignment, points });
          if (points.length === 2) v.focusModel(pointAlignment.referenceId);
          return;
        }
        const source = models.find(
          (model) => model.id === pointAlignment.sourceId,
        );
        if (!source) return;
        const result = alignCorrespondingPoints(
          source.pose,
          [points[0], points[1]],
          [points[2], points[3]],
        );
        applyPose(source.id, result.pose);
        setActiveId(source.id);
        setPicking(null);
        setPointAlignment(null);
        setFaceAlignment(null);
        setMode("select");
        v.fit();
        setToast(
          `Alinhamento aplicado de ${result.correction.toFixed(2)}°. Diferença entre comprimentos horizontais: ${result.difference.toFixed(3)} m.`,
        );
        return;
      }
      if (!activeModel || !picking) return;
      if (picking !== "target" && id !== activeModel.id) {
        setToast("Clique em um ponto do modelo selecionado.");
        return;
      }
      if (picking === "north-start") {
        northStart.current = point;
        setPicking("north-end");
        return;
      }
      if (picking === "north-end" && northStart.current) {
        const [x, , z] = northStart.current;
        const dx = point[0] - x,
          dz = point[2] - z;
        if (Math.hypot(dx, dz) < 0.001) {
          setToast("Escolha um segundo ponto afastado no plano horizontal.");
          return;
        }
        const manualNorth = normalizeAngle(
          T.MathUtils.radToDeg(Math.atan2(dx, dz)) - activeModel.pose.angle,
        );
        setModels((current) =>
          current.map((model) =>
            model.id === activeModel.id ? { ...model, manualNorth } : model,
          ),
        );
        northStart.current = null;
        setPicking(null);
        setMode("select");
        setNorthReport(true);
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
      setModels((old) => old.map((model) => model.id === activeModel.id ? { ...model, anchoredPosition: point } : model));
      setPicking(null);
      setMode("select");
    };
  });

  useEffect(() => {
    try {
      const distance = parseMoveDistance(moveDistanceDraft);
      setMoveDistanceError("");
      viewer.current?.setMoveOptions(moveConstraint, distance);
    } catch (error) {
      setMoveDistanceError((error as Error).message);
      viewer.current?.setMoveOptions(moveConstraint, null, false);
    }
  }, [moveConstraint, moveDistanceDraft]);

  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.moveDistanceLabel = moveDistanceLabel.current;
    v.render();
  }, [mode, moveStarted]);

  function startModelMove() {
    if (!activeModel || !activeModel.pose.visible) { setToast("Selecione um IFC visível na lista de modelos."); return; }
    setPointAlignment(null); setFaceAlignment(null); setPicking(null);
    setMoveStarted(false); setMoveDistanceDraft(""); setMoveDistanceError("");
    viewer.current?.cancelMeasure();
    viewer.current?.setMoveOptions(moveConstraint, null);
    setTab("models"); setMode("move-model");
  }

  async function replaceIFC(id: string, file: File) {
    const v = viewer.current, model = models.find((m) => m.id === id);
    if (!v || !model || loadController.current) return;
    if (!/\.ifc$/i.test(file.name)) { setToast("Selecione um arquivo .ifc."); return; }
    setMode("select"); setPicking(null);
    const controller = new AbortController(); loadController.current = controller;
    cancelLoad.current = () => controller.abort();
    setBusy(true); setProgress(`Atualizando ${file.name}…`);
    let staged: StagedModel | null = null;
    try {
      staged = await stageIFC(v, file, controller.signal, setProgress);
      controller.signal.throwIfAborted();
      const { pose, shift } = replacementPose(model.pose, model.origin, staged.origin);
      v.replaceModel(id, staged, pose, shift);
      const nextModel: SceneModel = { ...model, file, pose, origin: staged.origin, north: staged.north, schema: staged.schema, placements: staged.placements };
      staged = null;
      if (model.color) v.setModelColor(id, model.color);
      v.setModelOpacity(id, model.opacity ?? 1);
      const next = models.map((m) => m.id === id ? nextModel : m);
      savedSignature.current = null;
      setModels(next); setItems([...v.items]); setMeasurements(v.measurementData()); describe(next);
      setUndoAlignment(null); setMode("select"); setPicking(null);
      setToast("IFC substituído com posição, rotação, âncora e aparência preservadas.");
    } catch (error) {
      if (staged) v.disposeGroup(staged.group);
      setToast(controller.signal.aborted ? "Atualização cancelada; o IFC anterior foi mantido." : `Não foi possível substituir o IFC. ${(error as Error).message}`);
    } finally { loadController.current = null; setBusy(false); setReplaceId(null); }
  }

  function startFaceAlignment(sourceId: string, referenceId: string) {
    const v = viewer.current;
    if (!v || sourceId === referenceId) return;
    setPointAlignment(null);
    setPicking(null);
    setNorthReport(false);
    setActiveId(sourceId);
    setTab("models");
    setFaceAlignment({ sourceId, referenceId });
    setMode("align-model-faces");
    v.highlightModel(null);
    v.focusModel(sourceId);
  }

  function alignLoaded() {
    const v = viewer.current;
    if (!v || !northReference) return;
    const applied: Record<string, number> = {};
    const poses = new Map<string, ModelPose>();
    const next = models.map((model) => {
      if (model.id === northReference.id) return model;
      const match = compareNorth(northReference, model);
      if (!match || Math.abs(match.correction) < 0.05) return model;
      applied[model.id] = match.correction;
      const pose = {
        ...model.pose,
        angle: normalizeAngle(model.pose.angle + match.correction),
      };
      poses.set(model.id, pose);
      return { ...model, pose };
    });
    v.transformModels(poses, activeId);
    setModels(next);
    setMeasurements(v.measurementData());
    setNorthApplied(applied);
  }

  function signature(settings: ProjectSettings) {
    return JSON.stringify([
      models.map((model) => [model.id, model.file.name, model.file.size, model.pose, model.manualNorth, model.color, model.opacity, model.anchoredPosition]),
      settings,
    ]);
  }

  useEffect(() => {
    closeCheck.current = () => {
      const v = viewer.current;
      return Boolean(
        v &&
        models.length &&
        signature(workSettings(v)) !== savedSignature.current,
      );
    };
    if (captureRestoredBaseline.current && viewer.current) {
      captureRestoredBaseline.current = false;
      savedSignature.current = signature(workSettings(viewer.current));
    }
  });

  useEffect(() => {
    const desktop = window as DesktopWindow;
    const onClose = () => {
      if (closeCheck.current()) {
        setNorthReport(false);
        setPendingAction("exit");
      } else {
        void desktop.fastIFCApproveClose?.();
      }
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!desktop.fastIFCApproveClose && closeCheck.current()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("fastifc-close-request", onClose);
    window.addEventListener("beforeunload", beforeUnload);
    void desktop.fastIFCWindowReady?.().catch(() => {});
    return () => {
      window.removeEventListener("fastifc-close-request", onClose);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, []);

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
          angle: 0,
          visible: true,
        };
        return {
          id: restored?.id ?? crypto.randomUUID(),
          file: incoming[index],
          pose,
          schema: model.schema,
          north: model.north,
          manualNorth: restored?.manualNorth,
          color: restored?.color,
          opacity: restored?.opacity,
          anchoredPosition: restored?.anchoredPosition,
          origin: model.origin,
          placements: model.placements,
        };
      });
      const reference = project
        ? (additions.find(
            (model) => model.id === project.settings.northReference,
          ) ?? chooseNorthReference(additions))
        : (next.find((model) => model.id === referenceId) ??
          chooseNorthReference([...next, ...additions]));
      const applied: Record<string, number> = {};
      if (alignNorth && !project && reference) {
        for (const addition of additions) {
          if (addition.id === reference.id) continue;
          const match = compareNorth(reference, addition);
          if (!match || Math.abs(match.correction) < 0.05) continue;
          addition.pose.angle = normalizeAngle(
            addition.pose.angle + match.correction,
          );
          applied[addition.id] = match.correction;
        }
      }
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
      for (const [index, model] of additions.entries()) {
        v.appendModel(model.id, staged[index], model.pose);
        if (model.color) v.setModelColor(model.id, model.color);
        if (model.opacity != null) v.setModelOpacity(model.id, model.opacity);
      }
      next.push(...additions);
      v.refreshModels(true);
      if (project) {
        restoreSettings(v, project.settings);
        captureRestoredBaseline.current = true;
      }
      setModels(next);
      if (reset) setUndoAlignment(null);
      setItems([...v.items]);
      describe(next);
      const savedId = project?.settings.activeModel;
      setActiveId(
        next.find((model) => model.id === savedId)?.id ??
          (reset ? next[0].id : (activeId ?? next[0].id)),
      );
      setPicking(null);
      setPointAlignment(null);
      setFaceAlignment(null);
      const macro = project?.settings.tab === "models";
      if (macro && savedId && next.some((model) => model.id === savedId))
        v.highlightModel(savedId);
      setMode("select");
      setReferenceId(reference?.id ?? null);
      setNorthApplied(applied);
      setNorthReport(!project && alignNorth && next.length > 1);
      setToast(
        project
          ? "Trabalho restaurado."
          : next.length > 1
            ? `${additions.length} IFC(s) importado(s). Confira as direções em Revisar nortes.`
            : "IFC importado.",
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

  function workSettings(v: Viewer): ProjectSettings {
    return {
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
      northReference: referenceId,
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
    };
  }

  async function saveWork(afterSave?: WorkAction) {
    const v = viewer.current;
    if (!v || !models.length || saving) return;
    setSaving(true);
    try {
      const settings = workSettings(v);
      const saved = signature(settings);
      const file = writeProject(models, settings);
      const suggested = projectName(name);
      const result = await saveWorkAs(file, suggested);
      if (result === "saved") {
        savedSignature.current = saved;
        setToast("Trabalho salvo na pasta escolhida.");
        if (afterSave && !closeCheck.current()) completeWorkAction(afterSave);
      }
      if (result === "download")
        setDownloadDraft({
          file,
          name: suggested,
          signature: saved,
          afterSave,
        });
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o trabalho.",
      );
    } finally {
      setSaving(false);
    }
  }

  function resetWork() {
    const v = viewer.current;
    v?.cut(false, "Z", 65);
    if (v) {
      v.reverse = false;
      v.facePlane = null;
      v.clear();
      v.setYaw(0);
      v.fit();
    }
    savedSignature.current = null;
    captureRestoredBaseline.current = false;
    northStart.current = null;
    setModels([]);
    setUndoAlignment(null);
    setItems([]);
    setActiveId(null);
    setReferenceId(null);
    setNorthApplied({});
    setNorthReport(false);
    setPendingAction(null);
    setPointAlignment(null);
    setFaceAlignment(null);
    setPicking(null);
    setMode("select");
    setTab("properties");
    setView("iso");
    setCut(false);
    setAxis("Z");
    setLevel(65);
    setReversed(false);
    setMeasurements([]);
    setHidden([]);
    setExpanded([]);
    setSearch("");
    setName("Novo trabalho");
    setFileName("Nenhum IFC");
    setSchema("");
    setSize("—");
    setPlacements(0);
    setToast("");
  }

  function completeWorkAction(action: WorkAction) {
    if (action === "new") resetWork();
    else void (window as DesktopWindow).fastIFCApproveClose?.();
  }

  function startNewWork() {
    if (busy || saving) return;
    if (closeCheck.current()) setPendingAction("new");
    else resetWork();
  }

  function removeModel(id: string) {
    const v = viewer.current;
    if (!v) return;
    const next = models.filter((model) => model.id !== id);
    if (!next.length) {
      resetWork();
      return;
    }
    v.removeModel(id);
    describe(next);
    setMeasurements(v.measurementData());
    setModels(next);
    setItems([...v.items]);
    setActiveId(next[0].id);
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
    if (m === "move-model") { startModelMove(); return; }
    setPointAlignment(null);
    setFaceAlignment(null);
    setMode(m);
    setPicking(null);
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
      <input hidden ref={replacementInput} type="file" accept=".ifc,application/x-step" aria-label="Arquivo IFC para substituição" onChange={(event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (file && replaceId) void replaceIFC(replaceId, file);
      }} />
      <header className="header">
        <div className="brand" aria-label="Fast IFC" role="img">
          <span className="brand-icon">
            <Box size={23} strokeWidth={1.6} />
          </span>
          <span>
            Fast <span className="brand-light">IFC</span>
            <i>•</i>
          </span>
        </div>
        <span className="header-divider" />
        <span className="workspace">
          <strong>Visualizador IFC</strong>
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
          <button className="tutorial-trigger" onClick={() => setTutorial(true)} title="Tutorial passo a passo">
            <BookOpen size={17} /><span>Tutorial</span>
          </button>
          <button
            className="icon-button"
            title="Ajuda"
            onClick={() => setHelp(true)}
          >
            <HelpCircle size={19} />
          </button>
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
              {schema && <span className="version">{schema}</span>}
            </div>
            <p>
              {models.length
                ? "Explore modelos, cortes e cotas."
                : "Importe IFCs ou abra um trabalho salvo."}
            </p>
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
            disabled={busy || saving}
            onClick={startNewWork}
          >
            <FilePlus size={15} />
            Novo trabalho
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
            disabled={busy || saving || !models.length}
            onClick={() => void saveWork()}
          >
            <Save size={15} />
            Salvar trabalho
          </button>
          <input
            ref={projectInput}
            type="file"
            accept=".fastifc,.ifcflow"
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
                Prioriza TrueNorth e usa o norte da grade quando os IFCs indicam
                o mesmo EPSG. A revisão mostra os ajustes aplicados.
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
                  aria-pressed={activeId === model.id}
                  onClick={() => chooseModel(model.id)}
                >
                  {model.pose.visible ? (
                    <Box size={15} />
                  ) : (
                    <EyeOff size={15} />
                  )}
                  <span title={model.file.name}>{model.file.name}</span>
                  {model.color && <i className="model-color-swatch" style={{ background: model.color }} aria-label={`Destaque ${model.color}`} />}
                </button>
              ))}
            </div>
          ) : (
            <div className="tree-root">
              <Box size={17} />
              <strong>{fileName}</strong>
            </div>
          )}
          {models.length > 0 && (
            <button
              className="button light north-review"
              onClick={() => setNorthReport(true)}
            >
              <Compass size={14} /> Revisar nortes
            </button>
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
              files.length === 1 && /\.(fastifc|ifcflow)$/i.test(files[0].name),
            );
          }}
        >
          <div className={`viewport ${mode}`} ref={viewport} />
          {!models.length && !busy && !error && (
            <div className="empty-scene">
              <Box size={30} strokeWidth={1.4} />
              <strong>Nenhum modelo aberto</strong>
              <p>Arraste arquivos IFC ou use Importar IFCs para começar.</p>
            </div>
          )}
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
              {
                id: "pan",
                icon: Hand,
                label: "Mover vista (ou botão do meio)",
              },
              { id: "measure", icon: Ruler, label: "Medir distância (M)" },
              { id: "move-model", icon: Move, label: "Mover IFC" },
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
          {mode === "move-model" && (
            <div className="move-model-panel">
              <strong>Mover IFC · {activeModel?.file.name}</strong>
              <p>{moveStarted ? "Aponte a direção e digite na cota. Enter move; Esc cancela. Shift ativa ortho." : "Clique no ponto de origem do IFC. Esc cancela."}</p>
              <label>Direção <select aria-label="Direção do movimento" value={moveConstraint} onChange={(e) => setMoveConstraint(e.target.value as Constraint)}>
                <option value="free">Livre</option><option value="ortho">Ortho</option><option value="X">Eixo X</option><option value="Y">Eixo Y</option><option value="Z">Eixo Z</option><option value="horizontal">Plano horizontal</option><option value="face">Plano da face</option>
              </select></label>
              <button className="button light" type="button" onClick={() => setMode("select")}><X size={14} />Cancelar movimento</button>
            </div>
          )}
          {mode === "move-model" && (
            <form className="move-distance-inline" ref={moveDistanceLabel} style={{ display: "none" }}
              onSubmit={(event) => { event.preventDefault(); viewer.current?.confirmMove(); }}>
              <input ref={moveDistanceInput} aria-label="Distância do movimento" title="Digite a distância e pressione Enter" inputMode="decimal"
                value={moveDistanceDraft} onChange={(event) => setMoveDistanceDraft(event.target.value)} aria-invalid={!!moveDistanceError}
                onFocus={() => { if (viewer.current) viewer.current.moveDistanceEditing = true; }}
                />
              <button type="submit" aria-label="Confirmar movimento" title="Enter para mover" disabled={!!moveDistanceError}><Check size={14} /></button>
              {moveDistanceError && <span role="alert">{moveDistanceError}</span>}
            </form>
          )}
          {faceAlignment && mode === "align-model-faces" && (
            <div className="mode-hint alignment-hint" role="status">
              {faceAlignment.source
                ? `2/2 · ${models.find((m) => m.id === faceAlignment.referenceId)?.file.name}: selecione a face correspondente, do mesmo lado da parede.`
                : `1/2 · ${models.find((m) => m.id === faceAlignment.sourceId)?.file.name}: selecione a face da parede a alinhar.`}
              <button aria-label="Cancelar alinhamento por faces" onClick={() => {
                setFaceAlignment(null); setMode("select"); viewer.current?.highlightModel(null);
              }}><X size={14} /></button>
            </div>
          )}
          {pointAlignment && (
            <div className="mode-hint alignment-hint">
              {pointAlignment.points.length < 2
                ? `IFC a mover: clique no ponto ${pointAlignment.points.length + 1} (A, depois B).`
                : `IFC de referência: clique no ponto correspondente ${pointAlignment.points.length - 1} (A, depois B).`}
              <button
                aria-label="Cancelar alinhamento por pontos"
                onClick={() => {
                  setPointAlignment(null);
                  setFaceAlignment(null);
                  setMode("select");
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}
          {picking && mode === "anchor" && (
            <div className="mode-hint alignment-hint">
              <MousePointer2 size={14} />
              {picking === "source"
                ? "Definir âncora: confira o marcador de snap e clique para confirmar. Esc cancela."
                : picking === "target"
                  ? "Levar âncora ao ponto: confira o destino indicado e clique para confirmar. Esc cancela."
                  : picking === "north-start"
                    ? "Clique no primeiro ponto da direção de norte."
                    : "Clique no segundo ponto, no sentido do norte."}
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
                  setTab("models");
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
                  onColor={(color) => {
                    viewer.current?.setModelColor(activeModel.id, color);
                    setModels((old) => old.map((model) =>
                      model.id === activeModel.id ? { ...model, color } : model,
                    ));
                  }}
                  picking={mode === "anchor" ? picking : null}
                  onChange={(pose) => applyPose(activeModel.id, pose)}
                  onFreeMove={startModelMove}
                  canRestore={!!activeModel.anchoredPosition && new T.Vector3().fromArray(activeModel.pose.position).distanceTo(new T.Vector3().fromArray(activeModel.anchoredPosition)) > 1e-8}
                  onRestore={() => {
                    if (activeModel.anchoredPosition) applyPose(activeModel.id, { ...activeModel.pose, position: [...activeModel.anchoredPosition] });
                    setMode("select");
                  }}
                  onReplace={() => { setReplaceId(activeModel.id); replacementInput.current?.click(); }}
                  onOpacity={(opacity) => {
                    viewer.current?.setModelOpacity(activeModel.id, opacity);
                    setModels((old) => old.map((model) => model.id === activeModel.id ? { ...model, opacity } : model));
                  }}
                  onAnchor={() => {
                    setPicking("source");
                    setMode("anchor");
                  }}
                  onMove={() => {
                    setPicking("target");
                    setMode("anchor");
                  }}
                  onFocus={() => viewer.current?.focusModel(activeModel.id)}
                  alignmentModels={models.filter((m) => m.id !== activeModel.id && m.pose.visible)}
                  onAlignFaces={(referenceId) => startFaceAlignment(activeModel.id, referenceId)}
                  onUndoAlignment={undoAlignment?.id === activeModel.id ? () => {
                    applyPose(undoAlignment.id, undoAlignment.pose);
                    setUndoAlignment(null);
                    viewer.current?.fit();
                  } : undefined}
                  onNorth={() => {
                    northStart.current = null;
                    setPicking("north-start");
                    setMode("anchor");
                  }}
                  onClearNorth={() =>
                    setModels((current) =>
                      current.map((model) =>
                        model.id === activeModel.id
                          ? { ...model, manualNorth: undefined }
                          : model,
                      ),
                    )
                  }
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
                        : schema || "—"}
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
            <button className="help-link" onClick={() => setTutorial(true)}>
              <BookOpen size={14} />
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
          <b>v2.7.0</b>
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
      {pendingAction && !downloadDraft && (
        <div
          className="modal-backdrop exit-backdrop"
          onClick={() => setPendingAction(null)}
        >
          <section
            className="help-modal exit-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="exit-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="exit-title">
              {pendingAction === "new"
                ? "Salvar antes de iniciar um novo trabalho?"
                : "Salvar antes de sair?"}
            </h2>
            <p>Há alterações neste trabalho que ainda precisam ser salvas.</p>
            <div className="north-actions">
              <button
                autoFocus
                className="button light"
                onClick={() => setPendingAction(null)}
              >
                Cancelar
              </button>
              <button
                className="button light"
                disabled={saving}
                onClick={() => completeWorkAction(pendingAction)}
              >
                {pendingAction === "new"
                  ? "Descartar alterações"
                  : "Sair sem salvar"}
              </button>
              <button
                className="button primary"
                disabled={saving}
                onClick={() => void saveWork(pendingAction)}
              >
                {pendingAction === "new"
                  ? "Salvar e iniciar novo"
                  : "Salvar e sair"}
              </button>
            </div>
          </section>
        </div>
      )}
      {downloadDraft && (
        <div className="modal-backdrop" onClick={() => setDownloadDraft(null)}>
          <form
            className="help-modal save-work-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="work-save-title"
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              setDownloadDraft(null);
            }}
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              downloadWork(downloadDraft.file, downloadDraft.name);
              savedSignature.current = downloadDraft.signature;
              setDownloadDraft(null);
              setToast("Trabalho exportado.");
              if (downloadDraft.afterSave && !closeCheck.current())
                completeWorkAction(downloadDraft.afterSave);
            }}
          >
            <h2 id="work-save-title">Salvar trabalho como</h2>
            <label htmlFor="work-name">Nome do arquivo</label>
            <input
              id="work-name"
              autoFocus
              required
              value={downloadDraft.name}
              onChange={(event) =>
                setDownloadDraft({ ...downloadDraft, name: event.target.value })
              }
            />
            <p>
              A pasta é definida pelas configurações de download do navegador.
              No aplicativo Windows, a janela de salvamento permite escolher a
              pasta.
            </p>
            <div className="north-actions">
              <button
                type="button"
                className="button light"
                onClick={() => setDownloadDraft(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="button primary">
                Baixar trabalho
              </button>
            </div>
          </form>
        </div>
      )}
      {northReport && models.length > 0 && (
        <NorthReport
          models={models}
          reference={northReference}
          applied={northApplied}
          onReference={(id) => {
            setReferenceId(id);
            setNorthApplied({});
          }}
          onAlign={alignLoaded}
          onFaces={startFaceAlignment}
          onPoints={(sourceId, referenceId) => {
            setNorthReport(false);
            setPicking(null);
            setPointAlignment({ sourceId, referenceId, points: [] });
            setActiveId(sourceId);
            setMode("anchor");
            viewer.current?.focusModel(sourceId);
          }}
          onClose={() => setNorthReport(false)}
        />
      )}
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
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
              Abra um arquivo IFC ou um trabalho salvo. Todo o processamento
              acontece no seu navegador.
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
