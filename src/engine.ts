import { moveEndpoint } from "./model-move";
import { alignmentFace, type AlignmentFace } from "./face-alignment";
import { renderProfiles, type RenderProfile, type Theme } from "./preferences";
import { buildSection, type Section } from "./section";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";
import {
  boxCorners,
  projectMeasure,
  triangleEdges,
  workAxes,
  type Constraint,
} from "./precision";
import {
  floorKey,
  type BatchData,
  type ElementData,
  type ModelPose,
  type StagedModel,
  type Vec3,
} from "./model-data";
export type Item = Omit<ElementData, "bounds"> & {
  bounds?: number[];
  mesh?: T.Mesh;
  modelId?: string;
  expressId?: number;
};
type Attachment = { modelId: string; point: Vec3 };
export type Measurement = {
  id: number;
  value: number;
  a: Vec3;
  b: Vec3;
  dx: number;
  dy: number;
  dz: number;
  constraint: string;
  yaw: number;
  projected: boolean;
  attachmentA?: Attachment;
  attachmentB?: Attachment;
};
export type RenderStats = {
  calls: number;
  triangles: number;
  ratio: number;
  ms: number;
  meshes: number;
};
type Snap = {
  point: T.Vector3;
  raw: T.Vector3;
  normal: T.Vector3;
  kind: string;
  resolved: string;
  projected: boolean;
  item: Item | null;
  modelId?: string;
};
type Mark = { data: Measurement; start: T.Vector3; end: T.Vector3 };
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export class Viewer {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera: T.PerspectiveCamera;
  controls: OrbitControls;
  model = new T.Group();
  items: Item[] = [];
  itemMap = new Map<number, Item>();
  ray = new T.Raycaster();
  pointer = new T.Vector2();
  clipping = new T.Plane(new T.Vector3(0, -1, 0), 1e8);
  bounds = new T.Box3();
  sphere = new T.Sphere();
  selected: Item | null = null;
  selection = new T.Group();
  hidden = new Set<string>();
  grid: T.GridHelper;
  cutHelper: T.PlaneHelper;
  onView: (view: string) => void = () => {};
  activeModelId: string | null = null;
  anchorModelId: string | null = null;
  anchorPreviewFrom: Vec3 | null = null;
  anchorAction = "Ponto";
  anchorSection: { modelId: string; base: Section; section: Section; layer: T.Group } | null = null;
  moveModelId: string | null = null;
  moveConstraint: Constraint = "free";
  moveDistance: number | null = null;
  moveDistanceValid = true;
  moveDistanceEditing = false;
  moveDistanceLabel: HTMLFormElement | null = null;
  moveLastSnap: Snap | null = null;
  movePreview = new T.Group();
  onMoveStart: () => void = () => {};
  onModelMove: (delta: Vec3) => void = () => {};
  onAlignmentFace: (face: AlignmentFace) => void = () => {};
  onAnchorPick: (id: string | undefined, point: Vec3) => void = () => {};
  modelPoses = new Map<string, ModelPose>();
  nextIdOffset = 0;
  onSelect: (item: Item | null) => void = () => {};
  onMeasure: (m: Measurement) => void = () => {};
  onInfo: (s: string) => void = () => {};
  onAlignment: (deg: number) => void = () => {};
  onFaceCut: () => void = () => {};
  onPivot: (s: string) => void = () => {};
  onStats: (stats: RenderStats) => void = () => {};
  interacting = false;
  resize: ResizeObserver;
  frame = 0;
  timer = 0;
  disposed = false;
  profile: RenderProfile = "eco";
  get low() {
    return this.profile !== "high";
  }
  lastDraw = 0;
  statsAt = 0;
  drawTimes: number[] = [];
  yaw = 0;
  snapEnabled = true;
  constraint: Constraint = "free";
  start: T.Vector3 | null = null;
  startNormal = new T.Vector3(0, 1, 0);
  startKind = "Face";
  startAttachment?: Attachment;
  highlightedModel: string | null = null;
  hover: Snap | null = null;
  marks: Mark[] = [];
  overlay: SVGSVGElement;
  hud: HTMLDivElement;
  axisHud: HTMLDivElement;
  modeValue = "select";
  lastPointer = 0;
  measureId = 0;
  down = { x: 0, y: 0 };
  pivot: T.Vector3 | null = null;
  cutState = { active: false, axis: "Z", percent: 65 };
  facePlane: T.Plane | null = null;
  reverse = false;
  showCutPlane = true;
  edgeCache = new WeakMap<T.BufferGeometry, Uint8Array>();
  materials = new Set<T.Material>();
  showFill = true;
  showEdges = false;
  section: Section | null = null;
  sectionTimer = 0;
  sectionLayer = new T.Group();
  edgeLayer = new T.Group();
  sectionOutline = new T.Group();

  constructor(public el: HTMLDivElement) {
    this.renderer = new T.WebGLRenderer({
      antialias: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: true,
      logarithmicDepthBuffer: true,
    });
    this.renderer.setPixelRatio(renderProfiles.eco.scale);
    this.renderer.setClearColor("#eef1f1");
    this.renderer.localClippingEnabled = true;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    el.appendChild(this.renderer.domElement);
    this.camera = new T.PerspectiveCamera(35, 1, 0.02, 1000);
    this.camera.position.set(36, 26, 40);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.mouseButtons = {
      LEFT: T.MOUSE.ROTATE,
      MIDDLE: T.MOUSE.PAN,
      RIGHT: T.MOUSE.PAN,
    };
    this.renderer.domElement.addEventListener("mousedown", (event) => {
      if (event.button === 1) event.preventDefault();
    });
    this.renderer.domElement.addEventListener("auxclick", (event) =>
      event.preventDefault(),
    );
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI * 0.98;
    this.controls.addEventListener("change", () => {
      if (!this.moveDistanceEditing) this.hover = null;
      this.render();
    });
    this.controls.addEventListener("start", () => {
      this.interacting = true;
      this.resolution();
    });
    this.controls.addEventListener("end", () => {
      this.interacting = false;
      this.resolution();
    });
    this.scene.add(this.movePreview);
    this.scene.add(new T.HemisphereLight(0xffffff, 0xb1b8af, 1.6));
    const sun = new T.DirectionalLight(0xffffff, 1.8);
    sun.position.set(-15, 30, 20);
    this.scene.add(sun);
    this.scene.add(
      this.model,
      this.selection,
      this.sectionLayer,
      this.edgeLayer,
      this.sectionOutline,
    );
    this.grid = new T.GridHelper(1, 50, 0xc6d1ca, 0xd7ded9);
    (this.grid.material as T.Material).transparent = true;
    (this.grid.material as T.Material).opacity = 0.55;
    this.scene.add(this.grid);
    this.cutHelper = new T.PlaneHelper(this.clipping, 10, 0x299978);
    this.cutHelper.visible = false;
    this.scene.add(this.cutHelper);
    this.overlay = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    this.overlay.classList.add("precision-overlay");
    this.overlay.setAttribute("aria-label", "Cotas e pontos de medição");
    el.appendChild(this.overlay);
    this.hud = document.createElement("div");
    this.hud.className = "precision-hud";
    el.appendChild(this.hud);
    this.axisHud = document.createElement("div");
    this.axisHud.className = "workframe-hud";
    el.appendChild(this.axisHud);
    this.resize = new ResizeObserver(() => {
      this.camera.aspect = el.clientWidth / el.clientHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(el.clientWidth, el.clientHeight);
      this.render();
    });
    this.resize.observe(el);
    this.renderer.domElement.addEventListener("pointerdown", (e) => {
      this.down = { x: e.clientX, y: e.clientY };
      if (!this.moveDistanceEditing) this.hover = null;
      this.render();
    });
    this.renderer.domElement.addEventListener("click", this.click);
    this.renderer.domElement.addEventListener("pointermove", this.move);
    this.renderer.domElement.addEventListener("pointerleave", () => {
      if (this.mode === "move-model" && this.start && this.moveLastSnap) return;
      this.hover = null;
      this.render();
    });
    this.renderer.domElement.addEventListener("dblclick", this.doubleClick);
    this.fit();
    this.reindex();
    this.quality(this.profile);
  }
  get mode() {
    return this.modeValue;
  }
  set mode(value: string) {
    if (this.modeValue !== value) {
      this.cancelMeasure();
      if (this.modeValue === "align-model-faces") {
        for (const child of [...this.selection.children]) {
          if (child.userData.alignmentFace) {
            const group = new T.Group();
            group.add(child);
            this.disposeGroup(group);
          }
        }
      }
      this.modeValue = value;
    }
    this.controls.mouseButtons.LEFT =
      value === "pan" ? T.MOUSE.PAN : T.MOUSE.ROTATE;
    this.hud.style.display = ["measure", "anchor", "move-model"].includes(value) ? "block" : "none";
    this.render();
  }
  render = () => {
    if (this.disposed || this.frame || this.timer) return;
    const delay = this.low
      ? Math.max(0, 33 - (performance.now() - this.lastDraw))
      : 0;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        if (this.disposed) return;
        this.updateDepth();
        const at = performance.now();
        this.renderer.render(this.scene, this.camera);
        this.drawTimes.push(performance.now() - at);
        if (this.drawTimes.length > 20) this.drawTimes.shift();
        this.lastDraw = performance.now();
        this.drawOverlay();
        if (this.lastDraw - this.statsAt > 500) {
          this.statsAt = this.lastDraw;
          this.onStats({
            calls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            ratio: this.renderer.getPixelRatio(),
            ms:
              this.drawTimes.reduce((a, b) => a + b, 0) / this.drawTimes.length,
            meshes: this.model.children.length,
          });
        }
      });
    }, delay);
  };
  updateDepth() {
    const distance = this.camera.position.distanceTo(this.sphere.center),
      radius = Math.max(this.sphere.radius, 1);
    const near = Math.max(
        0.01,
        Math.min(radius * 0.001, 1),
        distance - radius * 1.1,
      ),
      far = Math.max(near + 1, distance + radius * 1.5);
    if (
      Math.abs(this.camera.near - near) > 0.001 ||
      Math.abs(this.camera.far - far) > 0.001
    ) {
      this.camera.near = near;
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
  }
  makeMaterial(
    vertexColors = false,
    opacity = 1,
    color?: T.ColorRepresentation,
  ) {
    const common = {
      color: color ?? 0xffffff,
      vertexColors,
      side: T.DoubleSide,
      clippingPlanes: [this.clipping],
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      opacity,
      transparent: opacity < 0.999,
      depthWrite: opacity >= 0.999,
    };
    const material = this.low
      ? new T.MeshLambertMaterial(common)
      : new T.MeshStandardMaterial({
          ...common,
          roughness: 0.85,
          metalness: 0,
          opacity,
          transparent: opacity < 0.99,
          depthWrite: opacity >= 0.99,
        });
    this.materials.add(material);
    return material;
  }
  addBatch(group: T.Group, data: BatchData) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(data.positions, 3));
    geometry.setAttribute(
      "normal",
      new T.BufferAttribute(data.normals, 3, true),
    );
    geometry.setAttribute("color", new T.BufferAttribute(data.colors, 3, true));
    geometry.setIndex(new T.BufferAttribute(data.indices, 1));
    geometry.boundsTree = MeshBVH.deserialize(data.bvh, geometry, {
      setIndex: false,
    });
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, this.makeMaterial(true, data.opacity));
    mesh.raycast = acceleratedRaycast;
    mesh.userData = {
      floor: data.floor,
      opacity: data.opacity,
      ids: data.ids,
      edges: data.edges,
      ranges: data.ranges,
    };
    group.add(mesh);
  }
  disposeGroup(group: T.Group) {
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>();
    group.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        geometries.add(o.geometry);
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) =>
          materials.add(m),
        );
      }
    });
    geometries.forEach((g) => {
      g.boundsTree = undefined;
      g.dispose();
    });
    materials.forEach((m) => {
      m.dispose();
      this.materials.delete(m);
    });
    group.clear();
  }
  reindex() {
    this.itemMap = new Map(this.items.map((i) => [i.id, i]));
    this.model.updateMatrixWorld(true);
  }
  poseMatrix(pose: ModelPose) {
    const matrix = new T.Matrix4().makeRotationY(
      T.MathUtils.degToRad(pose.angle),
    );
    const shift = new T.Vector3()
      .fromArray(pose.position)
      .sub(new T.Vector3().fromArray(pose.anchor).applyMatrix4(matrix));
    return matrix.setPosition(shift);
  }

  meshVisible(object: T.Object3D) {
    const { floor, modelId } = object.userData;
    return (
      this.modelPoses.get(modelId)?.visible !== false &&
      !this.hidden.has(floorKey(floor, modelId))
    );
  }

  appendModel(id: string, staged: StagedModel, pose: ModelPose) {
    const offset = this.nextIdOffset;
    this.modelPoses.set(id, pose);
    for (const element of staged.elements) {
      const item = {
        ...element,
        id: element.id + offset,
        modelId: id,
        expressId: element.id,
      };
      this.items.push(item);
      this.itemMap.set(item.id, item);
      this.nextIdOffset = Math.max(this.nextIdOffset, item.id + 1);
    }
    const matrix = this.poseMatrix(pose);
    for (const mesh of [...staged.group.children]) {
      mesh.userData.modelId = id;
      mesh.userData.idOffset = offset;
      mesh.matrix.copy(matrix);
      mesh.matrixAutoUpdate = false;
      mesh.visible = this.meshVisible(mesh);
      this.model.add(mesh);
    }
  }

  modelBox(id: string) {
    const box = new T.Box3();
    for (const mesh of this.model.children) {
      if (mesh.userData.modelId === id) box.expandByObject(mesh);
    }
    return box;
  }

  focusModel(id: string) {
    const box = this.modelBox(id);
    if (box.isEmpty() || this.modelPoses.get(id)?.visible === false) return;
    const center = box.getCenter(new T.Vector3());
    const radius = Math.max(box.getBoundingSphere(new T.Sphere()).radius, 0.1);
    const direction = this.camera.position
      .clone()
      .sub(this.controls.target)
      .normalize();
    const halfFov = T.MathUtils.degToRad(this.camera.fov / 2);
    const halfAngle = Math.atan(
      Math.tan(halfFov) * Math.min(1, this.camera.aspect),
    );
    this.controls.target.copy(center);
    this.controls.minDistance = Math.min(
      this.controls.minDistance,
      radius / 10,
    );
    this.camera.position
      .copy(center)
      .addScaledVector(direction, (radius * 1.15) / Math.sin(halfAngle));
    this.pivot = center;
    this.onPivot(
      this.items.find((item) => item.modelId === id)?.name ?? "Modelo",
    );
    this.controls.update();
    this.render();
  }

  highlightModel(id: string | null) {
    this.select(null);
    this.highlightedModel = id;
    if (id && this.modelPoses.get(id)?.visible) {
      const box = this.modelBox(id);
      if (!box.isEmpty()) this.selection.add(new T.Box3Helper(box, 0x38b38d));
    }
    this.render();
  }

  showAlignmentFace(face: AlignmentFace) {
    this.select(null);
    const geometry = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(face.positions, 3));
    const material = new T.MeshBasicMaterial({ color: 0x20ad92, side: T.DoubleSide, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false });
    const mesh = new T.Mesh(geometry, material);
    mesh.userData.alignmentFace = true;
    this.selection.add(mesh);
    this.render();
  }

  setModelOpacity(id: string, opacity: number) {
    for (const mesh of this.model.children as T.Mesh[]) {
      if (mesh.userData.modelId !== id) continue;
      mesh.userData.modelOpacity = opacity;
      const material = mesh.material as T.MeshLambertMaterial;
      material.opacity = (mesh.userData.opacity ?? 1) * opacity;
      material.transparent = material.opacity < 0.999;
      material.depthWrite = !material.transparent;
      material.needsUpdate = true;
    }
    this.scheduleSection();
    this.render();
  }

  replaceModel(id: string, staged: StagedModel, pose: ModelPose, shift: Vec3) {
    const old = new T.Group();
    for (const mesh of [...this.model.children]) if (mesh.userData.modelId === id) old.add(mesh);
    this.disposeGroup(old);
    this.items = this.items.filter((item) => item.modelId !== id);
    this.reindex();
    for (const mark of this.marks) {
      for (const key of ["attachmentA", "attachmentB"] as const) {
        const attachment = mark.data[key];
        if (attachment?.modelId === id)
          mark.data[key] = { ...attachment, point: new T.Vector3().fromArray(attachment.point).add(new T.Vector3().fromArray(shift)).toArray() };
      }
    }
    this.appendModel(id, staged, pose);
    this.reindex();
    this.refreshModels(false);
    this.highlightModel(id);
  }

  clearMovePreview() {
    for (const mesh of this.movePreview.children as T.Mesh[]) (mesh.material as T.Material).dispose();
    this.movePreview.clear();
  }

  previewMove(snap: Snap) {
    if (!this.start || !this.moveModelId) return;
    if (!this.movePreview.children.length) {
      for (const mesh of this.model.children as T.Mesh[]) {
        if (!mesh.visible || mesh.userData.modelId !== this.moveModelId) continue;
        const material = (mesh.material as T.Material).clone();
        material.transparent = true; material.opacity = 0.4; material.depthWrite = false;
        const ghost = new T.Mesh(mesh.geometry, material);
        ghost.matrixAutoUpdate = false;
        ghost.userData.source = mesh;
        this.movePreview.add(ghost);
      }
    }
    const translation = new T.Matrix4().makeTranslation(...snap.point.clone().sub(this.start).toArray());
    for (const ghost of this.movePreview.children) {
      ghost.matrix.multiplyMatrices(translation, ghost.userData.source.matrix);
      ghost.matrixWorldNeedsUpdate = true;
    }
  }

  movePoint(point: T.Vector3, resolved: string) {
    const axes = workAxes(this.yaw);
    const fallback = resolved === "X" || resolved === "Y" || resolved === "Z" ? axes[resolved] : undefined;
    return moveEndpoint(this.start!, point, this.moveDistance, fallback);
  }

  setMoveOptions(constraint: Constraint, distance: number | null, valid = true) {
    const previousConstraint = this.moveConstraint;
    this.moveConstraint = constraint; this.moveDistance = distance; this.moveDistanceValid = valid;
    if (!valid) { this.clearMovePreview(); this.hover = null; }
    if (valid && this.start && this.moveLastSnap) {
      const snap = this.moveLastSnap;
      const inferred = constraint === "free" && previousConstraint === "free" && ["X", "Y", "Z"].includes(snap.resolved) ? snap.resolved as Constraint : constraint;
      const projected = projectMeasure(this.start, snap.raw, this.startNormal, inferred, this.yaw);
      this.hover = { ...snap, point: this.movePoint(projected.point, projected.resolved), resolved: projected.resolved, projected: projected.projected };
      this.previewMove(this.hover);
    }
    this.render();
  }

  confirmMove() {
    if (!this.moveDistanceValid) { this.onInfo("Corrija a distância digitada antes de mover."); return; }
    if (!this.start || !this.hover || this.hover.point.distanceToSquared(this.start) < 1e-16) {
      this.onInfo("Escolha o ponto inicial e aponte uma direção para mover."); return;
    }
    this.onModelMove(this.hover.point.clone().sub(this.start).toArray());
  }

  setModelColor(id: string, color?: string) {
    for (const object of this.model.children) {
      const mesh = object as T.Mesh;
      if (!mesh.isMesh || mesh.userData.modelId !== id) continue;
      mesh.userData.highlightColor = color;
      const material = mesh.material as T.MeshLambertMaterial | T.MeshStandardMaterial;
      material.color.set(color ?? 0xffffff);
      material.vertexColors = !color && !!mesh.geometry.getAttribute("color");
      material.needsUpdate = true;
    }
    this.scheduleSection();
    this.render();
  }

  transformModel(id: string, pose: ModelPose) {
    this.transformModels(new Map([[id, pose]]), id);
  }

  transformModels(poses: Map<string, ModelPose>, selectedId: string | null) {
    const matrices = new Map<string, T.Matrix4>();
    for (const [id, pose] of poses) {
      this.modelPoses.set(id, pose);
      matrices.set(id, this.poseMatrix(pose));
    }
    for (const mesh of this.model.children) {
      const matrix = matrices.get(mesh.userData.modelId);
      if (!matrix) continue;
      mesh.matrix.copy(matrix);
      mesh.matrixWorldNeedsUpdate = true;
      mesh.visible = this.meshVisible(mesh);
    }
    this.cancelMeasure();
    for (const mark of this.marks) {
      const { data, start, end } = mark;
      const a = data.attachmentA && matrices.get(data.attachmentA.modelId);
      const b = data.attachmentB && matrices.get(data.attachmentB.modelId);
      if (!a && !b) continue;
      if (a && data.attachmentA)
        start.fromArray(data.attachmentA.point).applyMatrix4(a);
      if (b && data.attachmentB)
        end.fromArray(data.attachmentB.point).applyMatrix4(b);
      const { dx, dy, dz } = projectMeasure(
        start,
        end,
        this.startNormal,
        "free",
        data.yaw,
      );
      mark.data = {
        ...data,
        a: start.toArray(),
        b: end.toArray(),
        value: start.distanceTo(end),
        dx,
        dy,
        dz,
      };
    }
    this.refreshModels(false);
    this.highlightModel(selectedId);
  }

  removeModel(id: string) {
    const disposed = new T.Group();
    for (const mesh of [...this.model.children]) {
      if (mesh.userData.modelId === id) disposed.add(mesh);
    }
    this.disposeGroup(disposed);
    this.modelPoses.delete(id);
    for (const mark of this.marks) {
      const { data } = mark;
      mark.data = {
        ...data,
        attachmentA:
          data.attachmentA?.modelId === id ? undefined : data.attachmentA,
        attachmentB:
          data.attachmentB?.modelId === id ? undefined : data.attachmentB,
      };
    }
    this.items = this.items.filter((item) => item.modelId !== id);
    this.reindex();
    this.highlightModel(null);
    this.refreshModels(false);
  }

  refreshModels(fit: boolean) {
    if (fit) this.fit();
    else this.updateBounds();
    this.disposeGroup(this.edgeLayer);
    this.setEdges(this.showEdges);
    this.cut(this.cutState.active, this.cutState.axis, this.cutState.percent);
    this.scheduleSection();
    this.render();
  }

  measurementData() {
    return this.marks.map((mark) => mark.data);
  }

  private attachment(
    point: T.Vector3,
    modelId?: string,
  ): Attachment | undefined {
    if (!modelId) return;
    const pose = this.modelPoses.get(modelId);
    if (pose)
      return {
        modelId,
        point: point
          .clone()
          .applyMatrix4(this.poseMatrix(pose).invert())
          .toArray(),
      };
  }

  restoreMeasurements(measurements: Measurement[]) {
    this.clearMeasures();
    this.marks = measurements.map((data) => ({
      data,
      start: new T.Vector3().fromArray(data.a),
      end: new T.Vector3().fromArray(data.b),
    }));
    this.measureId = measurements.reduce(
      (highest, m) => Math.max(highest, m.id),
      0,
    );
    this.render();
  }

  adopt(group: T.Group, elements: ElementData[]) {
    this.clear();
    this.scene.remove(this.model);
    this.model = group;
    this.items = elements;
    this.scene.add(group);
    this.reindex();
    this.yaw = 0;
    this.reverse = false;
    this.facePlane = null;
    this.clipping.constant = 1e8;
    this.cutState.active = false;
    this.cutHelper.visible = false;
    this.drawTimes = [];
    this.quality(this.profile, true);
    this.fit();
    this.onAlignment(0);
    this.setEdges(this.showEdges);
  }
  clear() {
    clearTimeout(this.sectionTimer);
    this.sectionTimer = 0;
    this.section = null;
    this.clearAnchorSection();
    this.disposeGroup(this.sectionLayer);
    this.disposeGroup(this.sectionOutline);
    this.disposeGroup(this.edgeLayer);
    this.select(null);
    this.disposeGroup(this.model);
    this.items = [];
    this.modelPoses.clear();
    this.nextIdOffset = 0;
    this.itemMap.clear();
    this.clearMeasures();
    this.hidden.clear();
    this.pivot = null;
    this.onPivot("");
  }
  private updateBounds() {
    this.model.updateMatrixWorld(true);
    this.bounds.makeEmpty();
    for (const mesh of this.model.children) {
      if (mesh.visible) this.bounds.expandByObject(mesh);
    }
    if (this.bounds.isEmpty()) this.bounds.expandByPoint(new T.Vector3());
    this.bounds.getBoundingSphere(this.sphere);
  }
  fit() {
    this.updateBounds();
    const center = this.sphere.center,
      size = this.bounds.getSize(new T.Vector3()),
      r = Math.max(size.x, size.y, size.z, 1);
    this.controls.target.copy(center);
    this.camera.position
      .copy(center)
      .add(
        new T.Vector3(r * 1.15, r * 0.82, r * 1.36).applyAxisAngle(
          new T.Vector3(0, 1, 0),
          T.MathUtils.degToRad(this.yaw),
        ),
      );
    this.controls.minDistance = Math.max(0.01, r * 0.0001);
    this.controls.maxDistance = r * 20;
    this.pivot = null;
    this.grid.scale.setScalar(r * 3);
    this.grid.position.set(
      center.x,
      this.bounds.min.y - Math.max(0.02, r * 0.001),
      center.z,
    );
    this.grid.rotation.y = T.MathUtils.degToRad(this.yaw);
    this.cutHelper.size = r * 1.2;
    this.onPivot("");
    this.controls.update();
    this.onView("iso");
    this.statsAt = 0;
    this.render();
  }
  view(v: string) {
    const c = this.controls.target.clone(),
      r = this.sphere.radius * 2.4;
    const axes = workAxes(this.yaw);
    let offset =
      v === "top"
        ? new T.Vector3(axes.Y.x * 0.00001, r, axes.Y.z * 0.00001)
        : v === "front"
          ? axes.Y.multiplyScalar(r)
          : v === "side"
            ? axes.X.multiplyScalar(r)
            : new T.Vector3(r * 0.7, r * 0.5, r * 0.8).applyAxisAngle(
                new T.Vector3(0, 1, 0),
                T.MathUtils.degToRad(this.yaw),
              );
    this.camera.position.copy(c).add(offset);
    this.controls.update();
    this.onView(v);
    this.render();
  }
  select(item: Item | null) {
    this.highlightedModel = null;
    this.disposeGroup(this.selection);
    this.selected = item;
    if (item) {
      for (const obj of this.model.children) {
        if (!(obj instanceof T.Mesh)) continue;
        const positions: number[] = [];
        if (obj.userData.itemID === item.id) {
          const geom = obj.geometry.index
            ? obj.geometry.toNonIndexed()
            : obj.geometry.clone();
          geom.applyMatrix4(obj.matrixWorld);
          const mat = new T.MeshBasicMaterial({
            color: "#38b38d",
            transparent: true,
            opacity: 0.4,
            depthWrite: false,
            side: T.DoubleSide,
            clippingPlanes: [this.clipping],
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          });
          this.selection.add(new T.Mesh(geom, mat));
        } else if (obj.userData.ranges) {
          const attr = obj.geometry.getAttribute("position"),
            index = obj.geometry.index!;
          for (const range of obj.userData.ranges as BatchData["ranges"]) {
            if (range.id + (obj.userData.idOffset ?? 0) !== item.id) continue;
            for (let i = range.start; i < range.start + range.count; i++) {
              const v = index.getX(i);
              positions.push(attr.getX(v), attr.getY(v), attr.getZ(v));
            }
          }
          if (positions.length) {
            const geom = new T.BufferGeometry();
            geom.setAttribute(
              "position",
              new T.Float32BufferAttribute(positions, 3),
            );
            geom.applyMatrix4(obj.matrixWorld);
            const mat = new T.MeshBasicMaterial({
              color: "#38b38d",
              transparent: true,
              opacity: 0.4,
              depthWrite: false,
              side: T.DoubleSide,
              clippingPlanes: [this.clipping],
              polygonOffset: true,
              polygonOffsetFactor: -2,
              polygonOffsetUnits: -2,
            });
            this.selection.add(new T.Mesh(geom, mat));
          }
        }
      }
    }
    this.onSelect(item);
    this.render();
  }
  elementBox(item: Item) {
    if (item.bounds) {
      const box = new T.Box3(
        new T.Vector3().fromArray(item.bounds),
        new T.Vector3().fromArray(item.bounds, 3),
      );
      const pose = item.modelId && this.modelPoses.get(item.modelId);
      return pose ? box.applyMatrix4(this.poseMatrix(pose)) : box;
    }
    const box = new T.Box3();
    this.items
      .filter((i) => i.id === item.id && i.mesh)
      .forEach((i) => box.union(new T.Box3().setFromObject(i.mesh!)));
    return box;
  }
  elementSize(item: Item) {
    return this.elementBox(item).getSize(new T.Vector3());
  }
  getItem(hit: T.Intersection) {
    const mesh = hit.object as T.Mesh;
    const id = mesh.userData.ids?.[hit.faceIndex ?? 0] ?? mesh.userData.itemID;
    return (
      this.itemMap.get(id + (mesh.userData.idOffset ?? 0)) ||
      this.items.find((i) => i.mesh === mesh) ||
      null
    );
  }
  pointerRay(e: { clientX: number; clientY: number }) {
    const rect = this.el.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      (-(e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(this.pointer, this.camera);
    (this.ray as T.Raycaster & { firstHitOnly: boolean }).firstHitOnly = true;
    if (
      this.cutState.active &&
      this.clipping.distanceToPoint(this.ray.ray.origin) < 0
    ) {
      const point = this.ray.ray.intersectPlane(this.clipping, new T.Vector3());
      if (!point) return false;
      this.ray.ray.origin
        .copy(point)
        .addScaledVector(this.ray.ray.direction, 1e-7);
    }
    return true;
  }
  pick(e: { clientX: number; clientY: number }) {
    if (!this.pointerRay(e)) return null;
    const visible = this.model.children.filter(
      (o) =>
        o.visible &&
        (this.mode !== "move-model" || this.start || o.userData.modelId === this.moveModelId) &&
        (!["anchor", "align-model-faces"].includes(this.mode) ||
          !this.anchorModelId ||
          o.userData.modelId === this.anchorModelId),
    );
    const hits = this.ray.intersectObjects(visible, false);
    return (
      hits.find(
        (h) =>
          !this.cutState.active ||
          this.clipping.distanceToPoint(h.point) >= -1e-6,
      ) || null
    );
  }
  screen(p: T.Vector3) {
    const v = p.clone().project(this.camera);
    return {
      x: ((v.x + 1) * this.el.clientWidth) / 2,
      y: ((1 - v.y) * this.el.clientHeight) / 2,
      visible: v.z >= -1 && v.z <= 1,
    };
  }
  snap(e: MouseEvent | PointerEvent): Snap | null {
    const hit = this.pick(e);
    const sectionSnap = this.snapSection(e, hit);
    const rect = this.el.getBoundingClientRect(),
      mouse = new T.Vector2(e.clientX - rect.left, e.clientY - rect.top);
    let point: T.Vector3,
      normal: T.Vector3,
      kind = "Face",
      item: Item | null = null;
    if (sectionSnap) {
      point = sectionSnap.point;
      normal = this.clipping.normal.clone();
      kind = sectionSnap.kind;
    } else if (hit) {
      const mesh = hit.object as T.Mesh;
      point = hit.point.clone();
      normal = hit
        .face!.normal.clone()
        .applyNormalMatrix(new T.Matrix3().getNormalMatrix(mesh.matrixWorld));
      item = this.getItem(hit);
      if (this.snapEnabled && hit.face) {
        const position = mesh.geometry.getAttribute("position"),
          ids = [hit.face.a, hit.face.b, hit.face.c];
        const verts = ids.map((i) =>
          new T.Vector3()
            .fromBufferAttribute(position, i)
            .applyMatrix4(mesh.matrixWorld),
        );
        let best = 10;
        for (const v of verts) {
          const s = this.screen(v),
            dist = mouse.distanceTo(new T.Vector2(s.x, s.y));
          if (
            s.visible &&
            dist < best &&
            (!this.cutState.active || this.clipping.distanceToPoint(v) >= -1e-6)
          ) {
            best = dist;
            point.copy(v);
            kind = "Vértice";
          }
        }
        if (kind !== "Vértice") {
          let flags: Uint8Array = mesh.userData.edges;
          if (!flags) {
            flags = this.edgeCache.get(mesh.geometry)!;
            if (!flags) {
              const arr = position.array,
                index =
                  mesh.geometry.index?.array ??
                  Uint32Array.from({ length: position.count }, (_, i) => i);
              flags = triangleEdges(arr, index, position.itemSize);
              this.edgeCache.set(mesh.geometry, flags);
            }
          }
          const mask = flags[hit.faceIndex ?? 0];
          for (let j = 0; j < 3; j++) {
            if (!(mask & (1 << j))) continue;
            const candidate = new T.Vector3();
            this.ray.ray.distanceSqToSegment(
              verts[j],
              verts[(j + 1) % 3],
              undefined,
              candidate,
            );
            const s = this.screen(candidate),
              dist = mouse.distanceTo(new T.Vector2(s.x, s.y));
            if (
              s.visible &&
              dist < best &&
              (!this.cutState.active ||
                this.clipping.distanceToPoint(candidate) >= -1e-6)
            ) {
              best = dist;
              point.copy(candidate);
              kind = "Aresta";
            }
          }
        }
      }
    } else if (this.start && (this.mode === "move-model" || !this.startKind.startsWith("Corte"))) {
      normal = this.startNormal.clone();
      const constraint = this.mode === "move-model" ? this.moveConstraint : this.constraint;
      const planeNormal =
        constraint === "face"
          ? normal
          : constraint === "horizontal"
            ? new T.Vector3(0, 1, 0)
            : this.camera.getWorldDirection(new T.Vector3());
      const plane = new T.Plane().setFromNormalAndCoplanarPoint(
        planeNormal,
        this.start,
      );
      const p = this.ray.ray.intersectPlane(plane, new T.Vector3());
      if (!p || (this.cutState.active && this.clipping.distanceToPoint(p) < 0))
        return null;
      point = p;
      kind = "Plano";
    } else return null;
    const raw = point.clone();
    const projected = this.start
      ? projectMeasure(
          this.start,
          point,
          this.startNormal,
          this.measureConstraint(e.shiftKey),
          this.yaw,
        )
      : { point, resolved: "free", projected: false };
    return {
      point: this.mode === "move-model" && this.start ? this.movePoint(projected.point, projected.resolved) : projected.point,
      raw,
      normal,
      kind,
      resolved: projected.resolved,
      projected: projected.projected,
      item,
      modelId: sectionSnap?.modelId ?? item?.modelId ?? hit?.object.userData.modelId,
    };
  }
  measureConstraint(shift: boolean): Constraint {
    if (shift) return "ortho";
    if (this.mode === "move-model") return this.moveConstraint;
    return this.constraint === "free" && this.startKind.startsWith("Corte")
      ? "face"
      : this.constraint;
  }

  move = (e: PointerEvent) => {
    if (
      (this.mode === "move-model" && this.moveDistanceEditing) ||
      !["measure", "anchor", "move-model"].includes(this.mode) ||
      e.buttons ||
      (this.mode === "measure" && performance.now() - this.lastPointer < 35)
    )
      return;
    this.lastPointer = performance.now();
    this.hover = this.snap(e);
    if (this.mode === "move-model" && this.hover && this.start) {
      this.moveLastSnap = this.hover;
      this.previewMove(this.hover);
    }
    this.render();
  };
  click = (e: MouseEvent) => {
    if (
      e.button !== 0 ||
      Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5
    )
      return;
    if (this.mode === "measure") {
      const snap = this.snap(e);
      if (!snap) return;
      this.hover = snap;
      if (!this.start) {
        this.start = snap.point.clone();
        this.startNormal.copy(snap.normal);
        this.startKind = snap.kind;
        this.startAttachment = this.attachment(snap.point, snap.item?.modelId);
      } else {
        const value = this.start.distanceTo(snap.point);
        if (value < 1e-6) {
          this.onInfo("Escolha um ponto final diferente.");
          return;
        }
        const info = projectMeasure(
          this.start,
          snap.raw,
          this.startNormal,
          this.measureConstraint(e.shiftKey),
          this.yaw,
        );
        const data: Measurement = {
          id: ++this.measureId,
          value,
          a: this.start.toArray(),
          b: snap.point.toArray(),
          dx: info.dx,
          dy: info.dy,
          dz: info.dz,
          constraint: snap.resolved,
          yaw: this.yaw,
          projected: snap.projected,
          attachmentA:
            snap.resolved === "free" ? this.startAttachment : undefined,
          attachmentB:
            snap.resolved === "free"
              ? this.attachment(snap.point, snap.item?.modelId)
              : undefined,
        };
        this.marks.push({
          data,
          start: this.start.clone(),
          end: snap.point.clone(),
        });
        this.onMeasure(data);
        this.start = null;
        this.hover = null;
      }
      this.render();
      return;
    }
    if (this.mode === "move-model") {
      if (this.start && this.moveDistanceEditing) { this.confirmMove(); return; }
      const snap = this.snap(e);
      if (!snap) return;
      this.hover = snap;
      if (!this.start) {
        this.start = snap.point.clone(); this.startNormal.copy(snap.normal); this.startKind = snap.kind;
        this.moveLastSnap = snap;
        this.onMoveStart();
      } else {
        this.moveLastSnap = snap;
        this.confirmMove();
      }
      this.render(); return;
    }
    if (this.mode === "anchor") {
      const snap = this.snap(e);
      this.hover = snap;
      if (snap) this.onAnchorPick(snap.modelId, snap.point.toArray());
      this.render();
      return;
    }
    const hit = this.pick(e);
    if (!hit) return;
    if (this.mode === "align-model-faces") {
      try {
        this.onAlignmentFace(alignmentFace(hit, this.model.children));
      } catch (error) {
        this.onInfo(error instanceof Error ? error.message : "Não foi possível selecionar a face.");
      }
      return;
    }
    if (this.mode === "align") {
      const normal = hit
        .face!.normal.clone()
        .applyNormalMatrix(
          new T.Matrix3().getNormalMatrix(hit.object.matrixWorld),
        );
      normal.y = 0;
      if (normal.length() < 0.1) {
        this.onInfo(
          "Escolha uma face vertical de parede para alinhar a planta.",
        );
        return;
      }
      normal.normalize();
      this.setYaw(T.MathUtils.radToDeg(Math.atan2(normal.x, normal.z)));
      this.view("front");
      this.onInfo(
        "Alinhamento definido pela parede. Vistas, eixos e cortes usam esta direção.",
      );
      return;
    }
    if (this.mode === "cut-face") {
      const normal = hit
        .face!.normal.clone()
        .applyNormalMatrix(
          new T.Matrix3().getNormalMatrix(hit.object.matrixWorld),
        );
      if (normal.dot(this.camera.position.clone().sub(hit.point)) < 0)
        normal.negate();
      this.facePlane = new T.Plane().setFromNormalAndCoplanarPoint(
        normal,
        hit.point,
      );
      this.reverse = false;
      this.cut(true, "face", 50);
      this.onFaceCut();
      return;
    }
    if (this.mode === "select") {
      if (this.isActiveModel(hit)) this.select(this.getItem(hit));
      else
        this.onInfo(
          "Para selecionar elementos desse IFC, ative o modelo na estrutura à esquerda.",
        );
    }
  };
  isActiveModel(hit: T.Intersection) {
    return (
      !this.activeModelId || hit.object.userData.modelId === this.activeModelId
    );
  }

  doubleClick = (e: MouseEvent) => {
    if (e.button !== 0) return;
    if (!["select", "pan"].includes(this.mode)) return;
    const hit = this.pick(e);
    if (!hit || !this.isActiveModel(hit)) return;
    const item = this.getItem(hit);
    if (!item) return;
    const box = this.elementBox(item);
    this.controls.target.copy(box.getCenter(new T.Vector3()));
    this.pivot = this.controls.target.clone();
    this.onPivot(item.name);
    this.controls.update();
    this.render();
  };
  setYaw(deg: number) {
    if (!Number.isFinite(deg)) return;
    this.cancelMeasure();
    this.yaw = ((deg % 360) + 360) % 360;
    this.grid.rotation.y = T.MathUtils.degToRad(this.yaw);
    this.cut(this.cutState.active, this.cutState.axis, this.cutState.percent);
    this.onAlignment(this.yaw);
    this.render();
  }
  setConstraint(value: Constraint) {
    this.constraint = value;
    this.hover = null;
    this.render();
  }
  cancelMeasure() {
    this.moveDistanceEditing = false;
    if (this.moveDistanceLabel) this.moveDistanceLabel.style.display = "none";
    this.clearMovePreview();
    this.moveLastSnap = null;
    this.start = null;
    this.hover = null;
    this.render();
  }
  clearMeasures() {
    this.marks = [];
    this.cancelMeasure();
    this.render();
  }
  deleteMeasure(id: number) {
    this.marks = this.marks.filter((m) => m.data.id !== id);
    this.render();
  }
  undoMeasure() {
    if (this.start) {
      this.cancelMeasure();
      return null;
    }
    const old = this.marks.pop();
    this.render();
    return old?.data.id ?? null;
  }
  setFill(show: boolean) {
    this.showFill = show;
    this.sectionLayer.visible = show;
    this.render();
  }

  setEdges(show: boolean) {
    this.showEdges = show;
    this.edgeLayer.visible = show;
    this.sectionOutline.visible = show;
    if (show) this.drawSectionOutline();
    if (show && !this.edgeLayer.children.length) {
      const material = new T.LineBasicMaterial({
        color: 0x525e58,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        clippingPlanes: [this.clipping],
      });
      for (const object of this.model.children) {
        const mesh = object as T.Mesh;
        if (!mesh.isMesh) continue;
        const geometry = mesh.geometry;
        const pos = geometry.getAttribute("position");
        const index =
          geometry.index?.array ??
          Uint32Array.from({ length: pos.count }, (_, i) => i);
        const masks =
          mesh.userData.edges ?? triangleEdges(pos.array, index, pos.itemSize);
        const vertices: number[] = [];
        for (let i = 0; i < masks.length; i++) {
          for (let j = 0; j < 3; j++) {
            if (!(masks[i] & (1 << j))) continue;
            for (const at of [index[i * 3 + j], index[i * 3 + ((j + 1) % 3)]])
              vertices.push(pos.getX(at), pos.getY(at), pos.getZ(at));
          }
        }
        if (!vertices.length) continue;
        const lines = new T.LineSegments(
          new T.BufferGeometry().setAttribute(
            "position",
            new T.Float32BufferAttribute(vertices, 3),
          ),
          material,
        );
        lines.matrix.copy(mesh.matrixWorld);
        lines.matrixAutoUpdate = false;
        lines.userData.floor = mesh.userData.floor;
        lines.userData.modelId = mesh.userData.modelId;
        lines.visible = mesh.visible;
        lines.renderOrder = 1;
        this.edgeLayer.add(lines);
      }
      if (!this.edgeLayer.children.length) material.dispose();
    }
    this.render();
  }

  scheduleSection() {
    this.hover = null;
    clearTimeout(this.sectionTimer);
    this.sectionTimer = 0;
    this.section = null;
    this.clearAnchorSection();
    this.disposeGroup(this.sectionLayer);
    this.disposeGroup(this.sectionOutline);
    if (!this.cutState.active) return;
    this.sectionTimer = window.setTimeout(() => this.updateSection(), 110);
  }

  updateSection() {
    clearTimeout(this.sectionTimer);
    this.sectionTimer = 0;
    this.disposeGroup(this.sectionLayer);
    this.disposeGroup(this.sectionOutline);
    this.model.updateMatrixWorld(true);
    this.clearAnchorSection();
    this.section = buildSection(this.model.children, this.clipping);
    for (const { color, fill, opacity = 1 } of this.section.fills) {
      if (!fill.length) continue;
      const geometry = new T.BufferGeometry().setAttribute(
        "position",
        new T.Float32BufferAttribute(fill, 3),
      );
      const material = new T.MeshBasicMaterial({
        color: color ?? 0xb5aa91,
        opacity, transparent: opacity < 0.999, depthWrite: opacity >= 0.999,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.sectionLayer.add(new T.Mesh(geometry, material));
    }
    this.sectionLayer.visible = this.showFill;
    if (this.showEdges) this.drawSectionOutline();
    this.render();
  }

  drawSectionOutline() {
    if (this.sectionOutline.children.length || !this.section?.segments.length)
      return;
    const positions = new Float32Array(this.section.segments.length * 6);
    this.section.segments.forEach(({ a, b }, index) => {
      a.toArray(positions, index * 6);
      b.toArray(positions, index * 6 + 3);
    });
    const geometry = new T.BufferGeometry().setAttribute(
      "position",
      new T.BufferAttribute(positions, 3),
    );
    this.sectionOutline.add(
      new T.LineSegments(
        geometry,
        new T.LineBasicMaterial({ color: 0x544c40 }),
      ),
    );
    this.sectionOutline.visible = true;
  }

  clearAnchorSection() {
    if (this.anchorSection) this.disposeGroup(this.anchorSection.layer);
    this.anchorSection = null;
  }

  snapSection(e: MouseEvent | PointerEvent, hit: T.Intersection | null) {
    if (!this.cutState.active) return null;
    if (this.sectionTimer) this.updateSection();
    if (!this.section) return null;
    let section = this.section, layer = this.sectionLayer;
    const modelId = this.mode === "anchor" ? this.anchorModelId ?? undefined
      : this.mode === "move-model" && !this.start ? this.moveModelId ?? undefined : undefined;
    if (modelId) {
      if (this.anchorSection?.modelId !== modelId || this.anchorSection.base !== this.section) {
        this.clearAnchorSection();
        const data = buildSection(this.model.children.filter((mesh) => mesh.userData.modelId === modelId), this.clipping);
        const scopedLayer = new T.Group();
        if (data.fill.length) {
          scopedLayer.add(new T.Mesh(
            new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(data.fill, 3)),
            new T.MeshBasicMaterial({ side: T.DoubleSide }),
          ));
        }
        this.anchorSection = { modelId, base: this.section, section: data, layer: scopedLayer };
      }
      section = this.anchorSection!.section;
      layer = this.anchorSection!.layer;
    }
    const rect = this.el.getBoundingClientRect();
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    const ray = this.ray.ray;
    const point = new T.Vector3();
    const candidate = new T.Vector3();
    const projected = new T.Vector3();
    let best = 10,
      kind = "";
    const check = (p: T.Vector3, label: string) => {
      projected.copy(p).project(this.camera);
      if (Math.abs(projected.z) > 1) return;
      const distance = Math.hypot(
        ((projected.x + 1) * rect.width) / 2 - x,
        ((1 - projected.y) * rect.height) / 2 - y,
      );
      if (distance >= best) return;
      best = distance;
      point.copy(p);
      kind = label;
    };
    if (this.snapEnabled) {
      for (const corner of section.corners)
        check(corner, "Corte · vértice");
      if (!kind) {
        // Reject distant segments before projecting them. The tolerance grows with depth.
        const radiusFactor =
          (24 * Math.tan(T.MathUtils.degToRad(this.camera.fov / 2))) /
          rect.height;
        for (const { a, b } of section.segments) {
          const distance = ray.distanceSqToSegment(a, b, undefined, candidate);
          if (
            distance <
            (candidate.distanceTo(this.camera.position) * radiusFactor) ** 2
          )
            check(candidate, "Corte · aresta");
        }
      }
    }
    if (kind) {
      const s = this.screen(point);
      const obstruction = this.pick({
        clientX: rect.left + s.x,
        clientY: rect.top + s.y,
      });
      if (
        !obstruction ||
        obstruction.point.distanceTo(this.camera.position) + 1e-4 >=
          point.distanceTo(this.camera.position)
      )
        return { point, kind, modelId };
      this.pointerRay(e);
    }
    if (this.showFill) {
      this.ray.setFromCamera(this.pointer, this.camera);
      layer.updateMatrixWorld(true);
      const cap = this.ray.intersectObjects(
        layer.children,
        false,
      )[0];
      if (
        cap &&
        (!hit ||
          cap.point.distanceTo(this.camera.position) <=
            hit.point.distanceTo(this.camera.position) + 1e-5)
      )
        return { point: cap.point, kind: "Corte · face", modelId };
    }
    return null;
  }

  cut(active: boolean, axis: string, percent: number) {
    const oldPlane = this.clipping.clone();
    const wasActive = this.cutState.active;
    this.cutState = { active, axis, percent };
    if (!active) this.scheduleSection();
    if (!active) {
      if (wasActive && this.startKind.startsWith("Corte")) this.cancelMeasure();
      this.clipping.constant = 1e8;
      this.cutHelper.visible = false;
      this.render();
      return;
    }
    const axes = workAxes(this.yaw);
    let normal =
      axis === "face" && this.facePlane
        ? this.facePlane.normal.clone()
        : (axes[axis as "X" | "Y" | "Z"]?.clone().negate() ?? axes.Z.negate());
    const projections = boxCorners(this.bounds).map((v) => v.dot(normal));
    const min = Math.min(...projections),
      max = Math.max(...projections);
    let constant =
      axis === "face" && this.facePlane
        ? this.facePlane.constant + ((percent - 50) / 100) * (max - min)
        : -max + (percent / 100) * (max - min);
    if (this.reverse) {
      normal.negate();
      constant = -constant;
    }
    this.clipping.normal.copy(normal);
    this.clipping.constant = constant;
    this.cutHelper.visible = this.showCutPlane;
    if (!wasActive || !oldPlane.equals(this.clipping)) {
      if (this.startKind.startsWith("Corte")) this.cancelMeasure();
      this.scheduleSection();
    }
    this.render();
  }
  flipCut() {
    this.reverse = !this.reverse;
    this.cut(this.cutState.active, this.cutState.axis, this.cutState.percent);
  }
  toggleFloor(f: string) {
    if (this.hidden.has(f)) this.hidden.delete(f);
    else this.hidden.add(f);
    this.model.children.forEach((o) => {
      o.visible = this.meshVisible(o);
    });
    for (const edge of this.edgeLayer.children)
      edge.visible = this.meshVisible(edge);
    this.scheduleSection();
    if (
      this.selected &&
      this.hidden.has(floorKey(this.selected.floor, this.selected.modelId))
    )
      this.select(null);
    this.render();
  }
  resolution() {
    const profile = this.profile;
    const scale =
      profile === "high"
        ? Math.min(Math.max(devicePixelRatio, 1.5), 2)
        : this.interacting
          ? renderProfiles[profile].movingScale
          : renderProfiles[profile].scale;
    if (this.renderer.getPixelRatio() !== scale)
      this.renderer.setPixelRatio(scale);
    this.renderer.setSize(this.el.clientWidth, this.el.clientHeight);
    this.statsAt = 0;
    this.render();
  }
  setTheme(theme: Theme) {
    const dark = theme === "dark";
    this.renderer.setClearColor(dark ? "#1d2424" : "#eef1f1");
    const colors = this.grid.geometry.getAttribute("color");
    const axis = new T.Color(dark ? "#687e79" : "#c6d1ca");
    const lines = new T.Color(dark ? "#445553" : "#d7ded9");
    const center = (colors.count - 4) / 2;
    for (let index = 0; index < colors.count; index++) {
      const color = index >= center && index < center + 4 ? axis : lines;
      colors.setXYZ(index, color.r, color.g, color.b);
    }
    colors.needsUpdate = true;
    this.render();
  }

  quality(profile: RenderProfile, refreshMaterials = false) {
    const wasLow = this.low;
    this.profile = profile;
    const low = this.low;
    this.resolution();
    if (wasLow === low && !refreshMaterials) return;
    this.scene.traverse((o) => {
      if (o instanceof T.HemisphereLight) o.intensity = low ? 0.75 : 1.6;
      if (o instanceof T.DirectionalLight) o.intensity = low ? 0.65 : 1.8;
    });
    this.model.traverse((o) => {
      if (o instanceof T.Mesh) {
        const old = o.material as T.Material;
        const color =
          (old as T.MeshBasicMaterial).color?.clone() ?? new T.Color(0xffffff);
        o.material = this.makeMaterial(
          !o.userData.highlightColor && !!o.geometry.getAttribute("color"),
          (o.userData.opacity ?? 1) * (o.userData.modelOpacity ?? 1),
          color,
        );
        old.dispose();
        this.materials.delete(old);
      }
    });
    this.statsAt = 0;
    this.render();
  }
  zoom(factor: number) {
    this.camera.position
      .sub(this.controls.target)
      .multiplyScalar(factor)
      .add(this.controls.target);
    this.controls.update();
    this.render();
  }
  drawOverlay() {
    const w = this.el.clientWidth,
      h = this.el.clientHeight;
    this.overlay.setAttribute("viewBox", `0 0 ${w} ${h}`);
    let svg = "";
    if (this.moveDistanceLabel && !(this.mode === "move-model" && this.start && (this.hover || this.moveDistanceEditing)))
      this.moveDistanceLabel.style.display = "none";
    const marker = (p: T.Vector3, kind = "Face", live = false) => {
      const s = this.screen(p);
      if (!s.visible) return "";
      const cls = live ? " snap-marker" : "";
      if (kind === "Vértice" || kind === "Corte · vértice")
        return `<rect class="measure-point${cls}" x="${s.x - 4}" y="${s.y - 4}" width="8" height="8"/>`;
      if (kind === "Aresta" || kind === "Corte · aresta")
        return `<path class="measure-point${cls}" d="M${s.x},${s.y - 5}l5,5 -5,5 -5,-5Z"/>`;
      return `<circle class="measure-point${cls}" cx="${s.x}" cy="${s.y}" r="3.5"/>`;
    };
    const line = (
      a: T.Vector3,
      b: T.Vector3,
      data: Measurement | undefined,
      live = false,
    ) => {
      const p = this.screen(a),
        q = this.screen(b),
        mid = this.screen(a.clone().add(b).multiplyScalar(0.5));
      if (!p.visible && !q.visible) return "";
      const value = a.distanceTo(b);
      const projected = data?.projected ?? this.hover?.projected;
      const label = `${value.toFixed(3)} m${projected ? " *" : ""}`;
      const padding = label.length * 3.5;
      const x = Math.max(padding, Math.min(w - padding, mid.x));
      const y = Math.max(12, Math.min(h - 2, mid.y - 8));
      const inlineInput = live && this.mode === "move-model" && this.moveDistanceLabel;
      if (inlineInput) {
        inlineInput.style.display = mid.visible || this.moveDistanceEditing ? "flex" : "none";
        if (!this.moveDistanceEditing) {
          inlineInput.style.left = `${Math.max(65, Math.min(w - 65, x))}px`;
          inlineInput.style.top = `${Math.max(20, Math.min(h - 30, y - 4))}px`;
        }
        // Avoid capturing the pointer over the base point for short movements.
        inlineInput.style.pointerEvents = this.moveDistanceEditing || Math.hypot(p.x - q.x, p.y - q.y) > 150 ? "auto" : "none";
        const input = inlineInput.querySelector("input");
        if (input) input.placeholder = `${value.toFixed(3)} m`;
      }
      return `<g class="dimension ${live ? "live" : ""}" data-measure-id="${data?.id ?? "preview"}"><line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>${marker(a)}${marker(b)}${mid.visible && !inlineInput ? `<text class="dimension-value" x="${x}" y="${y}" text-anchor="middle">${esc(label)}<title>${projected ? "Distância projetada" : "Distância medida"}</title></text>` : ""}</g>`;
    };
    for (const mark of this.marks) svg += line(mark.start, mark.end, mark.data);
    if (this.start) {
      svg += marker(this.start, this.startKind);
      if (this.hover) {
        svg += line(this.start, this.hover.point, undefined, true);
        if (this.hover.projected) {
          const a = this.screen(this.hover.raw),
            b = this.screen(this.hover.point);
          svg += `<line class="projection-guide" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
        }
      }
    }
    if (["measure", "anchor", "move-model"].includes(this.mode) && this.hover) {
      if (this.mode === "anchor" && this.anchorPreviewFrom) {
        svg += `<g class="anchor-preview">${line(new T.Vector3().fromArray(this.anchorPreviewFrom), this.hover.point, undefined, true)}</g>`;
      }
      svg += marker(this.hover.point, this.hover.kind, true);
      this.overlay.dataset.snap = this.hover.projected
        ? "Projetado"
        : this.hover.kind;
      const onSection =
        this.start &&
        this.startKind.startsWith("Corte") &&
        this.constraint === "free";
      const point = this.hover.point;
      this.hud.textContent = (this.mode === "move-model" ? `Mover IFC · ${this.hover.resolved} · ` : "") + (this.mode === "anchor"
        ? `${this.anchorAction} · X ${point.x.toFixed(3)} · Y ${point.z.toFixed(3)} · Z ${point.y.toFixed(3)} m · `
        : "") +
        this.hover.kind +
        (this.hover.projected ? " · projetado" : "") +
        (onSection ? " · plano do corte" : "");
    } else {
      this.overlay.dataset.snap = "";
      this.hud.textContent = "";
    }
    if (this.pivot) {
      const p = this.screen(this.pivot);
      if (p.visible)
        svg += `<g class="orbit-pivot"><circle cx="${p.x}" cy="${p.y}" r="7"/><path d="M${p.x - 11} ${p.y}h22 M${p.x} ${p.y - 11}v22"/></g>`;
    }
    const anchor =
      this.highlightedModel && this.modelPoses.get(this.highlightedModel);
    if (anchor && anchor.visible) {
      const p = this.screen(new T.Vector3().fromArray(anchor.position));
      if (p.visible)
        svg += `<g class="model-anchor"><circle cx="${p.x}" cy="${p.y}" r="6"/><path d="M${p.x - 9} ${p.y}h18 M${p.x} ${p.y - 9}v18"/></g>`;
    }
    this.overlay.innerHTML = svg;
    this.drawAxes();
  }
  drawAxes() {
    const axes = workAxes(this.yaw);
    const q = this.camera.quaternion.clone().invert();
    const colors = { X: "#be746c", Y: "#69976d", Z: "#608eaf" };
    let s = "";
    for (const key of ["X", "Y", "Z"] as const) {
      const d = axes[key].clone().applyQuaternion(q);
      s += `<line x1="40" y1="37" x2="${40 + d.x * 24}" y2="${37 - d.y * 24}" stroke="${colors[key]}"/><text x="${40 + d.x * 34}" y="${41 - d.y * 34}" fill="${colors[key]}" text-anchor="middle">${key}</text>`;
    }
    this.axisHud.innerHTML = `<svg viewBox="0 0 80 78">${s}</svg><span>Trabalho ${this.yaw.toFixed(1)}°</span>`;
  }
  async screenshot() {
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay();
    const canvas = document.createElement("canvas");
    canvas.width = this.el.clientWidth;
    canvas.height = this.el.clientHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(this.renderer.domElement, 0, 0, canvas.width, canvas.height);
    const xml = new XMLSerializer().serializeToString(this.overlay),
      url = URL.createObjectURL(
        new Blob(
          [
            `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}"><style>.dimension line{stroke:#148c68;stroke-width:1.5}.measure-point{fill:white;stroke:#148c68;stroke-width:1.5}.dimension-value{font:600 11px sans-serif;fill:#146847;stroke:white;stroke-width:2.5;paint-order:stroke fill}.projection-guide{stroke:#d68a40;stroke-dasharray:4 4}.work-plane{fill:#148c6810;stroke:#148c68}</style>${xml.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")}</svg>`,
          ],
          { type: "image/svg+xml" },
        ),
      );
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      ctx.drawImage(image, 0, 0);
      return canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.timer);
    this.resize.disconnect();
    this.controls.dispose();
    this.clear();
    this.disposeGroup(this.selection);
    this.grid.geometry.dispose();
    (this.grid.material as T.Material).dispose();
    this.cutHelper.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.overlay.remove();
    this.hud.remove();
    this.axisHud.remove();
  }
}
