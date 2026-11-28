// 2x (AcoFork) 接口探测：只读诊断，不写进仓库的产物，Key 从环境变量读。
// 用法：TWOTWO_KEY=afnai_xxx node scripts/2x-probe.mjs [--all]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const key = process.env.TWOTWO_KEY;
if (!key) {
  console.error('需要环境变量 TWOTWO_KEY');
  process.exit(1);
}
const base = process.env.TWOTWO_BASE || 'https://api-ai.acofork.com';
const prompt = '1girl, silver hair, sunset beach, anime illustration';

function naiBody(model, extra = {}) {
  return {
    action: 'generate',
    input: prompt,
    model,
    parameters: {
      width: 832,
      height: 1216,
      steps: 23,
      scale: 5,
      sampler: 'k_euler_ancestral',
      cfg_rescale: 0,
      noise_schedule: 'karras',
      dynamic_thresholding: false,
      deliberate_euler_ancestral_bug: false,
      prefer_brownian: true,
      params_version: 4,
      prompt,
      negative_prompt: '',
      seed: 12345,
      n_samples: 1,
      v4_prompt: {
        caption: { base_caption: prompt, char_captions: [] },
        use_coords: false,
        use_order: true,
      },
      v4_negative_prompt: { caption: { base_caption: '', char_captions: [] }, legacy_uc: false },
      ...extra,
    },
  };
}

const cases = [
  [
    'draw anima png',
    '/api/draw-api/v1/generate',
    { model: 'anima', prompt, width: 832, height: 1216, response_format: 'png' },
  ],
  [
    'draw anima b64',
    '/api/draw-api/v1/generate',
    { model: 'anima', prompt, width: 832, height: 1216, response_format: 'b64_json' },
  ],
  ['draw anima 最小体', '/api/draw-api/v1/generate', { model: 'anima', prompt }],
  ['NAI 4.5 还原客户端请求', '/api/novelai/ai/generate-image', naiBody('nai-diffusion-4-5-full')],
  [
    'NAI 4.5 最小体',
    '/api/novelai/ai/generate-image',
    {
      action: 'generate',
      input: prompt,
      model: 'nai-diffusion-4-5-full',
      parameters: { width: 832, height: 1216, steps: 28, scale: 5, seed: 1 },
    },
  ],
  ['NAI 5 还原客户端请求', '/api/novelai/ai/generate-image', naiBody('nai-diffusion-5-full')],
  [
    'NAI 5 Curated（2x 未列出）',
    '/api/novelai/ai/generate-image',
    naiBody('nai-diffusion-5-curated'),
  ],
  ['NAI V4 Full（2x 未列出）', '/api/novelai/ai/generate-image', naiBody('nai-diffusion-4-full')],
];

if (process.argv.includes('--all'))
  cases.push([
    'seedream 1024x768',
    '/api/draw-api/v1/generate',
    { model: 'seedream-5-flash', prompt, width: 1024, height: 768, response_format: 'b64_json' },
  ]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const head = (buffer, n = 16) =>
  [...buffer.subarray(0, n)].map((b) => b.toString(16).padStart(2, '0')).join(' ');

for (const [label, path, body] of cases) {
  const started = Date.now();
  let line = `${label} → ${path}`;
  try {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180000),
    });
    const buffer = Buffer.from(await response.arrayBuffer());
    const type = response.headers.get('content-type') || '';
    line += `\n  HTTP ${response.status} ${type} ${buffer.length}B ${Date.now() - started}ms 开头 ${head(buffer)}`;
    if (buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
      const file = join(tmpdir(), `2x-${label.replace(/[^\w]+/g, '-')}.png`);
      writeFileSync(file, buffer);
      line += `\n  PNG 已存 ${file}`;
    } else if (type.includes('json') || buffer[0] === 0x7b) {
      const json = JSON.parse(buffer.toString('utf8'));
      const copy = { ...json };
      if (typeof copy.b64_json === 'string') copy.b64_json = `<${copy.b64_json.length} 字符>`;
      if (json.data?.[0]?.b64_json) copy.data = [{ b64_json: '<base64>' }];
      line += `\n  JSON ${JSON.stringify(copy).slice(0, 600)}`;
    } else {
      line += `\n  非 PNG 非 JSON，前 200 字节: ${buffer.subarray(0, 200).toString('utf8').replace(/\s+/g, ' ')}`;
    }
  } catch (error) {
    line += `\n  失败 ${Date.now() - started}ms: ${error.message}`;
  }
  console.log(line);
  await sleep(800);
}
