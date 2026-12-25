import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
  dash?: string; // dash pattern, so lines can be told apart without color
}

interface Props {
  title: string;
  data: Record<string, number>[];
  xKey: string;
  xLabel?: string;
  yLabel?: string;
  series: SeriesDef[];
  yDomain?: [number | string, number | string];
}

// One reusable chart. Animation is off so the 10 Hz updates stay smooth.
export default function ChartBox({ title, data, xKey, xLabel, yLabel, series, yDomain }: Props) {
  return (
    <div className="chart">
      <div className="chart-title">{title}</div>
      <div className="chart-body">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="#2a2d34" strokeDasharray="3 3" />
            <XAxis dataKey={xKey} type="number" domain={['dataMin', 'dataMax']} tickCount={6} allowDecimals={false} stroke="#8a8f99" fontSize={11} tickFormatter={(v) => String(Math.round(Number(v)))} label={xLabel ? { value: xLabel, position: 'insideBottom', offset: -2, fill: '#8a8f99', fontSize: 11 } : undefined} />
            <YAxis stroke="#8a8f99" fontSize={11} domain={yDomain ?? ['auto', 'auto']} width={44} label={yLabel ? { value: yLabel, angle: -90, position: 'insideLeft', fill: '#8a8f99', fontSize: 11 } : undefined} />
            <Tooltip contentStyle={{ background: '#15171c', border: '1px solid #2a2d34', fontSize: 12 }} />
            {series.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeDasharray={s.dash} dot={false} strokeWidth={2} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
