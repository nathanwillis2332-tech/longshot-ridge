import * as THREE from 'three';
import { SHADOW_LAYER0 } from '../../world/shadows.js';
import { packTexture } from '../../trucks/texpack.js';
import { assetUrl } from '../../core/assets.js';
/*
 Guns. One shared surface material: per-vertex (material id, edge flag, baked AO, seed) picks a palette row; scratches, speckle, wood grain,
 cloth tape and dust are evaluated in object space, so close-ups stay sharp without big atlases.
*/
const FILES = { sniper: 'sniper', carbine: 'carbine', carbineA: 'carbine', carbineB: 'carbineB', lmg: 'lmg', mountedGun: 'mountedGun', casing: 'casing', cartridge: 'cartridge', medkit: 'medkit' };
// ARMORY models live in public/assets/armory (built by tools/blender/armory/build.py, coordinates in armory/sockets.json)
const ARMORY = ['lmg5', 'mmg', 'shotgun', 'gl', 'round40', 'casing12', 'casing40', 'dmr', 'amr', 'ar', 'ak', 'smg', 'rpg', 'rocket', 'frag', 'ammoCrate', 'ammoTin', 'weaponRack', 'casing9', 'casing556', 'casing762', 'casing762r', 'casing50'];
for (const k of ARMORY) FILES[k] = k;
/** Guns whose outside is a textured skin (tools/blender/armory/skin.py: <gun>_skin.glb and three pictures). <gun>.glb keeps the sight, the sling, what moves, the sockets, and as level 2 a plain whole gun for far away and for the shadow. */
const SKINS = ['ar', 'sniper', 'ak', 'smg', 'dmr', 'amr', 'shotgun', 'lmg5', 'mmg', 'gl', 'rpg'];
// 16 blued 17 tan polymer 18 stamped steel 19 pine 20 laminated wood 21 olive paint on steel 22 cardboard 23 stippled polymer 24 tape 25 rust 26 rope 27 tan coating on metal
//            0 steel          1 chassis        2 rubber         3 polymer         4 brass          5 copper         6 glass  7 wrap           8 wood           9 bright          10 anodised       11 webbing       12 olive          13 jute            14 dark
const BASE = [[.118, .117, .116], [.225, .190, .132], [.024, .024, .024], [.030, .030, .029], [.52, .36, .13], [.46, .21, .10], [.02, .03, .04], [.205, .180, .112], [.120, .064, .032], [.46, .45, .43], [.060, .061, .064], [.082, .076, .050], [.098, .108, .062], [.215, .168, .098], [.004, .004, .004], [.50, .46, .385],
  [.082, .087, .100], [.140, .104, .062], [.100, .100, .103], [.205, .158, .112], [.098, .042, .019], [.054, .058, .033], [.30, .215, .125], [.025, .025, .025], [.075, .077, .074], [.150, .066, .030], [.27, .21, .13], [.165, .126, .076]];
const WEAR = [[.52, .505, .48], [.40, .37, .31], [.05, .05, .05], [.085, .082, .075], [.68, .52, .24], [.6, .32, .16], [.02, .03, .04], [.27, .24, .16], [.34, .20, .10], [.60, .59, .57], [.46, .455, .45], [.2, .185, .13], [.26, .22, .16], [.36, .29, .17], [.004, .004, .004], [.55, .5, .42],
  [.54, .525, .50], [.30, .25, .17], [.50, .49, .465], [.36, .29, .20], [.30, .185, .105], [.27, .25, .22], [.36, .28, .18], [.06, .06, .06], [.13, .13, .125], [.22, .12, .06], [.33, .27, .18], [.33, .315, .29]];
const PROP = [[.94, .40, .75], [.0, .66, .35], [0, .92, .1], [0, .74, .25], [.95, .30, .25], [.95, .36, .2], [0, .05, 0], [0, .96, .1], [0, .52, .55], [.95, .24, .3], [.80, .45, .7], [0, .93, .15], [.05, .64, .75], [0, .97, .1], [0, 1, 0], [0, .95, .1],
  [.95, .31, .85], [0, .68, .3], [.92, .44, .8], [0, .86, .3], [0, .46, .5], [.05, .58, .85], [0, .95, .1], [0, .84, .15], [0, .50, .25], [.1, .92, .2], [0, .97, .1], [.06, .56, .8]]; // metal, rough, wear amount
for (const t of [BASE, WEAR, PROP]) while (t.length < 32) t.push(t[0]);
const v3 = (t) => `const vec3 %[32]=vec3[32](${t.map((c) => `vec3(${c.map((x) => x.toFixed(4)).join(',')})`).join(',')});`;
export function makeGunMaterial(detail, arm = false) { // arm: ARMORY models, whose edge flag is only set on real edges
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }); m.name = arm ? 'armory' : 'gun'; if (arm) m.defines = { ...m.defines, ARMORY: 1 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uDet = { value: detail }; const cen = (n) => THREE.ShaderChunk[n].replace('varying vec3 vNormal', 'centroid varying vec3 vNormal'); // tiny bevels: never extrapolate outside the triangle
    s.vertexShader = s.vertexShader.replace('#include <normal_pars_vertex>', cen('normal_pars_vertex')); s.fragmentShader = s.fragmentShader.replace('#include <normal_pars_fragment>', cen('normal_pars_fragment'));
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 gun; centroid varying vec4 vGun; centroid varying vec3 vOP; centroid varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGun=gun; vOP=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
centroid varying vec4 vGun; centroid varying vec3 vOP; centroid varying vec3 vON; uniform sampler2D uDet;
${v3(BASE).replace('%', 'gBASE')}
${v3(WEAR).replace('%', 'gWEAR')}
${v3(PROP).replace('%', 'gPROP')}
vec3 gTri(vec3 p, vec3 w){ return texture2D(uDet,p.zy).rgb*w.x+texture2D(uDet,p.zx).rgb*w.y+texture2D(uDet,p.xy).rgb*w.z; }
float gRough, gMetal, gAO, gH, gFt;
vec3 gBump(vec3 N, vec3 vp, float h, float k){ vec3 sx=dFdx(vp), sy=dFdy(vp); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); if(abs(det)<1e-14) return N; vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-k*g); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ int id=int(vGun.r*255./8.+.5); vec3 w=pow(abs(normalize(vON)),vec3(5.)); w/=w.x+w.y+w.z; vec3 d=gTri(vOP*7.5+vGun.a*3.1,w), e=gTri(vOP*26.+vGun.a,w); vec3 base=gBASE[id], wr=gWEAR[id], pr=gPROP[id];
  gAO=vGun.b; gH=e.g*.35; gRough=pr.y; gMetal=pr.x; float clouds=d.b;
  if(id==8||id==19||id==20){ vec3 wp=id==19?(vGun.a<.334?vOP:(vGun.a<.667?vOP.zyx:vOP.xzy)):vOP; float g=texture2D(uDet,vec2(wp.z*1.7+vGun.a*7.,(wp.y+wp.x*.8)*(id==19?17.:22.)+vGun.a*3.3)).b; float g2=texture2D(uDet,vec2(wp.z*6.,(wp.y*1.2+wp.x)*(id==19?52.:90.))).g; if(id==19) g2=clamp((g2-.5)*1.7+.5,0.,1.);
    if(id==20){ float ply=(wp.y*.96+wp.z*.10+(g-.5)*.004)*210.; float fw=fwidth(ply); float st=smoothstep(.10,.10+max(.06,fw),abs(fract(ply)-.5)*2.); float tone=.5+.5*sin(floor(ply)*12.9); base*=mix(1.,mix(.68,1.,st)*mix(.84,1.17,tone),1.-smoothstep(.3,1.2,fw)); }
    if(id==19){ float kn=smoothstep(.76,.84,gTri(wp*vec3(3.,3.,1.1)+vGun.a*5.,w).b); base=mix(base,vec3(.088,.060,.040),kn*.7); base*=mix(.8,1.12,d.b); } base*=mix(.45,1.55,g)*mix(.75,1.2,g2); gH=g2*.5+g*.5; gRough+=.16*(1.-g)-.1*clouds; }
  else if(id==7||id==13||id==11||id==15||id==26){ vec2 q=(w.y>.5?vOP.xz:(w.x>.5?vOP.yz:vOP.xy))*(id==13||id==26?330.:(id==11?1150.:760.)); float wv=.5+.25*sin(q.x*3.14159)*sign(sin(q.y*1.5708))+.25*sin(q.y*3.14159); float f=smoothstep(.0,2.2,fwidth(q.x)+fwidth(q.y)); wv=mix(wv,.5,f); base*=mix(.62,1.25,wv)*mix(.7,1.25,e.b); gH=wv*1.6+e.g*.6; if(id==7){ base=mix(base,vec3(.105,.115,.062),smoothstep(.46,.54,d.b)*.8); base=mix(base,vec3(.12,.085,.05),smoothstep(.60,.66,gTri(vOP*4.+.37,w).b)*.8);} }
  else if(id==1){ float a=gTri(vOP*2.6+.2,w).b, b=gTri(vOP*3.4+.71,w).b; base=mix(base,vec3(.120,.118,.070),smoothstep(.50,.56,a)*.85); base=mix(base,vec3(.150,.105,.062),smoothstep(.57,.62,b)*.85); base*=mix(.86,1.1,e.b); gH=e.g*.8; }
  else { base*=mix(.90,1.10,clouds)*mix(.92,1.08,e.g); }
  if(id==23){ vec2 q=(w.x>.45?vOP.zy:(w.z>.5?vOP.xy:vOP.xz))*560.; q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; float fa=1.-smoothstep(.35,1.1,fwidth(q.x)+fwidth(q.y)); float dot_=smoothstep(.42,.12,length(f)); gH+=dot_*1.5*fa; base*=mix(1.,mix(.72,1.35,dot_),fa); }
  if(id==21||id==27||id==16||id==18){ float ch=smoothstep(id==21?.66:.70,id==21?.70:.76,gTri(vOP*5.3+vGun.a*2.,w).b*.72+e.r*.16+vGun.g*.20); base=mix(base,id==21?vec3(.055,.045,.035):(id==27?vec3(.085,.080,.074):base*1.55),ch*.75); if(id==21) base=mix(base,vec3(.17,.075,.030),ch*smoothstep(.45,.6,e.b)*.8); gH-=ch*(id==21||id==27?.4:.15); }
  float scr=id>15?d.r*.72+e.r*.28:d.r*.6+e.r*.4; bool mt=id==0||id==12||id==10||id==16||id==18||id==21||id==27; float edge=vGun.g, hand=gTri(vOP*3.1+vGun.a*1.7+.3,w).b; float k=smoothstep(.60,.92,edge*.50+(hand-.5)*1.1+e.r*.30+d.r*.26)*pr.z*step(.02,edge); k*=smoothstep(.995,.90,edge)*.75+.25; k=max(k,smoothstep(.55,.90,d.r)*pr.z*.30*smoothstep(.35,.65,hand)); k=clamp(k,0.,1.);
  if(mt){ float ln=texture2D(uDet,vec2(vOP.z*2.3+vGun.a,(vOP.y*1.3+vOP.x)*31.)).g-.5; gRough+=ln*.22; gRough-=smoothstep(.45,.75,hand)*.10+edge*.05; base*=mix(.93,1.07,hand)*(1.+ln*.18); gH+=(e.g-.5)*.5-smoothstep(.45,.9,d.r)*.9; }
  base=mix(base,wr,k); if(mt) gMetal=mix(gMetal,max(gMetal,.85),k); gRough=mix(gRough,mt?.30:gRough,k); gRough+= (d.b-.5)*.22+(e.r-.5)*.12;
  #ifdef ARMORY
  if(id==10) gRough+=.17*(1.-k);
  float dust=smoothstep(.36,.95,(1.-gAO)*1.0+clouds*.34-.25*edge)*.40;
  #else
  float dust=smoothstep(.35,.9,(1.-gAO)*1.1+clouds*.55-.25*edge)*.42;
  #endif
  dust=max(dust,smoothstep(.25,.95,normalize(vON).y)*smoothstep(.40,.75,clouds*.6+e.g*.4)*.20);
  if(id!=6&&id!=14){ base=mix(base,vec3(.33,.27,.19),dust*(id==9||id==4?.25:1.)*.65); gRough=mix(gRough,.95,dust); gMetal*=1.-dust*.8; }
  diffuseColor.rgb=base*mix(1.,gAO,.45); gFt=length(fwidth(vOP)); gRough=mix(gRough,max(gRough,.66),smoothstep(.0009,.0040,gFt)*.85); gRough=clamp(gRough,.06,1.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float gd=length(vViewPosition); if(gd<4.) normal=gBump(normal,-vViewPosition,gH,.00022*(1.-smoothstep(1.5,4.,gd))*(1.-smoothstep(.0007,.0022,gFt))); }')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=mix(.25,1.,gAO*gAO); reflectedLight.directSpecular*=mix(.35,1.,gAO);');
  };
  m.customProgramCacheKey = () => (arm ? 'lr-gun-8a' : 'lr-gun-8'); return m;
}
/** The textured skin: colours, relief, roughness and metal from pictures; close up the same fine scratches, worn edges and dust as on the other guns. */
function makeSkinMaterial(t, detail, drawn) { // drawn: its colours are finished pictures with their own wear, so less is added
  const m = new THREE.MeshStandardMaterial({ map: t.c, normalMap: t.n, roughness: 1, metalness: 1 }); m.name = 'gunSkin'; m.onBeforeCompile = (s) => { s.uniforms.uDet = { value: detail }; s.uniforms.uSkinM = { value: t.m };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOP; varying vec3 vON; uniform sampler2D uDet, uSkinM; float gRough, gMetal, gHollow;
vec3 gTri(vec3 p, vec3 w){ return texture2D(uDet,p.zy).rgb*w.x+texture2D(uDet,p.zx).rgb*w.y+texture2D(uDet,p.xy).rgb*w.z; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 w=pow(abs(normalize(vON)),vec3(5.)); w/=w.x+w.y+w.z; vec3 k=texture2D(uSkinM,vMapUv).rgb, d=gTri(vOP*7.5,w), e=gTri(vOP*26.,w), b=diffuseColor.rgb; float l=dot(b,vec3(.3,.59,.11)), dark=clamp(k.g*2.12,0.,1.), plain=1.-smoothstep(.02,.08,l), fade=1.-smoothstep(.0009,.004,length(fwidth(vOP)));
  ${drawn ? 'b=mix(b,l*vec3(.965,1.,1.06),dark*(1.-smoothstep(.05,.10,l)));' : ''} // packed dark greys come out green and red
  float edge=smoothstep(.60,.86,k.b); gHollow=smoothstep(.40,.12,k.b); b*=mix(1.,mix(.86,1.12,d.b)*mix(.90,1.10,e.g),${drawn ? '.45' : '.9'}); gRough=mix(.66+.14*(d.b-.5),.53+.16*(k.r-.5)+.14*(d.b-.5),dark); gMetal=mix(.04,.62,dark); if(k.g>.75){ dark=0.; vec2 q=(w.x>.45?vOP.zy:(w.z>.5?vOP.xy:vOP.xz))*560.; q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; float fa=1.-smoothstep(.35,1.1,fwidth(q.x)+fwidth(q.y)); b*=mix(.8,mix(.55,1.45,smoothstep(.42,.12,length(f))),fa); gMetal=0.; gRough=.84; edge=0.; } // stippled grip
  float worn=smoothstep(.50,.80,edge*.62+(d.b-.5)*.9+e.r*.26)*step(.05,edge), scr=smoothstep(.66,.92,d.r*.7+e.r*.3)*.5*fade; worn=clamp(max(worn*.85,scr),0.,1.)${drawn ? '*mix(.35,.6,dark)' : ''};
  b=mix(b,mix(mix(b*.42+vec3(.035,.032,.028),b*1.5+vec3(.012),plain),vec3(.36,.355,.345),dark),worn*mix(.55,.75,dark)); gRough=mix(gRough,mix(.52,.30,dark),worn); gMetal=mix(gMetal,mix(.35,.95,dark),worn);
  float dust=gHollow*.22+smoothstep(.35,.95,normalize(vON).y)*smoothstep(.45,.8,d.b*.6+e.g*.4)*.16; b=mix(b,vec3(.30,.245,.17),dust*.6); gRough=mix(gRough,.95,dust); gMetal*=1.-dust*.8; diffuseColor.rgb=b*(1.-gHollow*.30); gRough=clamp(gRough+(e.g-.5)*.10*fade,.12,1.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = [^;]+;/, 'vec3 mapN; mapN.xy = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));'))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular*=1.-gHollow*.7; reflectedLight.directSpecular*=1.-gHollow*.5;'); };
  m.customProgramCacheKey = () => 'lr-gunskin-3' + (drawn ? 'd' : ''); return m;
}
export function makeGlassMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x0a1420, roughness: .04, metalness: 0, transparent: true, opacity: .55, specularIntensity: 1, ior: 1.6, iridescence: .6, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 320 }); m.name = 'lens'; m.depthWrite = false; return m;
}
/** Nearly clear coated window of a sight that is looked through. */
export function makeSightGlass() { const m = new THREE.MeshPhysicalMaterial({ color: 0x05080a, roughness: .05, metalness: 0, transparent: true, opacity: .06, specularIntensity: .5, ior: 1.5, side: THREE.DoubleSide, depthWrite: false }); m.name = 'sightGlass'; return m; }
/** Collimated dot: every eye position sees it on the bore line at infinity, so there is no parallax. */
export function makeDotMaterial() {
  return new THREE.ShaderMaterial({ name: 'reddot', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uGain: { value: 1 } },
    vertexShader: 'varying vec3 vP; varying vec3 vC; void main(){ vP=position; vC=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 vP; varying vec3 vC; uniform float uGain; void main(){ vec3 d=vP-vC; if(d.z<=0.) discard; vec2 t=d.xy/d.z; float px=length(fwidth(t))*.7071; float r=max(.00095,px*1.15), l=length(t); float a=1.-smoothstep(r-px*.6,r+px*.6,l); float g=exp(-l*l/(r*r*9.))*.10; gl_FragColor=vec4(vec3(5.5,.30,.12)*(a+g)*uGain,1.); }' });
}
export async function loadWeapons(ctx) {
  const detail = await ctx.assets.texture('weapons/detail_hard.webp', { srgb: false }); detail.anisotropy = 8;
  const gun = makeGunMaterial(detail), gunA = makeGunMaterial(detail, true), glass = makeGlassMaterial(), dot = makeDotMaterial(), clear = makeSightGlass(), protos = {};
  await Promise.all([...new Set(Object.values(FILES))].map(async (f) => {
    let g; try { g = await ctx.assets.glb(`${ARMORY.includes(f) ? 'armory' : 'weapons'}/${f}.glb`); } catch (e) { console.warn('weapon missing', f, String(e).slice(0, 120)); return; }
    const src = g.scene.children[0].name === 'root' ? g.scene.children[0] : g.scene, root = new THREE.Group(); root.name = f; const lods = [[], [], []];
    const copy = (a, into) => { for (const c of a.children) {
      const mm = c.isMesh ? c : null, lod = /_LOD(\d)$/.exec(c.name);
      if (mm && lod) { const geo = bake(mm); const isG = /_glass/.test(c.name); const o = new THREE.Mesh(geo, isG ? (f === 'ar' ? clear : glass) : ARMORY.includes(f) ? gunA : gun); o.name = c.name; o.castShadow = !isG; o.receiveShadow = true; o.userData.lod = +lod[1]; if (isG) o.renderOrder = 2; into.add(o); }
      else { const o = new THREE.Group(); o.name = c.name; o.position.copy(c.position); o.quaternion.copy(c.quaternion); Object.assign(o.userData, c.userData); into.add(o); copy(c, o); }
    } };
    copy(src, root); const rs = root.getObjectByName('socket_reticle'); if (rs) { const d = new THREE.Mesh(new THREE.CircleGeometry(.0160, 24), dot); d.name = 'Reticle'; d.position.copy(rs.position); d.renderOrder = 3; d.userData.lod = 0; root.add(d); }
    if (SKINS.includes(f)) { // the skin hangs on the parts it belongs to, so the magazine still comes out with the hand
      const q = ctx.settings.quality, small = ctx.settings.phone ? 1024 : 2048, P = (e, md, srgb, max) => packTexture(ctx.renderer, assetUrl(`armory/${f}_skin_${e}.webp`), { mode: md, srgb, max: q === 'low' ? 1024 : max, fallbackMax: ctx.settings.phone ? 512 : 1024, aniso: q === 'low' ? 2 : 8 });
      const [sg, c, n, m] = await Promise.all([ctx.assets.glb(`armory/${f}_skin.glb`), P('c', 'bc1', true, small), P('n', 'bc5', false, ctx.settings.phone ? 768 : small), P('m', 'bc1', false, ctx.settings.phone ? 512 : 1024)]), mat = makeSkinMaterial({ c, n, m }, detail, f !== 'ar'), v = new THREE.Vector3();
      sg.scene.updateMatrixWorld(true); root.updateMatrixWorld(true); sg.scene.traverse((o) => { const t = /^(\w+)_skin_LOD(\d)$/.exec(o.name); if (!o.isMesh || !t) return; const into = root.getObjectByName(t[1]), at = into.getWorldPosition(v), g = o.geometry; g.translate(-at.x, -at.y, -at.z); const k = new THREE.Mesh(g, mat); k.name = o.name; k.castShadow = false; k.receiveShadow = true; k.userData.lod = +t[2]; k.userData.skin = 1; into.add(k); });
    }
    Object.assign(root.userData, src.userData, { isWeapon: true, kind: f }); protos[f] = root;
  }));
  const mags = {}; const magProto = (k) => { if (mags[k]) return mags[k]; const w = protos[FILES[k] || k], n = w?.getObjectByName('Magazine'); if (!n) return null; const r = new THREE.Group(); r.name = 'mag_' + k; const c = n.clone(true); c.position.set(0, 0, 0); r.add(c); return (mags[k] = r); };
  /* From a few metres on a gun is one mesh, and one low mesh casts its shadow at every distance: all fixed parts of a level of detail welded into one geometry.
     The rocket stays its own part because it leaves the tube. */
  const GUNS = new Set(['lmg5', 'mmg', 'shotgun', 'gl', 'sniper', 'dmr', 'amr', 'ar', 'ak', 'smg', 'rpg', 'carbine', 'carbineB', 'lmg']), welded = {}, casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false, side: THREE.DoubleSide }), casts = ctx.settings.quality === 'high' ? [0, 1] : [0];
  const weld = (f) => { if (welded[f]) return welded[f]; const root = protos[f], M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), out = [], q = root.clone(true); for (const n of ['BipodL', 'BipodR']) { const b = q.getObjectByName(n); if (b) { b.rotation.x = b.userData.folded ?? -1.52; b.rotation.z = n === 'BipodL' ? -.35 : .35; } } q.position.set(0, 0, 0); q.updateMatrixWorld(true);
    const all = []; q.traverse((c) => { if (!c.isMesh || c.userData.lod == null || c.userData.skin || c.name === 'Reticle' || /_glass/.test(c.name)) return; for (let p = c; p; p = p.parent) if (p.name === 'Rocket') return; all.push(c); }); const top = Math.max(...all.map((c) => c.userData.lod));
    for (const l of [1, 2]) { const L = all.filter((c) => c.userData.lod === Math.min(l, top)); let nv = 0, ni = 0; for (const c of L) { nv += c.geometry.attributes.position.count; ni += c.geometry.index.count; } const P = new Float32Array(nv * 3), O = new Int8Array(nv * 4), G = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, i = 0;
      for (const c of L) { const g = c.geometry, p = g.attributes.position, n = g.attributes.normal, a = g.attributes.gun, x = g.index; M.copy(c.matrixWorld); N.getNormalMatrix(M); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(M); P[(o + k) * 3] = v.x; P[(o + k) * 3 + 1] = v.y; P[(o + k) * 3 + 2] = v.z; v.fromBufferAttribute(n, k).applyMatrix3(N).normalize(); O[(o + k) * 4] = v.x * 127; O[(o + k) * 4 + 1] = v.y * 127; O[(o + k) * 4 + 2] = v.z * 127; for (let j = 0; j < 4; j++) G[(o + k) * 4 + j] = Math.round(a.getComponent(k, j) * 255); } for (let k = 0; k < x.count; k++) I[i + k] = x.getX(k) + o; o += p.count; i += x.count; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(O, 4, true)); g.setAttribute('gun', new THREE.BufferAttribute(G, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); out.push(g); }
    return (welded[f] = out); };
  const api = (kind) => {
    const p = kind.startsWith('mag_') ? magProto(kind.slice(4)) : protos[FILES[kind] || kind]; if (!p) return null; const o = p.clone(true); o.userData = { ...p.userData, isWeapon: true };
    const parts = []; o.traverse((c) => { if (c.isMesh) parts.push(c); }); const max = Math.max(...parts.map((c) => c.userData.lod)), f = FILES[kind] || kind, one = GUNS.has(f) ? weld(f) : null; let far = null;
    if (one) { far = new THREE.Mesh(one[0], ARMORY.includes(f) ? gunA : gun); far.name = 'welded'; far.userData.lod = -1; far.receiveShadow = true; far.visible = false; o.add(far); const c = new THREE.Mesh(one[1], casterMat); c.name = 'caster'; c.userData.lod = -1; c.castShadow = true; c.layers.disableAll(); for (const i of casts) c.layers.enable(SHADOW_LAYER0 + i); o.add(c); const inR = (m) => { for (let p = m; p && p !== o; p = p.parent) if (p.name === 'Rocket') return true; return false; }; for (const m of parts) { m.userData.rocket = inR(m); if (!m.userData.rocket) m.castShadow = false; } }
    o.userData.setLod = (l) => { l = one && l > 2 ? 3 : Math.min(l, one ? 2 : max); if (o.userData.lod === l) return; o.userData.lod = l; if (l === 3) { for (const c of parts) c.visible = false; far.visible = false; return; } const w = one && l > 0; /* 3 = too small to see */ if (one) { far.visible = !!w; if (w) far.geometry = one[l - 1]; } for (const c of parts) c.visible = c.userData.lod === Math.min(l, max) && (!w || c.userData.skin || c.userData.rocket || (l === 1 && /_glass/.test(c.name))); }; o.userData.setLod(0);
    o.userData.nodes = Object.fromEntries(['BoltHandle', 'Magazine', 'Trigger', 'BipodL', 'BipodR', 'yaw', 'pitch', 'muzzle', 'belt', 'gripL', 'gripR', 'BoltCarrier', 'ChargingHandle', 'FireSelector', 'Monopod', 'Rocket', 'Lid', 'Pin', 'Lever', 'Fin0', 'Fin1', 'Fin2', 'Fin3', 'Reticle'].map((n) => [n, o.getObjectByName(n)]).filter((e) => e[1]));
    /** 0 = folded along the barrel, 1 = legs down */
    o.userData.setBipod = (k) => { for (const n of ['BipodL', 'BipodR']) { const b = o.userData.nodes[n]; if (b) { b.rotation.x = THREE.MathUtils.lerp(b.userData.folded ?? -1.52, b.userData.deployed ?? 0, k); b.rotation.z = (n === 'BipodL' ? -.35 : .35) * (1 - k); /* folded legs lie side by side */ } } };
    const N = o.userData.nodes, slide = (b, k) => { if (!b) return; b.userData.z0 ??= b.position.z; b.position.z = b.userData.z0 - (b.userData.travel || 0) * k; };
    /** 0 = in battery, 1 = fully rearward. Handles that ride on the carrier (AK, anti-materiel) follow. */
    o.userData.setBolt = (k) => { slide(N.BoltCarrier, k); if (N.ChargingHandle?.userData.follows) slide(N.ChargingHandle, k); };
    o.userData.setCharge = (k) => { slide(N.ChargingHandle, k); slide(N.BoltCarrier, k); };
    /** 'safe' | 'semi' | 'auto' */
    o.userData.setSelector = (m) => { const f = N.FireSelector; if (f) f.rotation.x = f.userData[m] ?? 0; };
    /** 0 = folded along the motor, 1 = flight */
    o.userData.setFins = (k) => { for (let i = 0; i < 4; i++) { const f = N['Fin' + i]; if (f) f.quaternion.setFromAxisAngle(_ax.fromArray(f.userData.axis), f.userData.folded * (1 - k)); } };
    o.userData.setLid = (k) => { const l = N.Lid; if (l) l.rotation.x = THREE.MathUtils.lerp(l.userData.closed ?? 0, l.userData.open ?? -1.9, k); };
    return o;
  };
  return { create: api, gun, glass, protos };
}
const _ax = new THREE.Vector3();
function bake(mesh) {
  const s = mesh.geometry, g = new THREE.BufferGeometry(), n = s.attributes.position.count, P = new Float32Array(n * 3), v = new THREE.Vector3(); mesh.updateMatrix();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(mesh.matrix); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', s.attributes.normal); g.setAttribute('gun', s.attributes.color); g.setIndex(s.index); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
