const modelUrl = new URL('./assets/model/Siamese.model3.json', import.meta.url)
const coreUrl = new URL('./vendor/live2dcubismcore.min.js', import.meta.url)
const pawArtUrl = new URL('./assets/siamese-paws.png', import.meta.url)
const pawLayoutUrl = new URL('./assets/siamese-paws.json', import.meta.url)
const pawAnchorId = 'ArtMeshPawAnchors'
const sourceTextureHeight = 1024
const pawSprites = { resting: 0, curl: 1, reach: 2, planted: 3, extended: 4 }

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
const fragmentSource = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_texture;
  uniform float u_opacity;
  uniform float u_poseWeight;
  uniform float u_nextPoseOffset;
  void main() {
    vec4 color = texture2D(u_texture, v_uv);
    if (u_poseWeight > 0.0) {
      vec4 next = texture2D(u_texture, v_uv + vec2(u_nextPoseOffset, 0.0));
      color = mix(color, next, u_poseWeight);
    }
    gl_FragColor = color * u_opacity;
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
    opacity: gl.getUniformLocation(program, 'u_opacity'),
    poseWeight: gl.getUniformLocation(program, 'u_poseWeight'),
    nextPoseOffset: gl.getUniformLocation(program, 'u_nextPoseOffset'),
  }
}

function createTexture(gl, image) {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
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

function easePose(value, start, end) {
  const progress = Math.max(0, Math.min(1, (value - start) / (end - start)))
  return progress * progress * (3 - 2 * progress)
}

function selectPawFrames(action, lift, reach) {
  const { resting, curl, reach: shortReach, planted, extended } = pawSprites
  if (action === 'typing') {
    return [resting, planted, easePose(reach, 0.12, 0.73)]
  }
  if (reach >= 0.72) return [shortReach, extended, easePose(reach, 0.72, 0.94)]
  if (reach >= 0.29) return [curl, shortReach, easePose(reach, 0.29, 0.53)]
  return [resting, curl, easePose(Math.max(lift, reach * 1.9), 0.18, 0.49)]
}

function createPawRenderer(gl, locations, image, layout) {
  const { cellSize, pivot: [pivotX, pivotY], toeCenters } = layout
  const frameCount = image.naturalWidth / cellSize
  const positions = new Float32Array(8)
  const uvs = new Float32Array(8)
  const positionBuffer = createBuffer(gl, gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW)
  const uvBuffer = createBuffer(gl, gl.ARRAY_BUFFER, uvs, gl.DYNAMIC_DRAW)
  const indexBuffer = createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array([0, 1, 2, 1, 3, 2]), gl.STATIC_DRAW)
  const texture = createTexture(gl, image)
  const corners = [
    [-pivotX, pivotY],
    [cellSize - pivotX, pivotY],
    [-pivotX, pivotY - cellSize],
    [cellSize - pivotX, pivotY - cellSize],
  ]

  return (anchors, side, action, lift, reach) => {
    const [from, to, blend] = selectPawFrames(action, lift, reach)
    const typing = action === 'typing'
    const frame = (typing ? blend >= 1 : blend >= 0.5) ? to : from
    uvs.set([frame, 0, frame + 1, 0, frame, 1, frame + 1, 1])
    const shoulder = side * 2
    const tangent = (side + 2) * 2
    const anchorX = anchors[shoulder]
    const anchorY = anchors[shoulder + 1]
    const direction = side === 0 ? 1 : -1
    const chestAngle = Math.atan2(anchors[tangent] - anchorX, anchorY - anchors[tangent + 1])
    let angle = chestAngle + direction * lift * (typing ? 0.11 : 0.035)
    let xOffset = direction * (typing ? 0.002 * reach - 0.009 * lift : 0)
    let yOffset = typing ? (65 * lift - 5 * reach) / sourceTextureHeight : lift * 0.011

    if (!typing) {
      // Use one drawing at a time. The toe follows a continuous path across
      // drawing changes, with only rotation and translation of the art.
      const [fromX, fromY] = toeCenters[side][from]
      const [toX, toY] = toeCenters[side][to]
      const [frameX, frameY] = toeCenters[side][frame]
      const sourceX = frameX - pivotX
      const sourceY = pivotY - frameY
      const targetX = fromX + (toX - fromX) * blend - pivotX
      const targetY = pivotY - fromY - (toY - fromY) * blend
      const toeAngle = Math.atan2(targetY, targetX)
      const distance = Math.hypot(targetX, targetY) - Math.hypot(sourceX, sourceY)
      xOffset += distance * Math.cos(toeAngle + angle) / sourceTextureHeight
      yOffset += distance * Math.sin(toeAngle + angle) / sourceTextureHeight
      angle += toeAngle - Math.atan2(sourceY, sourceX)
    }

    const cosine = Math.cos(angle)
    const sine = Math.sin(angle)
    for (let vertex = 0; vertex < corners.length; vertex++) {
      const [x, y] = corners[vertex]
      const offset = vertex * 2
      positions[offset] = anchorX + xOffset + (x * cosine - y * sine) / sourceTextureHeight
      positions[offset + 1] = anchorY + yOffset + (x * sine + y * cosine) / sourceTextureHeight
      uvs[offset] /= frameCount
      uvs[offset + 1] = 1 - (side + uvs[offset + 1]) / 2
    }

    bindAttribute(gl, positionBuffer, locations.position)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, positions)
    bindAttribute(gl, uvBuffer, locations.uv)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, uvs)
    gl.uniform1f(locations.opacity, 1)
    gl.uniform1f(locations.poseWeight, typing && blend < 1 ? blend : 0)
    gl.uniform1f(locations.nextPoseOffset, (to - from) / frameCount)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
  }
}

export async function createCatModel(canvas) {
  const corePromise = loadCore()
  const manifestPromise = getAsset(modelUrl).then((response) => response.json())
  const [core, { FileReferences: files }] = await Promise.all([corePromise, manifestPromise])
  const [bytes, images, pawImage, pawLayout] = await Promise.all([
    getAsset(new URL(files.Moc, modelUrl)).then((response) => response.arrayBuffer()),
    Promise.all(files.Textures.map((file) => loadImage(new URL(file, modelUrl)))),
    loadImage(pawArtUrl),
    getAsset(pawLayoutUrl).then((response) => response.json()),
  ])

  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) throw new Error('WebGL is unavailable')
  const moc = core.Moc.fromArrayBuffer(bytes)
  if (!moc) throw new Error('Could not read the Siamese Cubism model')
  const model = core.Model.fromMoc(moc)
  if (!model) {
    moc._release()
    throw new Error('Could not initialize the Siamese Cubism model')
  }

  try {
    const { drawables, canvasinfo, parameters } = model
    const locations = prepareProgram(gl)
    const textures = images.map((image) => createTexture(gl, image))
    const anchorIndex = drawables.ids.indexOf(pawAnchorId)
    if (anchorIndex < 0) throw new Error('Missing forepaw anchors')
    const drawPaw = createPawRenderer(gl, locations, pawImage, pawLayout)
    const meshes = drawables.vertexPositions.map((vertices, index) => index === anchorIndex ? null : ({
      position: createBuffer(gl, gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW),
      uv: createBuffer(gl, gl.ARRAY_BUFFER, drawables.vertexUvs[index], gl.STATIC_DRAW),
      indices: createBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, drawables.indices[index], gl.STATIC_DRAW),
      texture: textures[drawables.textureIndices[index]],
      count: drawables.indexCounts[index],
      index,
    })).filter(Boolean)
    const angleX = bindParameter(parameters, 'ParamAngleX')
    const angleY = bindParameter(parameters, 'ParamAngleY')
    const angleZ = bindParameter(parameters, 'ParamAngleZ')
    const leanBody = bindParameter(parameters, 'ParamBodyLean')
    const breathe = bindParameter(parameters, 'ParamBreath')
    const closeEyes = bindParameter(parameters, 'ParamEyeBlink')
    const lookX = bindParameter(parameters, 'ParamEyeBallX')
    const lookY = bindParameter(parameters, 'ParamEyeBallY')
    const moveTail = bindParameter(parameters, 'ParamTail')
    const showCleanBody = bindParameter(parameters, 'ParamPawOverlay')

    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)

    return {
      draw({ breath, headX, headY, tilt, blink, eyeX, eyeY, tail, pawLeft, pawRight,
        pawReachLeft = 0, pawReachRight = 0, bodyLean = 0, pawOverlay = 0, pawAction = 'rest' }) {
        if (gl.isContextLost()) throw new Error('The Cubism WebGL context was lost')
        angleX(headX)
        angleY(headY)
        angleZ(tilt)
        leanBody(bodyLean)
        breathe(breath)
        closeEyes(blink)
        lookX(eyeX)
        lookY(eyeY)
        moveTail(tail)
        const hasAnimatedPaws = pawOverlay >= 0.5
          && Math.max(pawLeft, pawRight, pawReachLeft, pawReachRight) > 0.025
        showCleanBody(Number(hasAnimatedPaws))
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

        gl.uniform1f(locations.poseWeight, 0)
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
        if (hasAnimatedPaws) {
          const anchorPositions = drawables.vertexPositions[anchorIndex]
          drawPaw(anchorPositions, 0, pawAction, pawLeft, pawReachLeft)
          drawPaw(anchorPositions, 1, pawAction, pawRight, pawReachRight)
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
