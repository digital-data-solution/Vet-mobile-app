/**
 * WeightChart.tsx — weight trend for one patient, from the weight recorded at
 * each visit. Pure react-native-svg (already a dependency), no chart library.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

interface Point { date: string; weightKg: number }

const W = 320; const H = 150; const PAD_L = 36; const PAD_R = 12; const PAD_T = 14; const PAD_B = 26;
const TEAL = '#0D9488';
const short = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export default function WeightChart({ points }: { points: Point[] }) {
  const pts = points.filter((p) => p.weightKg > 0 && p.date)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  if (pts.length < 2) return null;

  const ws = pts.map((p) => p.weightKg);
  let lo = Math.min(...ws); let hi = Math.max(...ws);
  if (hi - lo < 0.5) { lo -= 0.5; hi += 0.5; }
  const pad = (hi - lo) * 0.1; lo = Math.max(0, lo - pad); hi += pad;
  const t0 = new Date(pts[0].date).getTime(); const t1 = new Date(pts[pts.length - 1].date).getTime();
  const x = (d: string) => PAD_L + (t1 === t0 ? 0.5 : (new Date(d).getTime() - t0) / (t1 - t0)) * (W - PAD_L - PAD_R);
  const y = (w: number) => PAD_T + (1 - (w - lo) / (hi - lo)) * (H - PAD_T - PAD_B);
  const first = pts[0].weightKg; const last = pts[pts.length - 1].weightKg;
  const change = Math.round((last - first) * 100) / 100;
  const pct = first ? Math.round(((last - first) / first) * 1000) / 10 : 0;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>⚖️ Weight trend</Text>
      <Text style={[styles.change, { color: change < 0 ? '#B45309' : '#065F46' }]}>
        {last} kg now · {change > 0 ? '+' : ''}{change} kg ({pct > 0 ? '+' : ''}{pct}%) since {short(pts[0].date)}
      </Text>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        {[lo, (lo + hi) / 2, hi].map((g) => (
          <React.Fragment key={g}>
            <Line x1={PAD_L} x2={W - PAD_R} y1={y(g)} y2={y(g)} stroke="#E5E7EB" strokeWidth={1} />
            <SvgText x={PAD_L - 4} y={y(g) + 3} fontSize={9} fill="#6B7280" textAnchor="end">{g.toFixed(1)}</SvgText>
          </React.Fragment>
        ))}
        <Polyline points={pts.map((p) => `${x(p.date)},${y(p.weightKg)}`).join(' ')} fill="none" stroke={TEAL} strokeWidth={2} />
        {pts.map((p, i) => <Circle key={i} cx={x(p.date)} cy={y(p.weightKg)} r={3} fill={TEAL} />)}
        <SvgText x={PAD_L} y={H - 8} fontSize={9} fill="#6B7280">{short(pts[0].date)}</SvgText>
        <SvgText x={W - PAD_R} y={H - 8} fontSize={9} fill="#6B7280" textAnchor="end">{short(pts[pts.length - 1].date)}</SvgText>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#EEF2F7' },
  title: { fontSize: 14, fontWeight: '800', color: '#111827' },
  change: { fontSize: 12, fontWeight: '700', marginTop: 2, marginBottom: 4 },
});
