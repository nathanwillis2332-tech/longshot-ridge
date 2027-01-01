// Mission: everybody fights from the start; where those on foot stand is drawn anew every time (soldiers/deploy.js). A few of them get a trade of their own, more on harder levels.
export function fighters(ctx, dir) {
  /** Who has a trade of his own this time (roles.js): never a driver, a man at a mounted gun, a rider or somebody inside a house. */
  const muster = () => { dir.deploy.muster(dir.foot, dir.foot.length, ctx.player?.pos); for (const s of dir.squads) s.members = dir.list.filter((f) => f.squad === s); trades(); }, trades = () => { for (const f of dir.list) { f.setRole(null); f.setArm(f.o.arm || 'ak'); } const L = dir.list.filter((f) => !f.o.truck?.isBeast && (!f.o.seat || !['drive', 'gunner'].includes(f.o.seat.pose)) && (f.arm === 'ak' || f.arm === 'ar') && !f.o.post?.indoor), n = { easy: [1, 1, 1, 1], normal: [1, 3, 2, 2], hard: [2, 4, 3, 3] }[ctx.settings.difficulty] || [1, 3, 2, 2]; ['radio', 'heavy', 'grenadier', 'runner'].forEach((role, i) => { for (let k = n[i]; k > 0 && L.length; k--) L.splice(Math.floor(dir.rng() * L.length), 1)[0].setRole(role); }); };
  return { muster };
}
