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
import { createDrawQueue } from '../model/drawQueue';
import { createPictureCache } from '../model/pictureCache';
import { createFullscreenProgram } from '../model/webgl';
import { createWebglContext } from './createWebglContext';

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

const getContext2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('Could not get a 2D canvas');
  }

  return context;
};

/** A square canvas of this width, cleared. */
const resize = (canvas: HTMLCanvasElement, width: number): void => {
  canvas.width = width;
  canvas.height = width;
};

const toShaderColor = ([red, green, blue]: Rgb) =>
  [red / 255, green / 255, blue / 255] as const;

const createCubeRenderer = () => {
  const cache = createPictureCache<HTMLCanvasElement>(MAX_CACHED_PIXELS);
  const queue = createDrawQueue<HTMLCanvasElement>();
  const context = createWebglContext({
    setup: setupCube,
    onLost: cache.clear,
  });

  const render = (request: CubeRequest): HTMLCanvasElement | undefined =>
    context.draw((gl, source, uniforms) => {
      const pixels = getCubePixels(request);
      const width = pixels * SUPERSAMPLING;
      const { voxels, outline } = buildCube(request);
      const { texture, outlineWidth } = getCubeDetail(request.size);

      // Only grows: a canvas of another size is a new drawing buffer. A new canvas is wider
      // than it is high, so both sides are asked.
      if (source.width < width || source.height < width) {
        resize(source, width);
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

      const picture = document.createElement('canvas');
      resize(picture, pixels);
      const target = getContext2d(picture);
      target.imageSmoothingQuality = 'high';
      // The viewport is at the bottom of the canvas.
      target.drawImage(
        source,
        0,
        source.height - width,
        width,
        width,
        0,
        0,
        pixels,
        pixels,
      );

      return picture;
    });

  const show = (target: HTMLCanvasElement, picture: HTMLCanvasElement) => {
    resize(target, picture.width);
    getContext2d(target).drawImage(picture, 0, 0);
  };

  /**
   * Puts the cube on the canvas: at once when it is already drawn, else in one of the next
   * frames.
   */
  const paint = (
    target: HTMLCanvasElement,
    request: CubeRequest,
    onError: (err: unknown) => void,
  ): void => {
    const key = getCubeKey(request);
    // An install changes all the time: its frames would push everything else out.
    const isKept = request.state !== 'installing';
    const kept = cache.get(key);

    try {
      if (kept) {
        queue.remove(target);
        show(target, kept);

        return;
      }
    } catch (err: unknown) {
      onError(err);

      return;
    }

    queue.add(target, () => {
      try {
        // Another cube of the queue may have drawn the same picture.
        const picture = cache.get(key) ?? render(request);

        if (picture) {
          if (isKept) {
            cache.set(key, picture);
          }

          show(target, picture);
        }
      } catch (err: unknown) {
        onError(err);
      }
    });
  };

  return {
    isAvailable: context.isAvailable,
    paint,
    cancel: queue.remove,
  };
};

let renderer: ReturnType<typeof createCubeRenderer> | undefined;

/** The one renderer of the app: the browser limits how many WebGL contexts there are. */
export const useCubeRenderer = () => (renderer ??= createCubeRenderer());
