/**
 * Zen Pigment — Studio-Grade WebGL2 Acrylic Fluid & Swirl Engine
 *
 * Lossless TypeScript migration from verified `chroma-atelier` (`play-zen.html` / `fluidSim.js`).
 * Renders thick, creamy, glossy acrylic paint pools with dome height normals,
 * dramatic high-contrast spiral marble ribbons during stirring, warm speckled
 * Shino ceramic bowl interior glaze, and smooth Kubelka-Munk subtractive convergence.
 *
 * Designed to output to either a DOM canvas or an offscreen 512×512 canvas bound
 * directly to a Three.js `THREE.CanvasTexture` on `liquid_disc.glb`.
 */

import type { RGBTuple } from '../core/colorEngine.ts';

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Injects thick volumetric acrylic blobs that push existing pools radially outward
const SPLAT_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec3 uColor;
uniform float uPush;

void main() {
  vec2 delta = vUv - uCenter;
  float dist = length(delta);

  // Smooth viscous outward push so concentric pools form cleanly
  vec2 dir = dist > 0.0001 ? delta / dist : vec2(0.0);
  float pushAmount = exp(-dist * dist / (uRadius * uRadius * 3.2)) * uPush;
  vec2 sampleUv = vUv - dir * pushAmount;

  vec2 fromCenter = sampleUv - vec2(0.5);
  float rCup = length(fromCenter);
  if (rCup > 0.488) {
    sampleUv = vec2(0.5) + normalize(fromCenter) * 0.488;
  }

  vec4 prev = texture(uTex, sampleUv);

  // Crisp glossy acrylic puddle edge
  float edge = smoothstep(uRadius * 1.08, uRadius * 0.62, dist);
  float dome = smoothstep(uRadius * 1.12, 0.0, dist);

  float newAlpha = clamp(max(prev.a, edge) + dome * 0.12, 0.0, 1.0);
  vec3 mixedCol = prev.a < 0.03
    ? uColor
    : mix(prev.rgb, uColor, clamp(edge * 0.96, 0.0, 1.0));

  fragColor = vec4(mixedCol, newAlpha);
}
`;

// High-contrast spiral marble advection that stretches crisp acrylic ribbons before blending
const SWIRL_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uStickPos;
uniform vec2 uStickVel;
uniform float uSwirlStrength;
uniform float uDiffuse;
uniform vec3 uTargetColor;
uniform float uConverge;
uniform float uTime;

vec2 curlField(vec2 p, float t) {
  float a = sin(p.y * 16.0 + t * 1.8) * cos(p.x * 13.0 - t * 1.5);
  float b = cos(p.x * 16.0 + t * 1.6) * sin(p.y * 13.0 + t * 2.0);
  return vec2(a, b);
}

void main() {
  vec2 p = vUv - vec2(0.5);
  float r = length(p);
  float wallDamp = smoothstep(0.495, 0.34, r);

  // 1. Sharp wake drag behind the wooden stir stick
  vec2 toStick = vUv - uStickPos;
  float dStick = length(toStick);
  float stickMask = exp(-dStick * dStick / 0.018);
  vec2 stickTangent = vec2(-toStick.y, toStick.x);
  vec2 velStick = uStickVel * stickMask * 1.65 + stickTangent * stickMask * uSwirlStrength * 0.65;

  // 2. Differential angular velocity (faster in mid-ring, slower at wall -> crisp spirals!)
  vec2 cupTangent = vec2(-p.y, p.x);
  float spiralProfile = sin(clamp(r / 0.48, 0.0, 1.0) * 3.14159);
  vec2 velCup = cupTangent * uSwirlStrength * (0.22 + 0.72 * spiralProfile);

  // 3. Viscous filament curl
  vec2 velCurl = curlField(vUv, uTime) * uSwirlStrength * 0.014 * wallDamp;

  vec2 srcUv = vUv - (velStick + velCup + velCurl) * wallDamp;
  vec2 srcP = srcUv - vec2(0.5);
  float srcR = length(srcP);
  if (srcR > 0.49) {
    srcUv = vec2(0.5) + normalize(srcP) * 0.49;
  }

  vec4 c0 = texture(uTex, srcUv);

  // Very light diffusion early on so marble ribbons stay sharp and photographic
  float px = (1.0 / 512.0) * (1.0 + uDiffuse * 2.4);
  vec4 c1 = texture(uTex, srcUv + vec2(px, 0.0));
  vec4 c2 = texture(uTex, srcUv - vec2(px, 0.0));
  vec4 c3 = texture(uTex, srcUv + vec2(0.0, px));
  vec4 c4 = texture(uTex, srcUv - vec2(0.0, px));
  vec4 blurred = (c0 * 4.5 + c1 + c2 + c3 + c4) / 8.5;

  vec4 result = mix(c0, blurred, uDiffuse);

  // Smoothly coat cup floor as stirring fills the basin
  float spreadAlpha = max(result.a, smoothstep(0.495, 0.42, r) * min(1.0, result.a + uConverge * 2.2));
  if (spreadAlpha > 0.01) {
    result.rgb = mix(result.rgb, uTargetColor, uConverge);
    result.a = spreadAlpha;
  }

  fragColor = result;
}
`;

// Studio-lit glossy acrylic surface with warm speckled ceramic interior glaze,
// impasto normal lighting, meniscus shadow & overhead studio softbox reflections
const DISPLAY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform float uTime;
uniform float uRipple;
uniform vec2 uRipplePos;
uniform vec2 uStickPos;
uniform float uStickActive;
uniform vec3 uCeramicBase;

void main() {
  vec2 p = vUv - vec2(0.5);
  float r = length(p);
  if (r > 0.496) discard;

  // Warm hand-thrown speckled ceramic interior glaze (from play-zen.html)
  float speckle = fract(sin(dot(floor(vUv * 180.0), vec2(12.9898, 78.233))) * 43758.5453) * 0.035;
  vec3 ceramic = uCeramicBase - speckle + sin(r * 160.0) * 0.008;
  // Deep interior ambient occlusion near ceramic wall
  ceramic *= smoothstep(0.52, 0.16, r) * 0.48 + 0.54;

  // Concentric liquid ripple on drop impact
  vec2 dRip = vUv - uRipplePos;
  float distRip = length(dRip);
  float wave = sin(distRip * 52.0 - uTime * 18.0) * exp(-distRip * 7.0) * uRipple;
  vec2 sampleUv = vUv + (distRip > 0.001 ? normalize(dRip) * wave * 0.007 : vec2(0.0));

  vec4 paint = texture(uTex, sampleUv);

  // Impasto height-field normal estimation from thickness + color boundaries
  float eps = 1.0 / 256.0;
  vec4 tL = texture(uTex, sampleUv - vec2(eps, 0.0));
  vec4 tR = texture(uTex, sampleUv + vec2(eps, 0.0));
  vec4 tD = texture(uTex, sampleUv - vec2(0.0, eps));
  vec4 tU = texture(uTex, sampleUv + vec2(0.0, eps));

  float lL = dot(tL.rgb, vec3(0.299, 0.587, 0.114));
  float lR = dot(tR.rgb, vec3(0.299, 0.587, 0.114));
  float lD = dot(tD.rgb, vec3(0.299, 0.587, 0.114));
  float lU = dot(tU.rgb, vec3(0.299, 0.587, 0.114));

  vec2 grad = vec2(
    (tL.a - tR.a) * 3.1 + (lL - lR) * 0.48,
    (tD.a - tU.a) * 3.1 + (lD - lU) * 0.48
  );

  // Liquid meniscus curvature near ceramic wall
  grad += p * smoothstep(0.32, 0.495, r) * 1.65;

  if (distRip > 0.001) {
    grad += normalize(dRip) * cos(distRip * 52.0 - uTime * 18.0) * exp(-distRip * 7.0) * uRipple * 0.65;
  }

  vec3 N = normalize(vec3(grad.x, grad.y, 1.0));
  vec3 L1 = normalize(vec3(-0.42, 0.65, 0.88));
  vec3 L2 = normalize(vec3(0.55, -0.35, 0.72));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // Color-true impasto shading: flat liquid center stays ~1.00x exact Kubelka-Munk sRGB
  // so 100% matched paint matches the top Washi swatch card identically.
  float nDotL = dot(N, L1);
  float flatN = dot(vec3(0.0, 0.0, 1.0), L1);
  float diff = clamp(1.0 + (nDotL - flatN) * 0.42, 0.84, 1.08);

  // Crisp glossy wet-paint speculars only along impasto ridges & meniscus (zero milky haze!)
  float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 88.0) * 0.36;
  float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 48.0) * 0.11;

  // Tight subtle rim glint in upper-left quadrant instead of broad white wash
  float glint = smoothstep(0.11, 0.02, length((p - vec2(-0.18, 0.19)) * vec2(0.9, 1.5))) * 0.09;

  vec3 wetPaint = paint.rgb * diff + vec3(spec1 + spec2 + glint);

  // Delicate meniscus occlusion right against the ceramic wall (outer 8% only)
  float rimShadow = smoothstep(0.496, 0.435, r) * 0.15 + 0.85;
  wetPaint *= rimShadow;

  if (uStickActive > 0.5) {
    float dS = length(vUv - uStickPos);
    wetPaint *= 1.0 - smoothstep(0.055, 0.012, dS) * 0.22;
  }

  vec3 finalCol = mix(ceramic, wetPaint, smoothstep(0.06, 0.34, paint.a));
  float alpha = smoothstep(0.496, 0.489, r);
  fragColor = vec4(finalCol, alpha);
}
`;

interface FBOHandle {
  readonly tex: WebGLTexture;
  readonly fbo: WebGLFramebuffer;
}

interface SplatUniforms {
  readonly uTex: WebGLUniformLocation | null;
  readonly uCenter: WebGLUniformLocation | null;
  readonly uRadius: WebGLUniformLocation | null;
  readonly uColor: WebGLUniformLocation | null;
  readonly uPush: WebGLUniformLocation | null;
}

interface SwirlUniforms {
  readonly uTex: WebGLUniformLocation | null;
  readonly uStickPos: WebGLUniformLocation | null;
  readonly uStickVel: WebGLUniformLocation | null;
  readonly uSwirlStrength: WebGLUniformLocation | null;
  readonly uDiffuse: WebGLUniformLocation | null;
  readonly uTargetColor: WebGLUniformLocation | null;
  readonly uConverge: WebGLUniformLocation | null;
  readonly uTime: WebGLUniformLocation | null;
}

interface DisplayUniforms {
  readonly uTex: WebGLUniformLocation | null;
  readonly uTime: WebGLUniformLocation | null;
  readonly uRipple: WebGLUniformLocation | null;
  readonly uRipplePos: WebGLUniformLocation | null;
  readonly uStickPos: WebGLUniformLocation | null;
  readonly uStickActive: WebGLUniformLocation | null;
  readonly uCeramicBase: WebGLUniformLocation | null;
}

export interface StepSwirlParams {
  readonly stickX: number;
  readonly stickY: number;
  readonly velX: number;
  readonly velY: number;
  readonly strength: number;
  readonly targetRgb: Readonly<RGBTuple>;
  readonly converge: number;
  readonly diffuse?: number;
}

/** Default warm Shino ceramic glaze base [0.84, 0.80, 0.73] matching `play-zen.html`. */
export const SHINO_CERAMIC_BASE: readonly [number, number, number] = [0.84, 0.8, 0.73];

export class FluidSim {
  public readonly canvas: HTMLCanvasElement;
  public readonly size: number;

  private readonly gl: WebGL2RenderingContext;
  private vao!: WebGLVertexArrayObject;
  private vbo!: WebGLBuffer;
  private progSplat!: WebGLProgram;
  private progSwirl!: WebGLProgram;
  private progDisplay!: WebGLProgram;

  private splatUniforms!: SplatUniforms;
  private swirlUniforms!: SwirlUniforms;
  private displayUniforms!: DisplayUniforms;

  private readFBO!: FBOHandle;
  private writeFBO!: FBOHandle;

  private time = 0;
  private ripple = 0;
  private ripplePos: [number, number] = [0.5, 0.5];
  private stickPos: [number, number] = [0.5, 0.5];
  private stickActive = 0;
  private ceramicBase: [number, number, number] = [...SHINO_CERAMIC_BASE];
  private dirty = true;

  constructor(canvas?: HTMLCanvasElement, size = 512) {
    this.size = size;
    if (canvas) {
      this.canvas = canvas;
    } else {
      const offscreen = document.createElement('canvas');
      offscreen.width = size;
      offscreen.height = size;
      this.canvas = offscreen;
    }

    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL2 is required for FluidSim.');
    }
    this.gl = gl;
    this.initGL();
  }

  public getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  /**
   * Adjust empty ceramic floor glaze tint when switching vessel skins
   * (e.g., Shino, Kuro Raku, Celadon, Kintsugi).
   */
  public setCeramicBase(r: number, g: number, b: number): void {
    this.ceramicBase = [r, g, b];
    this.dirty = true;
  }

  /**
   * Trigger a surface ripple without depositing paint (used on `stickLift` final drop).
   */
  public triggerRipple(nx: number, ny: number, strength = 0.35): void {
    this.ripple = Math.min(1.0, this.ripple + strength);
    this.ripplePos = [nx, ny];
    this.dirty = true;
  }

  public clear(): void {
    const gl = this.gl;
    for (const f of [this.readFBO, this.writeFBO]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
      gl.viewport(0, 0, this.size, this.size);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.ripple = 0;
    this.dirty = true;
  }

  public splat(
    nx: number,
    ny: number,
    rgb255: Readonly<RGBTuple>,
    radius = 0.095,
    push = 0.026
  ): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.writeFBO.fbo);
    gl.viewport(0, 0, this.size, this.size);
    gl.useProgram(this.progSplat);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.readFBO.tex);
    gl.uniform1i(this.splatUniforms.uTex, 0);
    gl.uniform2f(this.splatUniforms.uCenter, nx, ny);
    gl.uniform1f(this.splatUniforms.uRadius, radius);
    gl.uniform3f(
      this.splatUniforms.uColor,
      rgb255[0] / 255,
      rgb255[1] / 255,
      rgb255[2] / 255
    );
    gl.uniform1f(this.splatUniforms.uPush, push);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.swap();

    this.ripple = Math.min(1.0, this.ripple + 0.62);
    this.ripplePos = [nx, ny];
    this.dirty = true;
  }

  public stepSwirl({
    stickX,
    stickY,
    velX,
    velY,
    strength,
    targetRgb,
    converge,
    diffuse = 0.06,
  }: StepSwirlParams): void {
    const gl = this.gl;
    this.stickPos = [stickX, stickY];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.writeFBO.fbo);
    gl.viewport(0, 0, this.size, this.size);
    gl.useProgram(this.progSwirl);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.readFBO.tex);
    gl.uniform1i(this.swirlUniforms.uTex, 0);
    gl.uniform2f(this.swirlUniforms.uStickPos, stickX, stickY);
    gl.uniform2f(this.swirlUniforms.uStickVel, velX, velY);
    gl.uniform1f(this.swirlUniforms.uSwirlStrength, strength);
    gl.uniform1f(this.swirlUniforms.uDiffuse, diffuse);
    gl.uniform3f(
      this.swirlUniforms.uTargetColor,
      targetRgb[0] / 255,
      targetRgb[1] / 255,
      targetRgb[2] / 255
    );
    gl.uniform1f(this.swirlUniforms.uConverge, converge);
    gl.uniform1f(this.swirlUniforms.uTime, this.time);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.swap();
    this.dirty = true;
  }

  /**
   * Render composite fluid surface onto the canvas (frame-rate independent via `dt`).
   * Returns `true` when new pixels were rendered so Three.js only uploads `CanvasTexture`
   * when needed (zero idle cross-context `texImage2D` overhead on Chromebooks/Safari).
   */
  public render(dt: number, stickActive = false): boolean {
    this.time += dt;
    const nextStick = stickActive ? 1.0 : 0.0;
    const hadRipple = this.ripple > 0.001;
    if (hadRipple) {
      this.ripple = Math.max(0, this.ripple - dt * 2.1);
      this.dirty = true;
    }
    if (nextStick !== this.stickActive) {
      this.stickActive = nextStick;
      this.dirty = true;
    }
    if (!this.dirty) {
      return false;
    }
    this.dirty = false;

    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(this.progDisplay);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.readFBO.tex);
    gl.uniform1i(this.displayUniforms.uTex, 0);
    gl.uniform1f(this.displayUniforms.uTime, this.time);
    gl.uniform1f(this.displayUniforms.uRipple, this.ripple);
    gl.uniform2f(
      this.displayUniforms.uRipplePos,
      this.ripplePos[0],
      this.ripplePos[1]
    );
    gl.uniform2f(
      this.displayUniforms.uStickPos,
      this.stickPos[0],
      this.stickPos[1]
    );
    gl.uniform1f(this.displayUniforms.uStickActive, this.stickActive);
    gl.uniform3f(
      this.displayUniforms.uCeramicBase,
      this.ceramicBase[0],
      this.ceramicBase[1],
      this.ceramicBase[2]
    );

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  public dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.readFBO.tex);
    gl.deleteFramebuffer(this.readFBO.fbo);
    gl.deleteTexture(this.writeFBO.tex);
    gl.deleteFramebuffer(this.writeFBO.fbo);
    gl.deleteProgram(this.progSplat);
    gl.deleteProgram(this.progSwirl);
    gl.deleteProgram(this.progDisplay);
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
  }

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error('Failed to create WebGL2 shader.');
    }
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error(log);
    }
    return shader;
  }

  private createProgram(fragSrc: string): WebGLProgram {
    const gl = this.gl;
    const program = gl.createProgram();
    if (!program) {
      throw new Error('Failed to create WebGL2 program.');
    }
    const vs = this.compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compile(gl.FRAGMENT_SHADER, fragSrc);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? 'Unknown program link error';
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      throw new Error(log);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return program;
  }

  private createFBO(): FBOHandle {
    const gl = this.gl;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      throw new Error('Failed to allocate WebGL2 FBO resources.');
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      this.size,
      this.size,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0
    );
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return { tex, fbo };
  }

  private initGL(): void {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) {
      throw new Error('Failed to create WebGL2 VAO/VBO.');
    }
    this.vao = vao;
    this.vbo = vbo;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    this.progSplat = this.createProgram(SPLAT_FRAG);
    this.progSwirl = this.createProgram(SWIRL_FRAG);
    this.progDisplay = this.createProgram(DISPLAY_FRAG);

    const loc = gl.getAttribLocation(this.progDisplay, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.splatUniforms = {
      uTex: gl.getUniformLocation(this.progSplat, 'uTex'),
      uCenter: gl.getUniformLocation(this.progSplat, 'uCenter'),
      uRadius: gl.getUniformLocation(this.progSplat, 'uRadius'),
      uColor: gl.getUniformLocation(this.progSplat, 'uColor'),
      uPush: gl.getUniformLocation(this.progSplat, 'uPush'),
    };

    this.swirlUniforms = {
      uTex: gl.getUniformLocation(this.progSwirl, 'uTex'),
      uStickPos: gl.getUniformLocation(this.progSwirl, 'uStickPos'),
      uStickVel: gl.getUniformLocation(this.progSwirl, 'uStickVel'),
      uSwirlStrength: gl.getUniformLocation(this.progSwirl, 'uSwirlStrength'),
      uDiffuse: gl.getUniformLocation(this.progSwirl, 'uDiffuse'),
      uTargetColor: gl.getUniformLocation(this.progSwirl, 'uTargetColor'),
      uConverge: gl.getUniformLocation(this.progSwirl, 'uConverge'),
      uTime: gl.getUniformLocation(this.progSwirl, 'uTime'),
    };

    this.displayUniforms = {
      uTex: gl.getUniformLocation(this.progDisplay, 'uTex'),
      uTime: gl.getUniformLocation(this.progDisplay, 'uTime'),
      uRipple: gl.getUniformLocation(this.progDisplay, 'uRipple'),
      uRipplePos: gl.getUniformLocation(this.progDisplay, 'uRipplePos'),
      uStickPos: gl.getUniformLocation(this.progDisplay, 'uStickPos'),
      uStickActive: gl.getUniformLocation(this.progDisplay, 'uStickActive'),
      uCeramicBase: gl.getUniformLocation(this.progDisplay, 'uCeramicBase'),
    };

    this.readFBO = this.createFBO();
    this.writeFBO = this.createFBO();
  }

  private swap(): void {
    const tmp = this.readFBO;
    this.readFBO = this.writeFBO;
    this.writeFBO = tmp;
  }
}
