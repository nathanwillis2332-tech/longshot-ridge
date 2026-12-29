import * as THREE from 'three';
/* One cloth shader and one skin shader for every character. Look = shared baked atlases (folds, seams, AO, wear) + per character palette rows,
   tiling weave / crease detail, printed camouflage, dust. All loose edges move in the vertex shader (info.y = how loose). */
const SWAY_PARS = `
attribute vec4 info; varying vec4 vInfo; varying vec3 vRest; varying vec2 vUvH; uniform vec4 uSway; uniform vec4 uFlut;
vec3 swayOf(vec3 p, float s){ float ph=uFlut.w+p.x*9.+p.z*7.+p.y*5.; vec3 f=vec3(sin(ph*1.3)+.5*sin(ph*2.7+p.y*21.),.35*sin(ph*1.9+1.),cos(ph*1.1)+.5*sin(ph*2.3+p.x*23.)); vec3 d=uSway.xyz*s+f*uFlut.x*s; d.y+=dot(uSway.xz,uSway.xz)*s*1.2; return d; }`;
export const quantPars = `uniform sampler2D uN0,uN1,uM0,uM1,uWeave,uCrumple,uCamo,uCheck; uniform vec4 uA[12],uB[12],uC[12]; uniform vec4 uDust; uniform vec4 uWear; varying vec4 vInfo; varying vec3 vRest; varying vec2 vUvH;`;
function patchVertex(s, sway = true) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo=info; vRest=position; vUvH=uv;')
    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + (sway ? 'if(info.y>.5) transformed+=swayOf(position,info.y/255.);' : ''));
}
const FRAME = `
mat3 hFrame(vec3 p, vec3 N, vec2 uv){ vec3 a=dFdx(p), b=dFdy(p); vec2 u=dFdx(uv), v=dFdy(uv); vec3 q1=cross(b,N), q0=cross(N,a); vec3 T=q1*u.x+q0*v.x, B=q1*u.y+q0*v.y; float d=max(dot(T,T),dot(B,B)); float k=d==0.?0.:inversesqrt(d); return mat3(T*k,B*k,N); }`;
export function clothMaterial(tex, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }); m.name = 'cloth'; m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uN0: { value: tex.n0 }, uN1: { value: tex.n1 }, uM0: { value: tex.m0 }, uM1: { value: tex.m1 }, uWeave: { value: tex.weave }, uCrumple: { value: tex.crumple }, uCamo: { value: tex.camo }, uCheck: { value: tex.check } }); patchVertex(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + quantPars + FRAME + '\nfloat hAO,hRough,hMetal,hFuzz; vec3 hN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float code=vInfo.x+.25; int row=int(code/8.); int pg=int(mod(code,8.)); vec2 uv=vUvH, dx=dFdx(uv), dy=dFdy(uv); vec3 n=vec3(.5,.5,1.), k=vec3(.5,.5,0.);
  if(pg==0){ n=textureGrad(uN0,uv,dx,dy).rgb; k=textureGrad(uM0,uv,dx,dy).rgb; } else if(pg==1){ n=textureGrad(uN1,uv,dx,dy).rgb; k=textureGrad(uM1,uv,dx,dy).rgb; }
  vec4 A=uA[row], B=uB[row], C=uC[row]; vec2 w=uv*3.; vec3 wv=texture2D(uWeave,w*B.w).rgb; vec3 cr=texture2D(uCrumple,w*2.7).rgb; vec3 c=A.rgb; float mode=A.w;
  if(mode>1.5){ vec3 q=texture2D(uCheck,w*15.6).rgb; c=mix(c,B.rgb,q.r)*mix(.86,1.12,q.g); }
  else if(mode>.5){ vec3 q=texture2D(uCamo,w*1.25).rgb; c=mix(c,B.rgb,q.r*.92); c=mix(c,C.rgb,q.g*.92); c=mix(c,C.rgb*.45,q.b*.85); }
  float cv=k.g*2.-1.; float lum=dot(c,vec3(.3,.6,.1)); c=mix(c,vec3(lum)*vec3(1.12,1.02,.86),uWear.x*(row==4||row==5?.35:1.)*(.55+.5*cv)); // sun fading, strongest on raised folds
  c*=k.r*2.*mix(.80,1.22,wv.b)*mix(.86,1.14,cr.b);
  float big=texture2D(uCrumple,vRest.xy*.9+vRest.zz*.37).b*.6+texture2D(uCrumple,vRest.zy*2.1).b*.4; hAO=n.b*mix(1.,vInfo.z/255.,.35);
  hRough=clamp(C.w+(wv.b-.5)*-.15,.05,1.); hMetal=0.; hFuzz=step(C.w,.985)*step(.80,C.w);
  if(k.b>.4){ c=mix(c,A.rgb*.55+.01,.8); hRough=.45; }
  if(row==7){ hMetal=.0; hFuzz=0.; }
  float wet=uWear.y*smoothstep(.42,.62,big+.35*smoothstep(1.30,1.42,vRest.y)*step(abs(vRest.x),.13)-.25)*step(1.0,vRest.y); c*=1.-.38*wet; hRough-=.12*wet;
  float low=smoothstep(uDust.w,.02,vRest.y+(.5-big)*.22); float du=clamp(low*.85+uWear.z*(.25+.75*big)*(.55-.4*cv)+ (1.-hAO)*.28,0.,.92)*uWear.w*(row==5?.10+.42*smoothstep(.16,.015,vRest.y):row==4?.65:.92); vec3 dc=uDust.rgb*mix(.85,1.12,cr.b); c=mix(c,dc,du*.8); hRough=mix(hRough,.97,du);
  diffuseColor.rgb=c; float far=smoothstep(3.5,9.,length(vViewPosition)); vec2 t=(n.xy*2.-1.); t+=(wv.xy*2.-1.)*.7*(1.-far)*step(.6,C.w)+(cr.xy*2.-1.)*(pg==2?.10:.07)*step(.6,C.w); hN=vec3(t,sqrt(max(.05,1.-dot(n.xy*2.-1.,n.xy*2.-1.)))); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=hRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=hMetal;')
      .replace('#include <normal_fragment_maps>', '{ mat3 F=hFrame(-vViewPosition,normal,vUvH); if(!gl_FrontFacing){ F[0]=-F[0]; F[1]=-F[1]; } normal=normalize(F*hN); }')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ float nv=saturate(dot(normal,normalize(vViewPosition))); float fz=pow(1.-nv,3.)*hFuzz; reflectedLight.directDiffuse*=1.+fz*.55; reflectedLight.indirectDiffuse*=hAO*(1.+fz*.8); reflectedLight.indirectSpecular*=hAO*hAO; reflectedLight.directSpecular*=mix(1.,.35,hFuzz); if(!gl_FrontFacing){ reflectedLight.directDiffuse*=.55; reflectedLight.indirectDiffuse*=.45; } }`);
  };
  m.customProgramCacheKey = () => 'lr-cloth-4'; return m;
}
export function skinMaterial(tex, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = 'skin';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uSA: { value: tex.sa }, uSN: { value: tex.sn }, uSM: { value: tex.sm }, uHairT: { value: tex.hair }, uCrumple: { value: tex.crumple }, uCamo: { value: tex.camo } }); patchVertex(s, false);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uSA,uSN,uSM,uHairT,uCrumple,uCamo; uniform vec4 uTone,uHairC,uHairK,uPaint,uDust,uWear; varying vec4 vInfo; varying vec3 vRest; varying vec2 vUvH; float hAO,hRough,hEye,hSss; vec3 hN;` + FRAME)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float code=vInfo.x+.25; int row=int(code/8.); hSss=1.; hEye=0.; vec4 hs=texture2D(uHairT,vUvH*vec2(26.)); float gd=length(vViewPosition);
  if(row==11){ // hair shells: info.w = height of this layer 0..1, info.y holds local density
    float L=vInfo.w/255., den=vInfo.y/255.; float ha=atan(vRest.x,vRest.z+.02)*.085; vec2 hu=vec2(ha,vRest.y*.36+(vRest.y<1.64?L*L*.012:-L*L*.005))*uHairK.w; vec3 h=texture2D(uHairT,hu).rgb; float cl=texture2D(uHairT,hu*.13).b; float len=h.r*mix(.75,1.25,cl); float fw=clamp((fwidth(hu.x)+fwidth(hu.y))*45.-.3,0.,1.); float rag=texture2D(uHairT,hu*.31+.2).b-.5; float a=mix(len-L*.86-.20,.33-L*.46+(h.r-.6)*.5,fw*.7)+min(den-.92,0.)*(1.15+L)+rag*.7*smoothstep(1.,.5,den)+.30*(1.-L)*(1.-L)*smoothstep(.75,.98,den); if(a<.02) discard;
    diffuseColor.rgb=(uHairC.rgb+.012)*mix(.5,1.9,h.g)*mix(.55,1.5,L)*mix(.75,1.3,cl); hAO=mix(.45,1.,L)*vInfo.z/255.; hRough=.62; hN=vec3((h.rg-.5)*.5,1.); hSss=0.; }
  else if(row==12){ hAO=.55*vInfo.z/255.; hN=vec3(0.,0.,1.); hRough=.35; hSss=0.; diffuseColor.rgb=mix(vec3(.052,.013,.011),vec3(.36,.32,.25),vInfo.w/255.)*vInfo.z/255.; }
  else { vec3 c=texture2D(uSA,vUvH).rgb, n=texture2D(uSN,vUvH).rgb; hAO=n.b; hN=vec3(n.xy*2.-1.,0.); hN.z=sqrt(max(.05,1.-dot(hN.xy,hN.xy)));
    if(row==10){ hRough=.10; hEye=1.; hSss=0.; c*=vec3(.60,.57,.55); hN=vec3(0.,0.,1.); hAO=smoothstep(.1,1.,hAO)*mix(1.,.45,smoothstep(1.6625,1.6700,vRest.y)); c*=mix(1.,.55,smoothstep(1.6645,1.6700,vRest.y)); }
    else { vec3 k=texture2D(uSM,vUvH).rgb; float mt=texture2D(uCrumple,vUvH*7.).b; c*=uTone.rgb*mix(.86,1.14,mt); { float po1=texture2D(uHairT,vUvH*47.).r, bl=texture2D(uCrumple,vUvH*2.3+.3).b; c*=1.-.13*smoothstep(.55,.95,po1)*(1.-smoothstep(1.,3.2,gd)); c=mix(c,c*vec3(1.05,.94,.91),smoothstep(.52,.72,bl)*.6); vec2 oe=vec2((abs(vRest.x)-.032)/.019,(vRest.y-1.6685)/.0085); c*=1.-.34*exp(-dot(oe,oe))*step(.05,vRest.z); } float dots=smoothstep(.30,.80,texture2D(uHairT,vUvH*31.).r)*.75+.25; float far=smoothstep(.8,3.,gd); dots=mix(dots,.62,far);
      c=mix(c,uHairC.rgb*.8+c*.12,clamp(k.r*uHairK.x*mix(.30+.70*dots,1.,smoothstep(.75,1.,k.r)*uHairK.x*.8),0.,.93)); c=mix(c,uHairC.rgb*.8+c*.10,clamp(k.g*uHairK.y*(.90+.10*dots),0.,.95)); c=mix(c,uHairC.rgb*.55,min(.96,k.b*uHairK.z));
      float pt=texture2D(uCamo,vRest.xy*1.9+vRest.zz*.8).r, p2=texture2D(uCamo,vRest.yx*2.3+.4).g; c=mix(c,mix(vec3(.060,.062,.036),vec3(.110,.080,.046),smoothstep(.4,.6,pt)),uPaint.x*(.55+.45*p2)*smoothstep(.0,.25,1.-k.b)*.86);
      float du=uWear.z*.5*texture2D(uCrumple,vRest.xy*1.3).b; c=mix(c,uDust.rgb,du*.55); hRough=mix(.74,.86,uPaint.x*.7)+(mt-.5)*.16-.05*uTone.w; if(vRest.y>1.4){ hRough-=.09*smoothstep(.055,.085,vRest.z); }
      vec2 po=texture2D(uCrumple,vUvH*16.).xy*2.-1.; hN.xy*=.9+.55*uTone.w; hN.xy+=po*(vRest.y>1.42?.20:.09)*(1.-far); }
    diffuseColor.rgb=c; } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(hRough,.05,1.);')
      .replace('#include <normal_fragment_maps>', '{ mat3 F=hFrame(-vViewPosition,normal,vUvH); normal=normalize(F*hN); }')
      .replace('#include <lights_physical_pars_fragment>', () => {
        const a = THREE.ShaderChunk.lights_physical_pars_fragment, i = a.indexOf('void RE_Direct_Physical'); const h = a.slice(0, i), b = a.slice(i);
        return h + b.replace(/vec3 irradiance = dotNL \* directLight\.color;/, 'float wNL=dot(geometryNormal,directLight.direction); vec3 wr=vec3(.075,.050,.042)*hSss*smoothstep(-.16,.0,wNL); vec3 irradiance=mix(vec3(dotNL),saturate((vec3(wNL)+wr)/((1.+wr)*(1.+wr*.6))),hSss)*directLight.color;');
      })
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ reflectedLight.indirectDiffuse*=mix(vec3(hAO),pow(vec3(hAO),vec3(.86,.96,1.02)),hSss); reflectedLight.indirectSpecular*=hAO; reflectedLight.directSpecular*=mix(1.,.40,hSss); }`);
  };
  m.customProgramCacheKey = () => 'lr-skin-8'; return m;
}
/** whip aerial: black rubber over spring steel */
export function aerialMaterial(u) { const m = new THREE.MeshStandardMaterial({ color: 0x0b0b0a, roughness: .55, metalness: .1 }); m.name = 'aerial'; m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); patchVertex(s); }; m.customProgramCacheKey = () => 'lr-aerial'; return m; }
export function foliageMaterial(tex, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, side: THREE.DoubleSide }); m.name = 'ghillie'; m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uLeaf: { value: tex.foliage } }); patchVertex(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLeaf; uniform vec4 uDust; varying vec4 vInfo; varying vec3 vRest; varying vec2 vUvH; float hAO, hL;')
      .replace('#include <map_fragment>', `{ vec4 t=texture2D(uLeaf,vUvH); float a=(t.a-.42)/max(fwidth(t.a),.02)+.5; if(a<.5) discard; vec3 c=t.rgb; float l=dot(c,vec3(.3,.59,.11)); hL=l; c=mix(vec3(l),c,.52); int k=int(vInfo.w/64.); vec3 tint=k==0?vec3(.42,.39,.24):(k==1?vec3(.48,.39,.26):(k==2?vec3(.64,.54,.37):vec3(.34,.33,.20))); float v=fract(vInfo.w/64.); c*=tint*mix(.62,1.25,v); hAO=vInfo.z/255.; c=mix(c,uDust.rgb*.8,.10); diffuseColor.rgb=c*mix(.55,1.,hAO); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal*=faceDirection; // keep the soft volume normal on both sides\n#endif\n{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(hL)*r1+dFdy(hL)*r2); normal=normalize(abs(det)*normal-.0035*g+1e-12); } // veins')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.98, .70, smoothstep(.10, .45, hL));')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=hAO; reflectedLight.directDiffuse*=mix(.55,1.05,hAO); reflectedLight.directSpecular*=.35;');
  };
  m.customProgramCacheKey = () => 'lr-ghillie-4'; return m;
}
/** shadow pass twin: same sway, alpha test for foliage and hair */
export function depthMaterial(tex, u, kind) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.name = 'depth-' + kind;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u, { uLeaf: { value: tex.foliage } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo=info; vRest=position; vUvH=uv;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + (kind === 'skin' ? '' : 'if(info.y>.5) transformed+=swayOf(position,info.y/255.);'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLeaf; varying vec4 vInfo; varying vec2 vUvH;').replace('#include <map_fragment>', kind === 'leaf' ? 'if(texture2D(uLeaf,vUvH).a<.4) discard;' : kind === 'skin' ? 'if(vInfo.x>87.&&vInfo.w>140.) discard;' : ''); };
  m.customProgramCacheKey = () => 'lr-depth-' + kind; return m;
}
