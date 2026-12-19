// Build 2 Playwright Visual QA + Cosmic 1024x1024 App Icon Generator
// Viewports: 6.9" iPhone (440x956 @3x = 1320x2868) & 13" iPad (1032x1376 @2x = 2064x2752)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/tunnel-game/package.json');
const { chromium } = require('playwright');

const ROOT = '/workspace/rail-rush';
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'qa-screenshots');
const ICON_IOS = path.join(ROOT, 'ios-app/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
  const full = path.join(SRC, rel);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(full);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

async function generateCosmicAppIcon(browser) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html><body style="margin:0;padding:0;overflow:hidden;background:#08041C;">
    <canvas id="c" width="1024" height="1024"></canvas>
    <script>
      const c = document.getElementById('c');
      const ctx = c.getContext('2d');
      const W = 1024, H = 1024;

      // Deep-space cosmic sky gradient (full bleed, zero text)
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#070322');
      bg.addColorStop(0.32, '#2B0D6E');
      bg.addColorStop(0.58, '#A9248C');
      bg.addColorStop(0.74, '#FF7D3B');
      bg.addColorStop(1, '#120738');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Drifting nebula glows
      const neb1 = ctx.createRadialGradient(220, 240, 20, 220, 240, 340);
      neb1.addColorStop(0, 'rgba(34, 242, 255, 0.42)');
      neb1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, W, H);

      const neb2 = ctx.createRadialGradient(820, 280, 20, 820, 280, 360);
      neb2.addColorStop(0, 'rgba(255, 79, 216, 0.45)');
      neb2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, W, H);

      // 3D Hyperspace Radial Warp Star Streaks
      ctx.lineCap = 'round';
      for (let i = 0; i < 110; i++) {
        const a = (i / 110) * Math.PI * 2 + (i % 7) * 0.08;
        const r0 = 180 + (i % 5) * 95;
        const r1 = r0 + 55 + (i % 4) * 42;
        ctx.strokeStyle = i % 4 === 0 ? 'rgba(123, 248, 255, 0.85)' : 'rgba(255, 252, 240, 0.78)';
        ctx.lineWidth = 2.5 + (i % 3) * 1.8;
        ctx.beginPath();
        ctx.moveTo(512 + Math.cos(a) * r0, 360 + Math.sin(a) * r0);
        ctx.lineTo(512 + Math.cos(a) * r1, 360 + Math.sin(a) * r1);
        ctx.stroke();
      }

      // Massive glowing Ringed Planet behind the Cosmic Star-Bridge
      const px = 512, py = 335, pr = 198;
      const halo = ctx.createRadialGradient(px, py, pr * 0.4, px, py, pr * 2.1);
      halo.addColorStop(0, 'rgba(255, 220, 140, 0.55)');
      halo.addColorStop(0.55, 'rgba(255, 79, 216, 0.25)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(px, py, pr * 2.1, 0, Math.PI * 2); ctx.fill();

      // Back half of luminous Saturn-like planetary ring
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(123, 248, 255, 0.72)';
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.9, pr * 0.46, -0.24, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Banded 3D planetary sphere
      const pg = ctx.createRadialGradient(-70, -70, 24, 0, 0, pr);
      pg.addColorStop(0, '#FFF6C4');
      pg.addColorStop(0.4, '#FF8042');
      pg.addColorStop(0.8, '#A9228C');
      pg.addColorStop(1, '#2B0854');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(0, 0, pr, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, pr, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = 'rgba(255, 240, 180, 0.28)';
      ctx.fillRect(-pr, -48, pr * 2, 42);
      ctx.fillStyle = 'rgba(72, 12, 98, 0.30)';
      ctx.fillRect(-pr, 30, pr * 2, 46);
      ctx.restore();

      // Front half of luminous planetary ring
      ctx.strokeStyle = '#7BF8FF';
      ctx.lineWidth = 36;
      ctx.shadowColor = '#22F2FF';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 1.9, pr * 0.46, -0.24, 0, Math.PI);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();

      // Suspended Cosmic Star-Bridge converging to the planet
      ctx.beginPath();
      ctx.moveTo(410, 520); ctx.lineTo(614, 520);
      ctx.lineTo(1000, 1024); ctx.lineTo(24, 1024);
      ctx.closePath();
      const deck = ctx.createLinearGradient(0, 520, 0, 1024);
      deck.addColorStop(0, 'rgba(54, 24, 120, 0.85)');
      deck.addColorStop(1, 'rgba(12, 6, 40, 0.96)');
      ctx.fillStyle = deck;
      ctx.fill();

      // Glowing glass-energy cross ribs
      for (let i = 0; i < 12; i++) {
        const t = Math.pow(i / 11, 1.55);
        const y = 532 + t * 488;
        const hw = 102 + t * 388;
        ctx.strokeStyle = 'rgba(34, 242, 255, 0.55)';
        ctx.lineWidth = 4 + t * 10;
        ctx.beginPath(); ctx.moveTo(512 - hw, y); ctx.lineTo(512 + hw, y); ctx.stroke();
      }

      // Radiant outer star-rails
      ctx.strokeStyle = '#22F2FF';
      ctx.lineWidth = 22;
      ctx.shadowColor = '#22F2FF';
      ctx.shadowBlur = 30;
      ctx.beginPath();
      ctx.moveTo(410, 520); ctx.lineTo(24, 1024);
      ctx.moveTo(614, 520); ctx.lineTo(1000, 1024);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Glowing Orbital Slingshot Ring ahead on the Star-Bridge
      ctx.save();
      ctx.translate(512, 560);
      ctx.strokeStyle = '#3BFF9C';
      ctx.lineWidth = 18;
      ctx.shadowColor = '#3BFF9C';
      ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.ellipse(0, 0, 140, 118, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();

      // Hero Star-Runner on glowing Hoverboard
      ctx.save();
      ctx.translate(512, 815);
      ctx.rotate(-0.07);
      // Thruster plasma trail
      const tr = ctx.createLinearGradient(0, 20, 0, 190);
      tr.addColorStop(0, '#FFFFFF');
      tr.addColorStop(0.4, '#3BFF9C');
      tr.addColorStop(1, 'rgba(34, 242, 255, 0)');
      ctx.fillStyle = tr;
      ctx.beginPath(); ctx.moveTo(-58, 30); ctx.lineTo(58, 30); ctx.lineTo(0, 195); ctx.closePath(); ctx.fill();

      // Hoverboard
      ctx.shadowColor = '#22F2FF';
      ctx.shadowBlur = 28;
      ctx.fillStyle = '#22F2FF';
      ctx.beginPath(); ctx.roundRect(-126, 0, 252, 46, 23); ctx.fill();
      ctx.strokeStyle = '#FFF6C4'; ctx.lineWidth = 8; ctx.stroke();
      ctx.shadowBlur = 0;

      // Pearl-White Astronaut Space Suit & Reflective Curved Helmet Visor
      ctx.fillStyle = '#2C3A66';
      ctx.beginPath(); ctx.roundRect(-84, -172, 168, 112, 28); ctx.fill();
      ctx.fillStyle = '#F4F8FF';
      ctx.strokeStyle = '#22F2FF';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.roundRect(-64, -188, 128, 172, 42); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#18244A';
      ctx.beginPath(); ctx.roundRect(-34, -152, 68, 56, 16); ctx.fill();
      ctx.fillStyle = '#22F2FF';
      ctx.beginPath(); ctx.arc(-12, -124, 11, 0, Math.PI * 2); ctx.arc(16, -124, 9, 0, Math.PI * 2); ctx.fill();
      // Helmet & curved reflective visor
      ctx.fillStyle = '#F4F8FF';
      ctx.beginPath(); ctx.arc(0, -248, 62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const vg = ctx.createLinearGradient(-44, -274, 44, -222);
      vg.addColorStop(0, '#2466B8'); vg.addColorStop(1, '#0C1E46');
      ctx.fillStyle = vg;
      ctx.beginPath(); ctx.roundRect(-46, -274, 92, 52, 24); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-28, -260); ctx.quadraticCurveTo(0, -270, 26, -258); ctx.stroke();
      ctx.restore();
    </script></body></html>
  `);
  const iconPath = path.join(OUT, 'app-icon-1024.png');
  await page.screenshot({ path: iconPath });
  fs.copyFileSync(iconPath, ICON_IOS);
  await page.close();
  console.log('[icon] Saved Cosmic 1024x1024 icon ->', iconPath, '&', ICON_IOS);
}

async function captureDevice(browser, port, label, width, height, scale) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);

  // 1. Home
  await page.screenshot({ path: path.join(OUT, `${label}-01-home.png`) });

  // 2. Onboarding (first run)
  await page.click('#btn-play');
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, `${label}-02-onboarding.png`) });

  // 3. Cosmic Gameplay (Ringed Planet + Cratered Moon + Orbital Slingshot Ring + Star-Coins)
  await page.evaluate(() => window.__RAIL_RUSH__.stageCosmicGameplayForQA());
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(OUT, `${label}-03-cosmic-gameplay.png`) });

  // 4. Sector 2 (Emerald Nebula) + Slingshot Surge + Fever Overdrive
  await page.evaluate(() => window.__RAIL_RUSH__.stageSector2SlingshotForQA());
  await page.waitForTimeout(260);
  await page.screenshot({ path: path.join(OUT, `${label}-04-sector2-slingshot.png`) });

  // 5. Death Energy-Shatter Burst
  await page.evaluate(() => window.__RAIL_RUSH__.triggerDeathShatterForQA());
  await page.waitForTimeout(80);
  await page.screenshot({ path: path.join(OUT, `${label}-05-death-shatter.png`) });

  // 6. Revive Modal
  await page.evaluate(() => window.__RAIL_RUSH__.triggerReviveForQA());
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(OUT, `${label}-06-revive.png`) });

  // 7. Shop Modal
  await page.evaluate(() => window.__RAIL_RUSH__.openHome());
  await page.waitForTimeout(180);
  await page.click('#btn-open-shop');
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(OUT, `${label}-07-shop.png`) });

  // 8. Garage Modal
  await page.evaluate(() => { window.__RAIL_RUSH__.openHome(); window.__RAIL_RUSH__.openGarage(); });
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(OUT, `${label}-08-garage.png`) });

  console.log(`[qa] ${label} (${width * scale}x${height * scale}): errors=${errors.length}`);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
  await ctx.close();
}

server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-gpu-sandbox'],
  });
  try {
    await generateCosmicAppIcon(browser);
    await captureDevice(browser, port, 'iphone69', 440, 956, 3);
    await captureDevice(browser, port, 'ipad13', 1032, 1376, 2);
  } finally {
    await browser.close();
    server.close();
  }
});
