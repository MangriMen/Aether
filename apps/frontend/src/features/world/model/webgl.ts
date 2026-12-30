/** One triangle over the whole canvas, made from the vertex index alone. */
const FULLSCREEN_VERTEX_SHADER = `#version 300 es
void main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0,1);}`;

const compile = (
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  type: GLenum,
  source: string,
): void => {
  const shader = gl.createShader(type);

  if (!shader) {
    throw new Error('Could not create a shader');
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader did not compile');
  }

  gl.attachShader(program, shader);
};

export const createProgram = (
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram => {
  const program = gl.createProgram();

  compile(gl, program, gl.VERTEX_SHADER, vertexSource);
  compile(gl, program, gl.FRAGMENT_SHADER, fragmentSource);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'Program did not link');
  }

  return program;
};

/** A program that runs the fragment shader on every pixel of the viewport. */
export const createFullscreenProgram = (
  gl: WebGL2RenderingContext,
  fragmentSource: string,
): WebGLProgram => createProgram(gl, FULLSCREEN_VERTEX_SHADER, fragmentSource);
