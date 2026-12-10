// Owner signs with a finger (phone/tablet) or mouse. The result is SVG path
// data ("M10 20 L12 22 …") — small, prints sharp, and the server accepts only
// path characters, so nothing else can be stored.
import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTr } from '../i18n/tr';

export const SIG_W = 320;
export const SIG_H = 140;

export default function SignaturePad({ onChange }: { onChange: (path: string) => void }) {
  const tr = useTr();
  const [strokes, setStrokes] = useState<string[]>([]);
  const cur = useRef<string>('');
  const [live, setLive] = useState('');
  const box = useRef<View>(null);
  const origin = useRef({ x: 0, y: 0 });

  const pt = (e: any) => {
    const n = e.nativeEvent;
    // Web gives offsetX/Y relative to the target; native gives locationX/Y.
    const x = n.locationX ?? n.offsetX ?? (n.pageX - origin.current.x);
    const y = n.locationY ?? n.offsetY ?? (n.pageY - origin.current.y);
    return `${Math.max(0, Math.min(SIG_W, x)).toFixed(1)} ${Math.max(0, Math.min(SIG_H, y)).toFixed(1)}`;
  };
  const start = (e: any) => { cur.current = `M${pt(e)}`; setLive(cur.current); };
  const move = (e: any) => { if (!cur.current) return; cur.current += ` L${pt(e)}`; setLive(cur.current); };
  const end = () => {
    if (!cur.current) return;
    const s = cur.current.includes('L') ? cur.current : `${cur.current} L${cur.current.slice(1)}`; // a dot
    const next = [...strokes, s];
    cur.current = ''; setLive(''); setStrokes(next); onChange(next.join(' '));
  };
  const clear = () => { setStrokes([]); cur.current = ''; setLive(''); onChange(''); };

  return (
    <View>
      <View
        ref={box}
        style={[s.pad, Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'crosshair' } as any) : null]}
        onLayout={() => box.current?.measure?.((_x, _y, _w, _h, px, py) => { origin.current = { x: px, y: py }; })}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onStartShouldSetResponderCapture={() => true}
        onMoveShouldSetResponderCapture={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={start}
        onResponderMove={move}
        onResponderRelease={end}
        onResponderTerminate={end}
      >
        <Svg width={SIG_W} height={SIG_H} pointerEvents="none">
          {[...strokes, live].filter(Boolean).map((d, i) => (
            <Path key={i} d={d} stroke="#111827" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
        {!strokes.length && !live ? <Text style={s.placeholder} pointerEvents="none">{tr('Owner signs here')}</Text> : null}
      </View>
      <TouchableOpacity onPress={clear}><Text style={s.clear}>{tr('Clear signature')}</Text></TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { width: SIG_W, height: SIG_H, borderWidth: 1, borderColor: '#A1A1AA', borderStyle: 'dashed', borderRadius: 8, backgroundColor: '#FAFAFA', alignSelf: 'center', overflow: 'hidden' },
  placeholder: { position: 'absolute', bottom: 10, left: 0, right: 0, textAlign: 'center', color: '#A1A1AA', fontSize: 12 },
  clear: { color: '#71717A', fontSize: 12, textAlign: 'center', marginTop: 6 },
});
