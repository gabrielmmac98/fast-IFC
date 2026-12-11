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
    worker = useRef<Worker | null>(null),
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
  useEffect(() => {
    if (!viewport.current) return;
    try {
      const v = new Viewer(viewport.current);
      viewer.current = v;
      setItems([...v.items]);
      v.onSelect = setSelected;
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
        worker.current?.terminate();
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
  function load(file: File) {
    if (!/\.ifc$/i.test(file.name)) {
      setToast("Selecione um arquivo no formato .ifc");
      return;
    }
    const v = viewer.current;
    if (!v) return;
    cancelLoad.current();
    setBusy(true);
    setProgress("Iniciando leitor IFC…");
    setError("");
    const w = new Worker(new URL("./ifc.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    const staged = new T.Group();
    let finished = false;
    const fail = (message: string) => {
      if (finished) return;
      finished = true;
      v.disposeGroup(staged);
      setBusy(false);
      setToast(message);
      w.terminate();
      cancelLoad.current = () => {};
    };
    cancelLoad.current = () =>
      fail("Importação cancelada. O modelo anterior foi mantido.");
    w.onerror = () => fail("Falha ao processar o IFC. Tente outro arquivo.");
    w.onmessage = (event) => {
      if (finished || worker.current !== w) return;
      const data = event.data;
      if (data.kind === "error") {
        fail(`Não foi possível abrir: ${data.message}`);
        return;
      }
      if (data.kind === "progress") setProgress(data.text);
      if (data.kind === "batch") {
        try {
          v.addBatch(staged, data.data);
        } catch (err) {
          fail(
            `Falha na geometria: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      if (data.kind === "done") {
        if (!data.elements.length) {
          fail("Nenhuma geometria encontrada.");
          return;
        }
        v.adopt(staged, data.elements);
        setItems([...v.items]);
        setName(file.name.replace(/\.ifc$/i, ""));
        setFileName(file.name);
        setSchema(data.schema);
        setSize(`${(file.size / 1024 / 1024).toFixed(1)} MB`);
        setMeasurements([]);
        setHidden([]);
        setCut(false);
        setAxis("Z");
        setReversed(false);
        setPlacements(data.placements);
        setBusy(false);
        setView("iso");
        setMode("select");
        finished = true;
        cancelLoad.current = () => {};
        setToast(
          `${data.elements.length.toLocaleString("pt-BR")} elementos · ${data.batches} grupos de desenho`,
        );
        w.terminate();
      }
    };
    file
      .arrayBuffer()
      .then((buffer) => {
        if (!finished) w.postMessage(buffer, [buffer]);
      })
      .catch(() => fail("Não foi possível ler o arquivo."));
  }
  const groups = useMemo(() => {
    const result = new Map<
      string,
      { floor: string; categories: Map<string, Item[]> }
    >();
    for (const item of items) {
      let group = result.get(item.floor);
      if (!group) {
        group = { floor: item.floor, categories: new Map() };
        result.set(item.floor, group);
      }
      const category = group.categories.get(item.type) || [];
      category.push(item);
      group.categories.set(item.type, category);
    }
    return [...result.values()];
  }, [items]);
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
            className="button light"
            onClick={() => {
              viewer.current?.fit();
              setView("iso");
              setToast("Visualização redefinida");
            }}
          >
            <RotateCcw size={15} />
            Redefinir vista
          </button>
          <button
            className="button primary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <FolderOpen size={17} />
            {busy ? "Abrindo modelo..." : "Abrir arquivo IFC"}
            <span className="button-key">
              <ArrowUpRight size={15} />
            </span>
          </button>
          <input
            ref={input}
            type="file"
            accept=".ifc"
            hidden
            onChange={(e) => {
              if (e.target.files?.[0]) load(e.target.files[0]);
              e.target.value = "";
            }}
          />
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
          <div className="tree-root">
            <ChevronDown size={14} />
            <Box size={17} />
            <strong>{fileName}</strong>
            <span className="tiny-dot" />
          </div>
          <div className="tree">
            <div className="tree-site">
              <ChevronDown size={13} />
              <Layers size={15} />
              <span>Edificação</span>
              <span className="count">{count}</span>
            </div>
            {visibleGroups.map((g) => (
              <div className="floor-group" key={g.floor}>
                <div
                  className={`floor ${expanded.includes(g.floor) ? "open" : ""}`}
                >
                  <button
                    className="floor-label"
                    onClick={() =>
                      setExpanded((old) =>
                        old.includes(g.floor)
                          ? old.filter((x) => x !== g.floor)
                          : [...old, g.floor],
                      )
                    }
                  >
                    {expanded.includes(g.floor) ? (
                      <ChevronDown size={13} />
                    ) : (
                      <ChevronRight size={13} />
                    )}
                    <Layers size={15} />
                    <span>{g.floor}</span>
                  </button>
                  <button
                    className="tree-eye"
                    aria-label={`${hidden.includes(g.floor) ? "Mostrar" : "Ocultar"} ${g.floor}`}
                    onClick={() => toggle(g.floor)}
                  >
                    {hidden.includes(g.floor) ? (
                      <EyeOff size={14} />
                    ) : (
                      <Eye size={14} />
                    )}
                  </button>
                </div>
                {expanded.includes(g.floor) && (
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
          <div className="left-bottom">
            <div className="model-summary">
              <div className="summary-icon">
                <FileBox size={21} />
              </div>
              <div>
                <strong>Seu projeto, sem barreiras.</strong>
                <p>Compatível com IFC 2x3 e IFC 4</p>
              </div>
            </div>
            <div className="exporters">
              <span>Archicad</span>
              <i />
              <span>Revit</span>
              <i />
              <span>Eberick</span>
            </div>
            <div className="privacy-note">
              <CheckCheck size={14} />
              Seus arquivos ficam no seu dispositivo.
            </div>
          </div>
        </aside>
        <section
          className="canvas-panel"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]);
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
          <div className="floating-toolbar">
            {[
              { id: "select", icon: MousePointer2, label: "Selecionar (V)" },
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
            <span>Arraste para orbitar · duplo clique: pivô</span>
            <i />
            Scroll pressionado + arraste: pan
            <i />
            Roda: zoom
          </div>
        </section>
        <aside
          className={`right-panel ${tab !== "properties" ? "active-tool" : ""}`}
        >
          <div className="right-tabs">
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
                        ? `#${selected.id}`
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
            <div className="eco-card">
              <span>
                <Leaf size={18} />
              </span>
              <div>
                <strong>Leve por natureza.</strong>
                <p>Mais projeto. Menos processamento.</p>
              </div>
              <span className="eco-indicator" />
            </div>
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
          <b>v2.2</b>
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
