/* How Gato moves. Nothing here is a canned animation: his body is a physical weight, his paws hold real points on real
   surfaces, and the arms pull the body towards wherever the paws are. Units are metres and seconds. */
window.GatoPlayer = (() => {
  const { clamp, lerp, sound } = window.Gato, G3 = window.Gato3D, { V, T } = G3;

  const SIZE = 1.25;              // Gato is 1.3 m tall
  const FEET = .55;               // from the middle of his body down to his base
  const SHOULDER = { side: .175, up: .04 };
  const RIDE = .65;               // how high his arms carry him off the ground
  const DT = 1 / 60;
  const UP = V(0, 1, 0);

  /* Every number you can feel. The tuning panel changes these live. */
  const DEFAULTS = { speed: 5.4, jump: 6.4, strength: 50, reach: .98, gravity: 14, look: 1, haul: 1, camera: 4.6, rise: .95 };

  const q = new T.Quaternion(), q2 = new T.Quaternion(), e = new T.Euler(0, 0, 0, "YXZ"), a = V(), b = V(), c = V();
  const flatLen = (v) => Math.hypot(v.x, v.z), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);

  /* A spring that eases in as well as out, whatever the frame rate. */
  const glide = (x, to, o, time, dt) => { if (dt <= 0) return x; const w = 2 / time, k = w * dt, f = 1 / (1 + k + .48 * k * k + .235 * k * k * k), off = x - to, t = (o.v + w * off) * dt; o.v = (o.v - w * t) * f; return to + (off + t) * f; };

  class Player {
    /* surface(collider) says what something is made of: { grip: "rough" | "plain" | "slick" } */
    constructor({ RAPIER, world, scene, camera, surface }) {
      Object.assign(this, { R: RAPIER, world, camera, surface }); this.tune = { ...DEFAULTS };
      this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setGravityScale(0).setCcdEnabled(true).setCanSleep(false));
      this.shape = world.createCollider(RAPIER.ColliderDesc.capsule(.22, .29).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0).setMass(14), this.body);
      this.probe = new RAPIER.Ball(.2); this.camBall = new RAPIER.Ball(.2);
      this.cat = new G3.Cat({ size: SIZE }); scene.add(this.cat.group);
      this.input = { x: 0, z: 0, sprint: false, jump: false, throw: false, paw: [false, false], look: { x: 0, y: 0 }, haul: 0 };
      this.events = {};           // land(speed), grab(hand), slip(hand), leap()
      this.solid = (col) => !col.isSensor() && (this.held === undefined || col.parent()?.handle !== this.held);   // everything except what he's carrying
      this.view = "third"; this.yaw = 0; this.pitch = -.16; this.home = V(0, 1, 0); this.homeYaw = 0;
      this.respawn();
    }
    respawn(at = this.home, yaw = this.homeYaw) {
      this.hands?.forEach((h, i) => { this.release(i); if (h.tool) this.events.drop?.(i); });
      this.p = at.clone(); this.prev = at.clone(); this.v = V(); this.body.setTranslation(at, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.yaw = yaw; this.pitch = this.view === "first" ? 0 : -.16; this.rig = null; this.face = yaw + Math.PI; this.grounded = false; this.ground = null; this.jumpLock = 0; this.jumpAsk = 0; this.coyote = 0; this.stun = 0; this.squash = 0; this.air = 0; this.gait = 0; this.lean = V(); this.time = 0; this.left = 0; this.camPos = null;
      this.hands = [0, 1].map((i) => ({ i, side: i ? -1 : 1, grip: null, wait: 0, plant: null, swing: 0, from: V(), at: V(at.x, at.y, at.z), goal: V(), dir: null }));
    }

    /* ---------- helpers ---------- */
    forward(out = V(), pitch = 0) { return out.set(-Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(this.yaw) * Math.cos(pitch)); }
    right(out = V()) { return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
    shoulder(i, p = this.p, out = V()) { const s = (i ? -1 : 1) * SHOULDER.side; return out.set(p.x + Math.cos(this.face) * s, p.y + SHOULDER.up, p.z - Math.sin(this.face) * s); }
    ray(from, dir, max) {
      const hit = this.world.castRayAndGetNormal(new this.R.Ray(from, dir), max, true, undefined, undefined, this.shape, undefined, this.solid);
      if (!hit) return null; const d = hit.timeOfImpact; return { d, col: hit.collider, p: V(from.x + dir.x * d, from.y + dir.y * d, from.z + dir.z * d), n: V(hit.normal.x, hit.normal.y, hit.normal.z) };
    }
    get rising() { return !this.grounded && !this.gripping && this.v.y > 1; }
    get gripping() { return this.hands.some((h) => h.grip && !h.grip.carry); }

    /* ---------- grabbing ---------- */
    /* Is there something here to hold, and how good a hold is it? */
    judge(i, hit, aim) {
      const s = this.shoulder(i), body = hit.col.parent(), light = body?.isDynamic() && body.mass() < 9, grip = this.surface(hit.col)?.grip || "plain", wall = hit.n.y < .5; let p = hit.p, edge = false, n = hit.n;
      if (wall && !light && hit.n.y > -.3) {          // a wall: look for a top edge just above the paw
        const over = V(p.x - n.x * .09, p.y + .42, p.z - n.z * .09), clear = !this.ray(V(p.x + n.x * .05, p.y, p.z + n.z * .05), UP, .4), top = clear && this.ray(over, V(0, -1, 0), .42);
        if (top && top.d > .02 && top.n.y > .7) { p = V(hit.p.x - n.x * .05, top.p.y, hit.p.z - n.z * .05); edge = true; }
      }
      if (this.swim && !light && n.y < -.3) return null;             // don't cling to the underside of things while floating
      const reach = p.distanceTo(s); if (reach > this.tune.reach * (light ? 1.4 : 1)) return null;
      if (!light && this.rising && p.y < s.y - .15) return null;      // on the way up, ignore what he just jumped off
      const to = p.clone().sub(s).normalize(); let score = to.dot(aim) * 1.6 + (light ? 1.4 : edge ? 2.6 : { rough: 1.8, plain: .7, slick: -.6 }[grip]) + (wall ? clamp(p.y - s.y, -.6, .9) * 1.1 : 0);
      if (!wall && this.grounded && !light && !edge) score -= 1.6;
      const other = this.hands[1 - i].grip; if (other && !other.carry && this.anchor(other).distanceTo(p) < .24) score -= 1.6;
      return { p, n, col: hit.col, body, light, grip: edge && grip !== "slick" ? "edge" : grip, edge, wall, score };
    }
    seek(i) {
      const look = clamp(this.pitch, -1.2, 1.2), aim = this.forward(V(), look), s = this.shoulder(i), found = [];
      const eye = this.camera.position, direct = this.ray(eye, this.camera.getWorldDirection(V()), 9);
      if (direct && direct.p.distanceTo(s) < this.tune.reach * 1.4) { const j = this.judge(i, direct, aim); if (j) { j.score += 1.2; j.direct = true; found.push(j); } }
      for (const up of [-.5, 0, .4, .8, 1.15, 1.45]) for (const side of [-.55, 0, .55]) {
        const pit = clamp(look * .6 + up, -1.4, 1.5), y = this.yaw + side, d = V(-Math.sin(y) * Math.cos(pit), Math.sin(pit), -Math.cos(y) * Math.cos(pit)), hit = this.ray(s, d, this.tune.reach * 1.4);
        if (hit) { const j = this.judge(i, hit, aim); if (j && (j.wall || j.light || !this.grounded)) found.push(j); }
      }
      // thin things (bars, posts, ropes) are easy to miss with a straight look, so feel around for them
      const near = s.clone().addScaledVector(aim, .45); near.y += .35;
      this.world.intersectionsWithShape(s, { x: 0, y: 0, z: 0, w: 1 }, this.hold ||= new this.R.Ball(1), (col) => {
        if (!this.surface(col)?.bar) return true; const q0 = col.projectPoint(near, true); if (!q0) return true; const p = V(q0.point.x, q0.point.y, q0.point.z), d = p.distanceTo(s); if (d > this.tune.reach || d < .05) return true;
        const to = p.clone().sub(s).divideScalar(d), block = this.ray(s, to, d - .04); if (block && block.col.handle !== col.handle) return true; const other = this.hands[1 - i].grip, taken = other && !other.carry && this.anchor(other).distanceTo(p) < .16 ? 1.2 : 0;
        if (this.rising && p.y < s.y - .15) return true;
        const mate = this.hands[1 - i].grip; if (mate?.col === col.handle && this.surface(col).bar !== "y" && this.input.z > .2) return true;   // swinging forward: wait for the next bar
        found.push({ p, n: this.surface(col).bar === "y" ? V(-to.x, 0, -to.z).normalize() : V(0, -1, 0), col, body: col.parent(), light: false, grip: "rough", edge: false, wall: true, bar: true, score: 2.2 + to.dot(aim) * 1.6 + clamp(p.y - s.y, -.6, .9) * 1.1 - taken }); return true;
      }, undefined, undefined, this.shape);
      if (this.grounded) for (let k = found.length; k--;) if (found[k].grip === "slick" && !found[k].edge) found.splice(k, 1);
      return found.sort((x, y) => y.score - x.score)[0] || null;
    }
    grab(i, t) {
      const h = this.hands[i], s = this.shoulder(i), local = t.p.clone(); if (t.body) { const bp = t.body.translation(), br = t.body.rotation(); local.sub(bp).applyQuaternion(q.set(br.x, br.y, br.z, br.w).invert()); }
      h.grip = { body: t.body, local, n: t.n.clone(), kind: t.grip, edge: t.edge, wall: t.wall, bar: this.surface(t.col)?.bar, col: t.col.handle, carry: t.light, arm: t.p.clone().sub(s), age: 0, slide: 0 };
      if (t.light) { this.held = t.body.handle; t.body.wakeUp(); t.body.setAngularDamping(6); }
      sound.grab(); this.events.grab?.(i, h.grip);
    }
    anchor(g, out = V()) { out.copy(g.local); if (g.body) { const bp = g.body.translation(), br = g.body.rotation(); out.applyQuaternion(q.set(br.x, br.y, br.z, br.w)).add(bp); } return out; }
    release(i, thrown = 0) {
      const h = this.hands[i], g = h.grip; if (!g) return; h.grip = null; h.wait = .14; h.plant = null;
      if (g.carry) { this.held = undefined; g.body.setAngularDamping(.3); const v = g.body.linvel(); if (thrown) { const f = this.forward(V(), this.pitch + .22).multiplyScalar(thrown); g.body.setLinvel({ x: v.x * .3 + f.x, y: v.y * .3 + f.y, z: v.z * .3 + f.z }, true); sound.whoosh(); } }
      else if (!this.gripping && this.v.length() > 4) { sound.whoosh(); this.events.leap?.(); this.cat.say(.25); }
    }

    /* ---------- one physics step ---------- */
    step() {
      const I = this.input, K = this.tune, dt = DT, tr = this.body.translation(), lv = this.body.linvel(); this.time += dt; this.prev.copy(this.p); this.p.set(tr.x, tr.y, tr.z); const p = this.p, v = this.v.set(lv.x, lv.y, lv.z);
      this.jumpLock -= dt; this.stun -= dt; if (I.jump) { this.jumpAsk = .14; I.jump = false; } this.jumpAsk -= dt;

      // what is under him
      let gap = Infinity, floor = null; const cast = this.world.castShape(p, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: -1, z: 0 }, this.probe, 0, 1.1, true, undefined, undefined, this.shape, undefined, this.solid);
      if (cast) { gap = cast.time_of_impact + .2; floor = this.ray(p, V(0, -1, 0), 1.6); if (!floor || floor.d > gap + .35) floor = { col: cast.collider, p: V(p.x, p.y - gap, p.z), n: V(cast.normal1.x, cast.normal1.y, cast.normal1.z) }; }
      const ride = floor?.col.parent()?.isKinematic() ? floor.col.parent().linvel() : null;      // standing on something that drifts
      const was = this.grounded, steep = floor && Math.abs(floor.n.y) < .62; this.grounded = !!floor && !steep && gap < RIDE + (was ? .16 : .02) && this.jumpLock <= 0; this.ground = this.grounded ? floor : null;
      const fall = -v.y; if (this.grounded && !was && !this.gripping) { if (fall > 2.5) { this.squash = clamp(fall / 12, .15, 1); sound.thud(clamp(fall / 22, .08, .6)); } if (fall > 13) { this.stun = .7; this.cat.say(.4); } if (fall > 2.5) this.events.land?.(fall); const up = this.surface(floor.col)?.bounce; if (up && fall > 1.5) { v.y = up; this.stun = 0; this.grounded = false; this.ground = null; this.jumpLock = .2; sound.whoosh(); this.squash = -.4; } }
      this.coyote = this.grounded ? .1 : this.coyote - dt; this.air = this.grounded || this.gripping ? 0 : this.air + dt;

      // paws: take hold, or let go
      for (const h of this.hands) { h.wait -= dt; if (h.tool) continue; if (!I.paw[h.i]) { if (h.grip) this.release(h.i, h.grip.carry ? this.flick() : 0); } else if (!h.grip && h.wait <= 0) { const t = this.seek(h.i); if (t && !(t.light && this.held !== undefined) && !(t.kind === "slick" && !t.edge && t.score < 0)) this.grab(h.i, t); } }
      if (I.throw) { I.throw = false; for (const h of this.hands) if (h.tool) this.events.drop?.(h.i); else if (h.grip?.carry) { this.release(h.i, 11); h.wait = .5; } }

      const wish = this.right(V()).multiplyScalar(I.x).addScaledVector(this.forward(b), I.z); if (wish.length() > 1) wish.normalize(); if (this.stun > 0) wish.multiplyScalar(.25);
      const holds = this.hands.filter((h) => h.grip && !h.grip.carry); let lift = false;
      if (holds.length) lift = this.hang(holds, wish, dt); else v.y -= K.gravity * dt;

      if (this.grounded && !lift) {                                      // arms as suspension: springy, but never bouncy
        const sag = RIDE - gap, push = clamp(sag * 190 - (v.y - (ride?.y || 0)) * 24, -30, 95); if (!holds.length) v.y += (push + K.gravity) * dt; else if (sag > 0) v.y = Math.max(v.y, sag * 6);
        const under = floor.col.parent(); if (under?.isDynamic()) under.applyImpulseAtPoint({ x: 0, y: -14 * K.gravity * dt * .6, z: 0 }, floor.p, true);
      }
      if (!holds.length) {
        const top = K.speed * (I.sprint ? 1.4 : 1), slick = this.grounded && this.surface(floor.col)?.grip === "slick";
        if (this.grounded) { const n = floor.n, want = a.copy(wish).multiplyScalar(top), grip = (slick ? 5 : wish.length() > .1 ? 32 : 38) * dt; want.y = 0; if (ride) { want.x += ride.x; want.z += ride.z; } const dx = want.x - v.x, dz = want.z - v.z, d = Math.hypot(dx, dz); if (d > 0) { const k = Math.min(1, grip / d); v.x += dx * k; v.z += dz * k; } if (n.y > .62 && n.y < .995 && gap < RIDE + .05) v.y = lerp(v.y, -(v.x * n.x + v.z * n.z) / n.y, .35); }
        else { const along = v.x * wish.x + v.z * wish.z, add = clamp(top * wish.length() - along, 0, 9 * dt); v.x += wish.x * add; v.z += wish.z * add; if (steep && gap < .7) { v.x += floor.n.x * 9 * dt; v.z += floor.n.z * 9 * dt; } }
      }
      if (this.jumpAsk > 0) {
        if (holds.length) { // kick off: up and wherever you're looking
          const f = this.forward(V()), into = holds.reduce((s, h) => s + h.grip.n.dot(f), 0) / holds.length, out = into < -.3 ? .6 : 4.2; for (const h of holds) { this.release(h.i); h.wait = .28; } v.x = v.x * .5 + f.x * out; v.z = v.z * .5 + f.z * out; v.y = Math.max(v.y, 0) * .4 + K.jump * (into < -.3 ? .98 : .85); this.jumpAsk = 0; this.jumpLock = .15; sound.whoosh();
        } else if (this.coyote > 0) { v.y = Math.max(v.y, 0) + K.jump; this.jumpAsk = this.coyote = 0; this.jumpLock = .18; this.grounded = false; sound.whoosh(); this.squash = -.35; }
      }
      const max = 26; if (v.length() > max) v.setLength(max); this.carry(dt); this.walk(dt); I.haul = 0;
      this.body.setLinvel(v, true); if (p.y < -25) this.respawn();
    }

    /* Hanging and hauling. arm = where the paw is, measured from the shoulder. Pull the mouse and the arm shortens; the body follows. */
    hang(holds, wish, dt) {
      const { v, tune: K, input: I } = this, err = V(), kin = V(); let drive = 0, up = 0;
      for (const h of holds) {
        const g = h.grip, s = this.shoulder(h.i), G = this.anchor(g), far = G.distanceTo(s); g.age += dt;
        // bad holds slide, then give way
        const bad = g.kind === "slick" ? (g.edge ? 1.6 : 99) : g.kind === "plain" && g.wall ? 1 : 0; if (bad && !this.grounded) { const slip = Math.max(0, g.age - (g.kind === "slick" ? (g.edge ? .8 : 0) : 1.1)); if (slip > 0) { g.slide = Math.min(5, slip * (g.kind === "slick" ? 9 : 1.7)); g.local.y -= g.slide * dt; const wall = this.ray(V(G.x + g.n.x * .1, G.y, G.z + g.n.z * .1), g.n.clone().negate(), .3); if (!wall || g.kind === "slick" && slip > .28) { this.release(h.i); h.wait = .3; this.events.slip?.(h.i); continue; } } }
        if (far > K.reach * 1.4) { this.release(h.i); this.events.slip?.(h.i); continue; }
        // steer the arm
        const into = g.wall ? -(wish.x * g.n.x + wish.z * g.n.z) : 0, arm = g.arm, rate = 1.9 * dt; arm.y -= I.haul * K.haul; g.pull = I.haul > 0 ? .6 : (g.pull || 0) - dt; if (g.bar && g.bar !== "y" && g.pull <= 0 && arm.y < K.reach) { arm.y += 2.6 * dt; arm.x *= 1 - 2 * dt; arm.z *= 1 - 2 * dt; }   // nothing pulling: dangle
        if (into > .3 || (!g.wall && I.z > .3 && G.y > s.y - .2)) { arm.y -= rate * Math.max(into, .7); if (G.y < s.y - .42) { arm.x -= wish.x * rate; arm.z -= wish.z * rate; } } else { arm.y += Math.max(0, -into) * rate; arm.x -= wish.x * rate * (g.wall ? 1 - Math.abs(g.n.x) : 1); arm.z -= wish.z * rate * (g.wall ? 1 - Math.abs(g.n.z) : 1); }
        if (g.edge && arm.y < -.42) { arm.x += g.n.x * 2.2 * dt; arm.z += g.n.z * 2.2 * dt; }      // chest is over the ledge: roll onto it
        if (arm.length() > K.reach) arm.setLength(K.reach);
        // straight arms let him swing, bent arms hold him
        const w = arm.y > 0 ? clamp((K.reach * .97 - arm.length()) / (K.reach * .12), 0, 1) : 1; if (w < .02) { arm.copy(G).sub(s); if (arm.length() > K.reach) arm.setLength(K.reach); } drive = Math.max(drive, w); err.add(G).sub(arm).sub(s); up += arm.y < 0 ? 1 : 0; if (g.body && !g.body.isFixed()) { const bv = g.body.linvel(); kin.set(bv.x, bv.y, bv.z); }
      }
      const live = holds.filter((h) => h.grip); if (!live.length) { v.y -= K.gravity * dt; return false; }
      err.divideScalar(live.length); const want = err.clone().multiplyScalar(15); if (want.length() > 9) want.setLength(9); want.add(kin);
      const force = want.sub(v).multiplyScalar(17), limit = K.strength * (live.length > 1 ? 1.3 : 1); if (force.length() > limit) force.setLength(limit); const heavy = this.grounded && err.y <= .06 ? .25 : 1;
      const before = v.clone(); v.addScaledVector(force, dt * drive * heavy); v.y -= K.gravity * dt * (1 - drive); if (drive < 1) { v.addScaledVector(wish, 7 * dt * (1 - drive)); v.multiplyScalar(1 - .22 * dt); }
      for (const h of live) { // arms are only so long
        const s = this.shoulder(h.i, this.p, c), G = this.anchor(h.grip, a), d = s.sub(G), l = d.length(); if (l > K.reach * .99) { d.divideScalar(l); const out = v.dot(d); if (out > 0) v.addScaledVector(d, -out); v.addScaledVector(d, -(l - K.reach * .99) * 9); }
        const B = h.grip.body; if (B?.isDynamic()) { const dv = v.clone().sub(before).multiplyScalar(-14 / live.length); dv.y -= 14 * K.gravity * dt / live.length; B.applyImpulseAtPoint(dv, this.anchor(h.grip, a), true); }
      }
      return err.y > .06 || up > 0;
    }
    /* Light things come to the paw. */
    flick() { return clamp(Math.hypot(this.spin?.x || 0, this.spin?.y || 0) * 1.25, 0, 10) > 2.4 ? clamp(Math.hypot(this.spin.x, this.spin.y) * 1.25, 0, 10) : 0; }
    carry(dt) {
      for (const h of this.hands) {
        const g = h.grip; if (!g?.carry) continue; const G = this.anchor(g), s = this.shoulder(h.i), t = s.clone().addScaledVector(this.forward(b, clamp(this.pitch, -.5, 1)), .82).addScaledVector(this.right(c), -h.side * .1); t.y -= .05; const d = t.sub(G), l = d.length(); if (l > 2) { this.release(h.i); h.wait = .4; continue; }
        const v = d.multiplyScalar(15); if (v.length() > 14) v.setLength(14); v.add(this.v); g.body.setLinvel(v, true);
      }
    }

    /* ---------- running on his arms: each paw plants on the real ground, stays put while he passes over it, then swings ahead ---------- */
    walk(dt) {
      const sp = flatLen(this.v), run = clamp((sp - 3) / 3, 0, 1); if (!this.grounded) { for (const h of this.hands) if (!h.grip) h.plant = null; return; }
      const L = lerp(.75, 1.75, clamp(sp / 7, 0, 1)), duty = lerp(.62, .5, run); if (sp > .5) this.gait += sp / L * dt; const off = lerp(.5, .16, run), out = lerp(.4, .33, run) * (1 + this.squash * .2), ahead = this.view === "first" ? .3 : .1;
      for (const h of this.hands) {
        if (h.grip || h.tool) continue; const ph = (this.gait + (h.i ? off : 0)) % 1, s = h.side * out, cx = Math.cos(this.face), sx = Math.sin(this.face), lead = sp > .5 ? L * duty * .5 : 0, vx = sp > .5 ? this.v.x / sp : 0, vz = sp > .5 ? this.v.z / sp : 0;
        const spot = V(this.p.x + cx * s + sx * ahead + vx * lead, this.p.y, this.p.z - sx * s + cx * ahead + vz * lead);
        const put = () => { const hit = this.ray(spot, V(0, -1, 0), 1.25); return hit ? hit.p : V(spot.x, this.p.y - RIDE, spot.z); };
        if (!h.plant) { h.plant = put(); h.swing = 0; h.step = 1; continue; }
        if (sp > .5) { const swing = ph > duty; if (swing) { if (!h.up) { h.up = true; h.from.copy(h.plant); } const k = (ph - duty) / (1 - duty), to = put(); h.plant.lerpVectors(h.from, to, k * k * (3 - 2 * k)); h.lift = Math.sin(k * Math.PI) * lerp(.12, .24, run); } else { if (h.up) { h.up = false; h.plant = put(); if (sp > 1.5) sound.thud(.035 + run * .05); } h.lift = 0; } }
        else { h.up = false; const to = put(); if (h.step < 1) { h.step = Math.min(1, h.step + dt / .16); h.plant.lerpVectors(h.from, to, h.step); h.lift = Math.sin(h.step * Math.PI) * .09; } else { h.lift = 0; if (h.plant.distanceTo(to) > .24 && this.hands[1 - h.i].step >= 1) { h.from.copy(h.plant); h.step = 0; } } }
      }
    }

    /* ---------- every drawn frame ---------- */
    update(dt) {
      const I = this.input, K = this.tune, busy = this.gripping, sens = .0024 * K.look; this.yaw = wrap(this.yaw - I.look.x * sens); this.spin = { x: lerp(this.spin?.x || 0, I.look.x * sens / Math.max(dt, .004), .4), y: lerp(this.spin?.y || 0, I.look.y * sens / Math.max(dt, .004), .4) };
      // pulling down is for climbing, not looking. The same pull carries on for a moment after letting go, so ignore that too
      this.pulled = busy ? 0 : (this.pulled ?? 9) + dt; const down = I.look.y > 0; if (busy && down) { I.haul += I.look.y * .0046; if (this.pitch > .35) this.pitch -= I.look.y * sens * .4; } else this.pitch = clamp(this.pitch - I.look.y * sens * (down ? clamp((this.pulled - .3) / .4, 0, 1) : 1), -1.35, 1.35); I.look.x = I.look.y = 0;
      this.left = Math.min(this.left + dt, .1); while (this.left >= DT) { this.step(); this.world.timestep = DT; this.world.step(); this.left -= DT; this.onStep?.(DT); const t = this.body.translation(); this.next = V(t.x, t.y, t.z); }
      this.draw(dt, this.left / DT);
    }
    draw(dt, k) {
      const { cat, v, hands } = this, first = this.view === "first", sp = flatLen(v), hold = hands.filter((h) => h.grip && !h.grip.carry), p = this.next ? a.copy(this.p).lerp(this.next, k).clone() : this.p.clone(); this.squash *= Math.exp(-8 * dt);
      // which way he faces
      let want = this.face; const cam = this.yaw + Math.PI; if (first || hands.some((h) => h.grip?.carry || h.tool)) want = cam; else if (hold.length) { const n = hold.reduce((s, h) => s.add(h.grip.n), V()); want = flatLen(n) > .4 ? Math.atan2(-n.x, -n.z) : cam; } else if (sp > .7) want = Math.atan2(v.x, v.z); else if (this.input.paw.some(Boolean)) want = cam;
      this.face = wrap(this.face + wrap(want - this.face) * ease(first ? 30 : this.grounded ? 12 : 7, dt)); cat.time ||= 0;
      // posture: lean into runs, hang from holds, stretch in the air
      const run = this.grounded ? clamp(sp / 7, 0, 1) : 0, beat = this.gait * Math.PI * 2, fwd = v.x * Math.sin(this.face) + v.z * Math.cos(this.face); let pitch = run * (.42 + Math.sin(beat + .6) * .13), roll = 0; if (!this.grounded && !hold.length) pitch = clamp(fwd * .06 - v.y * .02, -.3, .6); if (hold.length) { const s = hold.reduce((o, h) => o.add(this.anchor(h.grip)), V()).divideScalar(hold.length).sub(p); const side = s.x * Math.cos(this.face) - s.z * Math.sin(this.face), front = s.x * Math.sin(this.face) + s.z * Math.cos(this.face); if (s.y > 0) { roll = clamp(-side * .55, -.6, .6); pitch = clamp(front * .5 - .1, -.5, .6); } else pitch = .25; }
      if (first) { pitch *= .35; roll *= .5; } const m = ease(11, dt); this.lean.x = lerp(this.lean.x, pitch, m); this.lean.z = lerp(this.lean.z, roll, m);
      q2.setFromEuler(e.set(this.lean.x, this.face, this.lean.z)); const bob = run * Math.abs(Math.sin(beat)) * .07 - Math.max(0, this.squash) * .16, chest = V(p.x, p.y + .02 + bob, p.z); cat.group.quaternion.copy(q2); cat.group.position.copy(chest).add(b.set(0, -.57, 0).applyQuaternion(q2)); const sq = this.squash; cat.group.scale.set(SIZE * (1 + sq * .1), SIZE * (1 - sq * .16), SIZE * (1 + sq * .1));
      // face
      const speed = v.length(); cat.mood = this.stun > 0 ? "dazed" : -v.y > 11 ? "shocked" : hold.some((h) => h.grip.slide > .2) ? "shocked" : hold.length ? (hold.some((h) => h.grip.arm.y < .35) ? "angry" : "smug") : speed > 6 ? "happy" : this.mood || "calm";
      const turn = clamp(wrap(cam - this.face), -1, 1), h = ease(10, dt); cat.turn.y = lerp(cat.turn.y, turn * .7, h); cat.turn.x = lerp(cat.turn.x, clamp(-this.pitch * .6 - this.lean.x * .8, -.8, .7), h); cat.look.set(turn * .4, this.pitch * .5, 1); cat.update(Math.max(dt, .001));
      cat.bones.Head.scale.setScalar(first ? .001 : 1);
      // paws
      for (const n of hands) {
        const g = n.grip, i = n.i, s = this.shoulder(i, p, V()); let to = n.goal, dir = null, rate = 30, curl = 0;
        if (g) { this.anchor(g, to); to.addScaledVector(g.n, .035); rate = 60; curl = g.edge || g.carry ? .85 : .5; if (!g.carry) { dir = g.edge ? V(-g.n.x, .15, -g.n.z).normalize() : g.wall ? V(-g.n.x * .25, 1, -g.n.z * .25).normalize() : null; if (!g.wall && g.n.y < -.3) dir = V(Math.sin(this.face), .4, Math.cos(this.face)).normalize(); } }
        else if (n.tool) { const f = this.forward(b, clamp(this.pitch, -1.2, 1.2)); to.copy(s).addScaledVector(f, .66 - (n.kick || 0) * .2).addScaledVector(this.right(c), -n.side * (first ? -.02 : .06)); to.y += -.04 + (n.kick || 0) * .12; n.kick = (n.kick || 0) * Math.exp(-14 * dt); dir = V(f.x, f.y, f.z); rate = 34; curl = .9; }
        else if (this.input.paw[i]) { this.forward(to, clamp(this.pitch * .7 + .25, -1, 1.3)).multiplyScalar(.86).add(s); rate = 26; }
        else if (this.grounded && first) {   // paws view: keep them where you can see them, paddling as he runs
          const f = this.forward(b), wave = Math.sin((this.gait + (i ? lerp(.5, .16, run) : 0)) * Math.PI * 2), k = clamp(sp / 2, 0, 1); to.copy(s).addScaledVector(f, .66 + wave * .16 * k).addScaledVector(this.right(c), -n.side * .02); to.y += .03 - k * .12 + Math.cos((this.gait + (i ? lerp(.5, .16, run) : 0)) * Math.PI * 2) * .2 * k + Math.sin(cat.time * 1.8 + i) * .012; rate = 28; dir = V(f.x, .12, f.z); }
        else if (this.grounded && n.plant) { to.copy(n.plant); to.y += .035 + (n.lift || 0); rate = 45; dir = n.lift > .03 ? null : V(Math.sin(this.face), -.05, Math.cos(this.face)); }
        else { const f = V(Math.sin(this.face), 0, Math.cos(this.face)), rise = clamp(v.y / 6, -1, 1), flap = -v.y > 9 ? Math.sin(cat.time * 22 + i * 2) * .22 : 0; to.copy(s).addScaledVector(f, first ? .62 : lerp(.42, -.15, rise * .5 + .5)); to.x += Math.cos(this.face) * n.side * (first ? .12 : .38); to.z -= Math.sin(this.face) * n.side * (first ? .12 : .38); to.y += (first ? .02 : lerp(.15, -.5, rise * .5 + .5)) + flap; rate = 14; }
        const lag = n.at.distanceTo(to); if (lag > 4) n.at.copy(to); else n.at.lerp(to, ease(rate, dt)); if (g && g.age > .1) n.at.copy(to); cat.reach(i, n.at, dir, 1.55); cat.grip(i, curl);
      }
      this.shown = p; this.look(p, dt, first);
    }
    /* ---------- camera ---------- */
    /* One rule: it only ever turns, tilts or zooms when you tell it to. It glides after Gato on soft springs, and walls that
       get in the way fade out (see through.js) instead of pushing the camera around. */
    look(p, dt, first) {
      const cam = this.camera, K = this.tune, tall = cam.aspect < .8, fov = first ? 82 : tall ? 72 : 60; cam.up.copy(UP);
      if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
      if (first) {
        this.eyeY = this.eyeY == null || Math.abs(this.eyeY - p.y) > 3 ? p.y : lerp(this.eyeY, p.y, ease(40, dt)); cam.position.set(p.x, this.eyeY + .37, p.z).add(this.forward(b).multiplyScalar(.13)); cam.lookAt(b.copy(cam.position).add(this.forward(c, this.pitch)));
        this.rig = null; this.blocked = false; return;
      }
      const under = this.ray(p, V(0, -1, 0), 9), ground = under ? under.p.y : p.y - 9;
      const R = this.rig ||= { at: p.clone(), sp: V(), floor: ground, fs: { v: 0 }, far: K.camera, zs: { v: 0 } }; if (R.at.distanceTo(p) > 7) { R.at.copy(p); R.sp.set(0, 0, 0); R.floor = ground; }
      for (const [k, time] of [["x", .07], ["y", .13], ["z", .07]]) { const o = { v: R.sp[k] }; R.at[k] = glide(R.at[k], p[k], o, time, dt); R.sp[k] = o.v; }
      R.floor = glide(R.floor, ground, R.fs, .3, dt); R.far = glide(R.far, K.camera * (tall ? 1.15 : 1), R.zs, .15, dt);
      // looking up brings it smoothly in along the ground, so it never digs into the floor
      const pit = clamp(this.pitch, -1.3, 1.15), eye = V(R.at.x, R.at.y + K.rise, R.at.z), sink = Math.sin(pit), room = Math.max(.5, eye.y - R.floor - .3); let d = R.far; if (sink > .001) { const most = room / sink; d = -Math.log(Math.exp(-d * 2.5) + Math.exp(-most * 2.5)) / 2.5; }
      cam.position.copy(eye).addScaledVector(this.forward(b, pit), -Math.max(.9, d)); cam.lookAt(c.copy(cam.position).add(b)); cam.updateMatrixWorld();
      // is anything solid between the camera and him?
      this.blocked = false; for (const h of [.35, -.1]) { const from = V(p.x, p.y + h, p.z), to = cam.position.clone().sub(from), l = to.length(), hit = this.world.castRay(new this.R.Ray(from, to.divideScalar(l)), l, true, undefined, undefined, this.shape, undefined, (col) => !col.isSensor() && !col.parent()?.isDynamic() && !this.surface(col)?.bar); if (hit) this.blocked = true; }
    }
  }
  return { Player, DEFAULTS, SIZE, DT };
})();
