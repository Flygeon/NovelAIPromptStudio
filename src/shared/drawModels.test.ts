import { expect, it } from 'vitest';
import { DRAW_MODELS, drawApiUrl, drawModelSpec, drawRequestBody, fitDrawSize } from './drawModels';

it('sends width and height only for models with published pixel sizes', () => {
  expect(drawRequestBody('anima', 'a girl', 832, 1216)).toEqual({
    model: 'anima',
    prompt: 'a girl',
    width: 832,
    height: 1216,
    response_format: 'png',
  });
  // Seedream 只公布比例，像素交给服务端
  expect(drawRequestBody('seedream-5-flash', 'a girl', 1024, 768)).toEqual({
    model: 'seedream-5-flash',
    prompt: 'a girl',
    response_format: 'png',
  });
});

it('fits a size onto the published ladder by aspect ratio', () => {
  expect(fitDrawSize('anima', 832, 1216)).toEqual({ width: 832, height: 1216 });
  expect(fitDrawSize('anima', 1000, 1000)).toEqual({ width: 1024, height: 1024 });
  expect(fitDrawSize('anima', 900, 1200)).toEqual({ width: 768, height: 1024 });
  expect(fitDrawSize('anima', 1216, 832)).toEqual({ width: 1216, height: 832 });
  // 没有档位的模型原样返回
  expect(fitDrawSize('seedream-5-flash', 1000, 1500)).toEqual({ width: 1000, height: 1500 });
});

it('resolves the draw endpoint on the relay origin', () => {
  expect(drawApiUrl('https://api-ai.acofork.com/api/novelai/ai/generate-image')).toBe(
    'https://api-ai.acofork.com/api/draw-api/v1/generate',
  );
  expect(drawModelSpec('moss').points).toBe(70);
  expect(DRAW_MODELS.map((model) => model.id)).toEqual([
    'anima',
    'wai',
    'moss',
    'seedream-5-flash',
  ]);
});
