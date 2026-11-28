/**
 * 中转站自带的请求限制（doc/2x.md）。
 * 2x 的 NAI 兼容接口只放行一小撮参数，超出范围直接 400「包含未开放的绘图参数」，
 * 画幅 / 步数 / 张数不是它规定的值又会 400「请选择预设画幅、28 步和单张图片」。
 * 下面这些限制全部来自 2026-11-28 的实测，不是文档推断：
 *   - 模型只认 nai-diffusion-4-5-full、nai-diffusion-5-full（NAI 5 还要累计充值 ¥6）
 *   - 只做文生图：img2img、infill 都被拒
 *   - 画幅只认 832x1216 / 1024x1024 / 1216x832
 *   - 步数必须 28、张数必须 1
 *   - prefer_brownian、deliberate_euler_ancestral_bug、skip_cfg_above_sigma、tag_hint_* 会被拒；
 *     cfg_rescale、dynamic_thresholding、sampler、noise_schedule、v4_prompt 正常
 */
import { MODEL_CAPS } from './params.ts';
import { relayPresetFor } from './relayPresets.ts';

export interface RelayNaiLimits {
  /** 这个中转站放行的 NAI 模型 */
  models: readonly string[];
  /** 放行的画幅；空表示不限制 */
  sizes: readonly (readonly [number, number])[];
  /** 固定步数；null 表示不限制 */
  steps: number | null;
  /** 只允许单张 */
  single: boolean;
  /** 中转站会拒收、发送前必须删掉的参数 */
  dropParameters: readonly string[];
  /** 放行的操作 */
  actions: readonly string[];
}

export const RELAY_NAI_LIMITS: Record<string, RelayNaiLimits> = {
  '2x': {
    models: ['nai-diffusion-4-5-full', 'nai-diffusion-5-full'],
    sizes: [
      [832, 1216],
      [1024, 1024],
      [1216, 832],
    ],
    steps: 28,
    single: true,
    dropParameters: [
      'prefer_brownian',
      'deliberate_euler_ancestral_bug',
      'skip_cfg_above_sigma',
      'tag_hint_qt',
      'tag_hint_uc_preset',
      'tag_hint_transparent_background',
      'straight_alpha',
      'uc',
    ],
    actions: ['generate'],
  },
};

export function relayNaiLimitsFor(address: string): RelayNaiLimits | null {
  const preset = relayPresetFor(address);
  return (preset && RELAY_NAI_LIMITS[preset.id]) || null;
}

export function fitRelaySize(
  width: number,
  height: number,
  sizes: readonly (readonly [number, number])[],
): { width: number; height: number } {
  if (!sizes.length) return { width, height };
  const exact = sizes.find(([w, h]) => w === width && h === height);
  if (exact) return { width: exact[0], height: exact[1] };
  const ratio = width / height;
  const [best] = [...sizes].sort(
    (a, b) =>
      Math.abs(Math.log(a[0] / a[1] / ratio)) - Math.abs(Math.log(b[0] / b[1] / ratio)) ||
      Math.abs(a[0] * a[1] - width * height) - Math.abs(b[0] * b[1] - width * height),
  );
  return { width: best[0], height: best[1] };
}

const modelNames = (models: readonly string[]) =>
  models.map((id) => MODEL_CAPS[id as keyof typeof MODEL_CAPS]?.name ?? id).join('、');

/**
 * 把要发出去的请求收敛到中转站放行的范围：删掉会被拒的参数、固定步数与张数、对齐画幅。
 * 模型和操作本身不被支持时抛错，让用户看到确切原因，而不是等中转站回一句模糊的话。
 */
export function constrainNaiRequest<T extends { model: string; action?: string; parameters: any }>(
  request: T,
  limits: RelayNaiLimits,
): T {
  if (!limits.models.includes(request.model))
    throw new Error(`这个中转站只能用 ${modelNames(limits.models)}`);
  if (!limits.actions.includes(request.action || 'generate'))
    throw new Error('这个中转站只支持文生图');
  const parameters = { ...request.parameters };
  for (const key of limits.dropParameters) delete parameters[key];
  if (limits.steps !== null) parameters.steps = limits.steps;
  if (limits.single) parameters.n_samples = 1;
  if (parameters.width > 0 && parameters.height > 0)
    Object.assign(parameters, fitRelaySize(parameters.width, parameters.height, limits.sizes));
  return { ...request, parameters };
}
