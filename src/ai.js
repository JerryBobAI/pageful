// AI 语义标注（可选高级功能）：OpenAI 兼容协议，BYOK，key 只存本地 localStorage
// 识别照片内容 → 册名/每张手写批注/点缀贴纸建议；失败由调用方兜底回规则式

const AI_KEY_STORE = "shibook:ai";

export function getAISettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_KEY_STORE) ?? "null");
    if (raw?.key) return raw;
  } catch { /* 忽略坏数据 */ }
  return null;
}

export function saveAISettings(cfg) {
  if (cfg?.key) localStorage.setItem(AI_KEY_STORE, JSON.stringify(cfg));
  else localStorage.removeItem(AI_KEY_STORE);
}

// photos: [{id, thumb}]；返回 {title, subtitle, captions: Map<id, {caption, sticker}>}
export async function aiAnnotate(photos, stickerIds) {
  const cfg = getAISettings();
  if (!cfg) throw new Error("no api key");

  const prompt = `You are helping lay out a handmade scrapbook memory book.
For each attached photo (in order), look at what is actually in it and write:
- a short handwritten-style English caption (3-8 words, lowercase, warm and personal, specific to the photo content)
- one decoration id picked from: ${stickerIds.join(", ")}
Also write a book title (2-4 words, Title Case) and a short subtitle (3-6 words) that fit the whole set.
Reply with ONLY minified JSON, no markdown fence:
{"title":"...","subtitle":"...","photos":[{"i":0,"caption":"...","sticker":"..."}]}`;

  const parts = [{ type: "text", text: prompt }];
  for (const p of photos) {
    parts.push({ type: "image_url", image_url: { url: p.thumb } });
  }

  const res = await fetch(`${cfg.baseURL.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.key}`,
    },
    signal: AbortSignal.timeout(45000), // 网络黑洞兜底：无超时 busy 遮罩永转（识别大图慢网 45s 足够）
    body: JSON.stringify({
      model: cfg.model || "gpt-4o-mini",
      messages: [{ role: "user", content: parts }],
      temperature: 0.8,
      max_tokens: 4096, // 上限非成本（只按实际输出计费），设足防截断：11 张照片 JSON 约需 500-700
    }),
  });
  if (!res.ok) throw new Error(`AI ${res.status}: ${(await res.text()).slice(0, 120)}`);
  const data = await res.json();
  const json = parseAIReply(data.choices?.[0]);

  const out = { title: String(json.title ?? "OUR BOOK"), subtitle: String(json.subtitle ?? "a little book of us"), captions: new Map() };
  for (const p of json.photos ?? []) {
    out.captions.set(photos[p.i]?.id, {
      caption: String(p.caption ?? "").slice(0, 60),
      sticker: stickerIds.includes(p.sticker) ? p.sticker : null,
    });
  }
  return out;
}

// 从模型回复中提取批注 JSON。每步失败都带可诊断信息（空回复/无 JSON/截断/坏 JSON）
export function parseAIReply(choice) {
  const text = choice?.message?.content ?? "";
  const finish = choice?.finish_reason ?? "?";
  if (!text.trim()) throw new Error(`AI returned empty content (finish_reason: ${finish})`);
  const m = text.match(/\{[\s\S]*\}/); // 模型可能前后带说明文字，取第一个完整 {...} 块
  if (!m) {
    throw new Error(
      finish === "length"
        ? "AI output truncated — try fewer photos"
        : `no JSON in AI reply: ${text.slice(0, 80)}`
    );
  }
  try {
    return JSON.parse(m[0]);
  } catch {
    throw new Error(
      finish === "length"
        ? "AI output truncated — try fewer photos"
        : `AI reply not valid JSON: ${text.slice(0, 80)}`
    );
  }
}
