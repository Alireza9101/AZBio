import { useMemo, useState } from 'react';
import { simulateTelomereGenerations } from '../engine';
import type { TelomerePoint } from '../engine';
import { fa } from '../lib/format';

const INITIAL_LENGTH = 300;
const LOSS_PER_GEN = 70;
const CRITICAL = 60;
const GENERATIONS = 7;

const CHART_W = 430;
const CHART_H = 196;
const PAD_L = 46;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 30;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

/**
 * آزمایشگاه تلومر: کوتاه شدن تلومر در نسل‌های متوالی بدون تلومراز
 * در برابر حفظ آن با تلومراز فعال (خروجی تابع خالص simulateTelomereGenerations).
 */
export function TelomereLab() {
  const [telomeraseOn, setTelomeraseOn] = useState(false);
  const series = useMemo(
    () => ({
      off: simulateTelomereGenerations({
        initialLengthBp: INITIAL_LENGTH,
        lossPerGenerationBp: LOSS_PER_GEN,
        telomeraseActive: false,
        generations: GENERATIONS,
        criticalLengthBp: CRITICAL,
      }),
      on: simulateTelomereGenerations({
        initialLengthBp: INITIAL_LENGTH,
        lossPerGenerationBp: LOSS_PER_GEN,
        telomeraseActive: true,
        generations: GENERATIONS,
        criticalLengthBp: CRITICAL,
      }),
    }),
    [],
  );

  const activeSeries = telomeraseOn ? series.on : series.off;
  const lastPoint = activeSeries[activeSeries.length - 1]!;
  const senescentPoint = series.off.find((point) => point.senescent);

  const x = (generation: number) => PAD_L + (generation / GENERATIONS) * PLOT_W;
  const y = (lengthBp: number) => PAD_T + (1 - lengthBp / INITIAL_LENGTH) * PLOT_H;
  const toPath = (points: TelomerePoint[]) =>
    points
      .map(
        (point, index) =>
          `${index === 0 ? 'M' : 'L'} ${x(point.generation).toFixed(1)} ${y(point.lengthBp).toFixed(1)}`,
      )
      .join(' ');

  const yTicks = [0, 100, 200, 300];

  return (
    <div className="telomere-lab">
      <div className="telomere-lab-head">
        <div>
          <p className="eyebrow">آزمایشگاه تلومر · شبیه‌سازی نسل‌ها</p>
          <h4>سرنوشت تلومر در {fa(GENERATIONS)} نسل</h4>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={telomeraseOn}
          className={`switch${telomeraseOn ? ' is-on' : ''}`}
          onClick={() => setTelomeraseOn((value) => !value)}
        >
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
          <span className="switch-label">تلومراز {telomeraseOn ? 'فعال' : 'خاموش'}</span>
        </button>
      </div>

      <svg
        className="telomere-chart"
        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
        role="img"
        aria-label="نمودار طول تلومر بر حسب نسل بدون تلومراز و با تلومراز"
      >
        {/* خطوط راهنما */}
        {yTicks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD_L}
              x2={CHART_W - PAD_R}
              y1={y(tick)}
              y2={y(tick)}
              stroke="rgba(148,163,184,0.14)"
              strokeWidth="1"
            />
            <text
              x={PAD_L - 8}
              y={y(tick) + 4}
              fontSize="10.5"
              fill="#94a3b8"
              textAnchor="end"
              direction="ltr"
            >
              {fa(tick)}
            </text>
          </g>
        ))}

        {/* آستانهٔ بحرانی / پیری */}
        <line
          x1={PAD_L}
          x2={CHART_W - PAD_R}
          y1={y(CRITICAL)}
          y2={y(CRITICAL)}
          stroke="rgba(251,113,133,0.6)"
          strokeWidth="1.4"
          strokeDasharray="5 5"
        />
        <text
          x={CHART_W - PAD_R}
          y={y(CRITICAL) - 6}
          fontSize="10.5"
          fill="#fda4af"
          textAnchor="end"
          direction="ltr"
        >
          حد بحرانی (۶۰ جفت‌باز)
        </text>

        {/* محور نسل‌ها */}
        {activeSeries.map((point) => (
          <g key={`x-${point.generation}`}>
            <line
              x1={x(point.generation)}
              x2={x(point.generation)}
              y1={PAD_T + PLOT_H}
              y2={PAD_T + PLOT_H + 4}
              stroke="rgba(148,163,184,0.4)"
              strokeWidth="1"
            />
            {point.generation % 1 === 0 && GENERATIONS <= 8 ? (
              <text
                x={x(point.generation)}
                y={CHART_H - 10}
                fontSize="10.5"
                fill="#94a3b8"
                textAnchor="middle"
              >
                {fa(point.generation)}
              </text>
            ) : null}
          </g>
        ))}
        <text
          x={8}
          y={CHART_H - 10}
          fontSize="10.5"
          fill="#7c8ba1"
          textAnchor="start"
          direction="ltr"
        >
          نسل
        </text>

        {/* خطوط دو سناریو */}
        <path
          d={toPath(series.off)}
          fill="none"
          stroke="#fb7185"
          strokeWidth={telomeraseOn ? 1.8 : 3}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={telomeraseOn ? 0.45 : 1}
        />
        <path
          d={toPath(series.on)}
          fill="none"
          stroke="#2dd4bf"
          strokeWidth={telomeraseOn ? 3 : 1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={telomeraseOn ? 1 : 0.45}
        />

        {activeSeries.map((point) => (
          <circle
            key={`p-${point.generation}`}
            cx={x(point.generation)}
            cy={y(point.lengthBp)}
            r={point.senescent && !telomeraseOn ? 4.4 : 3.2}
            fill={point.senescent && !telomeraseOn ? '#fb7185' : telomeraseOn ? '#2dd4bf' : '#fb7185'}
            stroke="#070b14"
            strokeWidth="1.6"
          />
        ))}
        {telomeraseOn ? (
          <circle
            cx={x(0)}
            cy={y(INITIAL_LENGTH)}
            r="7"
            fill="none"
            stroke="rgba(45,212,191,0.45)"
            strokeWidth="2"
          />
        ) : null}
      </svg>

      <div className="telomere-legend">
        <span className={`legend-item${!telomeraseOn ? ' is-active' : ''}`}>
          <i className="legend-swatch swatch-pink" /> بدون تلومراز
        </span>
        <span className={`legend-item${telomeraseOn ? ' is-active' : ''}`}>
          <i className="legend-swatch swatch-teal" /> با تلومراز فعال
        </span>
      </div>

      <p className="telomere-summary">
        {telomeraseOn
          ? `تلومراز فعال است؛ طول تلومر پس از ${fa(GENERATIONS)} نسل همچنان ${fa(lastPoint.lengthBp)} جفت‌باز می‌ماند و سلول وارد پیری نمی‌شود.`
          : senescentPoint
            ? `بدون تلومراز، در هر نسل ${fa(LOSS_PER_GEN)} جفت‌باز از هر تلومر کم می‌شود؛ در نسل ${fa(senescentPoint.generation)} به حد بحرانی می‌رسد و سلول وارد پیری می‌شود.`
            : `بدون تلومراز، طول تلومر پس از ${fa(GENERATIONS)} نسل به ${fa(lastPoint.lengthBp)} جفت‌باز می‌رسد.`}
      </p>
    </div>
  );
}
