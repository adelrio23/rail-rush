import http from 'node:http';
import { readFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/tunnel-game/node_modules/playwright');

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const SRC = join(ROOT, 'src');
const SHOTS = join(ROOT, 'qa-screenshots');
const ICON_DEST = join(ROOT, 'ios-app/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
mkdirSync(SHOTS, { recursive: true });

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
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = join(SRC, rel);
  if (!existsSync(full)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
  res.end(readFileSync(full));
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const baseUrl = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox'],
});

const errors = [];

async function generateAppIcon() {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html><html><body style="margin:0;overflow:hidden;background:#090420">
    <canvas id="c" width="1024" height="1024"></canvas>
    <script>
      const c = document.getElementById('c');
      const ctx = c.getContext('2d');

      // Rich neon-sunset backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, 1024);
      bg.addColorStop(0, '#0C0429');
      bg.addColorStop(0.38, '#3B0E6E');
      bg.addColorStop(0.66, '#D92978');
      bg.addColorStop(0.84, '#FF7D45');
      bg.addColorStop(1, '#120733');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 1024);

      // Glowing sunset sun
      const halo = ctx.createRadialGradient(512, 430, 80, 512, 430, 520);
      halo.addColorStop(0, 'rgba(255,232,120,0.85)');
      halo.addColorStop(0.45, 'rgba(255,70,150,0.35)');
      halo.addColorStop(1, 'rgba(255,70,150,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 1024, 1024);

      ctx.save();
      ctx.beginPath();
      ctx.arc(512, 420, 260, 0, Math.PI * 2);
      ctx.clip();
      const sg = ctx.createLinearGradient(512, 160, 512, 680);
      sg.addColorStop(0, '#FFF8BE');
      sg.addColorStop(0.5, '#FFBE3B');
      sg.addColorStop(1, '#FF2A85');
      ctx.fillStyle = sg;
      ctx.fillRect(250, 160, 524, 524);
      ctx.fillStyle = 'rgba(72,14,88,0.48)';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(250, 470 + i * 36, 524, 8 + i * 3);
      }
      ctx.restore();

      // City silhouette
      ctx.fillStyle = '#18093D';
      const bldgs = [[0,420,90,320],[95,380,85,360],[185,460,70,280],[770,450,75,290],[850,370,85,370],[940,410,90,330]];
      for (const [x,y,w,h] of bldgs) ctx.fillRect(x,y,w,h);

      // Perspective 3-lane glowing sky-rails converging to vanishing point
      ctx.beginPath();
      ctx.moveTo(390, 520); ctx.lineTo(634, 520); ctx.lineTo(1060, 1024); ctx.lineTo(-36, 1024);
      ctx.closePath();
      const deck = ctx.createLinearGradient(0, 520, 0, 1024);
      deck.addColorStop(0, '#2B115C');
      deck.addColorStop(1, '#0E062A');
      ctx.fillStyle = deck;
      ctx.fill();

      // Neon rail ties
      for (let i = 0; i < 12; i++) {
        const t = Math.pow(i / 11, 1.55);
        const y = 540 + t * 484;
        const hw = 130 + t * 440;
        ctx.strokeStyle = 'rgba(34,242,255,0.48)';
        ctx.lineWidth = 4 + t * 12;
        ctx.beginPath();
        ctx.moveTo(512 - hw, y); ctx.lineTo(512 + hw, y);
        ctx.stroke();
      }

      // Outer glowing cyan/pink guardrails
      for (const [x0, x1, col] of [[390,-20,'#22F2FF'],[634,1044,'#22F2FF'],[462,250,'#FF4FD8'],[562,774,'#FF4FD8']]) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 24;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(x0, 520); ctx.lineTo(x1, 1024);
        ctx.stroke();
        ctx.restore();
      }

      // Dynamic speed streaks
      ctx.strokeStyle = 'rgba(255,244,180,0.65)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      for (const [x0,y0,x1,y1] of [[140,240,290,330],[880,220,740,320],[90,620,240,560],[930,610,780,560]]) {
        ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); ctx.stroke();
      }

      // Bold stylized Sky Runner carving on Neon Hoverboard (center focal emblem)
      ctx.save();
      ctx.translate(512, 700);
      ctx.rotate(-0.14);

      // Hoverboard flame trail
      const flame = ctx.createLinearGradient(0, 70, 0, 250);
      flame.addColorStop(0, '#FFF8B8');
      flame.addColorStop(0.45, '#FF6B35');
      flame.addColorStop(1, 'rgba(255,46,147,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-70, 72); ctx.lineTo(70, 72); ctx.lineTo(0, 255);
      ctx.closePath();
      ctx.fill();

      // Hoverboard
      ctx.save();
      ctx.shadowColor = '#22F2FF';
      ctx.shadowBlur = 32;
      const bgd = ctx.createLinearGradient(-150, 20, 150, 90);
      bgd.addColorStop(0, '#FFE45E');
      bgd.addColorStop(0.5, '#FF7B2E');
      bgd.addColorStop(1, '#FF2E93');
      ctx.fillStyle = bgd;
      ctx.beginPath();
      ctx.roundRect(-155, 22, 310, 62, 31);
      ctx.fill();
      ctx.strokeStyle = '#7BF8FF';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.restore();

      // Runner silhouette + cyber armor
      ctx.strokeStyle = '#181D4D';
      ctx.lineWidth = 42;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-42, -90); ctx.lineTo(-62, 24);
      ctx.moveTo(42, -90); ctx.lineTo(66, 20);
      ctx.stroke();

      // Torso
      ctx.fillStyle = '#1B2259';
      ctx.strokeStyle = '#22F2FF';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.roundRect(-78, -260, 156, 178, 48);
      ctx.fill();
      ctx.stroke();

      // Gold chest/pack core
      ctx.fillStyle = '#FFD13B';
      ctx.beginPath();
      ctx.roundRect(-36, -225, 72, 92, 22);
      ctx.fill();

      // Helmet + glowing cyan visor
      ctx.fillStyle = '#22F2FF';
      ctx.beginPath();
      ctx.arc(0, -330, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF8C4';
      ctx.beginPath();
      ctx.roundRect(-48, -352, 96, 36, 18);
      ctx.fill();

      // Floating gold coin accent
      ctx.save();
      ctx.translate(220, -250);
      ctx.shadowColor = '#FFD13B';
      ctx.shadowBlur = 24;
      const cg = ctx.createRadialGradient(-16,-16,8,0,0,58);
      cg.addColorStop(0, '#FFFAC2');
      cg.addColorStop(0.55, '#FFD13B');
      cg.addColorStop(1, '#D97200');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFF8D6';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    </script></body></html>
  `);
  const iconPath = join(SHOTS, 'app-icon-1024.png');
  await page.screenshot({ path: iconPath, type: 'png' });
  copyFileSync(iconPath, ICON_DEST);
  await page.close();
  console.log('[ICON] Generated full-bleed 1024x1024 App Icon ->', iconPath);
}

async function captureDevice(label, width, height, dpr) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: true,
    isMobile: label === 'iphone',
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] console.error: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${label}] pageerror: ${e.message}`));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(350);

  // 1. Home
  await page.screenshot({ path: join(SHOTS, `${label}-01-home.png`) });

  // 2. Cold-start Onboarding active
  await page.click('#btn-play');
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, `${label}-02-onboarding.png`) });

  // 3. Complete tutorial -> active mid-run gameplay
  await page.evaluate(() => {
    window.__RAIL_RUSH__.stageMidRunForQA();
  });
  await page.waitForTimeout(180);
  await page.screenshot({ path: join(SHOTS, `${label}-03-gameplay.png`) });

  // 4. Fever Mode + Shield overdrive
  await page.evaluate(() => {
    window.__RAIL_RUSH__.triggerFeverForQA();
  });
  await page.waitForTimeout(180);
  await page.screenshot({ path: join(SHOTS, `${label}-04-fever.png`) });

  // 5. Revive Modal
  await page.evaluate(() => {
    window.__RAIL_RUSH__.triggerReviveForQA();
  });
  await page.waitForTimeout(180);
  await page.screenshot({ path: join(SHOTS, `${label}-08-revive.png`) });

  // 6. Shop Modal (from Home)
  await page.evaluate(() => {
    window.__RAIL_RUSH__.openHome();
    window.__RAIL_RUSH__.openShop(false);
  });
  await page.waitForTimeout(180);
  await page.screenshot({ path: join(SHOTS, `${label}-05-shop.png`) });

  // 7. Garage Modal
  await page.evaluate(() => {
    window.__RAIL_RUSH__.openHome();
    window.__RAIL_RUSH__.openGarage();
  });
  await page.waitForTimeout(180);
  await page.screenshot({ path: join(SHOTS, `${label}-06-garage.png`) });

  // 8. Daily Rewards Modal
  await page.evaluate(() => {
    window.__RAIL_RUSH__.openHome();
    window.__RAIL_RUSH__.openDaily();
  });
  await page.waitForTimeout(180);
  await page.screenshot({ path: join(SHOTS, `${label}-07-daily.png`) });

  await ctx.close();
  console.log(`[QA-VISUAL] Captured 8 screenshots for ${label} (${width * dpr}x${height * dpr})`);
}

await generateAppIcon();
await captureDevice('iphone', 440, 956, 3);
await captureDevice('ipad', 1032, 1376, 2);

await browser.close();
server.close();

if (errors.length > 0) {
  console.error('CONSOLE/PAGE ERRORS:', errors);
  process.exit(1);
}
console.log('[QA-VISUAL] 0 console errors, 0 page errors. All screenshots saved.');
