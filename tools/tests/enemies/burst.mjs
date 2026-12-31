// Vehicle and drum explosions: everybody near dies in pieces, also on the far side of the truck; a wall protects; restart puts all together again.
import fs from 'node:fs'; import path from 'node:path';
export default async ({ev,log,page,out=path.resolve(import.meta.dirname,'../../../shots/enemies')})=>{ fs.mkdirSync(out,{recursive:true});
 const pic=async(n)=>{await ev(()=>game.draw());await page.screenshot({path:`${out}/x_${n}.png`})};
 log(await ev(async()=>{await game.combat?.hud?.ready;const T=game.THREE,P=game.player;P.health.god=true;if(P.healthSys)P.healthSys.god=true;window.__adv=(s)=>{for(let i=0;i<Math.round(s*60);i++)game.update(1/60)};game.advance(1);
  window.__ring=(c,rs)=>{const f=game.enemies.list.filter(e=>e.alive&&!e.seat).slice(0,rs.length);f.forEach((e,i)=>{const a=i/rs.length*6.283+.4,x=c.x+Math.cos(a)*rs[i],z=c.z+Math.sin(a)*rs[i];e.pos.set(x,game.solids.floorAt(x,z,60),z);e.path=null;e.spot=null;e.post=null;e.S.stance='stand';e.S.yaw=-a;e.vel.set(0,0,0);e.animator.teleport(e.S)});return f};
  window.__cam=(c,dx,dy,dz)=>{game.freeCam=true;game.camera.fov=45;game.camera.position.set(c.x+dx,c.y+dy,c.z+dz);game.camera.lookAt(c.x,c.y+1.2,c.z);game.camera.updateProjectionMatrix()};return{err:game.errors}}));
 // drum on open ground
 await ev(()=>{const T=game.THREE,c=new T.Vector3(20,0,-60);c.y=game.solids.floorAt(c.x,c.z,60);window.__c=c;window.__f=__ring(c,[2,3,4,4.6,7.5]);__cam(c,9,3.2,9);__adv(.15)});await pic('drum0');
 await ev(()=>{game.combat.explode({pos:__c.clone().setY(__c.y+.45),ammo:'fuel',size:.5,shooter:'player'});__adv(.35)});await pic('drum1');await ev(()=>__adv(.6));await pic('drum2');
 log('drum',await ev(()=>__f.map(e=>[+e.pos.distanceTo(__c).toFixed(1),e.alive?'alive':'dead',e.pieces?e.pieces.parts.length+' pieces':'whole'])));await ev(()=>__adv(4));await pic('drum3');
 await ev(()=>{const f=__f[0],p=f.pieces.parts[0].q.position;__cam({x:p.x,y:p.y-1,z:p.z},1.6,1.2,1.8)});await pic('close');
 // truck, men all round and in the seats
 await ev(()=>{game.events.emit('mission:reset',{});__adv(.5);const t=game.trucks.list[1];window.__t=t;const p=t.root.position;window.__c=p.clone();window.__f=__ring(p,[3,3.4,4,5,6,7,11]);__cam(p,13,4.5,15);__adv(.2)});log('after restart',await ev(()=>[game.enemies.list.filter(e=>e.pieces).length,game.enemies.list.filter(e=>!e.human.rig.root.visible).length,game.enemies.remaining]));await pic('truck0');
 log('occupants',await ev(()=>{window.__o=game.enemies.list.filter(e=>e.truck===__t&&e.seat);__t.explode({});__adv(.3);return __o.length}));await pic('truck1');await ev(()=>__adv(.7));await pic('truck2');await ev(()=>__adv(2.5));await pic('truck3');
 log('truck',await ev(()=>[__f,__o].map(l=>l.map(e=>[+Math.hypot(e.pos.x-__c.x,e.pos.z-__c.z).toFixed(1),e.alive?'alive':'dead',e.pieces?'pieces':'whole']))));
 log('pieces under the ground',await ev(()=>{__adv(6);let n=0,m=0;for(const e of game.enemies.list)for(const p of e.pieces?.parts||[]){m++;if(p.q.position.y<game.solids.floorAt(p.q.position.x,p.q.position.z,p.q.position.y+.3)-.15)n++}return[n,m]}));
 log('speed',await ev(()=>{const t=performance.now();for(let i=0;i<120;i++)game.update(1/60);return+((performance.now()-t)/120).toFixed(1)+' ms'}));
 log('end',await ev(()=>{game.events.emit('mission:reset',{});__adv(.5);return{left:game.enemies.remaining,pieces:game.enemies.list.filter(e=>e.pieces).length,hidden:game.enemies.list.filter(e=>!e.human.rig.root.visible).length,err:game.errors}}));}
