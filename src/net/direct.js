// A direct line from one browser to the other (WebRTC, encrypted), if their networks allow one. The room (room.js) only carries the few words with which they find each other.
// Two channels: r arrives always and in order, u may lose something (positions). When it works, breaks and is tried again decides link.js.
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
export class Direct {
  /** offer: this side begins. n: number of the attempt. sig(d): send this to the other side's hear(). local: both on this machine (checks). on: { open(), text(s), bytes(buffer), shut() } */
  constructor({ offer, n, sig, local = false, on }) {
    this.n = n; this.sig = sig; this.on = on; this.open = false; this.done = false; this.kept = []; this.late = []; const p = (this.p = new RTCPeerConnection({ iceServers: local ? [] : STUN })), end = () => this.end();
    this.r = p.createDataChannel('r', { negotiated: true, id: 0, ordered: true }); this.u = p.createDataChannel('u', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); for (const c of [this.r, this.u]) { c.binaryType = 'arraybuffer'; c.onopen = () => { if (!this.open && this.r.readyState === 'open' && this.u.readyState === 'open') { this.open = true; this.on.open(); } }; c.onclose = end; c.onerror = () => {}; c.onmessage = ({ data: d }) => { if (this.done) return; if (typeof d === 'string') { if (c === this.r) this.on.text(d); } else if (d instanceof ArrayBuffer) this.on.bytes(d); }; }
    p.onicecandidate = ({ candidate: c }) => { if (!c || this.done) return; this.late.push(c.toJSON()); this.t ||= setTimeout(() => { this.t = 0; if (!this.done) this.sig({ n, c: this.late.splice(0) }); }, 120); }; p.onconnectionstatechange = () => { if (['failed', 'closed'].includes(p.connectionState)) end(); };
    if (offer) this._try(async () => { await p.setLocalDescription(await p.createOffer()); this.sig({ n, o: p.localDescription.sdp }); });
  }
  async _try(f) { try { await f(); } catch (e) { console.warn('direct', e?.message || e); this.end(); } }
  /** What the other side's sig() has said. */
  hear(d) {
    const p = this.p; if (this.done) return; const add = async (L) => { for (const c of L) try { await p.addIceCandidate(c); } catch {} }; this.work = (this.work || Promise.resolve()).then(() => this._try(async () => {
      if (typeof d.o === 'string') { await p.setRemoteDescription({ type: 'offer', sdp: d.o }); await p.setLocalDescription(await p.createAnswer()); this.sig({ n: this.n, a: p.localDescription.sdp }); await add(this.kept.splice(0)); } else if (typeof d.a === 'string') { await p.setRemoteDescription({ type: 'answer', sdp: d.a }); await add(this.kept.splice(0)); } else if (Array.isArray(d.c)) { if (p.remoteDescription) await add(d.c.slice(0, 40)); else this.kept.push(...d.c.slice(0, 40)); }
    }));
  }
  text(s) { try { if (this.r.readyState !== 'open') return false; this.r.send(s); return true; } catch { return false; } }
  bytes(b) { try { if (this.u.readyState !== 'open' || this.u.bufferedAmount > 60000) return false; this.u.send(b); return true; } catch { return false; } }
  end() { if (this.done) return; this.done = true; this.open = false; clearTimeout(this.t); try { this.p.close(); } catch {} this.on.shut(); }
}
