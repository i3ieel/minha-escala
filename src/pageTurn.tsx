import React, { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, {
  Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  MONTHS, WEEKDAYS, addDays, dayKind, holidayName, iso, weatherLabel,
} from './lib';

/* ---------- virada de página estilo livro (mês) ----------
   A folha que vira é desenhada inteira num único canvas SVG como uma
   malha deformável: cada célula/número é mapeado pela geometria da
   dobra (a borda livre levanta primeiro, os cantos atrasam em relação
   ao meio, o conteúdo comprime perto da dobra — nunca amplia nem
   duplica — e o verso claro da folha aparece cobrindo a lombada na
   segunda metade, com sombra suave varrendo a página de baixo).

   Por que SVG e não tiras de views RN nem Skia:
   - Tiras RN com scaleX quebravam o clipping no Android (título e
     dias duplicados) — aqui não há view RN transformada nem recorte
     em cascata: é um desenho só, com um único clipPath da folha.
   - Skia exigiria @shopify/react-native-skia + react-native-reanimated
     (dependências nativas novas) e snapshot da view; sem build até
     01/01/2027 não dá para provar no aparelho, então o risco não
     compensa. react-native-svg já está no app.

   Geometria (p = progresso da folha, 0 = plana, 1 = virada):
   - fold(y): posição da dobra; o meio avança primeiro e os cantos
     atrasam (lag proporcional a (2y/H-1)^2 * sin(pi*p)).
   - X(x,y): comprime o conteúdo perto da dobra com derivada
     1 - k*exp(-d/70) <= 1 (só comprime, nunca amplia), ancorado na
     lombada (x=0 fica em 0).
   - Y(x,y): topo desce e base sobe perto da dobra (arco da folha).
   - Verso: faixa entre a dobra e a borda livre já virada, largura
     ~ sin(pi*p), creme claro com gradiente e sombra projetada.
   Mês anterior usa p invertido: a folha desdobra da lombada. */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function TurnOverlay({ turn, pageW, pageH, pal, data, wxByDate, selected, progress }: any) {
  const next = turn.dir > 0;
  const y = next ? turn.fromY : turn.toY;
  const m = next ? turn.fromM : turn.toM;
  const [prog, setProg] = useState(0);

  useEffect(() => {
    const id = progress.addListener(({ value }: { value: number }) => setProg(value));
    return () => progress.removeListener(id);
  }, [progress]);

  const cells = useMemo(() => {
    const first = new Date(y, m, 1);
    const start = addDays(first, -first.getDay()); // domingo
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [y, m]);

  if (!pageW || !pageH) return null;
  // pageW/pageH são a medida EXTERNA do cartão (onLayout no App).
  // O overlay absoluteFill nasce dentro da borda de 1px: sua caixa útil
  // é (pageW-2) x (pageH-2) e a origem fica 1px dentro do cartão.
  // Ignorar a borda esticava as colunas ~1,7px e desalinhava a folha
  // da grade estática (dias "assentando" no fim da virada).
  const W = pageW - 2;
  const H = pageH - 2;
  const p = clamp01(next ? prog : 1 - prog);
  const bend = Math.sin(Math.PI * p); // 0 nas pontas, 1 no meio da virada
  const k = 0.55 * bend; // força da compressão perto da dobra
  const lagAmp = 30 * bend; // atraso dos cantos
  const bulge = 12 * bend; // arco vertical da folha
  const foldBase = W * (1 - p);

  const fold = (yy: number) => foldBase + lagAmp * Math.pow((2 * yy) / H - 1, 2);
  const mapX = (x: number, yy: number) => {
    const f = fold(yy);
    const d = Math.max(0, f - x);
    return x - k * 70 * (Math.exp(-d / 70) - Math.exp(-f / 70));
  };
  const mapY = (x: number, yy: number) => {
    const d = Math.max(0, fold(yy) - x);
    return yy + (0.5 - yy / H) * 2 * bulge * Math.exp(-d / 110);
  };
  const scaleXAt = (x: number, yy: number) => {
    const d = Math.max(0, fold(yy) - x);
    return Math.max(0.22, Math.min(1, 1 - k * Math.exp(-d / 70)));
  };
  const pt = (x: number, yy: number) => `${mapX(x, yy).toFixed(1)},${mapY(x, yy).toFixed(1)}`;
  // retângulo arredondado amostrado ponto a ponto pela dobra: casa com o
  // borderRadius 12 da célula estática (canto reto no overlay = salto visual)
  const roundedQuad = (x: number, yy: number, w: number, h: number, r: number) => {
    const rr = Math.min(r, w / 2, h / 2);
    const pts: string[] = [];
    const arc = (cx: number, cy: number, a0: number) => {
      for (let i = 0; i <= 3; i++) {
        const a = a0 + (i / 3) * (Math.PI / 2);
        pts.push(pt(cx + rr * Math.cos(a), cy + rr * Math.sin(a)));
      }
    };
    arc(x + w - rr, yy + rr, -Math.PI / 2);
    arc(x + w - rr, yy + h - rr, 0);
    arc(x + rr, yy + h - rr, Math.PI / 2);
    arc(x + rr, yy + rr, Math.PI);
    return `M${pts.join(' L')} Z`;
  };

  // contorno da frente da folha (borda direita = curva da dobra)
  const edgePts = Array.from({ length: 13 }, (_, i) => {
    const yy = (H * i) / 12;
    return `${fold(yy).toFixed(1)},${yy.toFixed(1)}`;
  });
  const frontOutline = `M0,0 L${edgePts.join(' L')} L0,${H} Z`;

  // verso da folha: faixa à esquerda da dobra, borda livre curva
  const versoW = (yy: number) =>
    W * 0.66 * Math.pow(bend, 0.85) * (0.72 + 0.28 * (1 - Math.pow((2 * yy) / H - 1, 2)));
  const versoEdge = (yy: number) => fold(yy) - versoW(yy);
  const versoPts = Array.from({ length: 13 }, (_, i) => (H * i) / 12);
  const versoPath =
    `M${versoPts.map(yy => `${versoEdge(yy).toFixed(1)},${yy.toFixed(1)}`).join(' L')} ` +
    `L${[...versoPts].reverse().map(yy => `${fold(yy).toFixed(1)},${yy.toFixed(1)}`).join(' L')} Z`;
  // sombra projetada pelo verso sobre a página de baixo (à esquerda dele)
  const shadowPath =
    `M${versoPts.map(yy => `${(versoEdge(yy) - 52).toFixed(1)},${yy.toFixed(1)}`).join(' L')} ` +
    `L${[...versoPts].reverse().map(yy => `${versoEdge(yy).toFixed(1)},${yy.toFixed(1)}`).join(' L')} Z`;
  const showVerso = p > 0.03 && p < 0.985;

  // Layout IDÊNTICO ao MonthPage, nas coordenadas do overlay (origem
  // dentro da borda): pageCard paddingH 8 / paddingTop 4, título 46,
  // semana 28, cellWrap paddingH 2, cellInner aspectRatio 0.85,
  // linhas com marginBottom 5. Conteúdo útil = W - 16.
  const colW = (W - 16) / 7;
  const cellW = colW - 4;
  const cellH = cellW / 0.85;
  const gridTop = 4 + 46 + 28;
  // pageTitleRow: paddingLeft 52, paddingRight 140 dentro do conteúdo
  const titleCx = 8 + 52 + (W - 16 - 192) / 2;
  const titleCy = 4 + 46 / 2; // centro da faixa do título
  const weekCy = 4 + 46 + 28 / 2; // centro da faixa dos dias da semana
  // Texto SVG ancora na BASELINE; texto RN centra a caixa. Baseline =
  // centro + ~0,35 * fontSize. Sem isso o título nascia ~7px alto.
  const baseline = (cy: number, fontSize: number) => cy + fontSize * 0.35;
  const title = `${MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1)} de ${y}`;
  const todayIso = iso(new Date());

  const cellColors = (date: Date) => {
    const kind: string = dayKind(date, data);
    const holiday = holidayName(date);
    const isExtra = data.extras.includes(iso(date));
    let bg = pal.before, fg = pal.beforeText;
    if (kind === 'work') { bg = pal.work; fg = pal.workText; }
    if (kind === 'off') { bg = pal.off; fg = pal.offText; }
    if (holiday && kind === 'work') { bg = pal.holidayWork; fg = '#fff'; }
    if (holiday && kind !== 'work') { bg = pal.holidayOffBg; fg = pal.holiday; }
    if (isExtra && !holiday) { bg = pal.extra; fg = pal.extraText; }
    return { bg, fg, kind, holiday, isExtra };
  };

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: 19 }]}>
      <Svg width={W} height={H}>
        <Defs>
          <ClipPath id="frontClip"><Path d={frontOutline} /></ClipPath>
          <LinearGradient id="versoGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={pal.banner} />
            <Stop offset="0.55" stopColor="#ffffff" />
            <Stop offset="1" stopColor={pal.banner} />
          </LinearGradient>
          <LinearGradient id="foldShade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#000000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.28" />
          </LinearGradient>
          <LinearGradient id="castShadow" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#000000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.32" />
          </LinearGradient>
        </Defs>

        {/* sombra suave varrendo a página de baixo */}
        {showVerso && <Path d={shadowPath} fill="url(#castShadow)" opacity={0.85} />}

        {/* frente da folha, recortada pelo contorno curvo da dobra */}
        <G clipPath="url(#frontClip)">
          <Rect x={0} y={0} width={W} height={H} fill={pal.surface} />
          <SvgText
            x={0} y={0} fontSize={20} fontWeight="800" fill={pal.text} textAnchor="middle"
            transform={`translate(${mapX(titleCx, titleCy).toFixed(1)},${mapY(titleCx, baseline(titleCy, 20)).toFixed(1)}) scale(${scaleXAt(titleCx, titleCy).toFixed(3)},1)`}>
            {title}
          </SvgText>
          {WEEKDAYS.map((d: string, i: number) => {
            const cx = 8 + colW * i + colW / 2;
            return (
              <SvgText key={d} x={0} y={0} fontSize={12} fontWeight="700" fill={pal.muted}
                textAnchor="middle"
                transform={`translate(${mapX(cx, weekCy).toFixed(1)},${mapY(cx, baseline(weekCy, 12)).toFixed(1)}) scale(${scaleXAt(cx, weekCy).toFixed(3)},1)`}>
                {d}
              </SvgText>
            );
          })}
          {cells.map((date, i) => {
            const col = i % 7, row = Math.floor(i / 7);
            const x = 8 + colW * col + 2;
            const yy = gridTop + row * (cellH + 5);
            const cx = x + cellW / 2, cy = yy + cellH / 2;
            const dateIso = iso(date);
            const inMonth = date.getMonth() === m;
            const { bg, fg, kind, holiday, isExtra } = cellColors(date);
            const wx = wxByDate.get(dateIso);
            const sx = scaleXAt(cx, cy);
            const dashed = (holiday && kind !== 'work') || kind === 'before';
            const bw = holiday && kind !== 'work' ? 2 : kind === 'before' && !isExtra ? 1.5 : 0;
            const isToday = dateIso === todayIso;
            const showWx = !!(wx && inMonth);
            // Pilha vertical IDÊNTICA ao CellContent (justifyContent center):
            // número 18 + ponto hoje 6 (5+margin1) + selo EXTRA 10 + clima 11.
            // Antes o número ficava sempre no centro e EXTRA/clima caíam no
            // mesmo y: com clima/selo o número estático sobe ~5px e a folha
            // "assentava" no fim da virada.
            const stackH = 18 + (isToday ? 6 : 0) + (isExtra ? 10 : 0) + (showWx ? 11 : 0);
            let cursor = cy - stackH / 2;
            const numCy = cursor + 9; cursor += 18;
            const dotCy = isToday ? cursor + 1 + 2.5 : 0; if (isToday) cursor += 6;
            const badgeCy = isExtra ? cursor + 5 : 0; if (isExtra) cursor += 10;
            const wxCy = showWx ? cursor + 5.5 : 0;
            const textAt = (ty: number, fontSize: number) =>
              `translate(${mapX(cx, ty).toFixed(1)},${mapY(cx, baseline(ty, fontSize)).toFixed(1)}) scale(${sx.toFixed(3)},1)`;
            return (
              <G key={dateIso} opacity={inMonth ? 1 : 0.32}>
                <Path d={roundedQuad(x, yy, cellW, cellH, 12)} fill={bg} />
                {bw > 0 && (
                  <Path d={roundedQuad(x + bw / 2, yy + bw / 2, cellW - bw, cellH - bw, 12 - bw / 2)}
                    fill="none"
                    stroke={holiday && kind !== 'work' ? pal.holiday : pal.beforeText}
                    strokeWidth={bw} strokeDasharray={dashed ? '4,3' : undefined} />
                )}
                {selected === dateIso && (
                  <>
                    {/* halo dourado em repouso (92% x escala 1,25, opacidade 0,35) */}
                    <Path d={roundedQuad(cx - cellW * 0.575, cy - cellH * 0.575, cellW * 1.15, cellH * 1.15, 17.5)}
                      fill="none" stroke="#f2b705" strokeWidth={5} opacity={0.35} />
                    <Path d={roundedQuad(x + 1.25, yy + 1.25, cellW - 2.5, cellH - 2.5, 10.75)}
                      fill="none" stroke={pal.text} strokeWidth={2.5} />
                    <Path d={roundedQuad(x + 4, yy + 4, cellW - 8, cellH - 8, 8)}
                      fill="none" stroke="#f2b705" strokeWidth={2} />
                  </>
                )}
                <SvgText x={0} y={0} fontSize={15} fontWeight="800" fill={fg} textAnchor="middle"
                  transform={textAt(numCy, 15)}>
                  {date.getDate()}
                </SvgText>
                {isToday && (
                  <Circle cx={mapX(cx, dotCy)} cy={mapY(cx, dotCy)} r={2.5} fill={fg} />
                )}
                {isExtra && (
                  <>
                    <Path d={roundedQuad(cx - 15, badgeCy - 5, 30, 10, 4)} fill="rgba(0,0,0,0.35)" />
                    <SvgText x={0} y={0} fontSize={7} fontWeight="800" fill="#ffffff" textAnchor="middle"
                      transform={textAt(badgeCy, 7)}>
                      EXTRA
                    </SvgText>
                  </>
                )}
                {showWx ? (
                  <SvgText x={0} y={0} fontSize={9} fill={fg} textAnchor="middle"
                    transform={textAt(wxCy, 9)}>
                    {`${weatherLabel(wx.code)[0]} ${wx.tmax}°`}
                  </SvgText>
                ) : null}
              </G>
            );
          })}
          {/* escurecimento da frente perto da dobra */}
          <Rect x={Math.max(0, foldBase - 90)} y={0} width={110} height={H}
            fill="url(#foldShade)" opacity={bend} />
        </G>

        {/* verso claro da folha virada + brilho da borda livre */}
        {showVerso && (
          <G>
            <Path d={versoPath} fill="url(#versoGrad)" opacity={0.97} />
            <Path
              d={`M${versoPts.map(yy => `${versoEdge(yy).toFixed(1)},${yy.toFixed(1)}`).join(' L')}`}
              fill="none" stroke="#ffffff" strokeOpacity={0.65} strokeWidth={1.5} />
            <Path
              d={`M${versoPts.map(yy => `${fold(yy).toFixed(1)},${yy.toFixed(1)}`).join(' L')}`}
              fill="none" stroke="#000000" strokeOpacity={0.18 * bend} strokeWidth={2} />
          </G>
        )}
      </Svg>
    </View>
  );
}
