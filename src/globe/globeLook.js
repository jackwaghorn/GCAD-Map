import {
  ShaderMaterial, MeshBasicMaterial, Mesh, SphereGeometry, PlaneGeometry,
  Color, Vector3, BackSide,
} from 'three'

export function createGlobeMaterial(texture, style, rimColor) {
  return new ShaderMaterial({
    uniforms: {
      map: { value: texture },
      rimColor: { value: new Color(rimColor) },
      rimStrength: { value: style.rimStrength },
      rimPower: { value: style.rimPower },
      shade: { value: style.shade },
      lightDir: { value: new Vector3(-0.55, 0.65, 0.5).normalize() },
    },
    vertexShader:`
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader:`
      uniform sampler2D map;
      uniform vec3 rimColor;
      uniform float rimStrength;
      uniform float rimPower;
      uniform float shade;
      uniform vec3 lightDir;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 base = texture2D(map, vUv).rgb;
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(-vViewPos);
        float facing = clamp(dot(n, v), 0.0, 1.0);
        float rim = pow(1.0 - facing, rimPower);
        float light = dot(n, lightDir) * 0.5 + 0.5;
        vec3 col = base * (1.0 - shade * (1.0 - light) * 2.0);
        col = mix(col, rimColor, rim * rimStrength);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}

export function createOutline(style, color) {
  const mesh = new Mesh(
    new SphereGeometry(1, 96, 64),
    new MeshBasicMaterial({
      color,
      side: BackSide,
      transparent: style.outlineOpacity < 1,
      opacity: style.outlineOpacity,
    })
  )
  mesh.visible = style.outlinePx > 0
  return mesh
}

export function createHalo(style, color) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(color) },
      edge: { value: 1 },
      size: { value: style.haloSize },
      opacity: { value: style.haloOpacity },
    },
    vertexShader:`
      varying vec2 vPos;
      void main() {
        vPos = (modelMatrix * vec4(position, 1.0)).xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 0.0, 1.0);
      }
    `,
    fragmentShader:`
      uniform vec3 color;
      uniform float edge;
      uniform float size;
      uniform float opacity;
      varying vec2 vPos;
      void main() {
        float t = (length(vPos) - edge) / (edge * size);
        float a = pow(clamp(1.0 - t, 0.0, 1.0), 2.4) * opacity;
        gl_FragColor = vec4(color, a);
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.visible = style.haloOpacity > 0
  return mesh
}

export function fitLook({ outline, halo, style, cameraDistance, diameterPx }) {
  const d = cameraDistance
  const edge = d / Math.sqrt(d * d - 1)
  outline.scale.setScalar(1 + (style.outlinePx * 2) / diameterPx)
  halo.material.uniforms.edge.value = edge
  halo.scale.setScalar(edge * (1 + style.haloSize) * 1.02)
}
