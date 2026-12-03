// What every device shares, and the two simplest ones: the switch and the hub.
import { makeMac, MAC_ALL } from './addr.js';

let deviceCount = 0;
export class Device {
  constructor(sim, id, name) { this.sim = sim; this.id = id; this.name = name; this.num = ++deviceCount; this.ports = []; }
  addPort(name) { const p = { device: this, name, index: this.ports.length, mac: makeMac(this.num, this.ports.length + 1), link: null, up: true }; this.ports.push(p); return p; }
  port(name) { return this.ports.find(p => p.name === name); }
  put(port, frame) {
    if (!port.link || !port.up) return;
    frame.id = ++this.sim.ids.frame; port.link.send(port, frame);
  }
  say(text, extra = {}) { this.sim.emit('say', { device: this, text, ...extra }); } // a short remark the screen can show
}
export const resetDeviceCount = () => { deviceCount = 0; };

// A switch learns which MAC address is behind which port by reading the source of every frame.
// If it knows where the destination is, only that port gets the frame; if not, all of them do (flooding).
export class Switch extends Device {
  constructor(sim, id, name, { age = 300000 } = {}) { super(sim, id, name); this.kind = 'switch'; this.table = new Map(); this.age = age; this.learnVlans = false; }
  addPort(name, { vlan = 1, trunk = false } = {}) { return Object.assign(super.addPort(name), { vlan, trunk }); }
  receive(port, frame) {
    if (frame.flip != null) { this.sim.emit('drop', { frame, device: this, why: 'damaged: the frame check does not match' }); return; } // the frame check at the end of every Ethernet frame
    const vlan = port.trunk ? frame.vlan || 1 : port.vlan, key = vlan + '|' + frame.src, old = this.table.get(key);
    if (!old || old.port !== port) { this.table.set(key, { mac: frame.src, vlan, port, at: this.sim.now }); this.sim.emit('table', { device: this, what: 'mac', text: `${frame.src} is behind ${port.name}` }); } else old.at = this.sim.now;
    const hit = frame.dst !== MAC_ALL && this.table.get(vlan + '|' + frame.dst), known = hit && this.sim.now - hit.at < this.age;
    const out = known ? (hit.port === port ? [] : [hit.port]) : this.ports.filter(p => p !== port && p.link && (p.trunk || p.vlan === vlan));
    this.sim.emit('switched', { device: this, frame, port, out, flooded: !known });
    this.sim.in(0.01, () => { for (const p of out) this.put(p, { ...frame, vlan: p.trunk && vlan !== 1 ? vlan : undefined }); });
  }
  linkChanged(port, up) { if (!up) for (const [k, e] of this.table) if (e.port === port) this.table.delete(k); }
  clear() { this.table.clear(); }
}

// A hub has no memory: it repeats everything to everyone. (Old, but it shows why switches exist.)
export class Hub extends Device {
  constructor(sim, id, name) { super(sim, id, name); this.kind = 'hub'; }
  receive(port, frame) { for (const p of this.ports) if (p !== port && p.link) this.put(p, { ...frame }); }
}
