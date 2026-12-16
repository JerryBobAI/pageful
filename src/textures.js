// 程序化纸张底纹 —— 无外部素材依赖，导出 300DPI 时按需重新生成高清版
// 尺寸用逻辑画布尺寸，噪点密度按面积缩放

export const PAGE_W = 874; // A5 @150dpi 逻辑宽
export const PAGE_H = 1240; // A5 @150dpi 逻辑高

function noiseFiberTexture({ base, grain, fibers, edgeShade, dots, dotColor, lines, grid, lineColor }) {
  const c = document.createElement("canvas");
  c.width = PAGE_W;
  c.height = PAGE_H;
  const ctx = c.getContext("2d");

  // 底色
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // 颗粒噪点
  if (grain) {
    const n = (PAGE_W * PAGE_H) / 26;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * PAGE_W;
      const y = Math.random() * PAGE_H;
      ctx.fillStyle = `rgba(${grain},${Math.random() * 0.1 + 0.02})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // 纸纤维细线
  if (fibers) {
    ctx.strokeStyle = `rgba(${fibers},0.08)`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 90; i++) {
      const y = Math.random() * PAGE_H;
      const x0 = Math.random() * PAGE_W * 0.7;
      const len = 60 + Math.random() * 220;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + len, y + (Math.random() - 0.5) * 4);
      ctx.stroke();
    }
  }

  // 四周轻微压暗，模拟旧纸
  if (edgeShade) {
    const g = ctx.createRadialGradient(
      PAGE_W / 2, PAGE_H / 2, PAGE_H * 0.35,
      PAGE_W / 2, PAGE_H / 2, PAGE_H * 0.75
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(${edgeShade},0.14)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  }

  // 点阵（淡粉手帐点针纸）
  if (dots) {
    ctx.fillStyle = dotColor;
    const gap = 28;
    for (let x = gap; x < PAGE_W; x += gap) {
      for (let y = gap; y < PAGE_H; y += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 横线（笔记纸）
  if (lines) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.2;
    for (let y = 96; y < PAGE_H; y += 44) {
      ctx.beginPath();
      ctx.moveTo(48, y);
      ctx.lineTo(PAGE_W - 48, y);
      ctx.stroke();
    }
  }

  // 方格（手帐网格纸）
  if (grid) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    for (let x = 40; x < PAGE_W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, PAGE_H);
      ctx.stroke();
    }
    for (let y = 40; y < PAGE_H; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(PAGE_W, y);
      ctx.stroke();
    }
  }

  return c.toDataURL("image/png");
}

export function makeTextures() {
  return {
    kraft: noiseFiberTexture({
      base: "#e9d9b8",
      grain: "120,90,50",
      fibers: "120,90,50",
      edgeShade: "110,80,40",
    }),
    cream: noiseFiberTexture({
      base: "#f7f2e6",
      grain: "150,140,120",
      fibers: "160,150,130",
      edgeShade: "150,140,120",
    }),
    dotgrid: noiseFiberTexture({
      base: "#fbf6ee",
      grain: "180,170,150",
      fibers: "180,170,150",
      dots: true,
      dotColor: "rgba(197,110,110,0.35)",
    }),
    grid: noiseFiberTexture({
      base: "#faf7f0",
      grain: "170,165,150",
      fibers: "170,165,150",
      grid: true,
      lineColor: "rgba(150,160,175,0.28)",
    }),
    ruled: noiseFiberTexture({
      base: "#fdfbf5",
      grain: "180,175,160",
      fibers: "180,175,160",
      lines: true,
      lineColor: "rgba(140,150,170,0.32)",
    }),
    pink: noiseFiberTexture({
      base: "#f7e8e4",
      grain: "170,120,110",
      fibers: "170,120,110",
      edgeShade: "160,100,90",
    }),
    blue: noiseFiberTexture({
      base: "#e4ecf2",
      grain: "110,130,155",
      fibers: "110,130,155",
      edgeShade: "100,120,145",
    }),
    sage: noiseFiberTexture({
      base: "#e8eddf",
      grain: "120,140,105",
      fibers: "120,140,105",
      edgeShade: "110,130,95",
    }),
  };
}
