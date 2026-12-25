// Paisagem animada de fundo por festividade + saudação letra a letra.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';
import type { Palette } from './lib';

/* ---------------- saudação letra a letra ---------------- */

export function LetterGreeting({ greeting, pal }: { greeting: string; pal: Palette }) {
  const chars = useMemo(() => greeting.split(''), [greeting]);
  const vals = useRef<Animated.Value[]>([]);
  if (vals.current.length !== chars.length) vals.current = chars.map(() => new Animated.Value(0));
  const [reduced, setReduced] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduced); }, []);

  useEffect(() => {
    if (!greeting) return;
    if (reduced) { vals.current.forEach(v => v.setValue(1)); return; }
    let alive = true;
    const loop = () => {
      if (!alive) return;
      vals.current.forEach(v => v.setValue(0));
      Animated.sequence([
        Animated.stagger(95, vals.current.map(v =>
          Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }))),
        Animated.delay(3200),
        Animated.stagger(70, [...vals.current].reverse().map(v =>
          Animated.timing(v, { toValue: 0, duration: 320, easing: Easing.in(Easing.cubic), useNativeDriver: true }))),
        Animated.delay(700),
      ]).start(({ finished }) => { if (finished && alive) loop(); });
    };
    loop();
    return () => { alive = false; vals.current.forEach(v => v.stopAnimation()); };
  }, [greeting, reduced]);

  if (!greeting) return null;
  return (
    <View style={styles.greetWrap} pointerEvents="none" accessibilityLabel={greeting}>
      <View style={styles.greetRow}>
        {chars.map((c, i) => (
          <Animated.Text key={i} style={[styles.greetChar, {
            color: pal.bannerText,
            opacity: vals.current[i],
            transform: [
              { translateY: vals.current[i].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
              { scale: vals.current[i].interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
            ],
          }]}>{c === ' ' ? ' ' : c}</Animated.Text>
        ))}
      </View>
      <View style={[styles.greetLine, { backgroundColor: pal.accent }]} />
    </View>
  );
}

/* ---------------- partículas ambiente ---------------- */

type ParticleKind = 'snow' | 'spark' | 'confetti' | 'petal' | 'ember' | 'mist' | 'leaf' | 'none';
const PARTICLE_COLORS: Record<string, string[]> = {
  snow: ['#ffffff', '#eaf4ff'], spark: ['#ffd54f', '#fff59d', '#ffb300'],
  confetti: ['#e91e63', '#f2b705', '#00acc1', '#7b1fa2', '#43a047'],
  petal: ['#f8bbd0', '#fff3e0', '#d1c4e9'], ember: ['#ff9800', '#ff5722', '#ffc107'],
  mist: ['rgba(200,190,230,0.35)'], leaf: ['#a5d6a7', '#c5e1a5'],
};

function Particles({ kind, reduced }: { kind: ParticleKind; reduced: boolean }) {
  const items = useMemo(() => Array.from({ length: kind === 'mist' ? 5 : 18 }, (_, i) => ({
    x: (i * 61) % 100, size: kind === 'mist' ? 90 + (i % 3) * 50 : 3 + (i % 4) * 1.6,
    dur: 5200 + (i % 7) * 1100, delay: (i % 9) * 650,
    color: (PARTICLE_COLORS[kind] ?? ['#fff'])[i % (PARTICLE_COLORS[kind] ?? ['#fff']).length],
    drift: (i % 5 - 2) * 14, rise: kind === 'ember' || kind === 'spark',
  })), [kind]);
  const vals = useRef(items.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (reduced || kind === 'none') return;
    const loops = items.map((it, i) => Animated.loop(Animated.sequence([
      Animated.delay(it.delay),
      Animated.timing(vals[i], { toValue: 1, duration: it.dur, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(vals[i], { toValue: 0, duration: 0, useNativeDriver: true }),
    ])));
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [items, vals, reduced, kind]);
  if (kind === 'none' || reduced) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {items.map((it, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', left: `${it.x}%`, top: it.rise ? undefined : -12, bottom: it.rise ? -12 : undefined,
          width: it.size, height: kind === 'confetti' ? it.size * 0.55 : it.size,
          borderRadius: kind === 'mist' ? it.size / 2 : it.size / 2,
          backgroundColor: it.color, opacity: kind === 'mist' ? 0.5 : 0.75,
          transform: [
            { translateY: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0, it.rise ? -760 : 820] }) },
            { translateX: vals[i].interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, it.drift, 0] }) },
            { rotate: vals[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', kind === 'confetti' || kind === 'petal' ? '320deg' : '40deg'] }) },
          ],
        }} />
      ))}
    </View>
  );
}

/* ---------------- paisagem por tema ---------------- */

interface SceneColors { sky1: string; sky2: string; far: string; mid: string; near: string; ground: string }
const SCENES: Record<string, { light: SceneColors; dark: SceneColors; particles: ParticleKind }> = {
  padrao: {
    light: { sky1: '#bfe3f2', sky2: '#eef7e8', far: '#a8cfa0', mid: '#7fb873', near: '#4e8f4a', ground: '#3c7a3c' },
    dark: { sky1: '#0a1a24', sky2: '#12301f', far: '#173d28', mid: '#1d4d30', near: '#143a22', ground: '#0f2c19' },
    particles: 'leaf',
  },
  natal: {
    light: { sky1: '#a9c8e8', sky2: '#fdeee6', far: '#c9d9ec', mid: '#e8f0f8', near: '#f7fafc', ground: '#ffffff' },
    dark: { sky1: '#081426', sky2: '#123524', far: '#16324a', mid: '#1d4258', near: '#dbe9f2', ground: '#eef5fa' },
    particles: 'snow',
  },
  'ano-novo': {
    light: { sky1: '#8fa3d9', sky2: '#f6e3c5', far: '#6b7bb5', mid: '#46539c', near: '#2c3570', ground: '#1d2450' },
    dark: { sky1: '#05081f', sky2: '#141b45', far: '#1a2150', mid: '#12173c', near: '#0c102c', ground: '#070a20' },
    particles: 'spark',
  },
  carnaval: {
    light: { sky1: '#ffd9ec', sky2: '#fff3d6', far: '#f2a7c3', mid: '#d96ba0', near: '#a63d7d', ground: '#7c2d5e' },
    dark: { sky1: '#1c0a2e', sky2: '#3d1450', far: '#4a1e5e', mid: '#38154a', near: '#2a0f3a', ground: '#1d0a2a' },
    particles: 'confetti',
  },
  pascoa: {
    light: { sky1: '#bfe6f5', sky2: '#fdf3d8', far: '#c4e3b8', mid: '#9ed08e', near: '#6fae62', ground: '#548c4b' },
    dark: { sky1: '#101a2e', sky2: '#23331f', far: '#27402c', mid: '#1e3524', near: '#16281a', ground: '#101f13' },
    particles: 'petal',
  },
  'festa-junina': {
    light: { sky1: '#f7b267', sky2: '#fde8c9', far: '#c98a4b', mid: '#9c6b35', near: '#6f4a22', ground: '#4f3416' },
    dark: { sky1: '#140b24', sky2: '#3a1c10', far: '#40260f', mid: '#301b0a', near: '#221207', ground: '#170c04' },
    particles: 'ember',
  },
  halloween: {
    light: { sky1: '#b8a6d9', sky2: '#f2d7c4', far: '#7d6ba8', mid: '#57457e', near: '#392a57', ground: '#271b3d' },
    dark: { sky1: '#070312', sky2: '#1c0f33', far: '#241243', mid: '#180b30', near: '#100722', ground: '#0a0416' },
    particles: 'mist',
  },
  praia: {
    light: { sky1: '#aee6f5', sky2: '#fff3d6', far: '#7fd1d9', mid: '#3fb3c4', near: '#f2d492', ground: '#e8c476' },
    dark: { sky1: '#062a3a', sky2: '#0b3d4a', far: '#0e4a5a', mid: '#0a3844', near: '#5a4a26', ground: '#453a1e' },
    particles: 'spark',
  },
  floresta: {
    light: { sky1: '#cfe8c0', sky2: '#eef7e0', far: '#8fbf7a', mid: '#5f9c4a', near: '#3d7031', ground: '#2c5524' },
    dark: { sky1: '#071a10', sky2: '#0e2a18', far: '#14381f', mid: '#102c19', near: '#0b2012', ground: '#07160c' },
    particles: 'leaf',
  },
  espaco: {
    light: { sky1: '#b9c2ec', sky2: '#e6e9fb', far: '#7d8ac4', mid: '#55639f', near: '#39457c', ground: '#28315e' },
    dark: { sky1: '#03040d', sky2: '#0d1030', far: '#181d4a', mid: '#11153a', near: '#0a0d2b', ground: '#06081f' },
    particles: 'spark',
  },
  retro: {
    light: { sky1: '#f7cf9e', sky2: '#fdeeda', far: '#e0a266', mid: '#c47a3d', near: '#96551f', ground: '#73400f' },
    dark: { sky1: '#1d0f14', sky2: '#3a1c10', far: '#4a2a16', mid: '#38200f', near: '#281708', ground: '#1c1005' },
    particles: 'confetti',
  },
  pastel: {
    light: { sky1: '#fbd9e8', sky2: '#fdf0f5', far: '#f2b8d0', mid: '#e58fb4', near: '#c96a92', ground: '#a94f76' },
    dark: { sky1: '#241426', sky2: '#38203a', far: '#4a2a4e', mid: '#38203c', near: '#28162c', ground: '#1c0f20' },
    particles: 'petal',
  },
  neon: {
    light: { sky1: '#c9c9f5', sky2: '#e8f7f4', far: '#8f8fe0', mid: '#6262c4', near: '#40409c', ground: '#2c2c78' },
    dark: { sky1: '#05051a', sky2: '#101038', far: '#1c1c5e', mid: '#141448', near: '#0c0c34', ground: '#070724' },
    particles: 'spark',
  },
};

const Pine = ({ x, y, s, c }: any) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Polygon points="0,-46 13,-16 -13,-16" fill={c} />
    <Polygon points="0,-34 16,-2 -16,-2" fill={c} />
    <Rect x={-2.5} y={-2} width={5} height={9} fill="#5d4037" />
  </G>
);
const Tree = ({ x, y, s, c }: any) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Rect x={-2} y={-16} width={4} height={18} fill="#5d4037" />
    <Circle cx={0} cy={-26} r={15} fill={c} />
    <Circle cx={-11} cy={-18} r={10} fill={c} />
    <Circle cx={11} cy={-18} r={10} fill={c} />
  </G>
);
const Stars = ({ n = 26, c = '#ffffff' }: any) => (
  <G>{Array.from({ length: n }, (_, i) => (
    <Circle key={i} cx={(i * 83) % 400} cy={(i * 47) % 300} r={i % 3 === 0 ? 1.8 : 1.1} fill={c} opacity={0.55 + (i % 4) * 0.12} />
  ))}</G>
);
const Bunting = ({ y, colors }: any) => (
  <G>
    <Path d={`M-10 ${y} Q200 ${y + 46} 410 ${y}`} stroke="rgba(60,40,20,0.55)" strokeWidth={1.6} fill="none" />
    {Array.from({ length: 13 }, (_, i) => {
      const x = 8 + i * 32, sag = Math.sin((i / 12) * Math.PI) * 34;
      return <Polygon key={i} points={`${x},${y + sag} ${x + 20},${y + sag + 2} ${x + 10},${y + sag + 22}`} fill={colors[i % colors.length]} opacity={0.92} />;
    })}
  </G>
);

function SceneArt({ themeId, dark, c }: { themeId: string; dark: boolean; c: SceneColors }) {
  const hills = (
    <>
      <Path d="M0 560 Q110 500 220 545 T400 530 V800 H0Z" fill={c.far} opacity={0.75} />
      <Path d="M0 640 Q130 575 260 625 T400 610 V800 H0Z" fill={c.mid} opacity={0.9} />
      <Path d="M0 720 Q150 665 290 710 T400 700 V800 H0Z" fill={c.near} />
      <Path d="M0 768 Q200 735 400 762 V800 H0Z" fill={c.ground} />
    </>
  );
  if (themeId === 'natal') return (<>
    {dark && <Stars />}
    <Circle cx={332} cy={92} r={30} fill={dark ? '#f5eed6' : '#fff6d8'} opacity={0.95} />
    <Circle cx={320} cy={84} r={26} fill={c.sky1} opacity={dark ? 0.35 : 0.18} />
    {hills}
    <Pine x={36} y={668} s={1.15} c={dark ? '#14532d' : '#1e6b3a'} />
    <Pine x={76} y={692} s={0.85} c={dark ? '#14532d' : '#257a42'} />
    <Pine x={356} y={660} s={1.3} c={dark ? '#0f4427' : '#1e6b3a'} />
    <Pine x={318} y={694} s={0.8} c={dark ? '#14532d' : '#257a42'} />
    {/* cabana com janelas acesas */}
    <G transform="translate(196 690)">
      <Rect x={-34} y={-26} width={68} height={42} rx={3} fill="#6d4525" />
      <Polygon points="-42,-26 0,-54 42,-26" fill="#8e1414" />
      <Polygon points="-42,-26 0,-54 42,-26 34,-26 0,-47 -34,-26" fill="#ffffff" opacity={0.9} />
      <Rect x={-24} y={-16} width={14} height={14} fill="#ffd54f" />
      <Rect x={12} y={-16} width={14} height={14} fill="#ffd54f" />
      <Rect x={-5} y={-12} width={11} height={28} fill="#4e342e" />
      <Rect x={20} y={-50} width={9} height={18} fill="#795548" />
      <Circle cx={26} cy={-58} r={5} fill="#ffffff" opacity={0.55} />
      <Circle cx={32} cy={-70} r={7} fill="#ffffff" opacity={0.4} />
    </G>
    {/* cordão de luzes */}
    <Path d="M-6 150 Q200 205 406 140" stroke="rgba(40,60,40,0.5)" strokeWidth={1.5} fill="none" />
    {Array.from({ length: 15 }, (_, i) => {
      const x = 10 + i * 27, y = 152 + Math.sin((i / 14) * Math.PI) * 38 - i * 0.7;
      return <Circle key={i} cx={x} cy={y + 5} r={3.4} fill={['#ff5252', '#ffd54f', '#69f0ae', '#40c4ff'][i % 4]} opacity={0.95} />;
    })}
  </>);
  if (themeId === 'ano-novo') return (<>
    <Stars n={40} c="#fff9c4" />
    {/* fogos */}
    {[[90, 130, '#ffd54f'], [300, 100, '#ff8a80'], [205, 190, '#82b1ff']].map(([cx, cy, col]: any, k) => (
      <G key={k}>{Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <Circle key={i} cx={cx + Math.cos(a) * 34} cy={cy + Math.sin(a) * 34} r={2.6} fill={col} opacity={0.9} />;
      })}<Circle cx={cx} cy={cy} r={3.5} fill="#ffffff" /></G>
    ))}
    {hills}
    {/* skyline */}
    {[[0, 120], [42, 170], [88, 100], [130, 200], [182, 140], [228, 185], [278, 110], [322, 165], [364, 130]].map(([x, h], i) => (
      <G key={i}>
        <Rect x={x} y={800 - h} width={40} height={h} fill={c.near} />
        {Array.from({ length: 14 }, (_, j) => (
          <Rect key={j} x={x + 6 + (j % 3) * 12} y={800 - h + 12 + Math.floor(j / 3) * 22} width={6} height={8}
            fill={(i + j) % 3 === 0 ? '#263238' : '#ffd54f'} opacity={0.92} />
        ))}
      </G>
    ))}
  </>);
  if (themeId === 'carnaval') return (<>
    <Circle cx={56} cy={86} r={28} fill="#fff59d" opacity={0.95} />
    <Bunting y={70} colors={['#e91e63', '#f2b705', '#00acc1', '#7b1fa2', '#43a047']} />
    <Bunting y={128} colors={['#00acc1', '#fb8c00', '#e91e63', '#fdd835']} />
    {hills}
    {[[8, '#f8bbd0'], [78, '#ffe082'], [286, '#b2dfdb'], [348, '#d1c4e9']].map(([x, col]: any, i) => (
      <G key={i} transform={`translate(${x} 700)`}>
        <Rect x={0} y={-58} width={52} height={74} fill={dark ? c.mid : col} opacity={0.95} />
        <Polygon points={`-4,-58 26,-82 56,-58`} fill={c.near} />
        <Rect x={8} y={-42} width={13} height={16} fill="#fff8e1" />
        <Rect x={31} y={-42} width={13} height={16} fill="#fff8e1" />
        <Rect x={19} y={-16} width={15} height={32} fill="#5d4037" />
      </G>
    ))}
    {/* guarda-chuva de frevo */}
    <G transform="translate(200 724)">
      <Path d="M0 -34 L44 -2 Q22 -12 0 -2 Q-22 -12 -44 -2Z" fill="#e91e63" />
      <Path d="M0 -34 L22 -6 Q11 -11 0 -2 Q-11 -11 -22 -6Z" fill="#f2b705" />
      <Path d="M0 -8 L0 26" stroke="#6d4c41" strokeWidth={3.5} strokeLinecap="round" />
    </G>
  </>);
  if (themeId === 'pascoa') return (<>
    <Circle cx={338} cy={84} r={30} fill="#fff59d" />
    <Ellipse cx={90} cy={96} rx={46} ry={16} fill="#ffffff" opacity={0.8} />
    <Ellipse cx={240} cy={140} rx={56} ry={18} fill="#ffffff" opacity={0.65} />
    {hills}
    <Tree x={44} y={694} s={1.1} c={dark ? '#2e5d34' : '#7cb668'} />
    <Tree x={360} y={684} s={1.25} c={dark ? '#27522d' : '#6aa85a'} />
    {/* flores e ovinhos */}
    {Array.from({ length: 22 }, (_, i) => (
      <Circle key={i} cx={(i * 67) % 400} cy={700 + (i * 29) % 84} r={3}
        fill={['#f48fb1', '#fff59d', '#ce93d8', '#ffffff'][i % 4]} opacity={0.95} />
    ))}
    {[[120, '#f06292'], [268, '#4fc3f7'], [318, '#ffb74d']].map(([x, col]: any, i) => (
      <G key={i} transform={`translate(${x} 752)`}>
        <Ellipse cx={0} cy={0} rx={13} ry={17} fill={col} />
        <Path d="M-13 -3 Q0 -11 13 -3" stroke="#ffffff" strokeWidth={3} fill="none" />
        <Path d="M-12 6 Q0 -2 12 6" stroke="#ffffff" strokeWidth={3} fill="none" opacity={0.8} />
      </G>
    ))}
  </>);
  if (themeId === 'festa-junina') return (<>
    {dark && <Stars n={22} />}
    <Circle cx={330} cy={90} r={27} fill={dark ? '#f5eed6' : '#ffb74d'} />
    <Bunting y={76} colors={['#e53935', '#fdd835', '#43a047', '#fb8c00', '#1e88e5']} />
    <Bunting y={140} colors={['#fdd835', '#e53935', '#1e88e5', '#fb8c00']} />
    {hills}
    {/* cerca */}
    {Array.from({ length: 9 }, (_, i) => (
      <Rect key={i} x={6 + i * 46} y={728} width={7} height={40} rx={2} fill="#6d4525" opacity={0.9} />
    ))}
    <Rect x={0} y={740} width={400} height={5} fill="#795548" opacity={0.9} />
    {/* fogueira */}
    <G transform="translate(200 758)">
      <Path d="M-30 14 L30 -6 M-30 -6 L30 14" stroke="#5d4037" strokeWidth={8} strokeLinecap="round" />
      <Path d="M0 -52 Q20 -22 12 2 Q6 16 0 16 Q-6 16 -12 2 Q-20 -22 0 -52Z" fill="#ff7043" opacity={0.95} />
      <Path d="M0 -34 Q12 -16 7 0 Q3 10 0 10 Q-3 10 -7 0 Q-12 -16 0 -34Z" fill="#ffb300" />
      <Path d="M0 -18 Q6 -8 3 2 Q0 7 -3 2 Q-6 -8 0 -18Z" fill="#fff59d" />
    </G>
    <Tree x={40} y={690} s={1} c={dark ? '#1e3a1c' : '#558b2f'} />
    <Tree x={362} y={686} s={1.1} c={dark ? '#1e3a1c' : '#558b2f'} />
  </>);
  if (themeId === 'halloween') return (<>
    <Stars n={30} />
    <Circle cx={322} cy={96} r={36} fill="#f2e3a1" />
    <Circle cx={308} cy={86} r={31} fill={c.sky1} opacity={0.28} />
    {/* morcegos */}
    {[[80, 110], [150, 76], [238, 128]].map(([x, y], i) => (
      <Path key={i} d={`M${x - 20} ${y} Q${x - 8} ${y - 10} ${x} ${y - 2} Q${x + 8} ${y - 10} ${x + 20} ${y} Q${x + 8} ${y + 3} ${x} ${y + 6} Q${x - 8} ${y + 3} ${x - 20} ${y}Z`} fill="#14081f" />
    ))}
    {hills}
    {/* casa assombrada */}
    <G transform="translate(96 716)">
      <Rect x={-40} y={-64} width={80} height={72} fill="#1d1030" />
      <Polygon points="-48,-64 0,-104 48,-64" fill="#12081f" />
      <Rect x={24} y={-96} width={26} height={104} fill="#241540" />
      <Polygon points="20,-96 37,-126 54,-96" fill="#12081f" />
      <Rect x={-28} y={-48} width={15} height={19} fill="#ffb300" />
      <Rect x={12} y={-48} width={15} height={19} fill="#ffb300" opacity={0.85} />
      <Rect x={30} y={-80} width={13} height={16} fill="#ff8f00" />
      <Rect x={-8} y={-28} width={17} height={36} fill="#0d0518" />
    </G>
    {/* árvore seca */}
    <G transform="translate(336 724)" stroke="#14081f" strokeWidth={6} strokeLinecap="round" fill="none">
      <Path d="M0 24 L-4 -52" />
      <Path d="M-3 -34 L-34 -62 M-34 -62 L-44 -80 M-34 -62 L-22 -76" strokeWidth={4} />
      <Path d="M-4 -46 L26 -74 M26 -74 L36 -92 M26 -74 L14 -90" strokeWidth={4} />
    </G>
    {/* abóboras */}
    {[[196, 762, 17], [238, 772, 13]].map(([x, y, r]: any, i) => (
      <G key={i}>
        <Ellipse cx={x} cy={y} rx={r} ry={r * 0.82} fill="#ef6c00" />
        <Rect x={x - 2.5} y={y - r - 5} width={5} height={8} fill="#33691e" />
        <Polygon points={`${x - 8},${y - 3} ${x - 2},${y - 3} ${x - 5},${y + 3}`} fill="#3e2723" />
        <Polygon points={`${x + 3},${y - 3} ${x + 9},${y - 3} ${x + 6},${y + 3}`} fill="#3e2723" />
        <Path d={`M${x - 9} ${y + 7} Q${x} ${y + 13} ${x + 9} ${y + 7}`} stroke="#3e2723" strokeWidth={2.6} fill="none" />
      </G>
    ))}
  </>);
  // padrão
  return (<>
    <Circle cx={52} cy={88} r={30} fill={dark ? '#e8e3c8' : '#ffd54f'} opacity={0.95} />
    <Ellipse cx={150} cy={100} rx={52} ry={17} fill="#ffffff" opacity={dark ? 0.18 : 0.85} />
    <Ellipse cx={300} cy={150} rx={62} ry={19} fill="#ffffff" opacity={dark ? 0.14 : 0.7} />
    {hills}
    <Tree x={42} y={692} s={1.2} c={dark ? '#1e4d2a' : '#3e7d3a'} />
    <Tree x={94} y={716} s={0.85} c={dark ? '#275c34' : '#4e9448'} />
    <Tree x={358} y={686} s={1.3} c={dark ? '#1e4d2a' : '#3e7d3a'} />
    <Tree x={312} y={718} s={0.8} c={dark ? '#275c34' : '#4e9448'} />
    {Array.from({ length: 16 }, (_, i) => (
      <Circle key={i} cx={(i * 79) % 400} cy={716 + (i * 23) % 70} r={2.6}
        fill={['#fff59d', '#f8bbd0', '#ffffff'][i % 3]} opacity={0.9} />
    ))}
  </>);
}

export function AnimatedBackground({ themeId, dark }: { themeId: string; dark: boolean }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduced); }, []);
  const scene = SCENES[themeId] ?? SCENES.padrao;
  const c = dark ? scene.dark : scene.light;
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(drift, { toValue: 0, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [drift, reduced]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.sky1} />
            <Stop offset="0.62" stopColor={c.sky2} />
            <Stop offset="1" stopColor={c.ground} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={400} height={800} fill="url(#sky)" />
        <SceneArt themeId={themeId} dark={dark} c={c} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, {
        opacity: 0.5,
        transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-14, 14] }) }],
      }]}>
        <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice">
          <Ellipse cx={80} cy={210} rx={90} ry={20} fill="#ffffff" opacity={dark ? 0.07 : 0.28} />
          <Ellipse cx={320} cy={300} rx={110} ry={24} fill="#ffffff" opacity={dark ? 0.06 : 0.22} />
        </Svg>
      </Animated.View>
      <Particles kind={scene.particles} reduced={reduced} />
      {/* véu suave para o conteúdo continuar legível */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(6,10,8,0.34)' : 'rgba(255,255,255,0.30)' }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  greetWrap: { height: 58, alignItems: 'center', justifyContent: 'center', marginVertical: 2 },
  greetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  greetChar: { fontSize: 27, fontWeight: '900', letterSpacing: 0.5 },
  greetLine: { width: 92, height: 3.5, borderRadius: 2, marginTop: 5, opacity: 0.85 },
});

/** Só as partículas do tema (neve, faíscas…), para sobrepor à foto de
 *  fundo quando o usuário quer manter as animações do tema. */
export function ThemeParticlesOverlay({ themeId }: { themeId: string }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduced); }, []);
  const scene = SCENES[themeId] ?? SCENES.padrao;
  return <Particles kind={scene.particles} reduced={reduced} />;
}
