import * as THREE from "three";

/** One particle system for steam, bubbles, smoke, drops, dye clouds and sparks. */
export interface Puff {
  pos: THREE.Vector3; vel: THREE.Vector3; life: number; size: number; grow?: number; alpha: number;
  color?: THREE.ColorRepresentation; kind: "soft" | "bubble" | "drop" | "spark"; gravity?: number; sway?: number;
  /** Dies when it rises (bubbles) or falls (drops) past this height. */
  limitY?: number;
  /** Bubbles: seconds they rest at the surface as froth before they burst. */
  froth?: number;
}
interface Live extends Puff { age: number; seed: number; r: number; g: number; b: number }
const KIND = { soft: 0, bubble: 1, drop: 2, spark: 3 };
const MAX = 420;
const colour = new THREE.Color();

export class Particles {
  readonly points: THREE.Points;
  private live: Live[] = [];
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private info = new Float32Array(MAX * 2);
  private mat: THREE.ShaderMaterial;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("tint", new THREE.BufferAttribute(this.col, 4));
    g.setAttribute("info", new THREE.BufferAttribute(this.info, 2));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { px: { value: 800 }, least: { value: 7 } },
      vertexShader: `attribute vec4 tint; attribute vec2 info; varying vec4 vT; varying float vK; uniform float px; uniform float least;
        void main(){ vT = tint; vK = info.y; vec4 mv = modelViewMatrix * vec4(position,1.);
        float s = length(vec3(modelMatrix[0])); gl_Position = projectionMatrix * mv; gl_PointSize = info.x * s * px * projectionMatrix[1][1] / -mv.z;
        // A bubble never shrinks to a speck, however far away the bench or small the phone.
        if(info.y>.5 && info.y<1.5) gl_PointSize = max(gl_PointSize, least * (.75 + .5 * fract(info.x * 9173.))); }`,
      fragmentShader: `varying vec4 vT; varying float vK;
        void main(){ vec2 p = gl_PointCoord*2.-1.; float d = length(p); if(d>1.) discard; float a; vec3 c = vT.rgb;
        if(vK<.5){ a = pow(1.-d,1.6)*vT.a; }
        else if(vK<1.5){ // Dark rim, bright body and a glint: reads on a pale bench and in a dark liquid alike.
          float ring = smoothstep(.56,.8,d)*(1.-smoothstep(.9,1.,d)); float hi = 1.-smoothstep(.12,.36,length(p-vec2(-.3,-.32)));
          a = max(max(ring*.95, hi), .42*(1.-smoothstep(.9,1.,d)))*vT.a; c = mix(c, vec3(.05,.27,.42), ring*.92*(1.-hi)); }
        else if(vK<2.5){ float hi = 1.-smoothstep(.0,.4,length(p-vec2(-.3,-.35))); a = (1.-smoothstep(.8,1.,d))*vT.a; c = c*(.75+.3*(1.-d))+hi*.7; }
        else { a = pow(1.-d,2.)*vT.a; gl_FragColor = vec4(c*a*1.8, a*.15); return; }
        gl_FragColor = vec4(c*a, a); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 15;
    g.setDrawRange(0, 0);
  }

  get count() { return this.live.length; }
  setPixels(height: number, ratio = 1) { this.mat.uniforms.px.value = height / 2; this.mat.uniforms.least.value = 5.5 * ratio; }

  emit(p: Puff) {
    if (this.live.length >= MAX) this.live.shift();
    colour.set(p.color ?? 0xffffff);
    this.live.push({ ...p, pos: p.pos.clone(), vel: p.vel.clone(), age: 0, seed: Math.random() * 100, r: colour.r, g: colour.g, b: colour.b });
  }
  clear() { this.live.length = 0; }

  tick(dt: number) {
    let n = 0;
    this.live = this.live.filter(p => {
      p.age += dt;
      if (p.age > p.life) return false;
      p.vel.y += (p.gravity ?? 0) * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.sway) p.pos.x += Math.sin(p.age * 9 + p.seed) * p.sway * dt;
      if (p.limitY !== undefined && (p.vel.y > 0 ? p.pos.y > p.limitY : p.pos.y < p.limitY)) {
        if (!p.froth) return false;
        p.pos.y = p.limitY; p.vel.set(0, 0, 0); p.sway = 0; p.limitY = undefined;
        p.life = Math.min(p.life, p.age + p.froth);
      }
      const f = p.age / p.life;
      this.pos.set([p.pos.x, p.pos.y, p.pos.z], n * 3);
      const fade = p.kind === "bubble" || p.kind === "drop" ? 1 : Math.min(1, f * 6) * (1 - f);
      this.col.set([p.r, p.g, p.b, p.alpha * fade], n * 4);
      this.info.set([p.size * (1 + (p.grow ?? 0) * f), KIND[p.kind]], n * 2);
      n++;
      return true;
    });
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const k of ["position", "tint", "info"]) g.attributes[k].needsUpdate = true;
  }
}

/** The tallest a flame is drawn, in metres. */
const FLAME_H = 0.085;

/**
 * A Bunsen flame: lazy and yellow-tipped on low, a roaring blue cone on high.
 * Under a gauze or a tube it never passes through: `meets` ends it at the surface and
 * spreads it along that surface, as a real flame does.
 */
export class Flame {
  readonly mesh: THREE.Mesh;
  readonly light = new THREE.PointLight(0x7fb4ff, 0, 0.6, 2);
  power = 0;      // 0 off, 0.5 gentle, 1 strong
  private now = 0;
  private mat: THREE.ShaderMaterial;
  private spread: THREE.Mesh | null = null;
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { t: { value: 0 }, p: { value: 0 }, stop: { value: 9 }, cup: { value: 0 }, tint: { value: new THREE.Color() }, k: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv;
        vec4 c = modelViewMatrix * vec4(0.,position.y,0.,1.); c.x += position.x * length(vec3(modelMatrix[0])); gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vUv; uniform float t; uniform float p; uniform float stop; uniform float cup; uniform vec3 tint; uniform float k;
        float h(vec2 v){ return fract(sin(dot(v,vec2(12.98,78.23)))*43758.5); }
        float n(vec2 v){ vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float y = vUv.y; float hot = smoothstep(.45,1.,p);
          float wob = (n(vec2(vUv.x*3., y*3.5 - t*(2.4+hot*5.)))-.5) * y * mix(.75,.26,hot);
          float x = abs((vUv.x-.5)*2. + wob);
          // stop: where a gauze or a tube ends the flame (above 1: open air). It arrives there wide, not as a tip.
          float met = step(stop, 1.);
          float len = max(mix(.78,.92,hot), met*stop*1.9) * smoothstep(0.,.25,p);
          float w = mix(.42,.36,hot) * pow(max(0.,1.-y/len),.55) * (0.62+.7*smoothstep(0.,.25,y));
          w += met * mix(.62, .2, step(.01, cup)) * pow(smoothstep(stop*.1, stop, y), 1.7);
          float end = stop + cup*x*x;   // the round end of a tube, or a flat gauze (cup 0)
          float outer = smoothstep(w, w*.25, x) * step(y,len) * (1. - met*smoothstep(end-.05, end, y));
          float il = min(mix(.24,.42,hot), stop*.74); float iw = .24*pow(max(0.,1.-y/il),.8);
          float edge = smoothstep(iw+.05,iw,x)*smoothstep(iw-.13,iw,x)*step(y,il);
          vec3 c = mix(vec3(.16,.34,1.), vec3(.24,.52,1.), hot) * outer * mix(.5,.62,hot) * (1. - met*(1.-hot)*.85*smoothstep(.12,.42,y));
          c += vec3(1.,.5,.14) * outer * (1.-hot) * mix(smoothstep(.22,.8,y), smoothstep(.1,.45,y), met) * 1.15;
          c += vec3(.45,.95,1.) * edge * mix(.7,1.5,hot);
          // A salt on a wire colours the flame from where the wire sits, upwards.
          float s = k * smoothstep(.2,.42,y); float body = smoothstep(0.,.55,outer);
          gl_FragColor = mix(vec4(c*1.35, clamp(max(c.r,max(c.g,c.b))*.8,0.,1.)), vec4(tint*body, body*.96), s); }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, FLAME_H, 1, 8).translate(0, FLAME_H / 2, 0), this.mat);
    this.mesh.renderOrder = 30;
    this.mesh.frustumCulled = false;
    this.light.position.y = 0.05;
    this.mesh.add(this.light);
  }
  get heat() { return this.now; }
  /** Flame test: the colour a metal ion gives, and how strongly. */
  tint(c: THREE.Color, k: number) { (this.mat.uniforms.tint.value as THREE.Color).copy(c); this.mat.uniforms.k.value = k; }
  /**
   * The flame meets a surface `at` metres above the burner's mouth. `profile` is that surface
   * from its middle outwards, as [radius, height above `from`]; the flame runs along it.
   */
  meets(at: number, profile: [number, number][], from = at) {
    this.mat.uniforms.stop.value = at / FLAME_H;
    this.mat.uniforms.cup.value = from > at ? 0.26 : 0;
    this.light.position.y = Math.min(0.05, at * 0.55);
    if (!this.spread) {
      this.spread = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { t: this.mat.uniforms.t, p: this.mat.uniforms.p },
        vertexShader: `varying float v; varying vec2 d; void main(){ v = uv.y; d = normalize(position.xz + vec2(1e-5)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `varying float v; varying vec2 d; uniform float t; uniform float p;
          float h(vec2 v){ return fract(sin(dot(v,vec2(12.98,78.23)))*43758.5); }
          float n(vec2 v){ vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
          void main(){ float hot = smoothstep(.45,1.,p);
            // Tongues: how far each side reaches, always moving outwards.
            float tongue = n(d*3.2 + 7. + vec2(t*1.3, -t*1.1)) * .65 + n(d*7. + 3. - vec2(t*2.6, t*1.9)) * .35;
            float reach = (mix(.62,.8,hot) + (tongue-.5)*.55) * smoothstep(.1,.45,p);
            float a = (1. - smoothstep(reach*.45, reach, v)) * smoothstep(0.,.12,v) * (.75 + .5*tongue);
            vec3 c = vec3(.2,.5,1.) * a * mix(.08,.95,hot);
            c += vec3(1.,.5,.14) * a * (1.-hot) * (.8 + .35*smoothstep(.2,.7,v));
            c += vec3(.35,.8,1.) * a * hot * .28 * smoothstep(.35,.0,abs(v-reach*.6));
            gl_FragColor = vec4(c*1.2, clamp(max(c.r,max(c.g,c.b))*.9,0.,1.)); }`,
      }));
      this.spread.renderOrder = 29;
      this.spread.frustumCulled = false;
      this.mesh.add(this.spread);
    }
    this.spread.position.y = from;
  }
  /** The surface leans (a tilted tube): so does the flame along it. */
  lean(angle: number) { if (this.spread) this.spread.rotation.z = angle; }
  tick(dt: number, t: number) {
    this.now += (this.power - this.now) * Math.min(1, dt * 6);
    this.mesh.visible = this.now > 0.02;
    this.mat.uniforms.t.value = t;
    this.mat.uniforms.p.value = this.now;
    this.light.color.set(this.now > 0.7 ? 0x6fa8ff : 0xffb070);
    this.light.intensity = this.now * (this.spread ? 0.6 : 1) * (0.16 + Math.sin(t * 23) * 0.012 + Math.sin(t * 9.1) * 0.016);
  }
}

/** A stream of liquid between two points, bending under gravity. */
export class Stream {
  readonly mesh: THREE.Mesh;
  private mat = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.6, roughness: 0.05, depthWrite: false, envMapIntensity: 1.4 });
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.renderOrder = 16;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }
  show(from: THREE.Vector3, to: THREE.Vector3, r: number, color: THREE.ColorRepresentation, t: number) {
    const mid = from.clone().lerp(to, 0.35);
    mid.y = from.y - (from.y - to.y) * 0.16;
    mid.x = from.x + (to.x - from.x) * 0.72;
    mid.z = from.z + (to.z - from.z) * 0.72;
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const N = 18, S = 8, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const f = i / N, p = curve.getPoint(f), q = r * (1 - f * 0.45) * (1 + Math.sin(f * 26 - t * 40) * 0.1);
      for (let s = 0; s <= S; s++) { const a = (s / S) * Math.PI * 2; pos.push(p.x + Math.cos(a) * q, p.y, p.z + Math.sin(a) * q); }
    }
    for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b = a + S + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    this.mesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mesh.geometry = g;
    this.mat.color.set(color);
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
}
