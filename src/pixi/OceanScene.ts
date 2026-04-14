import * as PIXI from 'pixi.js';
import type { ApproverData } from '../utils/types';

// Day/night palette based on hour
interface SkyPalette {
  skyTop: number;
  skyBottom: number;
  oceanTop: number;
  oceanMid: number;
  oceanDeep: number;
  starAlpha: number;
  moonAlpha: number;
  sunVisible: boolean;
}

function getTimeOfDayPalette(): SkyPalette {
  const hour = new Date().getHours();
  // Night: 20-5
  if (hour >= 20 || hour < 5) {
    return { skyTop: 0x0b1a3b, skyBottom: 0x1e3a6e, oceanTop: 0x1a5a8a, oceanMid: 0x0f3860, oceanDeep: 0x081830, starAlpha: 0.5, moonAlpha: 0.25, sunVisible: false };
  }
  // Dawn: 5-7
  if (hour < 7) {
    return { skyTop: 0x1a1040, skyBottom: 0x6b3a5e, oceanTop: 0x2a4a6a, oceanMid: 0x1a3050, oceanDeep: 0x0e1e30, starAlpha: 0.1, moonAlpha: 0.08, sunVisible: false };
  }
  // Morning: 7-10
  if (hour < 10) {
    return { skyTop: 0x4a90c8, skyBottom: 0x87ceeb, oceanTop: 0x3a8abf, oceanMid: 0x1e6090, oceanDeep: 0x0f3860, starAlpha: 0, moonAlpha: 0, sunVisible: true };
  }
  // Midday: 10-16
  if (hour < 16) {
    return { skyTop: 0x2878b8, skyBottom: 0x68b8e8, oceanTop: 0x2a80b0, oceanMid: 0x185878, oceanDeep: 0x0c3050, starAlpha: 0, moonAlpha: 0, sunVisible: true };
  }
  // Afternoon: 16-18
  if (hour < 18) {
    return { skyTop: 0x3878a8, skyBottom: 0x88a8c8, oceanTop: 0x2a6888, oceanMid: 0x184868, oceanDeep: 0x0c2840, starAlpha: 0, moonAlpha: 0, sunVisible: true };
  }
  // Sunset: 18-20
  return { skyTop: 0x2a2058, skyBottom: 0xc85a30, oceanTop: 0x3a4a6a, oceanMid: 0x1a3050, oceanDeep: 0x0e1e30, starAlpha: 0.15, moonAlpha: 0.1, sunVisible: false };
}

const WATER_LINE_RATIO = 0.45;

interface BoatSprite {
  container: PIXI.Container;
  approver: ApproverData;
  targetX: number;
  currentX: number;
  baseY: number;
  bobPhase: number;
  wakeParticles: PIXI.Graphics[];
  tooltip: PIXI.Container;
  scale: number;
}

export class OceanScene {
  app!: PIXI.Application;
  private boats: BoatSprite[] = [];
  private cloudLayer = new PIXI.Container();
  private waterLayer = new PIXI.Container();
  private boatLayer = new PIXI.Container();
  private foamLayer = new PIXI.Container();
  private bubbles: { g: PIXI.Graphics; vx: number; vy: number; phase: number }[] = [];
  private clouds: { g: PIXI.Graphics; speed: number }[] = [];
  private seagulls: { g: PIXI.Container; baseX: number; baseY: number; phase: number; speed: number }[] = [];
  private dolphins: { g: PIXI.Graphics; x: number; startY: number; phase: number; speed: number; active: boolean; timer: number }[] = [];
  private confetti: { g: PIXI.Graphics; vx: number; vy: number; rot: number; life: number }[] = [];
  private confettiLayer = new PIXI.Container();
  private palette!: SkyPalette;
  private elapsed = 0;
  private width = 0;
  private height = 0;
  private waterY = 0;
  private startX = 0;
  private finishX = 0;
  private onBoatClick?: (name: string) => void;
  private activeTooltip: PIXI.Container | null = null;
  private starSprite: PIXI.Graphics | null = null;
  private leadingBoat: BoatSprite | null = null;
  private waveGraphics: PIXI.Graphics | null = null;

  init(canvas: HTMLCanvasElement, onBoatClick?: (name: string) => void) {
    this.onBoatClick = onBoatClick;
    this.width = canvas.parentElement?.clientWidth || 1200;
    this.height = 420;
    this.waterY = this.height * WATER_LINE_RATIO;
    this.startX = 100;
    this.finishX = this.width - 100;

    this.palette = getTimeOfDayPalette();

    this.app = new PIXI.Application({
      view: canvas,
      width: this.width,
      height: this.height,
      antialias: true,
      backgroundColor: this.palette.skyTop,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });

    this.drawSky();
    this.app.stage.addChild(this.cloudLayer);
    this.drawOcean();
    this.app.stage.addChild(this.waterLayer);
    this.app.stage.addChild(this.foamLayer);
    this.drawFlags();
    this.drawShoreScene();
    this.app.stage.addChild(this.boatLayer);
    this.app.stage.addChild(this.confettiLayer);
    this.createClouds();
    this.createBubbles();
    this.createSeagulls();
    this.createDolphins();

    this.app.ticker.add((dt) => this.animate(dt));
  }

  private drawSky() {
    const p = this.palette;

    // Base sky
    const sky = new PIXI.Graphics();
    sky.beginFill(p.skyBottom);
    sky.drawRect(0, 0, this.width, this.waterY + 30);
    sky.endFill();
    this.app.stage.addChild(sky);

    // Darker top
    const topLayer = new PIXI.Graphics();
    topLayer.beginFill(p.skyTop, 0.7);
    topLayer.drawRect(0, 0, this.width, this.waterY * 0.4);
    topLayer.endFill();
    this.app.stage.addChild(topLayer);

    // Sun (daytime only)
    if (p.sunVisible) {
      const sun = new PIXI.Graphics();
      sun.beginFill(0xffd700, 0.3);
      sun.drawCircle(this.width - 120, 55, 25);
      sun.endFill();
      sun.beginFill(0xffee88, 0.15);
      sun.drawCircle(this.width - 120, 55, 45);
      sun.endFill();
      this.app.stage.addChild(sun);
    }

    // Moon (night/dawn/sunset)
    if (p.moonAlpha > 0) {
      const moon = new PIXI.Graphics();
      moon.beginFill(0xffeebb, p.moonAlpha);
      moon.drawCircle(this.width - 120, 60, 30);
      moon.endFill();
      moon.beginFill(0xffeebb, p.moonAlpha * 0.5);
      moon.drawCircle(this.width - 120, 60, 45);
      moon.endFill();
      this.app.stage.addChild(moon);
    }

    // Stars (visible at night/dawn/sunset)
    if (p.starAlpha > 0) {
      for (let i = 0; i < 50; i++) {
        const star = new PIXI.Graphics();
        const brightness = (Math.random() * 0.5 + 0.2) * p.starAlpha;
        star.beginFill(0xffffff, brightness);
        star.drawCircle(0, 0, Math.random() * 1.5 + 0.3);
        star.endFill();
        star.x = Math.random() * this.width;
        star.y = Math.random() * this.waterY * 0.65;
        this.app.stage.addChild(star);
      }
    }
  }

  private drawOcean() {
    const p = this.palette;

    const ocean = new PIXI.Graphics();
    ocean.beginFill(p.oceanDeep);
    ocean.drawRect(0, this.waterY, this.width, this.height - this.waterY);
    ocean.endFill();

    const mid = new PIXI.Graphics();
    mid.beginFill(p.oceanMid, 0.7);
    mid.drawRect(0, this.waterY, this.width, (this.height - this.waterY) * 0.5);
    mid.endFill();

    const surface = new PIXI.Graphics();
    surface.beginFill(p.oceanTop, 0.35);
    surface.drawRect(0, this.waterY, this.width, 35);
    surface.endFill();

    // Light reflection on water (moon at night, sun shimmer during day)
    const reflectAlpha = p.moonAlpha > 0 ? 0.04 : (p.sunVisible ? 0.06 : 0);
    const reflectColor = p.sunVisible ? 0xffd700 : 0xffeebb;
    const reflection = new PIXI.Graphics();
    reflection.beginFill(reflectColor, reflectAlpha);
    reflection.drawEllipse(this.width - 120, this.waterY + 30, 50, 20);
    reflection.endFill();
    reflection.beginFill(reflectColor, reflectAlpha * 0.7);
    reflection.drawEllipse(this.width - 120, this.waterY + 50, 35, 12);
    reflection.endFill();

    this.waterLayer.addChild(ocean);
    this.waterLayer.addChild(mid);
    this.waterLayer.addChild(surface);
    this.waterLayer.addChild(reflection);
  }

  private createClouds() {
    for (let i = 0; i < 7; i++) {
      const cloud = new PIXI.Graphics();
      const baseX = Math.random() * this.width;
      const baseY = 15 + Math.random() * (this.waterY * 0.35);
      const s = 0.5 + Math.random() * 0.9;

      cloud.beginFill(0xffffff, 0.08 + Math.random() * 0.08);
      cloud.drawEllipse(0, 0, 65 * s, 18 * s);
      cloud.drawEllipse(-30 * s, 5, 45 * s, 14 * s);
      cloud.drawEllipse(35 * s, 3, 50 * s, 16 * s);
      cloud.drawEllipse(10 * s, -8, 30 * s, 10 * s);
      cloud.endFill();

      cloud.x = baseX;
      cloud.y = baseY;
      this.cloudLayer.addChild(cloud);
      this.clouds.push({ g: cloud, speed: 0.12 + Math.random() * 0.25 });
    }
  }

  private createBubbles() {
    for (let i = 0; i < 30; i++) {
      const g = new PIXI.Graphics();
      const r = 1.5 + Math.random() * 4;
      g.beginFill(0xffffff, 0.1 + Math.random() * 0.15);
      g.drawCircle(0, 0, r);
      g.endFill();
      // Rim highlight
      g.lineStyle(0.5, 0xffffff, 0.1);
      g.drawCircle(0, 0, r);
      g.x = Math.random() * this.width;
      g.y = this.waterY + 15 + Math.random() * (this.height - this.waterY - 30);
      this.foamLayer.addChild(g);
      this.bubbles.push({
        g,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -0.15 - Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private drawFlags() {
    this.drawFlag(this.startX - 30, this.waterY - 20, 0x2b9348, 'START');
    this.drawFlag(this.finishX + 10, this.waterY - 20, 0xd85a30, 'FINISH');

    // Left shore
    const leftShore = new PIXI.Graphics();
    leftShore.beginFill(0xd4a76a, 0.5);
    leftShore.moveTo(0, this.waterY - 5);
    leftShore.lineTo(this.startX - 10, this.waterY - 5);
    leftShore.quadraticCurveTo(this.startX + 15, this.waterY + 5, this.startX - 5, this.waterY + 20);
    leftShore.lineTo(0, this.waterY + 20);
    leftShore.closePath();
    leftShore.endFill();
    // Sand texture dots
    leftShore.beginFill(0xc49a5a, 0.3);
    for (let i = 0; i < 8; i++) {
      leftShore.drawCircle(10 + Math.random() * 50, this.waterY + Math.random() * 12, 1.5);
    }
    leftShore.endFill();
    this.app.stage.addChild(leftShore);

    // Right shore
    const rightShore = new PIXI.Graphics();
    rightShore.beginFill(0xd4a76a, 0.5);
    rightShore.moveTo(this.finishX + 5, this.waterY + 20);
    rightShore.quadraticCurveTo(this.finishX - 15, this.waterY + 5, this.finishX + 10, this.waterY - 5);
    rightShore.lineTo(this.width, this.waterY - 5);
    rightShore.lineTo(this.width, this.waterY + 20);
    rightShore.closePath();
    rightShore.endFill();
    this.app.stage.addChild(rightShore);
  }

  private drawFlag(x: number, y: number, color: number, text: string) {
    const flag = new PIXI.Container();
    const pole = new PIXI.Graphics();
    pole.beginFill(0x8b6914);
    pole.drawRect(0, -45, 3, 75);
    pole.endFill();
    // Pole cap
    pole.beginFill(0xffd700);
    pole.drawCircle(1.5, -45, 3);
    pole.endFill();
    flag.addChild(pole);

    const cloth = new PIXI.Graphics();
    cloth.beginFill(color);
    cloth.moveTo(3, -43);
    cloth.lineTo(38, -35);
    cloth.lineTo(3, -22);
    cloth.closePath();
    cloth.endFill();
    // Stripe on flag
    cloth.beginFill(0xffffff, 0.2);
    cloth.moveTo(3, -38);
    cloth.lineTo(28, -33);
    cloth.lineTo(3, -28);
    cloth.closePath();
    cloth.endFill();
    flag.addChild(cloth);

    const label = new PIXI.Text(text, {
      fontSize: 9,
      fontWeight: 'bold',
      fill: 0xffffff,
      fontFamily: 'system-ui',
    });
    label.anchor.set(0.5);
    label.x = 2;
    label.y = 38;
    flag.addChild(label);

    flag.x = x;
    flag.y = y;
    this.app.stage.addChild(flag);
  }

  private drawShoreScene() {
    const wy = this.waterY;
    const shoreLayer = new PIXI.Container();

    // === LEFT SHORE — spectator beach ===

    // Palm tree
    this.drawPalmTree(shoreLayer, 15, wy - 8);

    // Beach umbrella
    this.drawUmbrella(shoreLayer, 52, wy - 6, 0xf72585);

    // Beach towel under umbrella
    const towel = new PIXI.Graphics();
    towel.beginFill(0x0077b6, 0.6);
    towel.drawRoundedRect(42, wy - 2, 22, 8, 2);
    towel.endFill();
    // Stripes
    towel.beginFill(0xffffff, 0.2);
    towel.drawRect(47, wy - 2, 3, 8);
    towel.drawRect(55, wy - 2, 3, 8);
    towel.endFill();
    shoreLayer.addChild(towel);

    // Spectator 1 — sitting in beach chair
    this.drawBeachChair(shoreLayer, 38, wy - 6);
    this.drawSpectator(shoreLayer, 40, wy - 16, 0xffb347);

    // Spectator 2 — standing near water, pointing at race
    this.drawSpectator(shoreLayer, 72, wy - 12, 0x7209b7);
    // Pointing arm
    const arm = new PIXI.Graphics();
    arm.lineStyle(1.5, 0x7209b7, 0.9);
    arm.moveTo(75, wy - 10);
    arm.lineTo(82, wy - 14);
    shoreLayer.addChild(arm);

    // Sandcastle
    this.drawSandcastle(shoreLayer, 22, wy + 2);

    // "GO!" banner between two sticks
    const banner = new PIXI.Graphics();
    banner.beginFill(0x8b6914);
    banner.drawRect(58, wy - 30, 2, 25);
    banner.drawRect(82, wy - 30, 2, 25);
    banner.endFill();
    banner.beginFill(0xffd700, 0.85);
    banner.drawRoundedRect(58, wy - 30, 26, 12, 3);
    banner.endFill();
    shoreLayer.addChild(banner);
    const goText = new PIXI.Text('GO!', {
      fontSize: 8,
      fontWeight: 'bold',
      fill: 0x8b4513,
      fontFamily: 'system-ui',
    });
    goText.anchor.set(0.5);
    goText.x = 71;
    goText.y = wy - 24;
    shoreLayer.addChild(goText);

    // === RIGHT SHORE — finish celebration ===

    // Palm tree
    this.drawPalmTree(shoreLayer, this.width - 30, wy - 8);

    // Lifeguard tower
    this.drawLifeguardTower(shoreLayer, this.width - 65, wy - 8);

    // Beach umbrella
    this.drawUmbrella(shoreLayer, this.width - 42, wy - 6, 0x2b9348);

    // Spectator 3 — near finish, cheering
    this.drawSpectator(shoreLayer, this.width - 80, wy - 12, 0xd85a30);
    // Raised arms
    const cheer = new PIXI.Graphics();
    cheer.lineStyle(1.5, 0xd85a30, 0.9);
    cheer.moveTo(this.width - 81, wy - 10);
    cheer.lineTo(this.width - 85, wy - 18);
    cheer.moveTo(this.width - 77, wy - 10);
    cheer.lineTo(this.width - 73, wy - 18);
    shoreLayer.addChild(cheer);

    // Spectator 4 — sitting on towel
    const towel2 = new PIXI.Graphics();
    towel2.beginFill(0xe07a00, 0.5);
    towel2.drawRoundedRect(this.width - 52, wy - 1, 18, 6, 2);
    towel2.endFill();
    shoreLayer.addChild(towel2);
    this.drawSpectator(shoreLayer, this.width - 44, wy - 10, 0x006d77);

    // Trophy at finish
    this.drawTrophy(shoreLayer, this.finishX + 30, wy - 10);

    this.app.stage.addChild(shoreLayer);
  }

  private drawPalmTree(parent: PIXI.Container, x: number, y: number) {
    const tree = new PIXI.Graphics();
    // Trunk — slight curve
    tree.lineStyle(4, 0x8b6914, 0.8);
    tree.moveTo(x, y);
    tree.quadraticCurveTo(x - 3, y - 25, x + 2, y - 45);
    // Trunk texture
    tree.lineStyle(3, 0x6b4f12, 0.3);
    tree.moveTo(x, y - 5);
    tree.lineTo(x + 1, y - 5);
    tree.moveTo(x - 1, y - 15);
    tree.lineTo(x + 1, y - 15);
    tree.moveTo(x, y - 25);
    tree.lineTo(x + 2, y - 25);

    // Fronds
    const frondColor = 0x228b22;
    const tx = x + 2;
    const ty = y - 45;
    tree.lineStyle(0);

    // Frond shapes radiating from top
    const fronds = [
      { dx: -20, dy: -5, w: 22, h: 5 },
      { dx: 5, dy: -10, w: 20, h: 5 },
      { dx: -15, dy: -12, w: 18, h: 4 },
      { dx: 10, dy: -3, w: 18, h: 5 },
      { dx: -8, dy: -15, w: 14, h: 4 },
    ];
    for (const f of fronds) {
      tree.beginFill(frondColor, 0.7);
      tree.drawEllipse(tx + f.dx, ty + f.dy, f.w, f.h);
      tree.endFill();
    }
    // Darker inner fronds
    tree.beginFill(0x1a6b1a, 0.4);
    tree.drawEllipse(tx - 5, ty - 6, 8, 3);
    tree.drawEllipse(tx + 3, ty - 4, 7, 3);
    tree.endFill();

    // Coconuts
    tree.beginFill(0x6b4226, 0.8);
    tree.drawCircle(tx - 2, ty + 2, 2.5);
    tree.drawCircle(tx + 3, ty + 1, 2.5);
    tree.endFill();

    parent.addChild(tree);
  }

  private drawUmbrella(parent: PIXI.Container, x: number, y: number, color: number) {
    const g = new PIXI.Graphics();
    // Pole
    g.beginFill(0x8b6914, 0.8);
    g.drawRect(x, y - 22, 2, 24);
    g.endFill();
    // Canopy
    g.beginFill(color, 0.75);
    g.moveTo(x - 14, y - 20);
    g.quadraticCurveTo(x + 1, y - 32, x + 16, y - 20);
    g.lineTo(x - 14, y - 20);
    g.endFill();
    // Canopy stripes
    g.beginFill(0xffffff, 0.2);
    g.moveTo(x - 5, y - 20);
    g.quadraticCurveTo(x + 1, y - 28, x + 7, y - 20);
    g.lineTo(x - 5, y - 20);
    g.endFill();
    // Tip
    g.beginFill(0xffd700);
    g.drawCircle(x + 1, y - 30, 1.5);
    g.endFill();
    parent.addChild(g);
  }

  private drawBeachChair(parent: PIXI.Container, x: number, y: number) {
    const g = new PIXI.Graphics();
    // Legs
    g.lineStyle(1.5, 0x8b6914, 0.7);
    g.moveTo(x, y + 8);
    g.lineTo(x + 4, y - 2);
    g.moveTo(x + 14, y + 8);
    g.lineTo(x + 10, y - 2);
    // Seat
    g.lineStyle(0);
    g.beginFill(0x0077b6, 0.6);
    g.drawRect(x + 2, y - 2, 12, 3);
    g.endFill();
    // Back
    g.beginFill(0x0077b6, 0.5);
    g.moveTo(x + 2, y - 2);
    g.lineTo(x, y - 12);
    g.lineTo(x + 5, y - 12);
    g.lineTo(x + 5, y - 2);
    g.closePath();
    g.endFill();
    // Chair stripes
    g.beginFill(0xffffff, 0.2);
    g.drawRect(x + 2, y - 1, 12, 1);
    g.endFill();
    parent.addChild(g);
  }

  private drawSpectator(parent: PIXI.Container, x: number, y: number, color: number) {
    const g = new PIXI.Graphics();
    // Head
    g.beginFill(0xffcc99, 0.85);
    g.drawCircle(x + 2, y - 2, 3.5);
    g.endFill();
    // Body
    g.beginFill(color, 0.8);
    g.drawRoundedRect(x - 1, y + 2, 7, 10, 2);
    g.endFill();
    // Sun hat
    g.beginFill(0xf5deb3, 0.7);
    g.drawEllipse(x + 2, y - 4, 5, 2);
    g.endFill();
    g.beginFill(0xf5deb3, 0.8);
    g.drawRoundedRect(x, y - 6, 5, 3, 1);
    g.endFill();
    parent.addChild(g);
  }

  private drawSandcastle(parent: PIXI.Container, x: number, y: number) {
    const g = new PIXI.Graphics();
    // Base mound
    g.beginFill(0xd4a76a, 0.7);
    g.drawEllipse(x, y + 3, 10, 4);
    g.endFill();
    // Main tower
    g.beginFill(0xc49a5a, 0.8);
    g.drawRect(x - 4, y - 6, 8, 9);
    g.endFill();
    // Battlements
    g.drawRect(x - 5, y - 8, 3, 3);
    g.drawRect(x + 2, y - 8, 3, 3);
    g.endFill();
    // Side towers
    g.beginFill(0xc49a5a, 0.7);
    g.drawRect(x - 9, y - 3, 5, 6);
    g.drawRect(x + 4, y - 3, 5, 6);
    g.endFill();
    // Door
    g.beginFill(0x8b6914, 0.4);
    g.drawRoundedRect(x - 1.5, y - 1, 3, 4, 1);
    g.endFill();
    // Tiny flag on top
    g.lineStyle(0.8, 0x8b6914);
    g.moveTo(x, y - 8);
    g.lineTo(x, y - 13);
    g.lineStyle(0);
    g.beginFill(0xf72585, 0.8);
    g.moveTo(x, y - 13);
    g.lineTo(x + 4, y - 11.5);
    g.lineTo(x, y - 10);
    g.closePath();
    g.endFill();
    parent.addChild(g);
  }

  private drawLifeguardTower(parent: PIXI.Container, x: number, y: number) {
    const g = new PIXI.Graphics();
    // Legs
    g.beginFill(0x8b6914, 0.7);
    g.drawRect(x - 8, y - 10, 3, 18);
    g.drawRect(x + 8, y - 10, 3, 18);
    g.endFill();
    // Cross braces
    g.lineStyle(1, 0x8b6914, 0.5);
    g.moveTo(x - 6, y);
    g.lineTo(x + 9, y - 8);
    g.moveTo(x + 9, y);
    g.lineTo(x - 6, y - 8);
    g.lineStyle(0);
    // Platform
    g.beginFill(0xa0763a, 0.8);
    g.drawRect(x - 10, y - 12, 23, 3);
    g.endFill();
    // Cabin
    g.beginFill(0xd85a30, 0.7);
    g.drawRect(x - 7, y - 24, 17, 12);
    g.endFill();
    // Roof
    g.beginFill(0xb04828, 0.8);
    g.moveTo(x - 9, y - 24);
    g.lineTo(x + 1.5, y - 30);
    g.lineTo(x + 12, y - 24);
    g.closePath();
    g.endFill();
    // Window
    g.beginFill(0x87ceeb, 0.7);
    g.drawRect(x - 3, y - 21, 9, 5);
    g.endFill();
    // Window frame
    g.lineStyle(0.5, 0xffffff, 0.3);
    g.drawRect(x - 3, y - 21, 9, 5);
    g.moveTo(x + 1.5, y - 21);
    g.lineTo(x + 1.5, y - 16);
    g.lineStyle(0);
    // Railing
    g.lineStyle(1, 0x8b6914, 0.6);
    g.moveTo(x - 10, y - 14);
    g.lineTo(x + 13, y - 14);
    g.lineStyle(0);
    parent.addChild(g);
  }

  private drawTrophy(parent: PIXI.Container, x: number, y: number) {
    const g = new PIXI.Graphics();
    // Cup
    g.beginFill(0xffd700, 0.85);
    g.moveTo(x - 6, y - 12);
    g.quadraticCurveTo(x - 7, y - 2, x, y);
    g.quadraticCurveTo(x + 7, y - 2, x + 6, y - 12);
    g.lineTo(x - 6, y - 12);
    g.endFill();
    // Rim
    g.beginFill(0xffec80, 0.6);
    g.drawEllipse(x, y - 12, 7, 2);
    g.endFill();
    // Handles
    g.lineStyle(1.5, 0xffd700, 0.7);
    g.arc(x - 7, y - 7, 4, -Math.PI * 0.5, Math.PI * 0.5, true);
    g.moveTo(0, 0); // reset
    g.arc(x + 7, y - 7, 4, -Math.PI * 0.5, Math.PI * 0.5, false);
    g.lineStyle(0);
    // Base/pedestal
    g.beginFill(0xdaa520, 0.8);
    g.drawRect(x - 3, y, 6, 3);
    g.drawRect(x - 5, y + 3, 10, 2);
    g.endFill();
    // Star on cup
    g.beginFill(0xffffff, 0.5);
    const sy = y - 7;
    const pts = 5;
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 === 0 ? 3 : 1.2;
      const angle = (i * Math.PI) / pts - Math.PI / 2;
      if (i === 0) g.moveTo(x + Math.cos(angle) * r, sy + Math.sin(angle) * r);
      else g.lineTo(x + Math.cos(angle) * r, sy + Math.sin(angle) * r);
    }
    g.closePath();
    g.endFill();
    // Glow
    g.beginFill(0xffd700, 0.1);
    g.drawCircle(x, y - 6, 14);
    g.endFill();
    parent.addChild(g);
  }

  private createSeagulls() {
    for (let i = 0; i < 4; i++) {
      const gull = new PIXI.Container();
      const body = new PIXI.Graphics();
      // Simple V-shape bird
      body.lineStyle(1.5, 0xffffff, 0.5 + Math.random() * 0.2);
      body.moveTo(-6, 2);
      body.quadraticCurveTo(-2, -3, 0, 0);
      body.quadraticCurveTo(2, -3, 6, 2);
      gull.addChild(body);

      const baseX = 80 + Math.random() * (this.width - 160);
      const baseY = 15 + Math.random() * (this.waterY * 0.4);
      gull.x = baseX;
      gull.y = baseY;
      this.app.stage.addChild(gull);

      this.seagulls.push({
        g: gull,
        baseX,
        baseY,
        phase: Math.random() * Math.PI * 2,
        speed: 0.3 + Math.random() * 0.4,
      });
    }
  }

  private createDolphins() {
    for (let i = 0; i < 3; i++) {
      const g = new PIXI.Graphics();
      // Dolphin body
      g.beginFill(0x4a7a9b, 0.85);
      g.moveTo(0, 0);
      g.quadraticCurveTo(8, -6, 16, 0);
      g.quadraticCurveTo(8, 4, 0, 0);
      g.endFill();
      // Belly highlight
      g.beginFill(0x8ab8d0, 0.5);
      g.moveTo(3, 0);
      g.quadraticCurveTo(8, 2, 13, 0);
      g.quadraticCurveTo(8, -1, 3, 0);
      g.endFill();
      // Dorsal fin
      g.beginFill(0x3a6a8b, 0.8);
      g.moveTo(7, -5);
      g.lineTo(10, -10);
      g.lineTo(12, -5);
      g.closePath();
      g.endFill();
      // Tail
      g.beginFill(0x3a6a8b, 0.7);
      g.moveTo(-1, 0);
      g.lineTo(-5, -4);
      g.lineTo(-5, 4);
      g.closePath();
      g.endFill();
      // Eye
      g.beginFill(0xffffff, 0.9);
      g.drawCircle(13, -1, 1);
      g.endFill();

      g.visible = false;
      this.foamLayer.addChild(g);

      this.dolphins.push({
        g,
        x: 150 + Math.random() * (this.width - 300),
        startY: this.waterY,
        phase: 0,
        speed: 1.5 + Math.random() * 0.5,
        active: false,
        timer: 3 + Math.random() * 8, // seconds until first jump
      });
    }
  }

  triggerConfetti(x: number, y: number) {
    const colors = [0xffd700, 0xff6b6b, 0x4ecdc4, 0xa855f7, 0xf72585, 0x2b9348, 0x0077b6, 0xe07a00];
    for (let i = 0; i < 60; i++) {
      const g = new PIXI.Graphics();
      const color = colors[Math.floor(Math.random() * colors.length)];
      const size = 2 + Math.random() * 4;
      g.beginFill(color, 0.9);
      if (Math.random() > 0.5) {
        g.drawRect(-size / 2, -size / 4, size, size / 2);
      } else {
        g.drawCircle(0, 0, size / 2);
      }
      g.endFill();
      g.x = x;
      g.y = y;
      this.confettiLayer.addChild(g);

      const angle = Math.random() * Math.PI * 2;
      const force = 2 + Math.random() * 5;
      this.confetti.push({
        g,
        vx: Math.cos(angle) * force,
        vy: Math.sin(angle) * force - 4,
        rot: (Math.random() - 0.5) * 0.3,
        life: 1.5 + Math.random() * 1.5,
      });
    }
  }

  createBoat(approver: ApproverData, _index: number): PIXI.Container {
    const container = new PIXI.Container();
    const color = PIXI.utils.string2hex(approver.color);

    const baseScale = 0.6;
    const pendingScale = Math.min(approver.totalPending * 0.06, 0.5);
    const s = baseScale + pendingScale;

    // Hull shadow in water
    const shadow = new PIXI.Graphics();
    shadow.beginFill(0x000000, 0.12);
    shadow.drawEllipse(0, 20 * s, 35 * s, 6 * s);
    shadow.endFill();
    container.addChild(shadow);

    // Hull
    const hull = new PIXI.Graphics();
    hull.beginFill(color);
    hull.moveTo(-35 * s, 0);
    hull.quadraticCurveTo(-38 * s, 14 * s, -20 * s, 18 * s);
    hull.lineTo(20 * s, 18 * s);
    hull.quadraticCurveTo(38 * s, 14 * s, 40 * s, -2 * s);
    hull.lineTo(-35 * s, 0);
    hull.endFill();

    // Hull highlight strip
    hull.beginFill(0xffffff, 0.15);
    hull.moveTo(-30 * s, 2);
    hull.quadraticCurveTo(-32 * s, 8 * s, -18 * s, 10 * s);
    hull.lineTo(18 * s, 10 * s);
    hull.quadraticCurveTo(32 * s, 8 * s, 34 * s, 0);
    hull.lineTo(-30 * s, 2);
    hull.endFill();

    // Keel line
    hull.lineStyle(1, 0xffffff, 0.2);
    hull.moveTo(-33 * s, 5 * s);
    hull.lineTo(36 * s, 3 * s);

    // Bow wave splash
    hull.beginFill(0xffffff, 0.2);
    hull.drawEllipse(38 * s, 4 * s, 5 * s, 3 * s);
    hull.endFill();

    container.addChild(hull);

    // Deck cabin
    const cabin = new PIXI.Graphics();
    cabin.beginFill(color, 0.85);
    cabin.drawRoundedRect(-10 * s, -14 * s, 20 * s, 14 * s, 3);
    cabin.endFill();
    // Roof
    cabin.beginFill(0xffffff, 0.1);
    cabin.drawRoundedRect(-10 * s, -14 * s, 20 * s, 3 * s, 2);
    cabin.endFill();
    // Window
    cabin.beginFill(0x87ceeb, 0.7);
    cabin.drawRoundedRect(-5 * s, -10 * s, 10 * s, 6 * s, 2);
    cabin.endFill();
    // Window glint
    cabin.beginFill(0xffffff, 0.3);
    cabin.drawRect(-4 * s, -9 * s, 3 * s, 2 * s);
    cabin.endFill();
    container.addChild(cabin);

    // Mast
    const mast = new PIXI.Graphics();
    mast.beginFill(0x8b6914);
    mast.drawRect(-1.5, -65 * s, 3, 65 * s);
    mast.endFill();
    container.addChild(mast);

    // Boom (horizontal spar)
    const boom = new PIXI.Graphics();
    boom.beginFill(0x8b6914, 0.7);
    boom.drawRect(0, -12 * s, 22 * s, 2);
    boom.endFill();
    container.addChild(boom);

    // Main sail
    const sail = new PIXI.Graphics();
    sail.beginFill(0xffffff, 0.92);
    sail.moveTo(2, -62 * s);
    sail.quadraticCurveTo(28 * s, -38 * s, 2, -12 * s);
    sail.closePath();
    sail.endFill();
    // Sail color accent
    sail.beginFill(color, 0.12);
    sail.moveTo(2, -56 * s);
    sail.quadraticCurveTo(18 * s, -36 * s, 2, -16 * s);
    sail.closePath();
    sail.endFill();
    // Sail battens (horizontal lines)
    sail.lineStyle(0.5, 0x000000, 0.06);
    for (let i = 1; i < 4; i++) {
      const y = -62 * s + i * (50 * s / 4);
      sail.moveTo(2, y);
      sail.lineTo(2 + (14 * s * (4 - i)) / 4, y);
    }
    container.addChild(sail);

    // Jib sail
    const jib = new PIXI.Graphics();
    jib.beginFill(0xffffff, 0.78);
    jib.moveTo(-2, -58 * s);
    jib.quadraticCurveTo(-18 * s, -32 * s, -2, -10 * s);
    jib.closePath();
    jib.endFill();
    container.addChild(jib);

    // Golden pennant flag
    const pennant = new PIXI.Graphics();
    pennant.beginFill(0xffd700);
    pennant.moveTo(0, -68 * s);
    pennant.lineTo(12 * s, -64 * s);
    pennant.lineTo(0, -60 * s);
    pennant.closePath();
    pennant.endFill();
    container.addChild(pennant);

    // Initials on hull
    const initials = new PIXI.Text(approver.initials, {
      fontSize: Math.max(9, 11 * s),
      fontWeight: 'bold',
      fill: 0xffffff,
      fontFamily: 'system-ui',
    });
    initials.anchor.set(0.5);
    initials.x = 0;
    initials.y = 8 * s;
    container.addChild(initials);

    // Name label floating below the boat
    const nameLabel = new PIXI.Text(approver.name.split(' ')[0], {
      fontSize: Math.max(9, 10 * s),
      fill: 0xffffff,
      fontFamily: 'system-ui',
      fontWeight: 'bold',
    });
    nameLabel.anchor.set(0.5, 0);
    nameLabel.x = 0;
    nameLabel.y = 22 * s;
    nameLabel.alpha = 0.7;
    container.addChild(nameLabel);

    // Interactive
    container.eventMode = 'static';
    container.cursor = 'pointer';
    container.hitArea = new PIXI.Rectangle(
      -45 * s, -72 * s, 90 * s, 105 * s
    );

    return container;
  }

  private createTooltip(approver: ApproverData): PIXI.Container {
    const tooltip = new PIXI.Container();
    const text = `${approver.name}\n${approver.totalPending} pending`;
    const label = new PIXI.Text(text, {
      fontSize: 11,
      fill: 0xffffff,
      fontFamily: 'system-ui',
      align: 'center',
      lineHeight: 15,
    });
    label.anchor.set(0.5, 1);

    const pad = 8;
    const bg = new PIXI.Graphics();
    bg.beginFill(0x000000, 0.85);
    bg.drawRoundedRect(
      -label.width / 2 - pad,
      -label.height - pad,
      label.width + pad * 2,
      label.height + pad * 2,
      6
    );
    bg.endFill();
    bg.beginFill(0x000000, 0.85);
    bg.moveTo(-5, pad);
    bg.lineTo(0, pad + 7);
    bg.lineTo(5, pad);
    bg.closePath();
    bg.endFill();

    tooltip.addChild(bg);
    tooltip.addChild(label);
    tooltip.visible = false;
    return tooltip;
  }

  private createGoldStar(): PIXI.Graphics {
    const star = new PIXI.Graphics();
    star.beginFill(0xffd700);
    const pts = 5;
    const outerR = 10;
    const innerR = 4;
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / pts - Math.PI / 2;
      if (i === 0) star.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else star.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    star.closePath();
    star.endFill();
    // Glow
    star.beginFill(0xffd700, 0.15);
    star.drawCircle(0, 0, 14);
    star.endFill();
    return star;
  }

  updateBoats(approvers: ApproverData[]) {
    for (const boat of this.boats) {
      this.boatLayer.removeChild(boat.container);
      boat.container.destroy({ children: true });
    }
    if (this.starSprite?.parent) {
      this.starSprite.parent.removeChild(this.starSprite);
      this.starSprite = null;
    }
    this.boats = [];
    this.leadingBoat = null;

    const laneHeight = Math.min(55, (this.height - this.waterY - 30) / Math.max(approvers.length, 1));

    let bestProgress = -1;
    let leaderIdx = -1;
    for (let i = 0; i < approvers.length; i++) {
      const a = approvers[i];
      if (a.progress > bestProgress ||
        (a.progress === bestProgress && leaderIdx >= 0 && a.totalPending < approvers[leaderIdx].totalPending)) {
        bestProgress = a.progress;
        leaderIdx = i;
      }
    }

    for (let i = 0; i < approvers.length; i++) {
      const approver = approvers[i];
      const boatContainer = this.createBoat(approver, i);

      const s = 0.6 + Math.min(approver.totalPending * 0.06, 0.5);
      const targetX = this.startX + (this.finishX - this.startX) * approver.progress;
      const baseY = this.waterY + 30 + i * laneHeight;

      boatContainer.x = targetX;
      boatContainer.y = baseY;

      // Tooltip
      const tooltip = this.createTooltip(approver);
      tooltip.x = 0;
      tooltip.y = -75 * s;
      boatContainer.addChild(tooltip);

      boatContainer.on('pointerdown', () => {
        if (this.activeTooltip && this.activeTooltip !== tooltip) {
          this.activeTooltip.visible = false;
        }
        tooltip.visible = !tooltip.visible;
        this.activeTooltip = tooltip.visible ? tooltip : null;
        this.onBoatClick?.(approver.name);
      });

      this.boatLayer.addChild(boatContainer);

      // Wake trail
      const wakeParticles: PIXI.Graphics[] = [];
      for (let w = 0; w < 8; w++) {
        const wake = new PIXI.Graphics();
        const a = 0.14 - w * 0.015;
        wake.beginFill(0xffffff, Math.max(a, 0.02));
        wake.drawEllipse(0, 0, 2 + w * 2.5, 1.5 + w * 0.3);
        wake.endFill();
        wake.x = -22 * s - w * 7;
        wake.y = 12 * s + (Math.random() - 0.5) * 3;
        boatContainer.addChild(wake);
        wakeParticles.push(wake);
      }

      const boat: BoatSprite = {
        container: boatContainer,
        approver,
        targetX,
        currentX: targetX,
        baseY,
        bobPhase: Math.random() * Math.PI * 2,
        wakeParticles,
        tooltip,
        scale: s,
      };

      this.boats.push(boat);
      if (i === leaderIdx) this.leadingBoat = boat;
    }

    // Gold star for leader
    if (this.leadingBoat) {
      this.starSprite = this.createGoldStar();
      this.starSprite.x = 0;
      this.starSprite.y = -80 * this.leadingBoat.scale;
      this.leadingBoat.container.addChild(this.starSprite);
    }
  }

  private animate(dt: number) {
    this.elapsed += dt / 60;

    // Clouds drift
    for (const cloud of this.clouds) {
      cloud.g.x += cloud.speed * dt;
      if (cloud.g.x > this.width + 120) cloud.g.x = -120;
    }

    // Bubbles rise
    for (const b of this.bubbles) {
      b.g.x += (b.vx + Math.sin(this.elapsed * 2 + b.phase) * 0.2) * dt;
      b.g.y += b.vy * dt;
      b.g.alpha = 0.08 + Math.sin(this.elapsed * 3 + b.phase) * 0.06;
      if (b.g.y < this.waterY) {
        b.g.y = this.height - 5;
        b.g.x = Math.random() * this.width;
      }
    }

    this.drawWaves();

    // Boats bob
    for (const boat of this.boats) {
      boat.bobPhase += 0.025 * dt;
      const bob = Math.sin(boat.bobPhase) * 3.5;
      const tilt = Math.sin(boat.bobPhase * 0.7) * 0.025;
      boat.container.y = boat.baseY + bob;
      boat.container.rotation = tilt;

      for (let w = 0; w < boat.wakeParticles.length; w++) {
        const wake = boat.wakeParticles[w];
        wake.alpha = Math.max(0.02, 0.12 - w * 0.012 + Math.sin(this.elapsed * 3 + w) * 0.04);
        wake.y = 12 * boat.scale + Math.sin(this.elapsed * 2 + w * 0.5) * 2;
      }
    }

    // Star twinkle
    if (this.starSprite) {
      this.starSprite.alpha = 0.7 + Math.sin(this.elapsed * 5) * 0.3;
      this.starSprite.rotation = Math.sin(this.elapsed * 2.5) * 0.12;
    }

    // Seagulls glide
    for (const gull of this.seagulls) {
      gull.g.x = gull.baseX + Math.sin(this.elapsed * gull.speed + gull.phase) * 40;
      gull.g.y = gull.baseY + Math.sin(this.elapsed * gull.speed * 0.7 + gull.phase + 1) * 8;
      gull.g.scale.x = Math.sin(this.elapsed * gull.speed + gull.phase) > 0 ? 1 : -1;
    }

    // Dolphins jumping
    const dtSec = dt / 60;
    for (const d of this.dolphins) {
      if (!d.active) {
        d.timer -= dtSec;
        if (d.timer <= 0) {
          d.active = true;
          d.phase = 0;
          d.x = 150 + Math.random() * (this.width - 300);
          d.g.visible = true;
        }
      } else {
        d.phase += dtSec * d.speed;
        // Arc: phase 0→PI = full jump
        const arc = Math.sin(d.phase);
        const jumpHeight = 35;
        d.g.x = d.x + d.phase * 15;
        d.g.y = d.startY - arc * jumpHeight;
        d.g.rotation = -Math.cos(d.phase) * 0.6;
        d.g.alpha = arc > 0.05 ? 0.85 : 0;

        if (d.phase >= Math.PI) {
          d.active = false;
          d.g.visible = false;
          d.timer = 5 + Math.random() * 12; // wait before next jump
        }
      }
    }

    // Confetti particles
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life -= dtSec;
      if (c.life <= 0) {
        this.confettiLayer.removeChild(c.g);
        c.g.destroy();
        this.confetti.splice(i, 1);
        continue;
      }
      c.vy += 3 * dtSec; // gravity
      c.g.x += c.vx * dt;
      c.g.y += c.vy * dt;
      c.g.rotation += c.rot * dt;
      c.g.alpha = Math.min(1, c.life / 0.5);
    }
  }

  private drawWaves() {
    if (this.waveGraphics) {
      this.foamLayer.removeChild(this.waveGraphics);
      this.waveGraphics.destroy();
    }

    const g = new PIXI.Graphics();
    const e = this.elapsed;

    // Wave layer 1 — main
    g.lineStyle(2.5, 0x3a9ad9, 0.25);
    g.moveTo(0, this.waterY);
    for (let x = 0; x <= this.width; x += 3) {
      const y = this.waterY
        + Math.sin(x * 0.014 + e * 1.5) * 4.5
        + Math.sin(x * 0.007 + e * 0.7) * 3;
      g.lineTo(x, y);
    }

    // Wave layer 2
    g.lineStyle(1.5, 0x5bbde8, 0.18);
    g.moveTo(0, this.waterY + 8);
    for (let x = 0; x <= this.width; x += 3) {
      const y = this.waterY + 8
        + Math.sin(x * 0.018 + e * 2 + 1) * 3
        + Math.sin(x * 0.009 + e * 1.1) * 2;
      g.lineTo(x, y);
    }

    // Wave layer 3 — deep
    g.lineStyle(1, 0x2a7ab5, 0.12);
    g.moveTo(0, this.waterY + 18);
    for (let x = 0; x <= this.width; x += 4) {
      const y = this.waterY + 18 + Math.sin(x * 0.011 + e * 0.5 + 2) * 2;
      g.lineTo(x, y);
    }

    // Foam dots along waterline
    for (let x = 0; x < this.width; x += 30) {
      const fy = this.waterY + Math.sin(x * 0.014 + e * 1.5) * 4.5 - 1;
      const a = 0.08 + Math.sin(e * 2 + x * 0.08) * 0.05;
      g.beginFill(0xffffff, a);
      g.drawEllipse(x + Math.sin(e + x * 0.1) * 2, fy, 5, 1.5);
      g.endFill();
    }

    this.waveGraphics = g;
    this.foamLayer.addChild(g);
  }

  resize(width: number) {
    if (width === this.width || !this.app) return;
    this.width = width;
    this.finishX = width - 100;
    this.app.renderer.resize(width, this.height);
  }

  destroy() {
    this.app?.destroy(true, { children: true });
  }
}
