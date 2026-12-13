import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

export const sun = new T.Vector3(0.047, 0.128, -0.9907).normalize()
export const panorama = new T.TextureLoader().load('/senja.webp')
panorama.wrapS = T.RepeatWrapping
export const skyGLSL = `
uniform sampler2D panorama;
uniform vec3 sun;
vec3 skySample(vec3 d) {
  vec2 uv = vec2(atan(d.x, -d.z)/6.283185 + .5, (asin(clamp(d.y,-1.,1.))+.25)/1.85);
  vec3 c = texture2D(panorama, uv).rgb;
  return c*c*(.54+c*c*.48)*vec3(1.12,.90,.94);
}
`

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy,0.,1.);
}`

function target(depthBuffer = false) {
  return new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer })
}

export class View {
  renderer = new T.WebGLRenderer({ powerPreference: 'high-performance', alpha: false })
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(58, 1, 0.08, 6900)
  private frame = target(true)
  private bright = target()
  private blur = target()
  private clock = { value: 0 }
  private post = {
    world: { value: this.frame.texture },
    glow: { value: this.blur.texture },
    time: this.clock,
    light: { value: new T.Vector3() },
    boost: { value: 0 },
    flash: { value: 0 },
    aspect: { value: 1 },
  }
  private extract = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: { world: this.post.world },
      vertexShader,
      fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D world;
      void main(){
        vec2 px=1./vec2(textureSize(world,0));
        vec3 c = vec3(0.);
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec3 a = texture2D(world,vUv+px*vec2(float(i),float(j))*1.35).rgb;
          float hdr=max(max(a.r,a.g),a.b);
          c+=a*smoothstep(1.03,2.,hdr);
        }
        gl_FragColor=vec4(c/9.,1.);
      }`,
    }),
  )
  private spread = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: { bright: { value: this.bright.texture } },
      vertexShader,
      fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D bright;
      void main(){
        vec2 px=1./vec2(textureSize(bright,0));
        vec3 c=texture2D(bright,vUv).rgb*3.;
        for (int i=1;i<=16;i++){
          float a=float(i)*2.39996;
          c+=texture2D(bright,vUv+px*vec2(cos(a),sin(a))*float(i)*.42).rgb;
        }
        gl_FragColor=vec4(c/19.,1.);
      }`,
    }),
  )
  private grade = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: this.post,
      vertexShader,
      fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D world,glow;
      uniform vec3 light;
      uniform float boost, flash, aspect, time;
      float hash(float p){return fract(sin(p)*4374.456);}
      void main(){
        vec2 uv=vUv;
        vec2 p=uv-.5;
        float r=length(p);
        vec3 c=texture2D(world,uv).rgb;
        vec3 b=texture2D(glow,uv).rgb;
        c+=b*.52;
        if(light.z>0.){
          vec2 dir=light.xy-uv;
          float fade=max(0.,1.-length(dir));
          vec3 rays=vec3(0.);
          float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          for(int i=0;i<9;i++){
            float k=(float(i)+offset)*.09;
            rays+=texture2D(glow,clamp(uv+dir*k,.001,.999)).rgb*(1.-k);
          }
          c+=rays*.034*fade*vec3(1.,.64,.38);
        }
        if(boost>0.01){
          float angle=atan(p.y,p.x*aspect)*210.;
          float id=floor(angle);
          float line=smoothstep(.39,.5,abs(fract(angle)-.5));
          float streak=fract(r*.93-time*(.9+1.6*hash(id))+hash(id+4.));
          c+=boost*(.65*line+.12)*smoothstep(.19,.57,r)*step(.62,hash(id))*pow(1.-streak,4.)*vec3(.48,.8,1.);
        }
        c*=1.-.36*pow(r*1.5,2.);
        c+=flash*vec3(1.,.53,.20);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.24,.64,.12))), gl_FragColor.rgb,1.13);
        gl_FragColor.rgb+=vec3(.023,.022,.045)-gl_FragColor.rgb*.028;
        gl_FragColor.rgb+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)*.014;
      }`,
    }),
  )
  private sky = new T.Mesh(
    new T.SphereGeometry(5900, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { panorama: { value: panorama }, sun: { value: sun }, time: this.clock },
      vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 vDir;
      uniform float time;
      ${skyGLSL}
      void main(){
        vec3 d=normalize(vDir);
        float r=length(d-sun);
        d.x+=sin(time*.034)*.023*smoothstep(.02,.17,d.y);
        vec3 c=skySample(normalize(d));
        c+=vec3(1.,.385,.035)*(.38*exp(-r*3.)+2.45*exp(-r*22.));
        c+=vec3(5.,4.3,2.8)*(1.-smoothstep(.042,.043,r));
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
  constructor() {
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.domElement.id = 'world'
    document.body.prepend(this.renderer.domElement)
    this.scene.add(this.sky)
    this.sky.renderOrder = 10
    this.camera.rotation.order = 'YXZ'
    this.resize()
  }
  resize(scale = 1) {
    const w = innerWidth,
      h = innerHeight
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(3700000 / (w * h))) * scale
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h)
    const size = this.renderer.getDrawingBufferSize(new T.Vector2())
    this.frame.setSize(size.x, size.y)
    this.frame.samples =
      this.renderer.extensions.has('EXT_color_buffer_float') && scale > 0.98 && ratio <= 1.55 ? 4 : 0
    this.bright.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4))
    this.blur.setSize(this.bright.width, this.bright.height)
    this.post.aspect.value = this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
  draw(time: number, speed: number, flash: number) {
    const { renderer, camera, post } = this
    camera.updateMatrixWorld()
    this.sky.position.copy(camera.position)
    post.light.value.copy(sun).transformDirection(camera.matrixWorldInverse)
    const vis = -post.light.value.z
    post.light.value.applyMatrix4(camera.projectionMatrix).multiplyScalar(0.5).addScalar(0.5).z = vis
    this.clock.value = time
    post.boost.value = speed
    post.flash.value = flash
    renderer.setRenderTarget(this.frame)
    renderer.render(this.scene, camera)
    renderer.setRenderTarget(this.bright)
    this.extract.render(renderer)
    renderer.setRenderTarget(this.blur)
    this.spread.render(renderer)
    renderer.setRenderTarget(null)
    this.grade.render(renderer)
  }
}
