export interface TelomerePoint {
  generation: number;
  lengthBp: number;
  senescent: boolean;
}

export interface TelomereSimulationOptions {
  initialLengthBp: number;
  lossPerGenerationBp: number;
  /** اگر تلومراز فعال باشد طول تلومر حفظ می‌شود */
  telomeraseActive: boolean;
  generations: number;
  /** آستانهٔ بحرانی که پایین‌تر از آن سلول وارد پیری می‌شود */
  criticalLengthBp?: number;
}

/**
 * طول تلومر را در طول نسل‌های متوالی مدل می‌کند.
 * بدون تلومراز، هر تقسیم مقدار lossPerGenerationBp از هر تلومر کم می‌کند
 * تا به آستانهٔ بحرانی (حد هایفلیک) برسد؛ با تلومراز طول حفظ می‌شود.
 */
export function simulateTelomereGenerations(
  options: TelomereSimulationOptions,
): TelomerePoint[] {
  const {
    initialLengthBp,
    lossPerGenerationBp,
    telomeraseActive,
    generations,
    criticalLengthBp = 60,
  } = options;
  const points: TelomerePoint[] = [];
  let length = initialLengthBp;
  for (let generation = 0; generation <= generations; generation++) {
    points.push({
      generation,
      lengthBp: Math.max(0, length),
      senescent: length <= criticalLengthBp,
    });
    if (generation < generations) {
      if (!telomeraseActive) {
        length = Math.max(0, length - Math.max(0, lossPerGenerationBp));
      }
    }
  }
  return points;
}
