import type { IslandScene } from './islandScene';

import {
  dot,
  FLOOR_VIEWS,
  getCamera,
  SHADOW_VIEWS,
  SUN_DIRECTION,
  type Padding,
} from './islandCamera';
import { FACE_NORMALS, pickFaces, type IslandFaces } from './islandFaces';
import {
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  type Point3,
} from './islandGrid';
import {
  DEPTH_FRAGMENT_SHADER,
  FACE_FRAGMENT_SHADER,
  FLOOR_COPY_FRAGMENT_SHADER,
  FLOOR_FRAGMENT_SHADER,
  getFaceVertexShader,
} from './islandShaders';
import { createFullscreenProgram, createProgram } from './webgl';

const FLOOR_SIZE = 512;

/** How finely a picture is drawn: a motion on a weak GPU takes less. */
export interface IslandDetail {
  /** Samples per pixel; 0 is no smoothing. */
  samples: number;
  shadowSize: number;
}

// The canvas itself is not asked to smooth: some Intel drivers turn that off.
export const FULL_DETAIL: IslandDetail = { samples: 4, shadowSize: 1024 };

// Renderers that work without a GPU. WebKitGTK reports a made-up name instead of the real one,
// so there only the time of the frames protects.
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|basic render/i;

/** The picture to draw: its size and the room kept clear, in its own pixels. */
export interface IslandView {
  width: number;
  height: number;
  pad: Padding;
  isNight: boolean;
  /** How far the island is turned from the way it stands, in radians. */
  yaw?: number;
}

type Uniforms = (name: string) => WebGLUniformLocation | null;

const SAMPLERS = ['V', 'P', 'S', 'FS_'];

const toProgram = (gl: WebGL2RenderingContext, program: WebGLProgram) => {
  const at: Uniforms = (name) => gl.getUniformLocation(program, name);

  gl.useProgram(program);
  SAMPLERS.forEach((name, unit) => gl.uniform1i(at(name), unit));

  return { program, at };
};

const createTexture = (
  gl: WebGL2RenderingContext,
  unit: number,
  kind: GLenum,
  filter: GLenum,
): WebGLTexture => {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(kind, texture);

  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
    gl.texParameteri(kind, name, filter);
  }

  return texture;
};

const clampToEdge = (gl: WebGL2RenderingContext, kind: GLenum): void => {
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(kind, name, gl.CLAMP_TO_EDGE);
  }
};

/** The blocks of the island and the state of its columns. */
const setupGrid = (gl: WebGL2RenderingContext): void => {
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  createTexture(gl, 0, gl.TEXTURE_3D, gl.NEAREST);
  gl.texStorage3D(
    gl.TEXTURE_3D,
    1,
    gl.R8UI,
    ISLAND_WIDTH,
    ISLAND_DEPTH,
    ISLAND_HEIGHT,
  );
  createTexture(gl, 1, gl.TEXTURE_2D, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ISLAND_WIDTH, ISLAND_DEPTH);
};

/** A failed allocation throws nothing by itself, and the picture would come out empty. */
const assertComplete = (gl: WebGL2RenderingContext): void => {
  if (
    gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE &&
    !gl.isContextLost()
  ) {
    throw new Error('Could not allocate a buffer for the island');
  }
};

/** A layer of depth for every ray of the sun. */
const createShadows = (gl: WebGL2RenderingContext, size: number) => {
  const maps = createTexture(gl, 2, gl.TEXTURE_2D_ARRAY, gl.LINEAR);
  clampToEdge(gl, gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(
    gl.TEXTURE_2D_ARRAY,
    gl.TEXTURE_COMPARE_MODE,
    gl.COMPARE_REF_TO_TEXTURE,
  );
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.texStorage3D(
    gl.TEXTURE_2D_ARRAY,
    1,
    gl.DEPTH_COMPONENT24,
    size,
    size,
    SHADOW_VIEWS.length,
  );

  return { maps, frame: gl.createFramebuffer(), size };
};

const setupFloor = (gl: WebGL2RenderingContext) => {
  const picture = createTexture(gl, 3, gl.TEXTURE_2D, gl.LINEAR);
  clampToEdge(gl, gl.TEXTURE_2D);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, FLOOR_SIZE, FLOOR_SIZE);

  const frame = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    picture,
    0,
  );
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(
    gl.RENDERBUFFER,
    gl.DEPTH_COMPONENT16,
    FLOOR_SIZE,
    FLOOR_SIZE,
  );
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_ATTACHMENT,
    gl.RENDERBUFFER,
    depth,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  return { frame };
};

/** Resolves the samples of the picture onto the canvas. */
const copyToCanvas = (
  gl: WebGL2RenderingContext,
  frame: WebGLFramebuffer,
  { width, height }: IslandView,
): void => {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  // WebKitGTK does not count a blit as drawing: without a clear the canvas stays empty.
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.blitFramebuffer(
    0,
    0,
    width,
    height,
    0,
    0,
    width,
    height,
    gl.COLOR_BUFFER_BIT,
    gl.NEAREST,
  );
};

/** The multisampled buffers of the picture. */
const createTarget = (
  gl: WebGL2RenderingContext,
  { width, height }: IslandView,
  wanted: number,
) => {
  const frame = gl.createFramebuffer();
  const color = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  const samples = Math.min(wanted, gl.getParameter(gl.MAX_SAMPLES) as number);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);

  for (const [buffer, format, attachment] of [
    [color, gl.RGBA8, gl.COLOR_ATTACHMENT0],
    [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
  ] as const) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorageMultisample(
      gl.RENDERBUFFER,
      samples,
      format,
      width,
      height,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      attachment,
      gl.RENDERBUFFER,
      buffer,
    );
  }

  return { frame, color, depth };
};

interface LitScene {
  scene: IslandScene;
  shadows: ReturnType<typeof createShadows>;
  faces: IslandFaces;
}

export const setupIsland = (gl: WebGL2RenderingContext) => {
  const faces = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(faces);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribDivisor(0, 1);

  setupGrid(gl);

  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );

  return {
    isSoftware: SOFTWARE_RENDERER.test(renderer),
    /** The scene the blocks and shadow maps on the GPU are of, if any was drawn. */
    lit: undefined as LitScene | undefined,
    /** The scene the shadow on the page is of. */
    floored: undefined as IslandScene | undefined,
    faces,
    buffer,
    body: toProgram(
      gl,
      createProgram(gl, getFaceVertexShader(false), FACE_FRAGMENT_SHADER),
    ),
    shadowPass: toProgram(
      gl,
      createProgram(gl, getFaceVertexShader(true), DEPTH_FRAGMENT_SHADER),
    ),
    floorCopy: toProgram(
      gl,
      createProgram(gl, getFaceVertexShader(true), FLOOR_COPY_FRAGMENT_SHADER),
    ),
    floor: toProgram(gl, createFullscreenProgram(gl, FLOOR_FRAGMENT_SHADER)),
    floorShadow: setupFloor(gl),
  };
};

export type IslandResources = ReturnType<typeof setupIsland>;

/** Draws the sides that are turned to `eye`, the viewer or the sun. */
const drawFaces = (
  gl: WebGL2RenderingContext,
  { sides }: IslandFaces,
  eye: Point3,
): void => {
  FACE_NORMALS.forEach((normal, side) => {
    const { start, count } = sides[side] as IslandFaces['sides'][number];

    if (!count || dot(normal, eye) <= 0) {
      return;
    }

    gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_BYTE, 4, start * 4);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  });
};

const upload = (
  gl: WebGL2RenderingContext,
  { buffer }: IslandResources,
  scene: IslandScene,
  faces: IslandFaces,
): void => {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, faces.data, gl.DYNAMIC_DRAW);
  gl.activeTexture(gl.TEXTURE0);
  gl.texSubImage3D(
    gl.TEXTURE_3D,
    0,
    0,
    0,
    0,
    ISLAND_WIDTH,
    ISLAND_DEPTH,
    ISLAND_HEIGHT,
    gl.RED_INTEGER,
    gl.UNSIGNED_BYTE,
    scene.voxels,
  );
  gl.activeTexture(gl.TEXTURE1);
  gl.texSubImage2D(
    gl.TEXTURE_2D,
    0,
    0,
    0,
    ISLAND_WIDTH,
    ISLAND_DEPTH,
    gl.RGBA,
    gl.FLOAT,
    scene.columns,
  );
};

const drawShadows = (
  gl: WebGL2RenderingContext,
  { shadowPass }: IslandResources,
  shadows: ReturnType<typeof createShadows>,
  faces: IslandFaces,
): void => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadows.frame);
  gl.viewport(0, 0, shadows.size, shadows.size);
  gl.useProgram(shadowPass.program);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(1.5, 2);

  SHADOW_VIEWS.forEach(({ ray, write }, layer) => {
    gl.framebufferTextureLayer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      shadows.maps,
      0,
      layer,
    );

    if (layer === 0) {
      assertComplete(gl);
    }

    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(shadowPass.at('M'), false, write);
    drawFaces(gl, faces, ray);
  });

  gl.disable(gl.POLYGON_OFFSET_FILL);
};

/**
 * The shadow on the page: the island flattened onto the floor from many points of the sun,
 * the copies added up. Seven rays would show gaps between the copies.
 */
const drawFloorShadow = (
  gl: WebGL2RenderingContext,
  { floorShadow, floorCopy }: IslandResources,
  faces: IslandFaces,
): void => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, floorShadow.frame);
  gl.viewport(0, 0, FLOOR_SIZE, FLOOR_SIZE);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(floorCopy.program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);

  for (const { ray, write } of FLOOR_VIEWS) {
    gl.uniformMatrix4fv(floorCopy.at('M'), false, write);
    drawFaces(gl, faces, ray);
  }

  gl.disable(gl.BLEND);
};

/** Into the bound framebuffer. */
const drawView = (
  gl: WebGL2RenderingContext,
  resources: IslandResources,
  scene: IslandScene,
  faces: IslandFaces,
  view: IslandView,
): void => {
  const { floor, body } = resources;
  const { width, height, pad, isNight, yaw } = view;
  const camera = getCamera(width, height, pad, yaw);
  const night = isNight ? 1 : 0;

  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // The floor is one triangle under everything.
  gl.useProgram(floor.program);
  gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(null);
  gl.uniform2f(floor.at('size'), width, height);
  gl.uniform2f(floor.at('mid'), ...camera.middle);
  gl.uniform3f(floor.at('cx'), ...camera.right);
  gl.uniform3f(floor.at('cy'), ...camera.up);
  gl.uniform3f(floor.at('cz'), ...camera.toViewer);
  gl.uniform1f(floor.at('unit'), camera.scale);
  gl.uniform1f(floor.at('night'), night);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindVertexArray(resources.faces);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(body.program);
  SHADOW_VIEWS.forEach(({ read }, ray) => {
    gl.uniformMatrix4fv(body.at(`SM[${ray}]`), false, read);
  });
  gl.uniformMatrix4fv(body.at('M'), false, camera.matrix);
  gl.uniform3f(body.at('sun'), ...SUN_DIRECTION);
  gl.uniform3f(body.at('cz'), ...camera.toViewer);
  gl.uniform1f(body.at('unit'), camera.scale);
  gl.uniform1f(body.at('night'), night);
  gl.uniform1fv(
    body.at('on'),
    scene.glow.map((glow) => glow * night),
  );
  gl.uniform1fv(body.at('dead'), scene.dead);
  gl.uniform3fv(body.at('C'), scene.colors);
  gl.uniform4fv(body.at('L'), scene.lamps);
  gl.uniform1i(body.at('nL'), scene.lampCount);
  drawFaces(gl, faces, camera.toViewer);
};

/**
 * The big buffers of a picture: a shadow map per ray and the samples. Kept for as long as
 * pictures of one size follow each other, and freed after.
 */
export const createIslandBuffers = (
  gl: WebGL2RenderingContext,
  view: IslandView,
  { samples, shadowSize }: IslandDetail = FULL_DETAIL,
) => ({
  shadows: createShadows(gl, shadowSize),
  target: createTarget(gl, view, samples),
  width: view.width,
  height: view.height,
});

export type IslandBuffers = ReturnType<typeof createIslandBuffers>;

export const deleteIslandBuffers = (
  gl: WebGL2RenderingContext,
  { shadows, target }: IslandBuffers,
): void => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteTexture(shadows.maps);
  gl.deleteFramebuffer(shadows.frame);
  gl.deleteFramebuffer(target.frame);
  gl.deleteRenderbuffer(target.color);
  gl.deleteRenderbuffer(target.depth);
};

/**
 * Draws a scene onto the canvas of the context, which takes the size of the view. The shadow
 * on the page may be left as it was drawn last (`isFloorDrawn`).
 */
export const paintIsland = (
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  resources: IslandResources,
  { shadows, target }: IslandBuffers,
  scene: IslandScene,
  view: IslandView,
  isFloorDrawn = true,
): void => {
  const { width, height } = view;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  gl.bindVertexArray(resources.faces);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  // Another picture may have been drawn in between, with maps of its own.
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, shadows.maps);

  // A turn shows one scene from many sides: the sun stays with the island, so the blocks
  // and their shadows are as they were.
  const isLit =
    resources.lit?.scene === scene && resources.lit.shadows === shadows;
  const faces = isLit ? resources.lit!.faces : pickFaces(scene);

  if (isLit) {
    gl.bindBuffer(gl.ARRAY_BUFFER, resources.buffer);
  } else {
    upload(gl, resources, scene, faces);
    drawShadows(gl, resources, shadows, faces);
    resources.lit = { scene, shadows, faces };
  }

  if (isFloorDrawn && resources.floored !== scene) {
    drawFloorShadow(gl, resources, faces);
    resources.floored = scene;
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
  assertComplete(gl);
  drawView(gl, resources, scene, faces, view);
  copyToCanvas(gl, target.frame, view);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

/** Draws one picture: nothing is held while it stands. */
export const drawIsland = (
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  resources: IslandResources,
  scene: IslandScene,
  view: IslandView,
): void => {
  const buffers = createIslandBuffers(gl, view);

  // A failed draw must not keep the buffers: the next island would have even less memory.
  try {
    paintIsland(gl, canvas, resources, buffers, scene, view);
  } finally {
    deleteIslandBuffers(gl, buffers);
  }
};
