import * as THREE from 'three';

/** Small gradient sky used for reflections on metal. */
export function skyEnv(pm: THREE.PMREMGenerator, sky: string, ground: string, sun: string): THREE.Texture {
  const s = new THREE.Scene(); const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(sky) }, b: { value: new THREE.Color(ground) }, c: { value: new THREE.Color(sun) } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b,c;void main(){vec3 d=normalize(p);vec3 k=mix(b*.5,a*1.15,smoothstep(-.15,.45,d.y));k+=c*5.*smoothstep(.93,.985,dot(d,normalize(vec3(.45,.7,.55))));k+=c*1.3*smoothstep(.8,1.,dot(d,normalize(vec3(-.7,.35,-.5))));gl_FragColor=vec4(k,1.);}' });
  const g = new THREE.SphereGeometry(10, 32, 16); s.add(new THREE.Mesh(g, m)); const rt = pm.fromScene(s, 0.02), t = rt.texture; (pm as unknown as { _sourceTarget: THREE.WebGLRenderTarget })._sourceTarget.dispose(); g.dispose(); m.dispose(); t.addEventListener('dispose', () => rt.dispose()); return t;
}
