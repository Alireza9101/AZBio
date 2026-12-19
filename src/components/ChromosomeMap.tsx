import type { Chromosome, SimulationState } from '../engine';

interface ChromosomeMapProps {
  chromosome: Chromosome;
  speciesNameFa: string;
  simulation?: SimulationState;
}

const faNumber = new Intl.NumberFormat('fa-IR');
const fa = (value: number) => faNumber.format(value);

/**
 * نقشهٔ شماتیک کروموزوم: خطی برای یوکاریوت (با کلاهک‌های تلومری) و حلقوی برای پروکاریوت.
 * اگر وضعیت شبیه‌سازی داده شود، حباب‌های همانندسازی و چنگال‌های زنده روی نقشه رسم می‌شوند.
 */
export function ChromosomeMap({ chromosome, speciesNameFa, simulation }: ChromosomeMapProps) {
  const isLinear = chromosome.shape === 'linear';
  const description = isLinear
    ? `نقشهٔ شماتیک کروموزوم خطی ${speciesNameFa} با دو تلومر و ${fa(chromosome.originPositions.length)} مبدأ همانندسازی`
    : `نقشهٔ شماتیک کروموزوم حلقوی ${speciesNameFa} با یک مبدأ همانندسازی و ناحیهٔ پایان`;

  return (
    <div className="chromosome-map" dir="ltr">
      <svg
        viewBox={isLinear ? '0 0 920 250' : '250 0 420 262'}
        role="img"
        aria-label={description}
      >
        <defs>
          <linearGradient id="azbio-strand" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#2dd4bf" />
            <stop offset="50%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#a78bfa" />
          </linearGradient>
          <linearGradient id="azbio-circle" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2dd4bf" />
            <stop offset="50%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#a78bfa" />
          </linearGradient>
          <pattern id="azbio-rungs" width="11" height="26" patternUnits="userSpaceOnUse">
            <line
              x1="5.5"
              y1="4"
              x2="5.5"
              y2="22"
              stroke="rgba(7, 11, 20, 0.38)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </pattern>
          <filter id="azbio-glow" x="-20%" y="-80%" width="140%" height="260%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {isLinear ? (
          <LinearChromosome chromosome={chromosome} simulation={simulation} />
        ) : (
          <CircularChromosome chromosome={chromosome} simulation={simulation} />
        )}
      </svg>
    </div>
  );
}

function LinearChromosome({
  chromosome,
  simulation,
}: {
  chromosome: Chromosome;
  simulation?: SimulationState;
}) {
  const x0 = 76;
  const x1 = 844;
  const y = 98;
  const barHeight = 26;
  const width = x1 - x0;
  const scaleX = (bp: number) => x0 + (bp / chromosome.lengthBp) * width;

  const [leftTelomere, rightTelomere] = chromosome.telomeres;

  const bubbles = simulation
    ? chromosome.originPositions.map((origin, index) => {
        const reverse = simulation.forks.find(
          (fork) => fork.originIndex === index && fork.direction === 'reverse',
        );
        const forward = simulation.forks.find(
          (fork) => fork.originIndex === index && fork.direction === 'forward',
        );
        const reverseDistance = reverse?.distanceBp ?? 0;
        const forwardDistance = forward?.distanceBp ?? 0;
        return {
          index,
          left: origin - reverseDistance,
          right: origin + forwardDistance,
          reverseDistance,
          forwardDistance,
        };
      })
    : [];

  return (
    <g>
      <text x={x0} y={y - 34} fill="#94a3b8" fontSize="17" fontWeight="700" textAnchor="start">
        5′
      </text>
      <text x={x1} y={y - 34} fill="#94a3b8" fontSize="17" fontWeight="700" textAnchor="end">
        3′
      </text>

      {/* بدنهٔ کروموزوم */}
      <rect
        x={x0}
        y={y}
        width={width}
        height={barHeight}
        rx={barHeight / 2}
        fill="url(#azbio-strand)"
        filter="url(#azbio-glow)"
        opacity="0.9"
      />
      <rect
        x={x0}
        y={y}
        width={width}
        height={barHeight}
        rx={barHeight / 2}
        fill="url(#azbio-strand)"
      />
      <rect
        x={x0}
        y={y}
        width={width}
        height={barHeight}
        rx={barHeight / 2}
        fill="url(#azbio-rungs)"
      />

      {/* حباب‌های همانندسازی زنده */}
      {bubbles.map((bubble) => {
        const leftX = scaleX(Math.max(0, bubble.left));
        const rightX = scaleX(Math.min(chromosome.lengthBp, bubble.right));
        const bubbleWidth = Math.max(0, rightX - leftX);
        return (
          <g key={`bubble-${bubble.index}`}>
            {bubbleWidth > 0.5 ? (
              <rect
                x={leftX}
                y={y}
                width={bubbleWidth}
                height={barHeight}
                rx={barHeight / 2}
                fill="rgba(240, 171, 252, 0.62)"
              />
            ) : null}
            {bubble.reverseDistance > 0 ? (
              <circle
                cx={leftX}
                cy={y + barHeight / 2}
                r="5"
                fill="#fdf4ff"
                stroke="#be185d"
                strokeWidth="1.6"
              />
            ) : null}
            {bubble.forwardDistance > 0 ? (
              <circle
                cx={rightX}
                cy={y + barHeight / 2}
                r="5"
                fill="#fdf4ff"
                stroke="#be185d"
                strokeWidth="1.6"
              />
            ) : null}
          </g>
        );
      })}

      {/* کلاهک‌های تلومری */}
      {[leftTelomere, rightTelomere].map((telomere, index) =>
        telomere ? (
          <g key={telomere.start}>
            <rect
              x={scaleX(telomere.start)}
              y={y}
              width={scaleX(telomere.end) - scaleX(telomere.start)}
              height={barHeight}
              rx={barHeight / 2}
              fill="#fbbf24"
              opacity={simulation?.phase === 'complete' && simulation.telomereLossBp > 0 ? 0.6 : 0.95}
            />
            <rect
              x={scaleX(telomere.start)}
              y={y}
              width={scaleX(telomere.end) - scaleX(telomere.start)}
              height={barHeight}
              rx={barHeight / 2}
              fill="url(#azbio-rungs)"
            />
            <path
              d={`M ${scaleX(telomere.start) + (index === 0 ? 4 : 0)} ${y + barHeight + 16} v 12 H ${
                scaleX(telomere.end) - (index === 1 ? 4 : 0)
              } v -12`}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.75"
            />
            <text
              x={(scaleX(telomere.start) + scaleX(telomere.end)) / 2}
              y={y + barHeight + 52}
              fill="#fcd34d"
              fontSize="14.5"
              fontWeight="500"
              textAnchor="middle"
            >
              {simulation?.telomereLengthsBp
                ? `تلومر · ${fa(simulation.telomereLengthsBp[index] ?? 0)} جفت‌باز`
                : `تلومر · ${fa(telomere.end - telomere.start)} جفت‌باز`}
            </text>
            <text
              x={(scaleX(telomere.start) + scaleX(telomere.end)) / 2}
              y={y + barHeight + 72}
              fill="#fbbf24"
              fontSize="13"
              fontWeight="700"
              textAnchor="middle"
              letterSpacing="1.5"
            >
              {telomere.repeat}
            </text>
          </g>
        ) : null,
      )}

      {/* مبدأهای همانندسازی */}
      {chromosome.originPositions.map((positionBp, index) => {
        const x = scaleX(positionBp);
        return (
          <g key={positionBp}>
            <line
              x1={x}
              y1={y - 14}
              x2={x}
              y2={y + barHeight + 14}
              stroke="#f472b6"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.85"
            />
            <circle
              cx={x}
              cy={y + barHeight / 2}
              r="9"
              fill="#070b14"
              stroke="#f472b6"
              strokeWidth="3.5"
            />
            <circle cx={x} cy={y + barHeight / 2} r="3" fill="#f472b6" />
            <text
              x={x}
              y={y - 26}
              fill="#f9a8d4"
              fontSize="14.5"
              fontWeight="700"
              textAnchor="middle"
            >
              {`مبدأ ${fa(index + 1)}`}
            </text>
          </g>
        );
      })}

      <text x={(x0 + x1) / 2} y={232} fill="#94a3b8" fontSize="14" textAnchor="middle">
        {simulation
          ? 'ناحیهٔ بنفش = DNA همانندسازی‌شده · نقطه‌های روشن = چنگال‌های همانندسازی'
          : `${fa(chromosome.originPositions.length)} مبدأ همانندسازی · مجموع ${fa(
              chromosome.lengthBp,
            )} جفت‌باز`}
      </text>
    </g>
  );
}

function polar(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polar(cx, cy, r, startDeg);
  const end = polar(cx, cy, r, endDeg);
  const delta = endDeg - startDeg;
  const largeArc = delta > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

function CircularChromosome({
  chromosome,
  simulation,
}: {
  chromosome: Chromosome;
  simulation?: SimulationState;
}) {
  const cx = 460;
  const cy = 128;
  const radius = 82;
  const strokeWidth = 22;
  const oriY = cy - radius;
  const terY = cy + radius;
  const arrowOffset = radius * Math.SQRT1_2;

  const reverse = simulation?.forks.find((fork) => fork.direction === 'reverse');
  const forward = simulation?.forks.find((fork) => fork.direction === 'forward');
  const reverseDistance = reverse?.distanceBp ?? 0;
  const forwardDistance = forward?.distanceBp ?? 0;
  const startAngle = -(reverseDistance / chromosome.lengthBp) * 360;
  const endAngle = (forwardDistance / chromosome.lengthBp) * 360;
  const sweep = endAngle - startAngle;
  const startPoint = polar(cx, cy, radius, startAngle);
  const endPoint = polar(cx, cy, radius, endAngle);

  return (
    <g>
      {/* حلقهٔ کروموزوم */}
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill="none"
        stroke="url(#azbio-circle)"
        strokeWidth={strokeWidth}
        filter="url(#azbio-glow)"
        opacity="0.9"
      />
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill="none"
        stroke="url(#azbio-circle)"
        strokeWidth={strokeWidth}
      />

      {/* ناحیهٔ همانندسازی‌شده روی حلقه */}
      {sweep > 0.2 ? (
        sweep >= 359.8 ? (
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="rgba(240, 171, 252, 0.68)"
            strokeWidth={strokeWidth - 5}
          />
        ) : (
          <path
            d={arcPath(cx, cy, radius, startAngle, endAngle)}
            fill="none"
            stroke="rgba(240, 171, 252, 0.68)"
            strokeWidth={strokeWidth - 5}
            strokeLinecap="butt"
          />
        )
      ) : null}

      {/* نشانگر چنگال‌های زنده */}
      {simulation && reverseDistance > 0 ? (
        <circle
          cx={startPoint.x}
          cy={startPoint.y}
          r="4.5"
          fill="#fdf4ff"
          stroke="#be185d"
          strokeWidth="1.5"
        />
      ) : null}
      {simulation && forwardDistance > 0 ? (
        <circle
          cx={endPoint.x}
          cy={endPoint.y}
          r="4.5"
          fill="#fdf4ff"
          stroke="#be185d"
          strokeWidth="1.5"
        />
      ) : null}

      {/* پیکان‌های جهت حرکت دو چنگال */}
      <path
        d="M -5 -6 L 6 0 L -5 6 Z"
        fill="#070b14"
        stroke="#e2e8f0"
        strokeWidth="1.6"
        strokeLinejoin="round"
        transform={`translate(${cx + arrowOffset} ${cy - arrowOffset}) rotate(45)`}
      />
      <path
        d="M -5 -6 L 6 0 L -5 6 Z"
        fill="#070b14"
        stroke="#e2e8f0"
        strokeWidth="1.6"
        strokeLinejoin="round"
        transform={`translate(${cx - arrowOffset} ${cy - arrowOffset}) rotate(135)`}
      />

      {/* مبدأ همانندسازی */}
      <circle cx={cx} cy={oriY} r="8.5" fill="#f472b6" stroke="#070b14" strokeWidth="3.5" />
      <text x={cx} y={oriY - 22} fill="#f9a8d4" fontSize="15" fontWeight="700" textAnchor="middle">
        مبدأ
      </text>

      {/* ناحیهٔ پایان */}
      <circle cx={cx} cy={terY} r="7.5" fill="#fbbf24" stroke="#070b14" strokeWidth="3.5" />
      <text
        x={cx + 22}
        y={terY + 25}
        fill="#fcd34d"
        fontSize="14.5"
        fontWeight="700"
        textAnchor="start"
      >
        پایان
      </text>

      <circle cx={cx} cy={cy} r="62" fill="rgba(7, 12, 22, 0.72)" />
      <text x={cx} y={cy - 6} fill="#e2e8f0" fontSize="21" fontWeight="700" textAnchor="middle">
        {`${fa(chromosome.lengthBp)} جفت‌باز`}
      </text>
      <text x={cx} y={cy + 20} fill="#94a3b8" fontSize="14" textAnchor="middle">
        کروموزوم حلقوی
      </text>

      <text x={cx} y={252} fill="#94a3b8" fontSize="12.5" textAnchor="middle">
        {simulation
          ? 'ناحیهٔ بنفش = DNA همانندسازی‌شده · نقطه‌های روشن = چنگال‌ها'
          : 'یک مبدأ · همانندسازی دوطرفه · بدون تلومر'}
      </text>
    </g>
  );
}
