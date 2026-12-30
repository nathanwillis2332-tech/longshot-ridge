// The keeper of the frame rate: one long stop changes nothing, several in a row make the picture as light as it can be at once.
globalThis.document = { hidden: false }; globalThis.innerWidth = 400; globalThis.innerHeight = 800; const { DynRes } = await import('../../../src/core/dynres.js'); let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n, JSON.stringify(x)); };
const mk = () => { const c = { resScale: 1, shed: 0, pipeline: { floorScale: 0.6, size: { x: 1, y: 1 }, resize() {} } }; return [c, new DynRes(c)]; };
{ const [c, D] = mk(); D.frame(900); for (let i = 0; i < 30; i++) D.frame(16); D.frame(900); ok('a hiccup now and then changes nothing', c.shed === 0 && c.resScale === 1, c.resScale); }
{ const [c, D] = mk(); for (let i = 0; i < 3; i++) D.frame(900); ok('three long stops in a row: everything off, lowest size', c.shed === 3 && c.resScale === 0.6, [c.shed, c.resScale]); }
{ const [c, D] = mk(); document.hidden = true; for (let i = 0; i < 9; i++) D.frame(1000); ok('a tab in the background changes nothing', c.shed === 0 && c.resScale === 1, c.shed); }
process.exit(bad ? 1 : 0);
