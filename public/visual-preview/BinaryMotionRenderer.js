const frameSize = 80;


export class BinaryMotionRenderer {
  constructor(sheet, step = 3) {
    this.sheet = sheet;
    this.columns = Math.floor(sheet.width / frameSize);
    this.frameCount = this.columns * Math.floor(sheet.height / frameSize);
    this.step = step;
    const canvas = document.createElement('canvas');
    canvas.width = sheet.width;
    canvas.height = sheet.height;
    const mask = canvas.getContext('2d', { willReadFrequently: true });
    mask.drawImage(sheet, 0, 0);
    const pixels = mask.getImageData(0, 0, sheet.width, sheet.height).data;
    this.frames = Array.from({ length: this.frameCount }, (_, frame) => {
      const left = frame % this.columns * frameSize;
      const top = Math.floor(frame / this.columns) * frameSize;
      const points = [];
      for (let y = 1; y < frameSize; y += step) {
        for (let x = 1; x < frameSize; x += step) {
          const alpha = pixels[((top + y) * sheet.width + left + x) * 4 + 3];
          if (alpha >= 140) points.push({ x, y, digit: String((x * 13 + y * 7 + frame) % 2) });
        }
      }
      return points;
    });
  }

  draw(context, sample) {
    const { frame, x, y, scale, facing, mode, spread, reduced, opacity } = sample;
    context.save();
    context.translate(x, y);
    context.scale(scale * facing, scale);
    const offsetX = -frameSize / 2;
    const offsetY = -68;
    if (mode !== 'silhouette') {
      context.globalAlpha = opacity;
      context.drawImage(this.sheet, frame % this.columns * frameSize, Math.floor(frame / this.columns) * frameSize,
        frameSize, frameSize, offsetX, offsetY, frameSize, frameSize);
    }
    context.restore();
    if (mode !== 'original') {
      context.save();
      context.translate(x, y);
      context.scale(scale, scale);
      context.font = this.step + 'px monospace';
      context.textBaseline = 'middle';
      context.textAlign = 'center';
      context.fillStyle = mode === 'overlay' ? '#8bc6a8' : '#c3e6d0';
      context.globalAlpha = opacity * (mode === 'overlay' ? 0.65 : 0.98);
      const points = this.frames[frame];
      for (let i = 0; i < points.length; i += reduced ? 2 : 1) {
        const point = points[i];
        const displacement = reduced ? spread * 0.2 : spread;
        const px = offsetX + point.x + displacement * Math.sin(i * 2.4);
        const py = offsetY + point.y + displacement * Math.cos(i * 1.7);
        context.fillText(point.digit, px * facing, py);
      }
      context.restore();
    }
  }
}
