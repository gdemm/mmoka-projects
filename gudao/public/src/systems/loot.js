import * as THREE from 'three';
import { GUN_DB } from '../combat/guns.js';
import { mulberry32 } from '../core/noise.js';

// ---------------------------------------------------------------------------
// Loot — ground items, quality-weighted spawn tables, player gear & pickup.
//
// Item kinds: gun_pistol / gun_smg / gun_rifle / gun_shotgun / gun_sniper,
//             ammo (+60发, shared reserve for all guns), vest1/2/3
//             (防弹衣 I/II/III -> damage taken x0.75/0.6/0.45), bandage
//             (绷带 +20, cast 1.5s, handled by player), medkit (急救包 +75,
//             cast 3.0s, handled by player).
//
// NOTE: bots do NOT use ground items — they acquire gear on timers inside
// bots.js (see spec). Loot only serves the player.
// ---------------------------------------------------------------------------

const PICKUP_RANGE = 2.2;     // metres, horizontal
const PICKUP_DY = 2.5;        // vertical tolerance
const ANIM_RANGE = 80;        // bob/spin only within this distance of player
const AMMO_CAP = 240;
const BANDAGE_CAP = 10;
const MEDKIT_CAP = 4;
const AMMO_PER_PICKUP = 60;
const BANDAGE_PER_PICKUP = 2;
const MEDKIT_PER_PICKUP = 1;

// Damage-taken multiplier by vest tier (index = playerGear.vest).
const VEST_MULT = [1, 0.75, 0.6, 0.45];

const ITEM_INFO = {
  ammo: { name: '弹药', tier: 1 },
  vest1: { name: '防弹衣 I', tier: 1 },
  vest2: { name: '防弹衣 II', tier: 2 },
  vest3: { name: '防弹衣 III', tier: 3 },
  bandage: { name: '绷带', tier: 1 },
  medkit: { name: '急救包', tier: 2 },
};

// Quality-weighted spawn tables. Each table's weights sum to exactly 1.0.
const LOOT_TABLES = {
  1: [
    ['gun_pistol', 0.20],
    ['gun_smg', 0.15],
    ['gun_shotgun', 0.10],
    ['ammo', 0.25],
    ['bandage', 0.20],
    ['vest1', 0.07],
    ['medkit', 0.03],
  ],
  2: [
    ['gun_rifle', 0.18],
    ['gun_smg', 0.12],
    ['gun_shotgun', 0.10],
    ['gun_sniper', 0.03],
    ['ammo', 0.22],
    ['vest2', 0.12],
    ['medkit', 0.12],
    ['bandage', 0.08],
    ['vest1', 0.03],
  ],
  3: [
    ['gun_rifle', 0.22],
    ['gun_sniper', 0.12],
    ['ammo', 0.20],
    ['vest3', 0.12],
    ['vest2', 0.10],
    ['medkit', 0.16],
    ['bandage', 0.08],
  ],
};

// 每个刷新点 65% 概率按品质表刷出一件物资（spec 规定）。
const SPAWN_CHANCE = 0.65;

const RING_COLORS = { 1: 0xffffff, 2: 0x4d8dff, 3: 0xb066ff };
const VEST_COLORS = { 1: 0x8e9399, 2: 0x3f74d8, 3: 0x8a4fd0 };

export class Loot {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    this.root.name = 'loot';
    this.game.scene.add(this.root);

    this.items = [];
    this.time = 0;
    this._seed = 9101;
    this._nearest = null;
    this._promptText = null;

    // Player gear — the single source of truth read by guns.js / hud.js /
    // player.js. slots hold gun instances {id, mag, db} or null.
    this.playerGear = { slots: [null, null], active: 0, vest: 0, bandages: 0, medkits: 0, ammo: 0 };

    this._buildShared();
    this.generate();
  }

  // ---- shared geometry / materials (one set, reused by every ground item) --

  _buildShared() {
    this.geo = {
      ring: new THREE.CircleGeometry(0.55, 28),
      ammo: new THREE.BoxGeometry(0.32, 0.18, 0.22),
      vest: new THREE.BoxGeometry(0.42, 0.5, 0.24),
      bandage: new THREE.CylinderGeometry(0.12, 0.12, 0.2, 14),
      medkit: new THREE.BoxGeometry(0.42, 0.26, 0.3),
      crossA: new THREE.BoxGeometry(0.26, 0.03, 0.09),
      crossB: new THREE.BoxGeometry(0.09, 0.03, 0.26),
    };
    this.ringMats = {};
    for (const tier of [1, 2, 3]) {
      this.ringMats[tier] = new THREE.MeshBasicMaterial({
        color: RING_COLORS[tier],
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    }
    this.mats = {
      ammo: new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.65, metalness: 0.15 }),
      bandage: new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.9 }),
      medkit: new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.6 }),
      cross: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.55 }),
      vest: {},
    };
    for (const tier of [1, 2, 3]) {
      this.mats.vest[tier] = new THREE.MeshStandardMaterial({ color: VEST_COLORS[tier], roughness: 0.75 });
    }
  }

  // ---- helpers --------------------------------------------------------------

  isGunKind(kind) {
    return kind.indexOf('gun_') === 0;
  }

  itemName(kind, gun) {
    if (this.isGunKind(kind)) {
      const db = gun ? gun.db : GUN_DB[kind.slice(4)];
      return db ? db.name : kind;
    }
    return ITEM_INFO[kind] ? ITEM_INFO[kind].name : kind;
  }

  itemTier(kind) {
    if (this.isGunKind(kind)) {
      const db = GUN_DB[kind.slice(4)];
      return (db && db.rarity) || 1;
    }
    return ITEM_INFO[kind] ? ITEM_INFO[kind].tier : 1;
  }

  makeGunInstance(id) {
    const db = GUN_DB[id];
    return { id, mag: db.mag, db };
  }

  // Damage-taken multiplier for the player's current vest tier.
  vestMultiplier() {
    return VEST_MULT[this.playerGear.vest] || 1;
  }

  // Reserve-ammo helper for guns.js reload: takes up to n, returns taken.
  takeAmmo(n) {
    const t = Math.min(n, this.playerGear.ammo);
    this.playerGear.ammo -= t;
    return t;
  }

  getActiveGun() {
    return this.playerGear.slots[this.playerGear.active];
  }

  // 别名（外部巡检/调试约定名）：地面物品数组
  get groundItems() {
    return this.items;
  }

  // ---- world generation -----------------------------------------------------

  rollKind(rand, quality) {
    const table = LOOT_TABLES[quality] || LOOT_TABLES[1];
    let r = rand();
    for (let i = 0; i < table.length; i++) {
      r -= table[i][1];
      if (r <= 0) return table[i][0];
    }
    return table[table.length - 1][0];
  }

  generate() {
    const spawns = (this.game.poi && this.game.poi.lootSpawns) || [];
    const rand = mulberry32(this._seed++);
    for (const s of spawns) {
      if (rand() >= SPAWN_CHANCE) continue;
      const kind = this.rollKind(rand, s.quality || 1);
      this.spawnGroundItem(kind, s.pos);
    }
  }

  // Spawns one ground item; gunInstance (optional) preserves a dropped gun's
  // current mag. Returns the item record.
  spawnGroundItem(kind, pos, gunInstance = null) {
    let gun = null;
    if (this.isGunKind(kind)) {
      gun = gunInstance || this.makeGunInstance(kind.slice(4));
    }
    const tier = this.itemTier(kind);

    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, pos.z);

    const ring = new THREE.Mesh(this.geo.ring, this.ringMats[tier]);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);

    const built = this._buildVisual(kind, gun);
    const spin = new THREE.Group();
    spin.add(built.mesh);
    spin.position.y = built.hover;
    group.add(spin);

    this.root.add(group);

    const item = {
      kind,
      name: this.itemName(kind, gun),
      tier,
      gun,
      pos: group.position,
      group,
      spin,
      hover: built.hover,
      phase: this.items.length * 1.71,
      active: true,
    };
    this.items.push(item);
    return item;
  }

  _buildVisual(kind, gun) {
    if (this.isGunKind(kind)) {
      const id = gun ? gun.id : kind.slice(4);
      const sc = this.game.assets.getScene(id);
      sc.scale.setScalar(0.13);
      sc.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(sc);
      const c = box.getCenter(new THREE.Vector3());
      sc.position.sub(c);
      sc.traverse((o) => {
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; }
      });
      const holder = new THREE.Group();
      holder.add(sc);
      return { mesh: holder, hover: 0.45 };
    }
    if (kind === 'ammo') {
      const m = new THREE.Mesh(this.geo.ammo, this.mats.ammo);
      m.castShadow = true;
      return { mesh: m, hover: 0.3 };
    }
    if (kind === 'bandage') {
      const m = new THREE.Mesh(this.geo.bandage, this.mats.bandage);
      m.rotation.z = Math.PI / 2;
      m.castShadow = true;
      return { mesh: m, hover: 0.28 };
    }
    if (kind === 'medkit') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(this.geo.medkit, this.mats.medkit);
      body.castShadow = true;
      g.add(body);
      const a = new THREE.Mesh(this.geo.crossA, this.mats.cross);
      a.position.y = 0.145;
      g.add(a);
      const b = new THREE.Mesh(this.geo.crossB, this.mats.cross);
      b.position.y = 0.145;
      g.add(b);
      return { mesh: g, hover: 0.32 };
    }
    // vest1/2/3
    const tier = this.itemTier(kind);
    const m = new THREE.Mesh(this.geo.vest, this.mats.vest[tier] || this.mats.vest[1]);
    m.castShadow = true;
    return { mesh: m, hover: 0.5 };
  }

  removeItem(item) {
    if (!item || !item.active) return;
    item.active = false;
    this.root.remove(item.group);
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
    if (this._nearest === item) this._nearest = null;
  }

  // ---- pickup / gear --------------------------------------------------------

  // Returns the blocking-reason prompt for an item, or null if it can be
  // picked up.
  _blockReason(item) {
    const g = this.playerGear;
    if (item.kind.indexOf('vest') === 0) {
      if (ITEM_INFO[item.kind].tier <= g.vest) return '已有更好的防弹衣';
      return null;
    }
    if (item.kind === 'ammo' && g.ammo >= AMMO_CAP) return '弹药已达上限';
    if (item.kind === 'bandage' && g.bandages >= BANDAGE_CAP) return '绷带已达上限';
    if (item.kind === 'medkit' && g.medkits >= MEDKIT_CAP) return '急救包已达上限';
    return null;
  }

  tryPickup() {
    const item = this._nearest;
    if (!item || !item.active) return false;
    if (this._blockReason(item)) return false;
    const g = this.playerGear;

    if (this.isGunKind(item.kind)) {
      const incoming = item.gun || this.makeGunInstance(item.kind.slice(4));
      if (g.slots[g.active] === null) {
        g.slots[g.active] = incoming;
        this.removeItem(item);
        this._refreshPlayerGun();
      } else if (g.slots[1 - g.active] === null) {
        g.slots[1 - g.active] = incoming;
        this.removeItem(item);
      } else {
        // Both slots full: swap active gun, drop it (with its mag) where the
        // picked item was.
        const old = g.slots[g.active];
        g.slots[g.active] = incoming;
        const dropPos = item.pos.clone();
        this.removeItem(item);
        this.spawnGroundItem('gun_' + old.id, dropPos, old);
        this._refreshPlayerGun();
      }
      this._notify('拾取 ' + incoming.db.name);
    } else if (item.kind.indexOf('vest') === 0) {
      g.vest = ITEM_INFO[item.kind].tier;
      this.removeItem(item);
      this._notify('装备 ' + ITEM_INFO[item.kind].name);
    } else if (item.kind === 'ammo') {
      const add = Math.min(AMMO_PER_PICKUP, AMMO_CAP - g.ammo);
      g.ammo += add;
      this.removeItem(item);
      this._notify('弹药 +' + add);
    } else if (item.kind === 'bandage') {
      const add = Math.min(BANDAGE_PER_PICKUP, BANDAGE_CAP - g.bandages);
      g.bandages += add;
      this.removeItem(item);
      this._notify('绷带 +' + add);
    } else if (item.kind === 'medkit') {
      const add = Math.min(MEDKIT_PER_PICKUP, MEDKIT_CAP - g.medkits);
      g.medkits += add;
      this.removeItem(item);
      this._notify('急救包 +' + add);
    } else {
      return false;
    }

    if (this.game.audio && this.game.audio.play) this.game.audio.play('pickup');
    return true;
  }

  switchSlot(i) {
    const g = this.playerGear;
    if (i !== 0 && i !== 1) return;
    if (i === g.active || !g.slots[i]) return;
    g.active = i;
    this._refreshPlayerGun();
    if (this.game.audio && this.game.audio.play) this.game.audio.play('click');
  }

  cycleSlot() {
    const g = this.playerGear;
    this.switchSlot(1 - g.active);
  }

  _refreshPlayerGun() {
    const p = this.game.player;
    if (p && p.refreshGunModel) p.refreshGunModel();
  }

  _notify(text) {
    const hud = this.game.hud;
    if (hud && hud.notify) hud.notify(text);
  }

  // ---- per-frame ------------------------------------------------------------

  update(dt) {
    this.time += dt;

    // Pulse the rarity rings (shared per-tier materials — items pulse in sync,
    // which keeps this O(3) instead of O(items)).
    for (const tier of [1, 2, 3]) {
      this.ringMats[tier].opacity = 0.26 + 0.12 * (0.5 + 0.5 * Math.sin(this.time * 2.4 + tier * 1.3));
    }

    const p = this.game.player;
    if (!p || !p.pos) return;
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;

    const animR2 = ANIM_RANGE * ANIM_RANGE;
    const pickR2 = PICKUP_RANGE * PICKUP_RANGE;
    let nearest = null;
    let nearestD2 = pickR2;

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const dx = it.pos.x - px, dz = it.pos.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < animR2) {
        it.spin.rotation.y += dt * 0.9;
        it.spin.position.y = it.hover + Math.sin(this.time * 2 + it.phase) * 0.07;
      }
      if (d2 < nearestD2 && Math.abs(it.pos.y - py) < PICKUP_DY) {
        nearest = it;
        nearestD2 = d2;
      }
    }
    this._nearest = nearest;

    // Prompt + pickup/slot input only while actually playing.
    if (this.game.state !== 'playing') {
      this._setPrompt(null);
      return;
    }

    let text = null;
    if (nearest) {
      const block = this._blockReason(nearest);
      text = block || 'E 拾取 ' + nearest.name;
    }
    this._setPrompt(text);

    const input = this.game.input;
    if (!input) return;
    if (input.justPressed.has('KeyE') && nearest) this.tryPickup();
    if (input.justPressed.has('Digit1')) this.switchSlot(0);
    if (input.justPressed.has('Digit2')) this.switchSlot(1);
    if (input.wheel) this.cycleSlot();
  }

  // Re-issue every frame: hud.prompt() dedupes internally, and a local cache
  // would go stale when another system overrides the prompt (e.g. the player's
  // swimming notice clears it on exiting water — player updates after loot, so
  // its override still wins within a frame while active).
  _setPrompt(text) {
    this._promptText = text;
    const hud = this.game.hud;
    if (hud && hud.prompt) hud.prompt(text);
  }

  // ---- match restart ----------------------------------------------------------

  reset() {
    for (const it of this.items) this.root.remove(it.group);
    this.items = [];
    this._nearest = null;
    this._setPrompt(null);
    this.playerGear = { slots: [null, null], active: 0, vest: 0, bandages: 0, medkits: 0, ammo: 0 };
    this.generate();
  }
}
