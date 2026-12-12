interface Frame {
  image: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

const vertex = `
attribute vec2 aCenter;
attribute vec2 aCorner;
uniform vec2 uViewport;
uniform vec4 uRect;
uniform vec2 uGrid;
uniform float uEdge;
uniform float uVelocity;
varying vec2 vUv;
varying float vAlpha;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 center = uRect.xy + aCenter * uRect.zw;
  float side = center.x < uViewport.x * .5 ? -1. : 1.;
  float distance = min(center.x, uViewport.x - center.x);
  float seed = hash(aCenter);
  float scatter = 1. - smoothstep(-20., uEdge * (.72 + seed * .28), distance);
  float amount = scatter * scatter;
  float angle = (seed - .5) * 3.8 * amount;
  mat2 rotation = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  vec2 corner = aCorner * (uRect.zw / uGrid) * (1. - amount * .58);
  corner.x *= cos(amount * (seed + .4));
  vec2 offset = vec2(side * (18. + seed * 300.), (hash(aCenter.yx + 4.) - .5) * 180.);
  vec2 position = center + rotation * corner + offset * amount;
  position.x += uVelocity * amount * 7.;
  gl_Position = vec4(position.x / uViewport.x * 2. - 1., 1. - position.y / uViewport.y * 2., 0., 1.);
  vUv = aCenter + aCorner / uGrid;
  vAlpha = (1. - amount * .68) * smoothstep(-80., 8., distance);
}`;
const fragment = `
precision mediump float;
uniform sampler2D uImage;
varying vec2 vUv;
varying float vAlpha;
void main() { vec4 color = texture2D(uImage, vUv); gl_FragColor = vec4(color.rgb, color.a * vAlpha); }
`;

/** Draw tiles on the GPU; each visible image needs one draw call and no per-frame DOM measurement. */
export function createDisintegratingImages(canvas: HTMLCanvasElement, tileSize: number, edgeWidth: number) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false, depth: false });
  if (!gl) return undefined;
  const textures = new Map<string, WebGLTexture>();
  const meshes = new Map<string, { buffer: WebGLBuffer; count: number }>();
  const shaders: WebGLShader[] = [];
  let program: WebGLProgram | null = null;
  const destroy = () => {
    textures.forEach(texture => gl.deleteTexture(texture));
    meshes.forEach(({ buffer }) => gl.deleteBuffer(buffer));
    shaders.forEach(shader => gl.deleteShader(shader));
    if (program) gl.deleteProgram(program);
    textures.clear(); meshes.clear(); shaders.length = 0;
  };
  try {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('Shader unavailable');
      shaders.push(shader);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Shader compilation failed');
      return shader;
    };
    program = gl.createProgram();
    if (!program) throw new Error('WebGL program unavailable');
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader linking failed');
    const center = gl.getAttribLocation(program, 'aCenter');
    const corner = gl.getAttribLocation(program, 'aCorner');
    const uniform = Object.fromEntries(['Viewport', 'Rect', 'Grid', 'Edge', 'Velocity', 'Image'].map(name => [name, gl.getUniformLocation(program!, 'u' + name)]));
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const textureFor = (image: HTMLImageElement) => {
      const key = image.currentSrc || image.src;
      const cached = textures.get(key);
      if (cached) return cached;
      if (!image.complete || !image.naturalWidth) { image.loading = 'eager'; return undefined; }
      const texture = gl.createTexture();
      if (!texture) return undefined;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      textures.set(key, texture);
      return texture;
    };
    const meshFor = (columns: number, rows: number) => {
      const key = `${columns}:${rows}`;
      const cached = meshes.get(key);
      if (cached) return cached;
      const points: number[] = [];
      const corners = [[-.5, -.5], [.5, -.5], [-.5, .5], [-.5, .5], [.5, -.5], [.5, .5]];
      for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
        for (const [cx, cy] of corners) points.push((x + .5) / columns, (y + .5) / rows, cx, cy);
      }
      const buffer = gl.createBuffer();
      if (!buffer) throw new Error('Vertex buffer unavailable');
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
      const mesh = { buffer, count: points.length / 4 };
      meshes.set(key, mesh);
      return mesh;
    };
    return {
      destroy,
      draw(frames: Frame[], width: number, height: number, velocity: number) {
        if (gl.isContextLost()) throw new Error('WebGL context lost');
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const pixelW = Math.round(width * dpr), pixelH = Math.round(height * dpr);
        if (canvas.width !== pixelW || canvas.height !== pixelH) { canvas.width = pixelW; canvas.height = pixelH; }
        gl.viewport(0, 0, pixelW, pixelH);
        gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(program);
        gl.uniform2f(uniform.Viewport, width, height);
        gl.uniform1f(uniform.Edge, Math.min(edgeWidth, width * .25));
        gl.uniform1f(uniform.Velocity, Math.max(-3, Math.min(3, velocity)));
        gl.uniform1i(uniform.Image, 0); gl.activeTexture(gl.TEXTURE0);
        const drawn = new Set<HTMLImageElement>();
        for (const frame of frames) {
          if (frame.x + frame.width < -120 || frame.x > width + 120) continue;
          const image = textureFor(frame.image);
          if (!image) continue;
          const columns = Math.max(1, Math.round(frame.width / tileSize));
          const rows = Math.max(1, Math.round(frame.height / tileSize));
          const mesh = meshFor(columns, rows);
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
          gl.enableVertexAttribArray(center); gl.vertexAttribPointer(center, 2, gl.FLOAT, false, 16, 0);
          gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 16, 8);
          gl.bindTexture(gl.TEXTURE_2D, image);
          gl.uniform4f(uniform.Rect, frame.x, frame.y, frame.width, frame.height);
          gl.uniform2f(uniform.Grid, columns, rows);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
          drawn.add(frame.image);
        }
        return drawn;
      },
    };
  } catch {
    destroy();
    return undefined;
  }
}
