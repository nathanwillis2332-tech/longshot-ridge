// Wounds: limp, crawl, hanging arm, dropped gun, blood trail, bleeding out; restart heals everybody.
import fs from 'node:fs'; import path from 'node:path';
export default async ({ev,log,page,out=path.resolve(import.meta.dirname,'../../../shots/enemies')})=>{ fs.mkdirSync(out,{recursive:true});
 const pic=async(n)=>{await ev(()=>game.draw());await page.screenshot({path:`${out}/wo_${n}.png`})};
 await ev(async()=>{await game.combat?.hud?.ready;const P=game.player;P.health.god=true;if(P.healthSys)P.healthSys.god=true;P.damage=()=>{};game.advance(1);const T=game.THREE;
  window.__c=new T.Vector3(20,0,-196);__c.y=game.solids.floorAt(__c.x,__c.z,60);
  window.__put=(n)=>{const f=game.enemies.list.filter(e=>e.alive&&!e.seat&&e.arm!=='rpg'&&e.arm!=='dmr').slice(0,n);f.forEach((e,i)=>{const x=__c.x+(i-(n-1)/2)*2.2,z=__c.z;e._endJob?.();e.pos.set(x,game.solids.floorAt(x,z,60),z);e.path=null;e.spot=null;e.post=null;e.S.stance='stand';e.S.yaw=0;e.vel.set(0,0,0);e.animator.teleport(e.S);e.squad.report(game.player.pos,5,false);e.alarm(.5)});return f};
  window.__hit=(e,part,bone,ammo)=>{const p=new T.Vector3();e.rig.bones[bone].getWorldPosition(p);e.onHit({shooter:'player',ammo,speed:700,energy:1500,dir:new T.Vector3(0,-.1,-1).normalize()},{part,bone,point:p,normal:new T.Vector3(0,0,1),t:1})};
  window.__cam=(c,dx,dy,dz,fov=40)=>{game.freeCam=true;game.camera.fov=fov;game.camera.position.set(c.x+dx,c.y+dy,c.z+dz);game.camera.lookAt(c.x,c.y+.9,c.z);game.camera.updateProjectionMatrix()};
  window.__st=(f)=>f.map(e=>({hp:Math.round(e.hp),bleed:+e.bleed.toFixed(1),mode:e.mode,st:e.S.stance,node:e.animator.node,v:+Math.hypot(e.vel.x,e.vel.z).toFixed(2),crawl:e.crawl,unarmed:e.unarmed,gun:!!e.weapon,hurt:e.S.hurt,limp:!!e.S.limp,alive:e.alive}))});
 log('bones',await ev(()=>Object.keys(game.enemies.list[0].rig.bones).filter(b=>/Arm|Leg/i.test(b)).join(' ')));
 await ev(()=>{window.__f=__put(5);game.advance(.3);const B=__f[0].rig.bones,A=B.upperArmL?'upperArm':'arm',L=B.thighL?'thigh':'upLeg';__hit(__f[0],'leg',L+'R','5.56');__hit(__f[1],'leg',L+'L','.338');__hit(__f[2],'arm',A+'L','5.56');__hit(__f[3],'arm',A+'R','5.56');__hit(__f[4],'torso','upperChest','9mm');__cam(__c,0,2,9.5);game.advance(.4)});log('hit',JSON.stringify(await ev(()=>__st(__f))));await pic('0');
 for(const t of [1,2,3]){await ev(()=>game.advance(1.6));log('t',JSON.stringify(await ev(()=>__st(__f))));await ev(()=>{const m=__f.reduce((a,e)=>a.add(e.pos),new game.THREE.Vector3()).divideScalar(5);__cam(m,0,3,14)});await pic(t)}
 // walk them: limping man and hanging arm from close by
 for(const [i,n] of [[0,'limp'],[1,'crawl'],[2,'arm'],[3,'nogun']]){const a=await ev((i)=>{const e=__f[i];if(!e.alive)return 'dead';if(!e.path){const q=game.nav.nearestFree(e.pos.x+14,e.pos.z-3,5);e.path=[{x:q.x,z:q.z}];if(!e.unarmed){e.mode='run';e.spot={pos:new game.THREE.Vector3(q.x,e.pos.y,q.z)};}}e.busy=0;game.advance(.9);{const a=e.S.yaw+(i===3?-.7:.7);__cam(e.pos,Math.sin(a)*3.4,1.6,Math.cos(a)*3.4,42)};return __st([e])[0]},i);log(n,JSON.stringify(a));await pic(n)}
 await ev(()=>{const e=__f[1].alive?__f[1]:__f[2];__cam(e.pos,-3,3.4,3,48)});await pic('trail');
 // speed over the next seconds: nobody with a leg wound may run
 log('fastest',await ev(()=>{const m=__f.map(()=>0);for(let i=0;i<360;i++){game.update(1/60);__f.forEach((e,j)=>{if(e.alive)m[j]=Math.max(m[j],Math.hypot(e.vel.x,e.vel.z))})}return m.map(x=>+x.toFixed(2))}));
 // bleeding out
 log('bled',await ev(()=>{const d=__f.map(e=>e.alive?null:0);let t=0;while(t<150&&d.includes(null)){game.advance(1);t++;__f.forEach((e,j)=>{if(d[j]===null&&!e.alive)d[j]=t})}return{dead:d,left:game.enemies.remaining,by:__f.map(e=>!!e.bled)}}));
 await ev(()=>{__cam(__f[1].pos,2.4,2,2.6,45)});await pic('end');
 log('restart',await ev(()=>{game.events.emit('mission:reset',{});game.advance(1);return{left:game.enemies.remaining,total:game.enemies.list.length,bad:game.enemies.list.filter(e=>e.S.hurt||e.crawl||e.unarmed||e.bleed||e.S.limp||!e.weapon).length,err:game.errors}}));
};
