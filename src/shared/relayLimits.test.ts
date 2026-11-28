import { expect, it } from 'vitest';
import { constrainNaiRequest, fitRelaySize, relayNaiLimitsFor } from './relayLimits';
import { resolveRelayEndpoints } from './relay';
import { relayPresetFor } from './relayPresets';

const address = 'https://api-ai.acofork.com/api/novelai/ai/generate-image';
const limits = relayNaiLimitsFor(address)!;

it('resolves the saved 2x address to its preset and single endpoint', () => {
  expect(relayPresetFor(address)?.id).toBe('2x');
  expect(relayPresetFor(address)?.drawModels).toBe(true);
  expect(resolveRelayEndpoints(address).generate).toBe(address);
  expect(resolveRelayEndpoints(address).stream).toBe(false);
});

it('recognizes the 2x relay and its fixed canvas ladder', () => {
  expect(limits.steps).toBe(28);
  expect(limits.models).toEqual(['nai-diffusion-4-5-full', 'nai-diffusion-5-full']);
  expect(fitRelaySize(1000, 1000, limits.sizes)).toEqual({ width: 1024, height: 1024 });
  expect(fitRelaySize(900, 1200, limits.sizes)).toEqual({ width: 832, height: 1216 });
  expect(fitRelaySize(1216, 832, limits.sizes)).toEqual({ width: 1216, height: 832 });
  expect(relayNaiLimitsFor('https://api.taleapi.asia/v1/ai/generate-image')).toBeNull();
});

it('drops rejected parameters and pins steps, count and size', () => {
  const request = {
    action: 'generate',
    input: 'a girl',
    model: 'nai-diffusion-4-5-full',
    parameters: {
      width: 1000,
      height: 1000,
      steps: 23,
      n_samples: 4,
      scale: 5,
      cfg_rescale: 0,
      sampler: 'k_dpmpp_2m',
      prefer_brownian: true,
      skip_cfg_above_sigma: 19,
      tag_hint_qt: 1,
      tag_hint_uc_preset: 2,
      prompt: 'a girl',
    },
  };
  const constrained = constrainNaiRequest(request, limits);
  expect(constrained.parameters).toEqual({
    width: 1024,
    height: 1024,
    steps: 28,
    n_samples: 1,
    scale: 5,
    cfg_rescale: 0,
    sampler: 'k_dpmpp_2m',
    prompt: 'a girl',
  });
  // 原请求不被改写
  expect(request.parameters.steps).toBe(23);
});

it('refuses models and actions the relay does not open', () => {
  const base = { action: 'generate', input: 'x', parameters: { width: 832, height: 1216 } };
  expect(() => constrainNaiRequest({ ...base, model: 'nai-diffusion-4-full' }, limits)).toThrow(
    '这个中转站只能用 V4.5 Full、V5 Full',
  );
  expect(() =>
    constrainNaiRequest({ ...base, action: 'img2img', model: 'nai-diffusion-4-5-full' }, limits),
  ).toThrow('这个中转站只支持文生图');
});
