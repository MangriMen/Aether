import type { Rgb } from '../model/color';

import { CUBE_VOLUME } from '../model/cubeGrid';
import {
  buildCube,
  getCubeDetail,
  getCubeKey,
  getCubePixels,
  type CubeRequest,
} from '../model/cubePicture';
import { CUBE_FRAGMENT_SHADER } from '../model/cubeShader';
import { createFullscreenProgram } from '../model/webgl';
import { copyPicture, createPictureRenderer } from './createPictureRenderer';

// 32 MB of pictures: hundreds of the usual size.
const MAX_CACHED_PIXELS = 8_000_000;
// The cube is drawn this many times wider and scaled down: its edges come out smooth.
const SUPERSAMPLING = 2;

const setupCube = (gl: WebGL2RenderingContext) => {
  const program = createFullscreenProgram(gl, CUBE_FRAGMENT_SHADER);
  gl.useProgram(program);

  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());

  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
    gl.texParameteri(gl.TEXTURE_3D, filter, gl.NEAREST);
  }

  gl.texStorage3D(
    gl.TEXTURE_3D,
    1,
    gl.RGBA8,
    CUBE_VOLUME,
    CUBE_VOLUME,
    CUBE_VOLUME,
  );

  return {
    px: gl.getUniformLocation(program, 'px'),
    night: gl.getUniformLocation(program, 'night'),
    tx: gl.getUniformLocation(program, 'tx'),
    outline: gl.getUniformLocation(program, 'LC'),
  };
};

const toShaderColor = ([red, green, blue]: Rgb) =>
  [red / 255, green / 255, blue / 255] as const;

const renderCube = (
  gl: WebGL2RenderingContext,
  source: HTMLCanvasElement,
  uniforms: ReturnType<typeof setupCube>,
  request: CubeRequest,
): HTMLCanvasElement => {
  const pixels = getCubePixels(request);
  const width = pixels * SUPERSAMPLING;
  const { voxels, outline } = buildCube(request);
  const { texture, outlineWidth } = getCubeDetail(request.size);

  // Only grows: a canvas of another size is a new drawing buffer. A new canvas is wider than
  // it is high, so both sides are asked.
  if (source.width < width || source.height < width) {
    source.width = width;
    source.height = width;
  }

  gl.viewport(0, 0, width, width);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.texSubImage3D(
    gl.TEXTURE_3D,
    0,
    0,
    0,
    0,
    CUBE_VOLUME,
    CUBE_VOLUME,
    CUBE_VOLUME,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    voxels,
  );
  gl.uniform4f(
    uniforms.outline,
    ...toShaderColor(outline ?? [0, 0, 0]),
    outline ? (width / request.size) * outlineWidth : 0,
  );
  gl.uniform1f(uniforms.px, width);
  gl.uniform1f(uniforms.night, request.isNight ? 1 : 0);
  gl.uniform1f(uniforms.tx, texture);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // The viewport is at the bottom of the canvas.
  return copyPicture(
    source,
    [0, source.height - width, width, width],
    pixels,
    pixels,
  );
};

const createCubeRenderer = () =>
  createPictureRenderer({
    maxPixels: MAX_CACHED_PIXELS,
    getKey: getCubeKey,
    // An install changes all the time: its frames would push everything else out.
    isKept: (request: CubeRequest) => request.state !== 'installing',
    setup: setupCube,
    render: renderCube,
  });

let renderer: ReturnType<typeof createCubeRenderer> | undefined;

/** The one renderer of the cubes: the browser limits how many WebGL contexts there are. */
export const useCubeRenderer = () => (renderer ??= createCubeRenderer());
