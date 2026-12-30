import type { Rgb } from './color';

import { CUBE_AIR } from './cubeFlight';
import { CUBE_VOLUME } from './cubeGrid';
import {
  buildCube,
  getCubeDetail,
  getCubePixels,
  getFlyingBlocks,
  type CubeMoment,
  type CubeRequest,
  type FlyingBlock,
} from './cubePicture';
import { CUBE_FRAGMENT_SHADER } from './cubeShader';
import { createFullscreenProgram, isSoftwareRenderer } from './webgl';

// The cube is drawn this many times wider and scaled down: its edges come out smooth.
export const SUPERSAMPLING = 2;

export const setupCube = (gl: WebGL2RenderingContext) => {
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
    isSoftware: isSoftwareRenderer(gl),
    px: gl.getUniformLocation(program, 'px'),
    night: gl.getUniformLocation(program, 'night'),
    tx: gl.getUniformLocation(program, 'tx'),
    outline: gl.getUniformLocation(program, 'LC'),
    airCount: gl.getUniformLocation(program, 'na'),
    airPlaces: gl.getUniformLocation(program, 'FA'),
    airColors: gl.getUniformLocation(program, 'FC'),
  };
};

export type CubeUniforms = ReturnType<typeof setupCube>;

const toShaderColor = ([red, green, blue]: Rgb) =>
  [red / 255, green / 255, blue / 255] as const;

const setAir = (
  gl: WebGL2RenderingContext,
  uniforms: CubeUniforms,
  blocks: readonly FlyingBlock[],
): void => {
  const flying = blocks.slice(0, CUBE_AIR);
  gl.uniform1i(uniforms.airCount, flying.length);

  if (flying.length) {
    gl.uniform4fv(
      uniforms.airPlaces,
      flying.flatMap(({ cell, height }) => [...cell, height]),
    );
    gl.uniform3fv(
      uniforms.airColors,
      flying.flatMap(({ color }) => [...toShaderColor(color)]),
    );
  }
};

/**
 * Draws a cube at the bottom left of the canvas of the context, `supersampling` times as wide
 * as the picture, and tells how wide that is.
 */
export const drawCube = (
  gl: WebGL2RenderingContext,
  source: HTMLCanvasElement,
  uniforms: CubeUniforms,
  request: CubeRequest,
  moment?: CubeMoment,
  supersampling = SUPERSAMPLING,
): number => {
  const width = getCubePixels(request) * supersampling;
  const { voxels, outline } = buildCube(request, moment);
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
  setAir(gl, uniforms, moment ? getFlyingBlocks(request, moment) : []);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  return width;
};
