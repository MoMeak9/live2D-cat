// Every skin (skins.js) shares this rig and replaces its texture.
const modelUrl = new URL('./assets/model/YellowCat.model3.json', import.meta.url)
const coreUrl = new URL('./vendor/live2dcubismcore.min.js', import.meta.url)
const vertexSource = `
  attribute vec2 a_position;
  attribute vec2 a_uv;
  uniform vec2 u_scale;
  uniform vec2 u_offset;
  varying vec2 v_uv;
  void main() {
    gl_Position = vec4(a_position * u_scale + u_offset, 0.0, 1.0);
    v_uv = vec2(a_uv.x, 1.0 - a_uv.y);
  }
`
// The eye map's green channel holds the pupils. A skin with irises stores
// 0.35 for the iris rim, 0.5 for the iris and 1 for the pupil; a solid pupil
// is 1 throughout and draws in ink when the iris colours are ink too.
const fragmentSource = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 v_uv;
  uniform sampler2D u_texture;
  uniform sampler2D u_eyeMap;
  uniform vec2 u_eyeShift;
  uniform float u_blink;
  uniform float u_opacity;
  uniform vec3 u_iris;
  uniform vec3 u_irisRim;
  uniform float u_glint;
  void main() {
    vec4 cel = texture2D(u_texture, v_uv);
    bool leftEye = v_uv.x < 0.495;
    float along = (v_uv.x - (leftEye ? 0.317 : 0.668)) / (leftEye ? 0.153 : 0.148);
    float t = clamp(along, -1.0, 1.0);
    float crease = (leftEye ? 0.393 : 0.369) + 0.022 * (1.0 - t * t)
      - (leftEye ? 0.004 : 0.016) * t;
    float distanceToLid = abs(v_uv.y - crease);
    float squeeze = max(0.08, 1.0 - u_blink);
    vec2 eyeUv = vec2(v_uv.x, crease + (v_uv.y - crease) / squeeze);
    vec3 eyeShape = texture2D(u_eyeMap, eyeUv).rgb;
    vec2 pupilUv = eyeUv - u_eyeShift;
    float pupil = texture2D(u_eyeMap, pupilUv).g;
    float iris = smoothstep(0.1, 0.25, pupil);
    float irisRim = iris * (1.0 - smoothstep(0.4, 0.47, pupil));
    float core = smoothstep(0.65, 0.85, pupil);
    // Two catchlights ride on each pupil, in rig pixels from its centre.
    vec2 fromCentre = pupilUv * vec2(1025.0, 1280.0)
      - (leftEye ? vec2(357.0, 518.0) : vec2(659.0, 505.0));
    float glint = max(1.0 - smoothstep(13.5, 16.5, length(fromCentre - vec2(-31.0, -25.0))),
      1.0 - smoothstep(5.0, 7.5, length(fromCentre - vec2(31.0, 42.0)))) * iris * u_glint;
    float closed = smoothstep(0.78, 0.96, u_blink);
    float lidWidth = mix(0.0019, 0.0049, 1.0 - pow(abs(t), 3.0));
    float lid = (1.0 - smoothstep(lidWidth - 0.0016, lidWidth + 0.0016, distanceToLid))
      * (1.0 - smoothstep(0.95, 1.0, abs(along)));
    float rim = mix(eyeShape.b, lid, closed);
    float sclera = eyeShape.r * (1.0 - closed);
    vec3 white = vec3(0.989, 0.985, 0.977);
    vec3 ink = vec3(0.035, 0.024, 0.024);
    vec3 eye = mix(white, mix(u_iris, u_irisRim, irisRim), iris);
    eye = mix(mix(eye, ink, core), white, glint);
    vec3 rimmed = mix(cel.rgb, ink * cel.a, rim);
    gl_FragColor = vec4(mix(rimmed, eye * cel.a, sclera), cel.a) * u_opacity;
  }
`

async function loadCore() {
  if (!globalThis.Live2DCubismCore) await loadCoreScript()
  const core = globalThis.Live2DCubismCore
  const deadline = performance.now() + 3000
  // Core publishes its JavaScript API before it finishes initializing WebAssembly.
  while (performance.now() < deadline) {
    try {
      if (core.Version.csmGetVersion() > 0) return core
    } catch {
      // The native functions are not available until WebAssembly is initialized.
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('Cubism Core did not initialize')
}

function loadCoreScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = coreUrl.href
    script.onload = resolve
    script.onerror = () => reject(new Error('Cubism Core could not be loaded'))
    document.head.append(script)
  })
}

async function getAsset(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Missing asset: ${url.pathname}`)
  return response
}

function loadImage(url) {
  const image = new Image()
  image.src = url.href
  return image.decode().then(() => image)
}

function compile(gl, kind, source) {
  const shader = gl.createShader(kind)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader))
  }
  return shader
}

function prepareProgram(gl) {
  const program = gl.createProgram()
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource)
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program))
  }
  gl.useProgram(program)
  return {
    position: gl.getAttribLocation(program, 'a_position'),
    uv: gl.getAttribLocation(program, 'a_uv'),
    scale: gl.getUniformLocation(program, 'u_scale'),
    offset: gl.getUniformLocation(program, 'u_offset'),
    texture: gl.getUniformLocation(program, 'u_texture'),
    eyeMap: gl.getUniformLocation(program, 'u_eyeMap'),
    eyeShift: gl.getUniformLocation(program, 'u_eyeShift'),
    blink: gl.getUniformLocation(program, 'u_blink'),
    opacity: gl.getUniformLocation(program, 'u_opacity'),
    iris: gl.getUniformLocation(program, 'u_iris'),
    irisRim: gl.getUniformLocation(program, 'u_irisRim'),
    glint: gl.getUniformLocation(program, 'u_glint'),
  }
}

function uploadTexture(gl, texture, image) {
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
}

function createTexture(gl, image) {
  const texture = gl.createTexture()
  uploadTexture(gl, texture, image)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

function createBuffer(gl, target, data, usage) {
  const buffer = gl.createBuffer()
  gl.bindBuffer(target, buffer)
  gl.bufferData(target, data, usage)
  return buffer
}

function bindAttribute(gl, buffer, location) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(location)
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0)
}

function bindParameter(parameters, id) {
  const index = parameters.ids.indexOf(id)
  if (index < 0) throw new Error(`Missing Cubism parameter: ${id}`)
  const min = parameters.minimumValues[index]
  const max = parameters.maximumValues[index]
  return (value) => {
    parameters.values[index] = Math.max(min, Math.min(max, value))
  }
}

// The skin's body texture and eye map. Skin paths are relative to app/.
function loadSkin(skin) {
  return Promise.all([
    loadImage(new URL(skin.texture, import.meta.url)),
    loadImage(new URL(skin.gaze, import.meta.url)),
  ])
}

export async function createCatModel(canvas, initialSkin) {
  const corePromise = loadCore()
  const manifestPromise = getAsset(modelUrl).then((response) => response.json())
  const [core, { FileReferences: files }] = await Promise.all([corePromise, manifestPromise])
  if (files.Textures.length !== 1) throw new Error('The cat rig must use a single texture')
  const [bytes, [skinTexture, gazeMap]] = await Promise.all([
    getAsset(new URL(files.Moc, modelUrl)).then((response) => response.arrayBuffer()),
    loadSkin(initialSkin),
  ])

  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) throw new Error('WebGL is unavailable')
  const moc = core.Moc.fromArrayBuffer(bytes)
  if (!moc) throw new Error('Could not read the cat Cubism model')
  const model = core.Model.fromMoc(moc)
  if (!model) {
    moc._release()
    throw new Error('Could not initialize the cat Cubism model')
  }

  try {
    const { drawables, canvasinfo, parameters } = model
    const locations = prepareProgram(gl)
    const textures = [createTexture(gl, skinTexture)]
    gl.activeTexture(gl.TEXTURE1)
    const eyeMap = createTexture(gl, gazeMap)
    gl.uniform1i(locations.eyeMap, 1)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(locations.texture, 0)
    function useEyes({ iris, irisRim, glint }) {
      gl.uniform3fv(locations.iris, iris)
      gl.uniform3fv(locations.irisRim, irisRim)
      gl.uniform1f(locations.glint, glint)
    }
    useEyes(initialSkin.eyes)
    let skinRequest = 0
    const meshes = drawables.vertexPositions.map((vertices, index) => ({
      position: createBuffer(gl, gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW),
      uv: createBuffer(gl, gl.ARRAY_BUFFER, drawables.vertexUvs[index], gl.STATIC_DRAW),
      indices: createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, drawables.indices[index], gl.STATIC_DRAW),
      texture: textures[drawables.textureIndices[index]],
      count: drawables.indexCounts[index],
      index,
    }))
    const angleX = bindParameter(parameters, 'ParamAngleX')
    const angleY = bindParameter(parameters, 'ParamAngleY')
    const angleZ = bindParameter(parameters, 'ParamAngleZ')
    const leanBody = bindParameter(parameters, 'ParamBodyLean')
    const shiftBody = bindParameter(parameters, 'ParamBodyShift')
    const breathe = bindParameter(parameters, 'ParamBreath')
    const moveTail = bindParameter(parameters, 'ParamTail')

    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)

    return {
      // Swaps in another skin's textures once they have loaded. A later call
      // wins over one that is still loading.
      async setSkin(skin) {
        const request = ++skinRequest
        const [texture, gaze] = await loadSkin(skin)
        if (request !== skinRequest || gl.isContextLost()) return false
        gl.activeTexture(gl.TEXTURE1)
        uploadTexture(gl, eyeMap, gaze)
        gl.activeTexture(gl.TEXTURE0)
        uploadTexture(gl, textures[0], texture)
        useEyes(skin.eyes)
        return true
      },
      draw({ breath, headX, headY, tilt, blink, eyeX, eyeY, tail, bodyLean = 0, bodyShift = 0 }) {
        if (gl.isContextLost()) throw new Error('The Cubism WebGL context was lost')
        angleX(headX)
        angleY(headY)
        angleZ(tilt)
        leanBody(bodyLean)
        shiftBody(bodyShift)
        breathe(breath)
        moveTail(tail)
        model.update()

        const { width, height } = canvas
        const { CanvasWidth, CanvasHeight, CanvasOriginX, CanvasOriginY, PixelsPerUnit } = canvasinfo
        const fit = Math.min(width / CanvasWidth, height / CanvasHeight)
        gl.viewport(0, 0, width, height)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.uniform2f(locations.scale, 2 * fit * PixelsPerUnit / width, 2 * fit * PixelsPerUnit / height)
        gl.uniform2f(locations.offset,
          2 * fit * (CanvasOriginX - CanvasWidth / 2) / width,
          2 * fit * (CanvasHeight / 2 - CanvasOriginY) / height)
        const diagonal = Math.max(1, Math.hypot(eyeX, eyeY))
        gl.uniform2f(locations.eyeShift,
          46 * eyeX / (CanvasWidth * diagonal),
          (eyeY < 0 ? 22 : 28) * eyeY / (CanvasHeight * diagonal))
        gl.uniform1f(locations.blink, blink)

        const orders = model.getRenderOrders()
        meshes.sort((a, b) => orders[a.index] - orders[b.index])
        for (const mesh of meshes) {
          const opacity = drawables.opacities[mesh.index]
          if (opacity <= 0) continue
          bindAttribute(gl, mesh.position, locations.position)
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, drawables.vertexPositions[mesh.index])
          bindAttribute(gl, mesh.uv, locations.uv)
          gl.uniform1f(locations.opacity, opacity)
          gl.bindTexture(gl.TEXTURE_2D, mesh.texture)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices)
          gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
        }
        drawables.resetDynamicFlags()
      },
    }
  } catch (error) {
    model.release()
    moc._release()
    throw error
  }
}
