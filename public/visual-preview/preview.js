import { BinaryMotionRenderer } from './BinaryMotionRenderer.js';

const scene = document.querySelector('#stage');
const context = scene.getContext('2d');
const mode = document.querySelector('#mode');
const clip = document.querySelector('#clip');
const reduced = document.querySelector('#reduced');
const status = document.querySelector('#status');
reduced.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
const query = new URLSearchParams(location.search);
if (['original', 'overlay', 'silhouette'].includes(query.get('mode'))) mode.value = query.get('mode');
if (['walk', 'idle', 'encounter'].includes(query.get('clip'))) clip.value = query.get('clip');

async function loadImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

try {
  const [art, backdrop] = await Promise.all([
    loadImage('../assets/characters/bosses/shadow_big_boss_sheet.png'),
    loadImage('../assets/maps/world-reforge/silent_mire-ground.png')
  ]);
  const renderer = new BinaryMotionRenderer(art);
  let origin = performance.now();
  const reset = () => { origin = performance.now(); };
  document.querySelector('#restart').addEventListener('click', reset);
  clip.addEventListener('change', reset);
  mode.addEventListener('change', reset);
  const report = { mode: mode.value, frame: -1, glyphCount: 0, drawMs: [], intervals: [], canvasCount: 1 };
  window.binaryPreviewMetrics = report;
  let last = 0;
  function draw(time) {
    const start = performance.now();
    const age = Math.max(0, time - origin);
    let frame = Math.floor(age / 100) % 16;
    let x = 480;
    let facing = 1;
    let spread = 0;
    let opacity = 1;
    let phase = 'Đứng';
    if (clip.value === 'walk') {
      const travel = age % 6000;
      facing = travel < 3000 ? 1 : -1;
      x = 265 + 430 * (travel < 3000 ? travel / 3000 : 2 - travel / 3000);
      frame += 16;
      phase = 'Di chuyển';
    } else if (clip.value === 'encounter') {
      const elapsed = age % 8800;
      if (elapsed < 1600) {
        phase = 'Xuất hiện';
        const blend = elapsed / 1600;
        spread = (1 - blend) * 21;
        opacity = blend;
      } else if (elapsed < 3200) {
        phase = 'Tiếp cận';
        frame = 16 + Math.floor((elapsed - 1600) / 100);
        x += (elapsed - 1600) / 14;
      } else if (elapsed < 5100) {
        phase = 'Chuyển pha';
        frame = 32 + Math.min(15, Math.floor((elapsed - 3200) / 118));
        spread = Math.sin((elapsed - 3200) / 1900 * Math.PI) * 5;
        x += 114;
      } else if (elapsed < 6300) {
        phase = 'Va chạm';
        frame = 48 + Math.min(15, Math.floor((elapsed - 5100) / 75));
        x += 114;
      } else {
        phase = 'Tan biến';
        const blend = (elapsed - 6300) / 2500;
        frame = 112 + Math.min(15, Math.floor(blend * 16));
        spread = blend * 23;
        opacity = 1 - blend;
        x += 114;
      }
    }
    context.imageSmoothingEnabled = false;
    context.globalAlpha = 1;
    context.drawImage(backdrop, 475, 310, 550, 285, 0, 0, scene.width, scene.height);
    context.fillStyle = '#091211aa';
    context.fillRect(0, 0, scene.width, scene.height);
    context.fillStyle = '#0009';
    context.beginPath();
    context.ellipse(x, 348, 68, 13, 0, 0, Math.PI * 2);
    context.fill();
    renderer.draw(context, { frame, x, y: 347, scale: 4.5, facing, mode: mode.value, spread, reduced: reduced.checked, opacity });
    if (status.textContent !== phase) status.textContent = phase;
    if (last) report.intervals.push(time - last);
    last = time;
    report.mode = mode.value;
    report.frame = frame;
    report.glyphCount = mode.value === 'original' ? 0 : Math.ceil(renderer.frames[frame].length / (reduced.checked ? 2 : 1));
    report.drawMs.push(performance.now() - start);
    if (report.intervals.length > 1200) report.intervals.shift();
    if (report.drawMs.length > 1200) report.drawMs.shift();
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
} catch (error) {
  status.textContent = 'Không nạp được sprite cho bản xem trước.';
  throw error;
}
