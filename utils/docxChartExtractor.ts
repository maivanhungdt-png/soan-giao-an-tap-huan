/**
 * Extracts chart data from OOXML word/charts/chart*.xml and renders clean SVG charts
 * so native Word/Excel charts inside .docx lesson plans are preserved visually.
 */

export interface DocxChartSeries {
  name: string;
  values: number[];
}

export interface ParsedDocxChart {
  type: 'bar' | 'line' | 'pie';
  title: string;
  categories: string[];
  series: DocxChartSeries[];
}

const decodeXmlEntities = (s: string): string =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

const escapeXml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const extractPoints = (block: string): Map<number, string> => {
  const map = new Map<number, string>();
  if (!block) return map;

  const ptRegex = /<c:pt\b[^>]*idx=["'](\d+)["'][^>]*>([\s\S]*?)<\/c:pt>/gi;
  let m: RegExpExecArray | null;
  while ((m = ptRegex.exec(block)) !== null) {
    const idx = parseInt(m[1], 10);
    const vMatch = m[2].match(/<c:v>([\s\S]*?)<\/c:v>/i);
    if (!Number.isNaN(idx) && vMatch) {
      map.set(idx, decodeXmlEntities(vMatch[1].trim()));
    }
  }
  return map;
};

export const parseDocxChartXml = (xml: string): ParsedDocxChart | null => {
  if (!xml) return null;

  let type: 'bar' | 'line' | 'pie' = 'bar';
  if (/<c:(?:pieChart|pie3DChart|doughnutChart)\b/i.test(xml)) {
    type = 'pie';
  } else if (/<c:(?:lineChart|line3DChart|areaChart|area3DChart|scatterChart)\b/i.test(xml)) {
    type = 'line';
  }

  let title = '';
  const titleMatch = xml.match(/<c:title\b[\s\S]*?<\/c:title>/i);
  if (titleMatch) {
    const tParts = Array.from(titleMatch[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/gi)).map((m) =>
      decodeXmlEntities(m[1])
    );
    title = tParts.join('').replace(/\s+/g, ' ').trim();
  }

  const serMatches = Array.from(xml.matchAll(/<c:ser\b[\s\S]*?<\/c:ser>/gi));
  if (serMatches.length === 0) return null;

  let categories: string[] = [];
  const series: DocxChartSeries[] = [];

  for (let sIdx = 0; sIdx < serMatches.length; sIdx++) {
    const serXml = serMatches[sIdx][0];

    let sName = `Dữ liệu ${sIdx + 1}`;
    const txMatch = serXml.match(/<c:tx\b[\s\S]*?<\/c:tx>/i);
    if (txMatch) {
      const vMatch = txMatch[0].match(/<c:v>([\s\S]*?)<\/c:v>/i);
      if (vMatch && vMatch[1].trim()) {
        sName = decodeXmlEntities(vMatch[1].trim());
      }
    }

    const catMatch = serXml.match(/<c:(?:cat|xVal)\b[\s\S]*?<\/c:(?:cat|xVal)>/i);
    if (catMatch && categories.length === 0) {
      const catPts = extractPoints(catMatch[0]);
      if (catPts.size > 0) {
        const maxIdx = Math.max(...Array.from(catPts.keys()));
        const list: string[] = [];
        for (let i = 0; i <= maxIdx; i++) {
          list.push(catPts.get(i) ?? `${i + 1}`);
        }
        categories = list;
      }
    }

    const valMatch = serXml.match(/<c:(?:val|yVal)\b[\s\S]*?<\/c:(?:val|yVal)>/i);
    if (valMatch) {
      const valPts = extractPoints(valMatch[0]);
      if (valPts.size > 0) {
        const maxIdx = Math.max(...Array.from(valPts.keys()));
        const values: number[] = [];
        for (let i = 0; i <= maxIdx; i++) {
          const num = parseFloat((valPts.get(i) ?? '0').replace(/,/g, '.'));
          values.push(Number.isFinite(num) ? num : 0);
        }
        series.push({ name: sName, values });
      }
    }
  }

  if (series.length === 0) return null;
  const maxLen = Math.max(categories.length, ...series.map((s) => s.values.length));
  if (categories.length < maxLen) {
    for (let i = categories.length; i < maxLen; i++) {
      categories.push(`${i + 1}`);
    }
  }

  return {
    type,
    title: title || 'Biểu đồ minh họa',
    categories,
    series,
  };
};

const PALETTE = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#db2777'];

export const buildDocxChartSvg = (chart: ParsedDocxChart, width = 520, height = 320): string => {
  const safeTitle = escapeXml(chart.title || 'Biểu đồ');
  let bodySvg = '';

  if (chart.type === 'pie' && chart.series[0]) {
    const vals = chart.series[0].values.map((v) => Math.max(0, v));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const cx = 165;
    const cy = 168;
    const r = 92;
    let angle = -Math.PI / 2;

    vals.forEach((v, idx) => {
      const sliceAngle = (v / total) * Math.PI * 2;
      const endAngle = angle + sliceAngle;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = sliceAngle > Math.PI ? 1 : 0;
      const color = PALETTE[idx % PALETTE.length];

      if (sliceAngle >= Math.PI * 2 - 0.0001) {
        bodySvg += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="#ffffff" stroke-width="2" />`;
      } else if (v > 0) {
        bodySvg += `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${color}" stroke="#ffffff" stroke-width="2" />`;
      }

      const ly = 72 + idx * 24;
      if (ly < height - 24) {
        const pct = Math.round((v / total) * 1000) / 10;
        const catLabel = escapeXml((chart.categories[idx] || `Mục ${idx + 1}`).slice(0, 18));
        bodySvg += `<rect x="292" y="${ly - 10}" width="12" height="12" rx="2" fill="${color}" />`;
        bodySvg += `<text x="310" y="${ly}" font-size="11" fill="#1e293b" font-family="sans-serif">${catLabel}: ${v} (${pct}%)</text>`;
      }
      angle = endAngle;
    });
  } else {
    const padLeft = 52;
    const padRight = 24;
    const padTop = 52;
    const padBottom = chart.series.length > 1 ? 66 : 48;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const allVals = chart.series.flatMap((s) => s.values);
    const maxVal = Math.max(1, ...allVals);
    const minVal = Math.min(0, ...allVals);
    const range = maxVal - minVal || 1;
    const zeroY = padTop + ((maxVal - 0) / range) * plotH;

    for (let g = 0; g <= 4; g++) {
      const val = minVal + (range * g) / 4;
      const y = padTop + plotH - (g / 4) * plotH;
      bodySvg += `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1" />`;
      bodySvg += `<text x="${padLeft - 6}" y="${(y + 4).toFixed(1)}" font-size="10" fill="#64748b" text-anchor="end" font-family="sans-serif">${Math.round(val * 10) / 10}</text>`;
    }

    bodySvg += `<line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + plotH}" stroke="#334155" stroke-width="1.5" />`;
    bodySvg += `<line x1="${padLeft}" y1="${zeroY.toFixed(1)}" x2="${width - padRight}" y2="${zeroY.toFixed(1)}" stroke="#334155" stroke-width="1.5" />`;

    const catCount = Math.max(1, chart.categories.length);
    const groupW = plotW / catCount;

    if (chart.type === 'line') {
      chart.series.forEach((s, sIdx) => {
        const color = PALETTE[sIdx % PALETTE.length];
        const pts: string[] = [];
        s.values.forEach((v, idx) => {
          const x = padLeft + (idx + 0.5) * groupW;
          const y = padTop + ((maxVal - v) / range) * plotH;
          pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        });
        if (pts.length > 1) {
          bodySvg += `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${pts.join(' ')}" />`;
        }
        s.values.forEach((v, idx) => {
          const x = padLeft + (idx + 0.5) * groupW;
          const y = padTop + ((maxVal - v) / range) * plotH;
          bodySvg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${color}" stroke="#ffffff" stroke-width="1" />`;
          bodySvg += `<text x="${x.toFixed(1)}" y="${(y - 7).toFixed(1)}" font-size="9.5" fill="#1e293b" text-anchor="middle" font-family="sans-serif">${v}</text>`;
        });
      });
    } else {
      const serCount = chart.series.length;
      const barW = Math.min(34, Math.max(8, (groupW * 0.72) / serCount));
      const totalBarsW = barW * serCount;

      chart.series.forEach((s, sIdx) => {
        const color = PALETTE[sIdx % PALETTE.length];
        s.values.forEach((v, idx) => {
          const startX = padLeft + idx * groupW + (groupW - totalBarsW) / 2;
          const x = startX + sIdx * barW;
          const yVal = padTop + ((maxVal - v) / range) * plotH;
          const barTop = Math.min(yVal, zeroY);
          const barH = Math.max(2, Math.abs(zeroY - yVal));
          bodySvg += `<rect x="${x.toFixed(1)}" y="${barTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${color}" rx="2" />`;
          bodySvg += `<text x="${(x + barW / 2).toFixed(1)}" y="${(barTop - 4).toFixed(1)}" font-size="9.5" fill="#1e293b" text-anchor="middle" font-family="sans-serif">${v}</text>`;
        });
      });
    }

    chart.categories.forEach((cat, idx) => {
      const x = padLeft + (idx + 0.5) * groupW;
      const shortCat = escapeXml(cat.slice(0, 14));
      bodySvg += `<text x="${x.toFixed(1)}" y="${padTop + plotH + 16}" font-size="10" fill="#334155" text-anchor="middle" font-family="sans-serif">${shortCat}</text>`;
    });

    if (chart.series.length > 1) {
      let lx = padLeft;
      chart.series.forEach((s, sIdx) => {
        const color = PALETTE[sIdx % PALETTE.length];
        const label = escapeXml(s.name.slice(0, 16));
        bodySvg += `<rect x="${lx}" y="${height - 20}" width="10" height="10" rx="2" fill="${color}" />`;
        bodySvg += `<text x="${lx + 14}" y="${height - 11}" font-size="10" fill="#334155" font-family="sans-serif">${label}</text>`;
        lx += 16 + label.length * 6 + 14;
      });
    }
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#ffffff;">
      <rect width="${width}" height="${height}" fill="#ffffff" rx="8" stroke="#cbd5e1" stroke-width="1" />
      <text x="${width / 2}" y="26" font-size="13.5" font-weight="bold" fill="#0f172a" text-anchor="middle" font-family="sans-serif">${safeTitle}</text>
      ${bodySvg}
    </svg>
  `.trim();
};

export const summarizeDocxChart = (chart: ParsedDocxChart): string => {
  const seriesSummary = chart.series
    .slice(0, 3)
    .map((s) => {
      const pairs = chart.categories
        .slice(0, 8)
        .map((c, i) => `${c}: ${s.values[i] ?? 0}`)
        .join(', ');
      return `${s.name} (${pairs})`;
    })
    .join('; ');
  return `${chart.title}${seriesSummary ? ` - ${seriesSummary}` : ''}`;
};

const parseCssDimensionToPx = (valStr: string, unitStr: string): number => {
  const num = parseFloat(valStr);
  if (!Number.isFinite(num) || num <= 0) return 0;
  switch (unitStr.toLowerCase()) {
    case 'pt': return Math.round((num * 96) / 72);
    case 'in': return Math.round(num * 96);
    case 'cm': return Math.round((num * 96) / 2.54);
    case 'mm': return Math.round((num * 96) / 25.4);
    default: return Math.round(num);
  }
};

/**
 * Parses actual display dimensions (px) of embedded media images from word/document.xml
 * (<wp:extent cx/cy> in DrawingML and style="width/height" in VML <w:pict>).
 */
export const extractDocxMediaDisplaySizes = (
  xml: string,
  rIdToTarget: Record<string, string>
): Record<string, { w: number; h: number }> => {
  const result: Record<string, { w: number; h: number }> = {};
  if (!xml) return result;

  const recordSize = (target: string | undefined, w: number, h: number) => {
    if (!target || w <= 0 || h <= 0) return;
    const prev = result[target];
    if (!prev || Math.max(w, h) < Math.max(prev.w, prev.h)) {
      result[target] = { w, h };
    }
  };

  // 1. DrawingML: <w:drawing>...<wp:extent cx="..." cy="..."/>...<a:blip r:embed="rIdX"/>...</w:drawing>
  const drawings = xml.matchAll(/<w:drawing\b[\s\S]*?<\/w:drawing>/gi);
  for (const dm of drawings) {
    const block = dm[0];
    const extMatch =
      block.match(/<wp:extent\b[^>]*\bcx=["'](\d+)["'][^>]*\bcy=["'](\d+)["']/i) ||
      block.match(/<a:ext\b[^>]*\bcx=["'](\d+)["'][^>]*\bcy=["'](\d+)["']/i);
    if (!extMatch) continue;
    const w = Math.round(parseInt(extMatch[1], 10) / 9525);
    const h = Math.round(parseInt(extMatch[2], 10) / 9525);
    const blipMatches = block.matchAll(/<a:blip\b[^>]*(?:r:embed|r:link)=["']([^"']+)["']/gi);
    for (const bm of blipMatches) {
      recordSize(rIdToTarget[bm[1]], w, h);
    }
  }

  // 2. VML: <w:pict>...style="width:18pt;height:18pt"...<v:imagedata r:id="rIdX"/>...</w:pict>
  const picts = xml.matchAll(/<w:pict\b[\s\S]*?<\/w:pict>/gi);
  for (const pm of picts) {
    const block = pm[0];
    const wMatch = block.match(/width\s*:\s*([\d.]+)\s*(pt|px|in|cm|mm)/i);
    const hMatch = block.match(/height\s*:\s*([\d.]+)\s*(pt|px|in|cm|mm)/i);
    if (!wMatch || !hMatch) continue;
    const w = parseCssDimensionToPx(wMatch[1], wMatch[2]);
    const h = parseCssDimensionToPx(hMatch[1], hMatch[2]);
    const ridMatches = block.matchAll(/(?:r:id|o:relid)=["']([^"']+)["']/gi);
    for (const rm of ridMatches) {
      recordSize(rIdToTarget[rm[1]], w, h);
    }
  }

  return result;
};
