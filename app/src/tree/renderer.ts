import type { LineState, NodePreview, Sprite, TreeAllocation, TreeLayout, TreeNode } from "@/engine";

/** Where the view looks: the tree point at the canvas centre, and CSS pixels per tree unit. */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

/** The app serves PoB's artwork on its `pob` protocol, which WebView2 spells like this. */
export const POB_ART_URL = "http://pob.localhost/";

function treeArtUrl(version: string, file: string) {
  return `${POB_ART_URL}TreeData/${version}/${file}`;
}

export function treeBitmap(version: string, file: string) {
  return loadBitmap(treeArtUrl(version, file));
}

/** Draw order, as PoB's PassiveTreeView layers it. */
const Layer = {
  Portrait: 0,
  Ring: 1,
  Glow: 2,
  Connector: 3,
  Icon: 4,
  Frame: 5,
} as const;

type Tint = readonly [number, number, number, number];
const WHITE: Tint = [1, 1, 1, 1];
/** PoB's `^x808080`, for nodes that aren't allocated. */
const HALF_GRAY: Tint = [0.5, 0.5, 0.5, 1];
/** Darker than PoB's half grey, so the build's own ascendancy stands out in the ring. */
const OTHER_ASCENDANCY: Tint = [0.3, 0.3, 0.3, 1];
const FAINT: Tint = [1, 1, 1, 0.15];
/** PoB's WEAPONSET1 and WEAPONSET2 colours. */
const WEAPON_SET_TINT: Record<number, Tint> = {
  1: [0xdd / 255, 0, 0x22 / 255, 1],
  2: [0x33 / 255, 1, 0x77 / 255, 1],
};
/** PoB turns the nodes that depend on a hovered allocated node red. */
const DEPENDENT: Tint = [1, 0, 0, 1];
const BACKGROUND: Tint = [0.031, 0.043, 0.059, 1];
/** PassiveTreeView rings search matches with this red ring. */
const SEARCH_RING = "Assets/small_ring.png";
const SEARCH_TINT: Tint = [1, 0, 0, 1];
/** PoB's ring is 140 tree units across at its default zoom. */
const SEARCH_RING_HALF = 140;

/** The class portrait sheets are 3000 px; half of that is plenty at tree zoom and saves GPU memory. */
const HALF_RESOLUTION = /\/background-/;

const FLOATS_PER_VERTEX = 8;

const VERTEX = `#version 300 es
in vec2 a_position;
in vec2 a_uv;
in vec4 a_tint;
uniform vec2 u_camera;
uniform float u_zoom;
uniform vec2 u_viewport;
out vec2 v_uv;
out vec4 v_tint;
void main() {
  vec2 screen = (a_position - u_camera) * u_zoom;
  gl_Position = vec4(screen / (u_viewport * 0.5) * vec2(1.0, -1.0), 0.0, 1.0);
  v_uv = a_uv;
  v_tint = a_tint;
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec2 v_uv;
in vec4 v_tint;
uniform sampler2D u_texture;
out vec4 color;
void main() {
  color = texture(u_texture, v_uv) * v_tint;
}`;

interface Range {
  layer: number;
  file: string;
  first: number;
  count: number;
}

/** Collects textured quads per layer and texture, so a frame needs one draw call per texture. */
class QuadBatch {
  private groups = new Map<string, { layer: number; order: number; file: string; data: number[] }>();

  constructor(private layout: TreeLayout) {}

  /** Corners and texture coordinates as x, y (and u, v) pairs, in PoB's quad order. */
  quad(layer: number, file: string, corners: ArrayLike<number>, uv: ArrayLike<number>, tint: Tint) {
    const key = `${layer}:${file}`;
    let group = this.groups.get(key);
    if (!group) {
      group = { layer, order: this.groups.size, file, data: [] };
      this.groups.set(key, group);
    }
    const [r, g, b, a] = tint;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      group.data.push(corners[i * 2], corners[i * 2 + 1], uv[i * 2], uv[i * 2 + 1], r * a, g * a, b * a, a);
    }
  }

  sprite(layer: number, name: string | null, x: number, y: number, half: number, tint: Tint, angle = 0) {
    const sprite: Sprite | undefined = name ? this.layout.sprites[name] : undefined;
    if (!sprite || half <= 0) return;
    const cos = Math.cos(angle) * half;
    const sin = Math.sin(angle) * half;
    const corners = [
      x - cos + sin, y - sin - cos,
      x + cos + sin, y + sin - cos,
      x + cos - sin, y + sin + cos,
      x - cos - sin, y - sin + cos,
    ];
    const { u0, v0, u1, v1 } = sprite;
    this.quad(layer, sprite.file, corners, [u0, v0, u1, v0, u1, v1, u0, v1], tint);
  }

  finish(): { vertices: Float32Array; ranges: Range[] } {
    const groups = [...this.groups.values()].sort((a, b) => a.layer - b.layer || a.order - b.order);
    const vertices = new Float32Array(groups.reduce((n, g) => n + g.data.length, 0));
    const ranges: Range[] = [];
    let offset = 0;
    for (const group of groups) {
      vertices.set(group.data, offset);
      ranges.push({ layer: group.layer, file: group.file, first: offset / FLOATS_PER_VERTEX, count: group.data.length / FLOATS_PER_VERTEX });
      offset += group.data.length;
    }
    return { vertices, ranges };
  }
}

/** Draws a passive tree with PoB's own artwork, the way PoB's PassiveTreeView does. */
export class TreeRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private tree: Mesh;
  /** The hovered node's path or dependents, drawn over the tree so hovering never rebuilds it. */
  private overlay: Mesh;
  private hover: Mesh;
  private search: Mesh;
  private matches: number[] = [];
  private hoverId: number | null = null;
  private nodesById: Map<number, TreeNode>;
  private textures = new Map<string, WebGLTexture>();
  private requested = new Set<string>();
  private repeating = new Set<string>();
  private comparison?: TreeAllocation;
  private allocation: TreeAllocation | null = null;
  private allocated = new Map<number, number>();
  private visible = new Set<number>();
  /** Icons of nodes allocated with a choice (an attribute, a variant), in place of the layout's. */
  private chosenIcons = new Map<number, string>();
  private anisotropy: { ext: EXT_texture_filter_anisotropic; max: number } | null;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    private layout: TreeLayout,
    private onTextureLoaded: () => void,
  ) {
    const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true, alpha: false });
    if (!gl) throw new Error("This computer's graphics driver doesn't support WebGL2.");
    this.gl = gl;
    this.program = program(gl, VERTEX, FRAGMENT);
    this.tree = new Mesh(gl, this.program);
    this.overlay = new Mesh(gl, this.program);
    this.hover = new Mesh(gl, this.program);
    this.search = new Mesh(gl, this.program);
    this.nodesById = new Map(layout.nodes.map((n) => [n.id, n]));
    const ext = gl.getExtension("EXT_texture_filter_anisotropic");
    this.anisotropy = ext ? { ext, max: Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) } : null;
    for (const connector of layout.connectors) {
      if (connector.art.includes("LineConnector")) {
        for (const state of ["Normal", "Intermediate", "Active"]) {
          const file = layout.images[connector.art + state];
          if (file) this.repeating.add(file);
        }
      }
    }
    this.setAllocation(null);
  }

  /** Rebuilds the tree for a build's allocation; PoB's look only changes when that does. */
  setAllocation(allocation: TreeAllocation | null, overlay?: TreeAllocation) {
    this.comparison = overlay;
    this.allocation = allocation;
    this.setPreview(null, null);
    this.hoverId = null;
    this.hover.upload(new Float32Array(), []);
    this.rebuild();
  }

  /**
   * Shows what hovering a node previews, as PoB does: the path it would allocate with PoB's
   * "can allocate" frames and links, or the nodes that would go with it, in red. `null` clears it.
   */
  setPreview(nodeId: number | null, preview: NodePreview | null) {
    const batch = new QuadBatch(this.layout);
    if (nodeId !== null && preview) {
      const marked = new Set(preview.highlight);
      const removing = preview.action === "remove";
      if (!removing) {
        const onPath = (id: number) => id === nodeId || marked.has(id);
        // PassiveTreeView's nodeIsHoverPathEndpoint: allocated shared-tree nodes count too, so the
        // link from the tree into the path lights up.
        const endpoint = (id: number) => onPath(id) || this.allocated.get(id) === 0;
        for (const connector of this.layout.connectors) {
          if (!endpoint(connector.a) || !endpoint(connector.b)) continue;
          if (!this.visible.has(connector.a) || !this.visible.has(connector.b)) continue;
          if (this.allocated.has(connector.a) && this.allocated.has(connector.b)) continue;
          const quad = connector.quads.Intermediate;
          const file = this.layout.images[connector.art + "Intermediate"];
          if (quad && file) batch.quad(Layer.Connector, file, quad, connector.uv, WHITE);
        }
      }
      for (const id of marked) {
        const node = this.nodesById.get(id);
        if (!node || id === nodeId || !this.visible.has(id)) continue;
        addNode(batch, this.shown(node), this.allocated.get(id), false, removing ? "dependent" : "path");
      }
    }
    const { vertices, ranges } = batch.finish();
    this.overlay.upload(vertices, ranges);
    for (const range of ranges) this.load(range.file);
  }

  /** Rings the nodes a tree search found, as PoB does; an empty list clears them. */
  setSearchMatches(ids: number[]) {
    this.matches = ids;
    this.rebuildSearch();
  }

  private rebuildSearch() {
    const vertices: number[] = [];
    const uv = [0, 0, 1, 0, 1, 1, 0, 1];
    const [r, g, b, a] = SEARCH_TINT;
    for (const id of this.matches) {
      const node = this.nodesById.get(id);
      if (!node || !this.visible.has(id)) continue;
      const h = SEARCH_RING_HALF;
      const corners = [node.x - h, node.y - h, node.x + h, node.y - h, node.x + h, node.y + h, node.x - h, node.y + h];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        vertices.push(corners[i * 2], corners[i * 2 + 1], uv[i * 2], uv[i * 2 + 1], r * a, g * a, b * a, a);
      }
    }
    const count = vertices.length / FLOATS_PER_VERTEX;
    this.search.upload(new Float32Array(vertices), count ? [{ layer: Layer.Frame, file: SEARCH_RING, first: 0, count }] : []);
    if (count) this.loadAsset(SEARCH_RING);
  }

  private shown(node: TreeNode): TreeNode {
    const icon = this.chosenIcons.get(node.id);
    return icon ? { ...node, icon } : node;
  }

  private rebuild() {
    const { layout, allocation } = this;
    this.allocated = new Map(allocation?.nodes.map((n) => [n.id, n.weapon_set]));
    this.chosenIcons = new Map(
      (allocation?.nodes ?? []).flatMap((n) => (n.chosen?.icon && layout.sprites[n.chosen.icon] ? [[n.id, n.chosen.icon] as const] : [])),
    );
    const compareTints = new Map<number, Tint>();
    if (this.comparison) {
      const currentOnly: Tint = [1, 0.21, 0.24, 1];
      const otherOnly: Tint = [0.2, 1, 0.46, 1];
      for (const id of this.allocated.keys()) compareTints.set(id, currentOnly);
      for (const node of this.comparison.nodes) {
        if (this.allocated.has(node.id)) compareTints.delete(node.id);
        else {
          compareTints.set(node.id, otherOnly);
          this.allocated.set(node.id, node.weapon_set);
        }
      }
    }
    const unlocked = (ids: number[]) => ids.every((id) => this.allocated.has(id));
    this.visible = new Set(layout.nodes.filter((n) => unlocked(n.unlock)).map((n) => n.id));

    const batch = new QuadBatch(layout);
    this.addClassArt(batch, allocation);
    for (const decoration of layout.decorations) {
      if (unlocked(decoration.unlock)) {
        batch.sprite(Layer.Glow, decoration.sprite, decoration.x, decoration.y, decoration.size, FAINT);
      }
    }
    for (const connector of layout.connectors) {
      if (!this.visible.has(connector.a) || !this.visible.has(connector.b)) continue;
      const a = this.allocated.get(connector.a);
      const b = this.allocated.get(connector.b);
      const active = a !== undefined && b !== undefined && (a === 0 || b === 0 || a === b);
      const state: LineState = active ? "Active" : "Normal";
      const quad = connector.quads[state] ?? connector.quads.Normal;
      const file = layout.images[connector.art + state];
      if (!quad || !file) continue;
      const weaponSet = active && !connector.ascendancy ? a || b || 0 : 0;
      batch.quad(Layer.Connector, file, quad, connector.uv, (active && (compareTints.get(connector.a) ?? compareTints.get(connector.b))) || (WEAPON_SET_TINT[weaponSet] ?? WHITE));
    }
    for (const node of layout.nodes) {
      if (this.visible.has(node.id)) addNode(batch, this.shown(node), this.allocated.get(node.id), false, null, compareTints.get(node.id));
    }

    const { vertices, ranges } = batch.finish();
    this.tree.upload(vertices, ranges);
    for (const range of ranges) this.load(range.file);
    this.rebuildSearch();
  }

  draw(camera: Camera, width: number, height: number, dpr: number, hoverId: number | null) {
    const gl = this.gl;
    gl.viewport(0, 0, Math.round(width * dpr), Math.round(height * dpr));
    gl.clearColor(BACKGROUND[0], BACKGROUND[1], BACKGROUND[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.program);
    gl.uniform2f(gl.getUniformLocation(this.program, "u_camera"), camera.x, camera.y);
    gl.uniform1f(gl.getUniformLocation(this.program, "u_zoom"), camera.zoom);
    gl.uniform2f(gl.getUniformLocation(this.program, "u_viewport"), width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(gl.getUniformLocation(this.program, "u_texture"), 0);

    if (hoverId !== this.hoverId) {
      this.hoverId = hoverId;
      const batch = new QuadBatch(this.layout);
      const node = hoverId === null ? undefined : this.nodesById.get(hoverId);
      if (node) addNode(batch, this.shown(node), this.allocated.get(node.id), true, null);
      const { vertices, ranges } = batch.finish();
      this.hover.upload(vertices, ranges);
    }

    this.tree.draw(this.textures, Layer.Portrait, Layer.Connector);
    this.overlay.draw(this.textures, Layer.Portrait, Layer.Connector);
    this.tree.draw(this.textures, Layer.Icon, Layer.Frame);
    this.overlay.draw(this.textures, Layer.Icon, Layer.Frame);
    this.search.draw(this.textures, Layer.Frame, Layer.Frame);
    this.hover.draw(this.textures, Layer.Portrait, Layer.Frame);
    gl.bindVertexArray(null);
  }

  visibleNode(id: number) {
    return this.visible.has(id) ? this.nodesById.get(id) : undefined;
  }

  /** The node under a tree-space point, with a few pixels of slack so small nodes stay easy to hit. */
  nodeAt(x: number, y: number, zoom: number): TreeNode | null {
    let best: TreeNode | null = null;
    let bestDistance = Infinity;
    for (const node of this.layout.nodes) {
      if (node.kind === "ClassStart" || !this.visible.has(node.id)) continue;
      const reach = Math.max(node.radius, 4 / zoom) + 3 / zoom;
      const distance = Math.hypot(node.x - x, node.y - y);
      if (distance <= reach && distance < bestDistance) {
        best = node;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Frees the GPU objects but keeps the context, so the same canvas can get a new renderer. */
  dispose() {
    this.disposed = true;
    const gl = this.gl;
    for (const texture of this.textures.values()) gl.deleteTexture(texture);
    this.tree.dispose();
    this.overlay.dispose();
    this.hover.dispose();
    this.search.dispose();
    gl.deleteProgram(this.program);
  }

  /** The build's class portrait in the centre with its ring, and every ascendancy's portrait around the tree. */
  private addClassArt(batch: QuadBatch, allocation: TreeAllocation | null) {
    const current = allocation?.ascendancy ?? null;
    const buildClass = this.layout.classes.find((c) => c.id === allocation?.class_id);
    const centre = buildClass?.background;
    if (buildClass && centre) {
      const portrait = buildClass.ascendancies.find((a) => a.id === current)?.sprite ?? centre.sprite;
      batch.sprite(Layer.Portrait, portrait, centre.x, centre.y, centre.size, WHITE);
      const start = this.layout.nodes.find((n) => n.id === buildClass.start_node);
      if (start) {
        const angle = Math.PI / 2 + Math.atan2(start.y - centre.y, start.x - centre.x);
        batch.sprite(Layer.Ring, centre.active_sprite, centre.x, centre.y, centre.active_size, WHITE, angle);
      }
      batch.sprite(Layer.Ring, centre.ring_sprite, centre.x, centre.y, centre.ring_size, WHITE);
    }
    for (const art of this.layout.classes.flatMap((c) => c.ascendancies)) {
      const hidden = (art.replace_by !== null && art.replace_by === current) || (art.replace !== null && art.id !== current);
      if (!hidden) batch.sprite(Layer.Portrait, art.sprite, art.x, art.y, art.size, art.id === current ? WHITE : OTHER_ASCENDANCY);
    }
  }

  private load(file: string) {
    this.fetchTexture(file, treeArtUrl(this.layout.version, file));
  }

  private loadAsset(file: string) {
    this.fetchTexture(file, POB_ART_URL + file);
  }

  private fetchTexture(file: string, url: string) {
    if (this.requested.has(file)) return;
    this.requested.add(file);
    loadBitmap(url)
      .then((bitmap) => {
        if (this.disposed) return;
        this.textures.set(file, this.upload(bitmap, this.repeating.has(file)));
        this.onTextureLoaded();
      })
      .catch((err) => console.error(`Could not load tree art ${file}:`, err));
  }

  private upload(bitmap: ImageBitmap, repeat: boolean): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.anisotropy) {
      gl.texParameterf(gl.TEXTURE_2D, this.anisotropy.ext.TEXTURE_MAX_ANISOTROPY_EXT, this.anisotropy.max);
    }
    return texture;
  }
}

/**
 * A node as PoB draws it: the glow behind, the icon (half grey until allocated) and the frame
 * for its state. PoB draws the hovered node as if allocated, the nodes on its path with the
 * "can allocate" frame, and the nodes that depend on it red.
 */
function addNode(
  batch: QuadBatch,
  node: TreeNode,
  weaponSet: number | undefined,
  hovered: boolean,
  mark: "path" | "dependent" | null,
  comparison?: Tint,
) {
  const allocated = weaponSet !== undefined;
  const lit = allocated || hovered;
  const frame = node.frames?.[lit ? "alloc" : mark === "path" ? "path" : "unalloc"] ?? null;
  const frameTint = comparison ?? (mark === "dependent" ? DEPENDENT : allocated ? (WEAPON_SET_TINT[weaponSet] ?? WHITE) : WHITE);
  const { x, y } = node;
  if (node.effect && !hovered) batch.sprite(Layer.Glow, node.effect, x, y, node.effect_size, allocated ? WHITE : FAINT);
  switch (node.kind) {
    case "ClassStart":
      return;
    case "AscendClassStart":
      batch.sprite(Layer.Frame, frame, x, y, node.frame_size, lit ? WHITE : HALF_GRAY);
      return;
    case "Socket":
      batch.sprite(Layer.Icon, frame, x, y, node.frame_size, mark === "dependent" ? DEPENDENT : WHITE);
      return;
  }
  batch.sprite(Layer.Icon, node.icon, x, y, node.icon_size, comparison ?? (lit ? WHITE : HALF_GRAY));
  batch.sprite(Layer.Frame, frame, x, y, node.frame_size, frameTint);
}

/** One vertex buffer with the ranges to draw from it, one per texture. */
class Mesh {
  private vao: WebGLVertexArrayObject;
  private buffer: WebGLBuffer;
  private ranges: Range[] = [];

  constructor(
    private gl: WebGL2RenderingContext,
    prog: WebGLProgram,
  ) {
    this.vao = gl.createVertexArray()!;
    this.buffer = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const stride = FLOATS_PER_VERTEX * 4;
    for (const [name, size, offset] of [
      ["a_position", 2, 0],
      ["a_uv", 2, 8],
      ["a_tint", 4, 16],
    ] as const) {
      const location = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    }
    gl.bindVertexArray(null);
  }

  upload(vertices: Float32Array, ranges: Range[]) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    this.ranges = ranges;
  }

  /** Draws the ranges in layers `from` to `to`, skipping textures that haven't loaded yet. */
  draw(textures: Map<string, WebGLTexture>, from: number, to: number) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    for (const range of this.ranges) {
      if (range.layer < from || range.layer > to) continue;
      const texture = textures.get(range.file);
      if (!texture) continue;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.drawArrays(gl.TRIANGLES, range.first, range.count);
    }
  }

  dispose() {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteBuffer(this.buffer);
  }
}

/** Decoded art, kept for the app's lifetime so the tree reappears at once when the screen is reopened. */
const bitmaps = new Map<string, Promise<ImageBitmap>>();

function loadBitmap(url: string): Promise<ImageBitmap> {
  let bitmap = bitmaps.get(url);
  if (!bitmap) {
    bitmap = decodeBitmap(url).catch((err: unknown) => {
      bitmaps.delete(url);
      throw err;
    });
    bitmaps.set(url, bitmap);
  }
  return bitmap;
}

async function decodeBitmap(url: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  const options: ImageBitmapOptions = { premultiplyAlpha: "premultiply", colorSpaceConversion: "none" };
  if (!HALF_RESOLUTION.test(url)) return createImageBitmap(blob, options);
  const full = await createImageBitmap(blob, options);
  try {
    return await createImageBitmap(full, {
      ...options,
      resizeWidth: Math.ceil(full.width / 2),
      resizeHeight: Math.ceil(full.height / 2),
      resizeQuality: "high",
    });
  } finally {
    full.close();
  }
}

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const prog = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader error");
    gl.attachShader(prog, shader);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error");
  return prog;
}
