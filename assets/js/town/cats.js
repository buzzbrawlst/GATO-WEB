/* The other cats. They sit, look, hop about and wave. Hit one hard enough and it goes completely limp. */
window.GatoCats = ({ RAPIER: R, world, scene, ground, water }) => {
  const { clamp, lerp, rand, pick, sound } = window.Gato, G3 = window.Gato3D, { V, T } = G3, SIZE = 1.25, UP = V(0, 1, 0), q = new T.Quaternion(), q2 = new T.Quaternion(), e = new T.Euler(), a = V(), b = V();
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)), ease = (r, dt) => 1 - Math.exp(-r * dt);

  class Npc {
    constructor(p, { yaw = rand(-3, 3), coat = pick(["white", "white", "tan", "grey"]), still = false } = {}) {
      this.kind = "cat"; this.cat = new G3.Cat({ size: SIZE, coat }); this.cat.group.visible = false; scene.add(this.cat.group); this.mesh = this.cat.group; this.home = V().copy(p); this.still = still; this.hp = 3; this.limp = 0; this.yaw = yaw; this.goal = yaw; this.wait = rand(.5, 3); this.greet = 0; this.air = 0; this.voice = rand(.8, 1.35);
      this.b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q.setFromAxisAngle(UP, yaw)).setCcdEnabled(true).setAngularDamping(1.2).setLinearDamping(.05)); this.c = world.createCollider(R.ColliderDesc.capsule(.2, .3).setMass(6).setFriction(.9).setRestitution(.12), this.b);
      this.paws = [0, 1].map((i) => ({ at: V().copy(p), was: V().copy(p), side: i ? -1 : 1 })); this.floor = p.y - .6; this.hidden = false; this.look = 0;
    }
    get out() { return this.hp <= 0; }
    get loose() { return this.limp > 0 || this.out; }
    /* returns true the moment a hit knocks it out */
    hurt(n, hold = 2.5) { const was = this.out; this.hp -= n; this.limp = Math.max(this.limp, hold); this.cat.say(.35); if (!was) sound.meow(this.voice * (this.out ? .7 : 1.35)); return !was && this.out; }
    step(dt, player, held) {
      const b0 = this.b, p = b0.translation(), v = b0.linvel(), deep = water(p); if (held) { this.limp = Math.max(this.limp, .5); this.wait = 1; }
      if (deep !== null && p.y < deep + .1) { const k = clamp((deep + .1 - p.y) / .5, 0, 1); b0.setLinvel({ x: v.x * (1 - 1.6 * dt), y: v.y * (1 - 2.4 * dt) + 14 * k * 1.25 * dt, z: v.z * (1 - 1.6 * dt) }, true); }
      if (this.limp > 0) this.limp -= dt; if (this.loose || held) return;
      // get up and stay up
      const r = b0.rotation(); q.set(r.x, r.y, r.z, r.w); a.copy(UP).applyQuaternion(q); const tilt = a.clone().cross(UP); this.yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
      const near = Math.hypot(player.x - p.x, player.z - p.z), sees = near < 9 && Math.abs(player.y - p.y) < 4; if (sees) this.goal = Math.atan2(player.x - p.x, player.z - p.z); if (near < 5 && this.greet <= -9) { this.greet = 2.4; sound.meow(this.voice); this.cat.say(.4); } this.greet -= dt;
      const w = b0.angvel(), turn = clamp(wrap(this.goal - this.yaw), -1, 1); b0.setAngvel({ x: lerp(w.x, tilt.x * 9, .3), y: lerp(w.y, turn * 5, .3), z: lerp(w.z, tilt.z * 9, .3) }, true);
      const under = ground(p, this.b); this.floor = under ?? p.y - 9; const on = p.y - this.floor < .62; this.air = on ? 0 : this.air + dt;
      if (on && (this.wait -= dt) < 0 && a.y > .9) {
        this.wait = rand(1.2, 5); const far = Math.hypot(this.home.x - p.x, this.home.z - p.z); if (sees && near < 2 || this.still && far < 1) return;
        const go = far > 5 ? Math.atan2(this.home.x - p.x, this.home.z - p.z) : sees && near > 3 && Math.random() < .5 ? this.goal : this.goal = rand(-3.14, 3.14); b0.applyImpulse({ x: Math.sin(go) * 11, y: 19, z: Math.cos(go) * 11 }, true); if (Math.random() < .4) this.wait = .5;
      }
    }
    draw(dt, player, cam) {
      const p = this.b.translation(), r = this.b.rotation(), g = this.cat.group; a.set(p.x, p.y, p.z); const far = a.distanceTo(cam.position), ahead = b.copy(a).sub(cam.position).dot(cam.getWorldDirection(V())); g.visible = far < 90 && ahead > -3; if (!g.visible) return;
      if (far > 30 && (this.skip = !this.skip)) return; q.set(r.x, r.y, r.z, r.w); g.quaternion.copy(q); g.position.copy(a).add(b.set(0, -.55, 0).applyQuaternion(q)); const v = this.b.linvel(), speed = Math.hypot(v.x, v.y, v.z), C = this.cat;
      C.mood = this.out ? "dazed" : this.limp > 0 ? (speed > 4 ? "shocked" : "dazed") : this.air > .35 ? "shocked" : this.greet > 0 ? "happy" : this.mood || "calm";
      const t = this.loose ? 0 : clamp(wrap(Math.atan2(player.x - p.x, player.z - p.z) - this.yaw), -1, 1) * (Math.hypot(player.x - p.x, player.z - p.z) < 12 ? 1 : 0); C.turn.y = lerp(C.turn.y, t * .7, ease(6, dt)); C.look.x = t * .5; C.turn.x = lerp(C.turn.x, this.loose ? .5 + Math.sin(C.time * 9) * Math.min(.3, speed * .05) : 0, ease(6, dt)); C.turn.z = lerp(C.turn.z, this.loose ? clamp(v.x * .1, -.5, .5) + .25 : 0, ease(5, dt)); C.update(dt);
      const floor = this.loose ? ground(p, this.b) ?? p.y - 9 : this.floor;
      for (const [i, h] of this.paws.entries()) {
        const s = b.set(h.side * .175, .05, 0).applyQuaternion(q).add(a).clone(); let dir = null;
        if (this.loose || this.air > .2) { // rag arms: weights on strings
          const n = h.at.clone().multiplyScalar(2).sub(h.was).lerp(h.at, 1 - Math.exp(-3 * dt)); h.was.copy(h.at); n.y -= 12 * dt * dt; if (n.y < floor + .04) { n.y = floor + .04; n.lerp(h.was, .5); } const d = n.clone().sub(s), l = d.length(); if (l > .82) n.copy(s).addScaledVector(d, .82 / l); if (l < .3) n.addScaledVector(b.set(h.side, 0, .3).applyQuaternion(q), .3 - l); h.at.copy(n);
        } else {
          const f = b.set(h.side * .34, 0, .16).applyQuaternion(q).add(a).clone(); if (this.greet > 0 && i === 0) { f.y = p.y + .62 + Math.sin(C.time * 11) * .05; f.x += Math.cos(this.yaw) * Math.sin(C.time * 11) * .16; f.z -= Math.sin(this.yaw) * Math.sin(C.time * 11) * .16; dir = V(0, 1, 0); } else { f.y = this.floor + .035; dir = V(Math.sin(this.yaw), -.05, Math.cos(this.yaw)); } h.at.lerp(f, ease(14, dt)); h.was.copy(h.at);
        }
        C.reach(i, h.at, dir, 1.5); C.grip(i, this.loose ? .35 : 0);
      }
    }
    gone() { world.removeRigidBody(this.b); scene.remove(this.cat.group); }
  }
  return { Npc };
};
