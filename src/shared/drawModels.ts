/**
 * 2x（AcoFork）通用绘图接口的模型目录（doc/2x.md）。这些模型没有 NAI 的参数体系，
 * 只有提示词和画幅；接口是 POST {origin}/api/draw-api/v1/generate，
 * 请求体 {model, prompt, width, height, response_format}，鉴权 Bearer afnai_ 密钥。
 *
 * 数据来源：GET https://api-ai.acofork.com/api/draw-api/pricing（2026-11-28 实测返回）。
 * 尺寸只写接口公布的像素档位；Seedream 只公布比例、没公布像素，就不猜，交给服务端决定。
 */
export type DrawModelId = 'anima' | 'wai' | 'moss' | 'seedream-5-flash';

export interface DrawModelSpec {
  id: DrawModelId;
  name: string;
  /** 公布的像素档位；空数组表示由服务端决定尺寸 */
  sizes: readonly (readonly [number, number])[];
  points: number;
  /** 2x 要求累计充值后才能用 */
  requiresRecharge: boolean;
}

export const DRAW_ENDPOINT = '/api/draw-api/v1/generate';

export const DRAW_MODELS: readonly DrawModelSpec[] = [
  {
    id: 'anima',
    name: 'Anima',
    sizes: [
      [832, 1216],
      [1024, 1024],
      [1216, 832],
      [768, 1024],
      [1024, 768],
    ],
    points: 35,
    requiresRecharge: false,
  },
  {
    id: 'wai',
    name: 'WAI',
    sizes: [
      [832, 1216],
      [1024, 1024],
      [1216, 832],
      [768, 1024],
      [1024, 768],
    ],
    points: 35,
    requiresRecharge: false,
  },
  {
    id: 'moss',
    name: 'MOSS',
    sizes: [
      [832, 1216],
      [1024, 1024],
      [1216, 832],
      [768, 1024],
      [1024, 768],
    ],
    points: 70,
    requiresRecharge: false,
  },
  {
    id: 'seedream-5-flash',
    name: 'Seedream 5 Flash',
    sizes: [],
    points: 200,
    requiresRecharge: true,
  },
];

export const DRAW_MODEL_IDS = DRAW_MODELS.map((model) => model.id) as DrawModelId[];

export function isDrawModelId(value: unknown): value is DrawModelId {
  return DRAW_MODEL_IDS.includes(value as DrawModelId);
}

/** 界面与请求层共用的模型 id 判断：ModelId 里属于绘图接口的那些 */
export function isDrawModel(value: unknown): value is DrawModelId {
  return isDrawModelId(value);
}

export const drawModelSpec = (id: DrawModelId) =>
  DRAW_MODELS.find((model) => model.id === id) ?? DRAW_MODELS[0];

/** 绘图接口和 NAI 兼容接口在同一个 origin 下，路径前缀不同 */
export function drawApiUrl(address: string): string {
  return new URL(address).origin + DRAW_ENDPOINT;
}

export interface DrawRequestBody {
  model: DrawModelId;
  prompt: string;
  width?: number;
  height?: number;
  response_format: 'png';
}

export function drawRequestBody(
  id: DrawModelId,
  prompt: string,
  width?: number,
  height?: number,
): DrawRequestBody {
  const spec = drawModelSpec(id);
  const body: DrawRequestBody = { model: id, prompt, response_format: 'png' };
  // 没有公布像素档位的模型（Seedream）不发宽高，用服务端默认比例。
  if (spec.sizes.length && width && height) Object.assign(body, { width, height });
  return body;
}

/** 把任意尺寸对齐到模型公布的档位（界面上的尺寸选择也用它） */
export function fitDrawSize(
  id: DrawModelId,
  width: number,
  height: number,
): { width: number; height: number } {
  const { sizes } = drawModelSpec(id);
  if (!sizes.length) return { width, height };
  const ratio = width / height;
  const exact = sizes.find(([w, h]) => w === width && h === height);
  if (exact) return { width: exact[0], height: exact[1] };
  const [best] = [...sizes].sort(
    (a, b) =>
      Math.abs(Math.log(a[0] / a[1] / ratio)) - Math.abs(Math.log(b[0] / b[1] / ratio)) ||
      Math.abs(a[0] * a[1] - width * height) - Math.abs(b[0] * b[1] - width * height),
  );
  return { width: best[0], height: best[1] };
}
