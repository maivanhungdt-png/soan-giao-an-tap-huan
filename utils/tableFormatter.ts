/**
 * Utility to ensure all activities in a lesson plan are formatted into 
 * standard 2-column Markdown tables (| Tổ chức thực hiện | Sản phẩm |).
 * Specifically guarantees Hoạt động 3 (Luyện tập) and Hoạt động 4 (Vận dụng) 
 * are formatted cleanly into 2 columns with no c) and d) headings above the table.
 */

// Regex matching image placeholders, drawings, diagrams, and illustrations
export const IMAGE_TAG_REGEX = /(?:!\[[^\]]*\]\([^)]+\)|<img[^>]*>|\*{0,2}\[\s*(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|DO_THI|TRANH_ẢNH|TRANH|Hình\s*ảnh\s*gốc|Hình\s*ảnh|Hình\s*vẽ\s*gốc|Hình\s*vẽ|Hình\s*minh\s*họa|Hình|Ảnh\s*gốc|Ảnh\s*minh\s*họa|Ảnh|Biểu\s*đồ|Đồ\s*thị|Tranh\s*ảnh|Tranh\s*vẽ|Tranh|Sơ\s*đồ|Hinh\s*anh|Hinh\s*ve)[\s_:.\-0-9a-zA-ZÀ-ỹ*]*\]\*{0,2})/gi;

export const isImageTag = (str: string): boolean => {
  if (!str) return false;
  if (/MATH|CÔNG_THỨC|PHÂN_SỐ|\d+\/\d+|\$|\\frac/i.test(str)) return false;
  return /(?:!\[[^\]]*\]\([^)]+\)|<img[^>]*>|\[\s*(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|DO_THI|TRANH_ẢNH|TRANH|Hình|Ảnh|Biểu\s*đồ|Đồ\s*thị|Tranh|Sơ\s*đồ|Hinh|Anh)[\s_:.\-0-9a-zA-ZÀ-ỹ*]*\])/i.test(str);
};

const isDiagramOnlyOrCaptionCell = (cellText: string): { isDiagramCell: boolean; imgs: string[]; captionText: string } => {
  const imgs: string[] = [];
  const leftover = cellText
    .replace(IMAGE_TAG_REGEX, (m) => {
      if (isImageTag(m)) {
        imgs.push(m.trim());
        return '';
      }
      return m;
    })
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/[\*\s]+/g, ' ')
    .trim();
  const isPureCaption = !leftover || (/^(?:Hình|Hinh|Ảnh|Anh|Sơ\s*đồ|Biểu\s*đồ)\s*[\d\.a-zA-Z]*\s*:?$/i.test(leftover) && leftover.length < 30);
  return {
    isDiagramCell: imgs.length > 0 && isPureCaption,
    imgs,
    captionText: leftover && isPureCaption ? leftover : '',
  };
};

const isGtKlOrStatisticalTable = (rows: string[][], textContent: string): boolean => {
  if (rows.length === 0) return false;
  const hasGtKl = rows.some(r => /^\s*\*{0,2}(?:GT|Giả\s*thiết|KL|Kết\s*luận)\*{0,2}\s*:?\s*$/i.test((r[0] || '').replace(/<[^>]+>/g, '').trim()));
  if (hasGtKl) return true;
  if (/data-pictogram=["']true["']/i.test(textContent)) return true;
  const allImgs = textContent.match(IMAGE_TAG_REGEX) || [];
  const imgFreq = new Map<string, number>();
  for (const im of allImgs) {
    const key = im.trim().toUpperCase();
    imgFreq.set(key, (imgFreq.get(key) || 0) + 1);
  }
  for (const cnt of imgFreq.values()) {
    if (cnt >= 2) return true;
  }
  return false;
};

/**
 * Tháo các bảng con HTML <table> chỉ dùng để chia bố cục [Hình vẽ | Đáp án/Lời giải] trong Cột 2
 * thành dạng: Hình vẽ ở trên -> Bài giải ở dưới (không đóng khung hộp).
 */
export const unwrapImageSolutionLayoutTables = (text: string, isPictogramFn?: (tag: string) => boolean): string => {
  if (!text || !/<table\b/i.test(text)) return text;

  return text.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml, offset) => {
    const innerHtml = tableHtml.replace(/^<table\b[^>]*>/i, '').replace(/<\/table>$/i, '');
    if (/<table\b/i.test(innerHtml)) return tableHtml;

    const trMatches = innerHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi);
    if (!trMatches || trMatches.length === 0 || trMatches.length > 2) return tableHtml;

    const rows: string[][] = [];
    for (const tr of trMatches) {
      const cellMatches = tr.match(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi);
      if (!cellMatches) continue;
      const cells = cellMatches.map(c =>
        c
          .replace(/^<t[dh]\b[^>]*>|<\/t[dh]>$/gi, '')
          .replace(/<\/?(?:b|strong)\b[^>]*>/gi, '**')
          .replace(/<\/?(?:i|em)\b[^>]*>/gi, '')
          .replace(/<p\b[^>]*>/gi, '')
          .replace(/<\/p>/gi, '<br>')
          .replace(/<\/?div\b[^>]*>/gi, '<br>')
          .replace(/&nbsp;/gi, ' ')
          .replace(/<(?!img\b|br\b)[^>]+>/gi, '')
          .trim()
      );
      if (cells.length > 0) rows.push(cells);
    }

    if (rows.length === 0) return tableHtml;
    const maxCols = Math.max(...rows.map(r => r.length));
    if (maxCols < 2 || maxCols > 3) return tableHtml;
    if (isGtKlOrStatisticalTable(rows, tableHtml)) return tableHtml;

    const allImgMatches = tableHtml.match(IMAGE_TAG_REGEX) || [];
    if (allImgMatches.length === 0) return tableHtml;
    if (isPictogramFn && allImgMatches.some(tag => isPictogramFn(tag))) return tableHtml;

    let hasDedicatedImageCell = false;
    const topImages: string[] = [];
    const bottomSolutions: string[] = [];

    for (const row of rows) {
      for (const cell of row) {
        if (!cell) continue;
        const diagInfo = isDiagramOnlyOrCaptionCell(cell);
        if (diagInfo.isDiagramCell) {
          hasDedicatedImageCell = true;
          topImages.push(...diagInfo.imgs);
          if (diagInfo.captionText) topImages.push(diagInfo.captionText);
        } else {
          const cellImgs: string[] = [];
          const cleanedSolution = cell
            .replace(IMAGE_TAG_REGEX, (m) => {
              if (isImageTag(m)) {
                cellImgs.push(m.trim());
                return '';
              }
              return m;
            })
            .replace(/(?:<br\s*\/?>\s*){3,}/gi, '<br><br>')
            .replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi, '')
            .trim();
          if (cellImgs.length > 0) topImages.push(...cellImgs);
          if (cleanedSolution) bottomSolutions.push(cleanedSolution);
        }
      }
    }

    if (!hasDedicatedImageCell || topImages.length === 0 || bottomSolutions.length === 0) {
      return tableHtml;
    }
    const solutionJoined = bottomSolutions.join('<br>').trim();
    if (solutionJoined.length < 8) return tableHtml;

    const lineStart = text.lastIndexOf('\n', offset) + 1;
    const beforeOnLine = text.slice(lineStart, offset);
    const isInsideMdRow = beforeOnLine.trimStart().startsWith('|');
    const sep = isInsideMdRow ? '<br>' : '\n\n';
    const solFormatted = isInsideMdRow
      ? solutionJoined
      : solutionJoined.replace(/<br\s*\/?>/gi, '\n');

    return `${topImages.join(sep)}${sep}${solFormatted}`;
  });
};

// Helper: Check if a line is the Section III header ("III. Tiến trình dạy học")
export const isSectionIIIHeader = (line: string): boolean => {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return /^(?:#+\s*)?(?:\*\*)?(?:III|3|[B-C])[\.\)]\s*(?:TIẾN\s*TRÌNH|Tiến\s*trình|CÁC\s*HOẠT\s*ĐỘNG|Các\s*hoạt\s*động)/i.test(trimmed);
};

// Helper: Split glued Bước 1..4 steps inside a string/cell onto separate <br> lines
export const splitMergedStepsInCell = (cellText: string): string => {
  if (!cellText) return '';
  const rawSegments = cellText.replace(/<br\s*\/?>/gi, '\n').split(/\r?\n/);
  const outSegments: string[] = [];

  for (const rawSeg of rawSegments) {
    const trimmed = rawSeg.trim();
    if (!trimmed || /^[\*\-\+•\s_]+$/.test(trimmed)) continue;

    let s = trimmed.replace(/(Bước\s*[1-4]\s*:)/gi, (match, stepLabel, offset, fullStr) => {
      const prefix = fullStr.slice(0, offset);
      if (!/[^\s\*\-\+•_]/.test(prefix)) {
        return match;
      }
      return `\n${stepLabel}`;
    });

    s = s.replace(/[\*\-\+•\s_]+\n(?=Bước\s*[1-4]\s*:)/gi, '\n');

    for (const part of s.split(/\r?\n/)) {
      const p = part.trim();
      if (p && !/^[\*\-\+•\s_]+$/.test(p)) {
        outSegments.push(p);
      }
    }
  }

  return outSegments.join('<br>');
};

// Helper: Normalize any Bước 1..4 line to strictly ONE literal '*' followed by a BOLD step label:
// "* **Bước X: [Tên bước]:** [Nội dung]"
export const normalizeStepFormatting = (rawLine: string): string => {
  let clean = rawLine.trim();
  clean = clean.replace(/^[\*\-\+•\s_]+/, '').replace(/[\*\s_]+$/, '').trim();
  const stepMatch = clean.match(/^(Bước\s*[1-4]\s*:\s*(?:Chuyển\s*giao\s*nhiệm\s*vụ|Thực\s*hiện\s*nhiệm\s*vụ|Báo\s*cáo[,\s]+thảo\s*luận|Kết\s*luận[,\s]+nhận\s*định)|Bước\s*[1-4])[\s:*]*(.*)$/i);
  if (stepMatch) {
    let label = stepMatch[1].replace(/\*/g, '').replace(/\s+/g, ' ').trim();
    if (!label.endsWith(':')) label += ':';
    const rest = (stepMatch[2] || '').replace(/^[\*\s:]+/, '').replace(/[\*\s]+$/, '').trim();
    return rest ? `* **${label}** ${rest}` : `* **${label}**`;
  }
  return `* **${clean}**`;
};

const isStepLine = (line: string): boolean => {
  return /^[\s\*\-\+•_]*Bước\s*[1-4]\s*:/i.test(line.trim());
};

/**
 * Sửa lỗi dấu ** (in đậm) bị lẻ / thiếu dấu đóng trên cùng 1 dòng (ngoài công thức toán & thẻ HTML)
 */
export const repairLineBoldDelimiters = (line: string): string => {
  if (!line || !line.includes('**')) return line;
  const protectedTokens: string[] = [];
  const masked = line.replace(/(\$\$[\s\S]*?\$\$|\$[^\$\n\r]+?\$|<[^>]+>)/g, (m) => {
    const idx = protectedTokens.length;
    protectedTokens.push(m);
    return `\uE000${idx}\uE001`;
  });
  const restore = (s: string) => s.replace(/\uE000(\d+)\uE001/g, (_m, i) => protectedTokens[Number(i)] || '');

  const boldMarkers = masked.match(/\*\*/g);
  if (!boldMarkers || boldMarkers.length % 2 === 0) return line;

  const openBulletOrStart = masked.match(/^([\s\-\+•]*)\*\*(.+)$/);
  if (openBulletOrStart && !openBulletOrStart[2].includes('**')) {
    const bullet = openBulletOrStart[1];
    const body = openBulletOrStart[2].trim();
    const colonMatch = body.match(/^([^:\n]{2,80}:)\s+(.+)$/);
    if (colonMatch) {
      return restore(`${bullet}**${colonMatch[1]}** ${colonMatch[2]}`);
    }
    return restore(`${bullet}**${body}**`);
  }

  if (masked.trimEnd().endsWith('**') && boldMarkers.length === 1) {
    return restore(masked.replace(/\*\*+\s*$/, '').trimEnd());
  }
  return line;
};

/**
 * Chuẩn hóa đề mục ở Cột 2 (Sản phẩm / Kết quả hoạt động):
 * bỏ dấu ** thừa/lẻ và luôn in đậm đúng phần đề mục (**...**).
 */
export const formatCol2HeadingBold = (rawLine: string): string => {
  let s = rawLine.trim();
  if (!s || /^<table\b/i.test(s)) return s;
  if (/^\s*\[[^\]]+\]\s*$/.test(s) || /^!\[[^\]]*\]\([^)]+\)$/.test(s)) return s;

  s = s.replace(/^([\s\-\+•]*)\\?\*(?!\*)[ \t]*/, '$1');
  s = s.replace(/^([\s\-\+•]*)\*{3,}/, '$1**');
  if (/^\*{0,2}\d+\.\s*[A-ZÀ-Ỹ]/.test(s.replace(/^[\s\-\+•]+/, '')) && /\*(?<!\*\*)$/.test(s)) {
    s = s.replace(/\*+$/, '').trim();
  }
  s = repairLineBoldDelimiters(s.trim());

  const numberedHeading = s.match(/^([\s\-\+•\*]*)(?:\*{1,3})?(\d+\.\s*[A-ZÀ-Ỹ][a-zA-ZÀ-ỹ][^\n]*?)\*{0,3}$/);
  if (numberedHeading) {
    const bullet = numberedHeading[1].includes('+') ? '+ ' : (numberedHeading[1].includes('-') ? '- ' : '');
    const inner = numberedHeading[2].replace(/\*/g, '').trim();
    const isMathLine = /^\d+\.\s*(?:[xyzabtuv]\b|\$)/.test(inner) || /=|\\frac|\\sqrt/.test(inner);
    if (!isMathLine) {
      const colonSplit = inner.match(/^([^:\n]{3,80}:)\s+(.+)$/);
      if (colonSplit) {
        return `${bullet}**${colonSplit[1].trim()}** ${repairLineBoldDelimiters(colonSplit[2].trim())}`;
      }
      return `${bullet}**${inner}**`;
    }
  }

  const col2LabelMatch = s.match(/^([\s\-\+•\*]*)(?:\*{1,3})?(Định\s*nghĩa(?:[^\n:]*)?|Định\s*l[íý](?:[^\n:]*)?|Tính\s*chất(?:[^\n:]*)?|Hệ\s*quả(?:[^\n:]*)?|Khái\s*niệm(?:[^\n:]*)?|Ví\s*dụ\s*\d*|Luyện\s*tập\s*[\d\*]*|Thực\s*hành\s*[\d\*]*|Vận\s*dụng\s*\d*|Thử\s*thách\s*(?:nhỏ)?|HĐ\s*\d+|Hoạt\s*động\s*\d+|Khám\s*phá|Bài\s*toán\s*mở\s*đầu|Tình\s*huống\s*mở\s*đầu|Mở\s*đầu|Bài\s*(?:tập\s*)?\d+(?:\.\d+)?|Câu\s*(?:hỏi\s*(?:phụ\s*)?)?\d+|Quy\s*tắc|Kết\s*luận|Hộp\s*kiến\s*thức|Khung\s*kiến\s*thức|Nhận\s*xét|Chú\s*ý|Tranh\s*luận|\?:|\?\d+|ĐS|Đ\/s|Đáp\s*số|Đáp\s*án|Lời\s*giải|Hướng\s*dẫn\s*giải|Dự\s*đoán)(?::|\*{1,3})?(?:[ \t]+(.*))?$/i);
  if (col2LabelMatch) {
    const bullet = col2LabelMatch[1].includes('+') ? '+ ' : (col2LabelMatch[1].includes('-') ? '- ' : '');
    const rawLabel = col2LabelMatch[2].replace(/\*/g, '').trim();
    const rest = (col2LabelMatch[3] || '').trim();
    const hasTrailingColonInSource = new RegExp(`${rawLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:`, 'i').test(s);
    const cleanLabel = (rawLabel.endsWith(':') || (!hasTrailingColonInSource && /^(?:Định\s*nghĩa|Định\s*l[íý]|Tính\s*chất|Hệ\s*quả|Khái\s*niệm)\b/i.test(rawLabel) && !rest))
      ? rawLabel
      : (rawLabel.endsWith(':') ? rawLabel : `${rawLabel}:`);
    return rest ? `${bullet}**${cleanLabel}** ${repairLineBoldDelimiters(rest)}` : `${bullet}**${cleanLabel}**`;
  }

  const genericColonHeading = s.match(/^([\s\-\+•\*]*)(?:\*{1,3})?([^:\n$<>]{2,65}:)(?:\*{1,3})?(?:[ \t]+(.*))?$/);
  if (genericColonHeading) {
    const bullet = genericColonHeading[1].includes('+') ? '+ ' : (genericColonHeading[1].includes('-') ? '- ' : '');
    const candidateLabel = genericColonHeading[2].replace(/\*/g, '').trim();
    const isMath = /\$|\\|\^|_|=|<|>|≤|≥|≠|\+|\/|frac|sqrt|cdot|times|div/.test(candidateLabel) || !/[a-zA-ZÀ-ỹ]{2,}/.test(candidateLabel);
    if (!isMath) {
      const rest = (genericColonHeading[3] || '').trim();
      return rest ? `${bullet}**${candidateLabel}** ${repairLineBoldDelimiters(rest)}` : `${bullet}**${candidateLabel}**`;
    }
  }

  return s;
};

/**
 * Nhận diện các dòng mô tả hành động tổ chức của GV / HS (nhận nhiệm vụ, thảo luận, trình bày bảng,
 * theo dõi, đối chiếu, nhận xét...) để giữ/kéo đúng về Cột 1 (Tổ chức thực hiện), không để rơi sang Cột 2 (Sản phẩm).
 */
export const classifyProceduralCol1Action = (rawLine: string): 1 | 2 | 3 | 4 | null => {
  const clean = rawLine
    .replace(/<[^>]+>/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/^[\s\*\-\+•_]+/, '')
    .replace(/[\*\s_]+$/, '')
    .trim();
  if (!clean) return null;

  if (/^(?:\d+\.\s*[A-ZÀ-Ỹ]|Bài\s*làm|Đáp\s*án|Đáp\s*số|ĐS\b|Lời\s*giải|Hướng\s*dẫn\s*giải|Sản\s*phẩm|Kết\s*quả|Câu\s*trả\s*lời|Nội\s*dung\s*kiến\s*thức|Kiến\s*thức\s*trọng\s*tâm|Hộp\s*kiến\s*thức|Khung\s*kiến\s*thức|Định\s*nghĩa|Định\s*l[íý]|Tính\s*chất|Hệ\s*quả|Khái\s*niệm|Quy\s*tắc|Kết\s*luận:|Nhận\s*xét:|Chú\s*ý:|Ví\s*dụ|Luyện\s*tập|Vận\s*dụng|Bài\s*(?:tập\s*)?\d)/i.test(clean)) {
    return null;
  }

  const hasProceduralVerb = /(?:tiếp\s*nhận|nhận\s*nhiệm\s*vụ|lắng\s*nghe|chú\s*ý\s*lắng\s*nghe|nắm\s*bắt|đọc\s*(?:kĩ|kỹ|SGK|đề|mục|thông\s*tin)|thực\s*hiện\s*(?:cá\s*nhân|nhóm|cặp\s*đôi|nhiệm\s*vụ|HĐ|hoạt\s*động|yêu\s*cầu)|tích\s*cực\s*(?:giải|làm|tham\s*gia|thảo\s*luận|suy\s*nghĩ|trả\s*lời|thực\s*hiện|nghiên\s*cứu)|giải\s*(?:các\s*)?bài(?:\s*tập)?|làm\s*việc\s*(?:cá\s*nhân|nhóm|cặp\s*đôi)|hoạt\s*động\s*(?:cá\s*nhân|nhóm|cặp\s*đôi)|thảo\s*luận|trao\s*đổi|thống\s*nhất\s*(?:ý\s*kiến|phương\s*án|cách\s*giải|kết\s*quả|câu\s*trả\s*lời)|suy\s*nghĩ|tìm\s*hiểu|nghiên\s*cứu|làm\s*bài(?:\s*tập)?\s*(?:vào\s*vở|cá\s*nhân|nhóm|cặp\s*đôi)?|vận\s*dụng\s*kiến\s*thức.*?(?:làm\s*bài|giải\s*bài|hoàn\s*thành)|tự\s*giác\s*(?:làm\s*bài|thực\s*hiện|nghiên\s*cứu)|chủ\s*động\s*(?:làm|thảo\s*luận|giải|tìm)|viết\s*(?:câu\s*trả\s*lời|lời\s*giải|bài\s*làm)?\s*vào\s*(?:vở|phiếu|bảng\s*nhóm)|hoàn\s*thiện\s*(?:nhiệm\s*vụ|bài\s*làm|phiếu\s*học\s*tập|bài\s*vào\s*vở)|quan\s*sát|hỗ\s*trợ|bao\s*quát|trình\s*bày|lên\s*bảng|báo\s*cáo|chia\s*sẻ\s*(?:kết\s*quả|bài\s*làm|ý\s*kiến)|theo\s*dõi|đối\s*chiếu|nhận\s*xét|bổ\s*sung|phản\s*biện|góp\s*ý|chữa\s*bài|chốt|tổng\s*kết|chuẩn\s*hóa|ghi\s*nhớ|nắm\s*vững|khắc\s*sâu|tiếp\s*thu|lĩnh\s*hội|rút\s*ra\s*bài\s*học|ghi\s*(?:chép|bài|kiến\s*thức(?:\s*vào\s*vở)?))/i.test(clean);

  if (!hasProceduralVerb && /hoàn\s*thành\s*(?:các\s*)?bài\s*tập|bài\s*làm\s*hoàn\s*chỉnh|đáp\s*án\s*(?:và\s*)?lời\s*giải/i.test(clean)) {
    return null;
  }

  const startsWithActor = /^(?:GV|Giáo\s*viên|HS|Học\s*sinh|Cả\s*lớp|Các\s*em|Các\s*nhóm|Các\s*thành\s*viên(?:\s*(?:trong\s*)?nhóm)?|Thành\s*viên(?:\s*(?:trong\s*)?nhóm)?|Từng\s*thành\s*viên|Nhóm(?:\s*(?:HS|học\s*sinh|\d+))?|Đại\s*diện(?:\s*(?:các\s*)?(?:HS|nhóm|học\s*sinh))?|Từng\s*HS|Mỗi\s*(?:HS|học\s*sinh|nhóm|thành\s*viên)|Một\s*số\s*(?:HS|học\s*sinh)|[1-9]\s*[-–]\s*[1-9]\s*(?:HS|học\s*sinh|em)|Các\s*bạn(?:\s*khác)?|(?:HS|Học\s*sinh|Những\s*HS)\s*khác)\b/i.test(clean);
  if (!startsWithActor) return null;

  const colonIdx = clean.indexOf(':');
  if (colonIdx > 0 && colonIdx < clean.length - 5) {
    const afterColon = clean.slice(colonIdx + 1).trim();
    const beforeColon = clean.slice(0, colonIdx).trim();
    if (/^(?:Đại\s*diện|Nhóm|HS|Học\s*sinh)/i.test(beforeColon) &&
        !/(?:tiếp\s*nhận|nhận\s*nhiệm\s*vụ|thực\s*hiện|thảo\s*luận|làm\s*việc|trình\s*bày\s*bảng|theo\s*dõi|nhận\s*xét|ghi\s*nhớ)/i.test(afterColon)) {
      return null;
    }
  }

  if (/(?:tiếp\s*nhận\s*nhiệm\s*vụ|nhận\s*nhiệm\s*vụ|chú\s*ý\s*lắng\s*nghe|lắng\s*nghe\s*(?:GV\s*)?(?:giao|hướng\s*dẫn|phổ\s*biến)|đọc\s*(?:kĩ\s*|kỹ\s*)?(?:yêu\s*cầu|đề\s*bài|nhiệm\s*vụ)|giao\s*nhiệm\s*vụ|chuyển\s*giao\s*nhiệm\s*vụ|phổ\s*biến\s*nhiệm\s*vụ)/i.test(clean)) {
    return 1;
  }
  if (/^(?:GV|Giáo\s*viên)\b.*?(?:nhận\s*xét|đánh\s*giá|chốt|tổng\s*kết|chuẩn\s*hóa|chữa\s*bài|kết\s*luận|khẳng\s*định)/i.test(clean) ||
      /(?:ghi\s*nhớ|nắm\s*vững|khắc\s*sâu|tiếp\s*thu|lĩnh\s*hội|rút\s*ra\s*bài\s*học|lắng\s*nghe.*?(?:ghi\s*bài|sửa\s*bài|tiếp\s*thu|kết\s*luận)|ghi\s*(?:chép|bài|kiến\s*thức)\s*(?:vào\s*vở)?|sửa\s*bài\s*vào\s*vở|hoàn\s*thiện\s*bài\s*vào\s*vở)/i.test(clean)) {
    return 4;
  }
  if (/(?:thực\s*hiện\s*(?:cá\s*nhân|nhóm|cặp\s*đôi|nhiệm\s*vụ|HĐ\s*\d*|hoạt\s*động|yêu\s*cầu)|tích\s*cực\s*(?:giải|làm|tham\s*gia|thảo\s*luận|suy\s*nghĩ|thực\s*hiện|nghiên\s*cứu)|(?<!phương\s*pháp\s*)giải\s*(?:các\s*)?bài(?:\s*tập)?(?:\s*theo\s*yêu\s*cầu)?|làm\s*việc\s*(?:cá\s*nhân|nhóm|cặp\s*đôi)|hoạt\s*động\s*(?:cá\s*nhân|nhóm|cặp\s*đôi)|thảo\s*luận|trao\s*đổi|thống\s*nhất\s*(?:ý\s*kiến|phương\s*án|cách\s*giải|kết\s*quả|câu\s*trả\s*lời)|suy\s*nghĩ|tìm\s*hiểu|làm\s*bài(?:\s*tập)?(?:\s*vào\s*vở|\s*cá\s*nhân|\s*nhóm|\s*theo\s*yêu\s*cầu)?|hoàn\s*thiện\s*(?:nhiệm\s*vụ|bài\s*làm|phiếu\s*học\s*tập)|nghiên\s*cứu\s*(?:SGK|tài\s*liệu)|đọc\s*(?:SGK|thông\s*tin|mục)|vận\s*dụng\s*kiến\s*thức.*?(?:làm\s*bài|giải\s*bài|hoàn\s*thành)|tự\s*giác\s*(?:làm\s*bài|thực\s*hiện)|chủ\s*động\s*(?:làm|thảo\s*luận|giải|tìm)|viết\s*(?:câu\s*trả\s*lời|lời\s*giải|bài\s*làm)?\s*vào\s*(?:vở|phiếu|bảng\s*nhóm)|quan\s*sát[,\s]+(?:bao\s*quát|hỗ\s*trợ|nhắc\s*nhở|hướng\s*dẫn))/i.test(clean)) {
    return 2;
  }
  if (/(?:trình\s*bày(?:\s*(?:bảng|lên\s*bảng|kết\s*quả|trước\s*lớp|sản\s*phẩm))?|lên\s*bảng(?:\s*(?:chữa|làm|trình\s*bày|viết))?|báo\s*cáo(?:\s*(?:kết\s*quả|sản\s*phẩm|bài\s*làm))?|chia\s*sẻ\s*(?:kết\s*quả|bài\s*làm|ý\s*kiến)|theo\s*dõi(?:\s*và\s*đối\s*chiếu|\s*bài\s*làm|,\s*nhận\s*xét)?|đối\s*chiếu\s*bài\s*làm|nhận\s*xét[,\s]+(?:bổ\s*sung|góp\s*ý|chữa\s*bài|phản\s*biện)|phản\s*biện|góp\s*ý\s*cho\s*bạn|đặt\s*câu\s*hỏi\s*(?:tranh\s*luận|phản\s*biện)|(?:phát\s*biểu|trả\s*lời)\s*(?:câu\s*hỏi|ý\s*kiến|miệng)?\.?$)/i.test(clean)) {
    return 3;
  }
  if (/(?:bấm\s*chuông|giơ\s*tay|chia\s*nhóm|nhận\s*phiếu\s*học\s*tập|nộp\s*sản\s*phẩm|nộp\s*phiếu)/i.test(clean)) {
    return 2;
  }
  return null;
};

const insertProceduralActionIntoCol1 = (col1: string[], actionLine: string, stepNum: 1 | 2 | 3 | 4) => {
  const normalizedBullet = actionLine.trim().startsWith('-') || actionLine.trim().startsWith('+')
    ? actionLine.trim()
    : `- ${actionLine.trim().replace(/^[\*\-\+•\s]+/, '')}`;
  const coreNorm = normalizedBullet.toLowerCase().replace(/^[\-\+•\*\s]+/, '').replace(/[.\s]+$/, '');

  const stepIdx = col1.findIndex(item => new RegExp(`Bước\\s*${stepNum}\\b`, 'i').test(item));
  if (stepIdx !== -1) {
    if (col1[stepIdx].toLowerCase().includes(coreNorm)) return;
    let insertAt = stepIdx + 1;
    while (insertAt < col1.length && !/Bước\s*[1-4]\b/i.test(col1[insertAt])) {
      if (col1[insertAt].toLowerCase().includes(coreNorm)) return;
      insertAt++;
    }
    col1.splice(insertAt, 0, normalizedBullet);
  } else {
    if (!col1.some(item => item.toLowerCase().includes(coreNorm))) {
      col1.push(normalizedBullet);
    }
  }
};

/**
 * Chuẩn hóa 1 dòng tích hợp để đứng gọn bằng 1 dấu * ở đầu dòng, không dính thẻ HTML hay dấu * dư ở cuối
 */
export const normalizeIntegrationLine = (rawLine: string): string => {
  const clean = rawLine
    .replace(/<\/?(?:span|font|u)[^>]*>/gi, '')
    .replace(/^[\s\-\+•\*_]+/, '')
    .replace(/[\*\s]+$/, '')
    .trim();
  if (!clean) return '';
  return `*${clean}`;
};

export const isIntegrationLine = (text: string): boolean => {
  if (!text) return false;
  if (text.trim().startsWith('|')) return false;
  const trimmed = text.replace(/<[^>]+>/g, ' ').replace(/\*\*/g, '').trim();
  if (!trimmed) return false;
  if (/^[\*\-\+•\s#_]*(?:Phần|Chương|Bài\s*\d+|[I|V|X]+\.|\d+\.\s*(?:Kiến\s*thức|Năng\s*lực|Phẩm\s*chất|Thiết\s*bị|Tiến\s*trình|Hoạt\s*động|Giáo\s*viên|Học\s*sinh|Ôn\s*tập|Bài\s*tập|Chuẩn\s*bị)|Hoạt\s*động\s*\d+|Hướng\s*dẫn\s*(?:về\s*nhà|tự\s*học)|Bước\s*[1-4]|HĐ\s*\d+|Ví\s*dụ|Luyện\s*tập|Vận\s*dụng|Bài\s*\d+|Câu\s*\d+|Quy\s*tắc|Kết\s*luận|Nhận\s*xét|Chú\s*ý|[a-d]\)\s*(?:Mục\s*tiêu|Nội\s*dung|Sản\s*phẩm|Tổ\s*chức)|[a-b]\)\s*Năng\s*lực\s*(?:đặc\s*thù|chung))/i.test(trimmed)) {
    return false;
  }
  if (/^[ \t]*[\*\-\+•]*(?:[c-e]\)\s*)?(?:Năng\s*lực\s*số|Năng\s*lực\s*AI|Năng\s*lực\s*trí\s*tuệ\s*nhân\s*tạo|Giáo\s*dục\s*STEM|GDQP|Lồng\s*ghép\s*GDQP)/i.test(trimmed)) return true;
  if (/^[ \t]*[\*\-\+•]*Tích\s*hợp\b/i.test(trimmed)) return true;
  if (/^[ \t]*[\*\-\+•]*(?:ATM\s*[1-8]\b(?:\s*[-–—:]|\s)|An\s*toàn\s*mạng\s*(?:\(|:|[-–—]))/i.test(trimmed)) return true;
  if (/^[ \t]*[\*\-\+•]*(?:HS|Học\s*sinh)\s*khuyết\s*tật/i.test(trimmed)) return true;
  if (/^[ \t]*[\*\-\+•]*(?:GV\s*(?:hướng\s*dẫn|giới\s*thiệu|yêu\s*cầu)|HS\s*(?:sử\s*dụng|thực\s*hành|thao\s*tác)).*?(?:Google\s*Sheets|Excel|GeoGebra|ChatGPT|Copilot|AI|công\s*cụ\s*số|phần\s*mềm)/i.test(trimmed)) return true;
  return false;
};

export const isActivityIntegrationToCol1 = (rawLine: string): boolean => {
  if (!rawLine) return false;
  if (rawLine.trim().startsWith('|')) return false;
  const plain = rawLine.replace(/<[^>]+>/g, ' ').replace(/\*\*/g, '').trim();
  if (!plain) return false;
  if (/^[\s\-\+•\*]*(?:Tích\s*hợp\b|Lồng\s*ghép\s*GDQP|ATM\s*[1-8]\b(?:\s*[-–—:]|\s)|An\s*toàn\s*mạng\s*(?:\(|:|[-–—])|(?:HS|Học\s*sinh)\s*khuyết\s*tật\b)/i.test(plain)) {
    return true;
  }
  if (/\(\s*(?:Mã\s*chỉ\s*báo|\d+\.\d+\.(?:TC|NC)[1-9][a-z]|AI_\d|NLS_|GDQP_)/i.test(plain) &&
      !/^(?:\d+\.\s*[A-ZÀ-Ỹ]|Bài|Ví\s*dụ|Luyện\s*tập|Vận\s*dụng|Câu|HĐ\s*\d)/i.test(plain)) {
    return true;
  }
  return false;
};

const insertIntegrationActionIntoCol1 = (col1: string[], rawLine: string) => {
  const normalized = normalizeIntegrationLine(rawLine);
  if (!normalized) return;
  const coreNorm = normalized.toLowerCase().replace(/^[\*\-\+•\s]+/, '').replace(/[.\s]+$/, '');
  if (col1.some(item => item.toLowerCase().replace(/<[^>]+>/g, '').includes(coreNorm))) {
    return;
  }

  let targetStep: 1 | 2 | 3 | 4 = 2;
  if (/STEM|vận\s*dụng\s*sáng\s*tạo|thiết\s*kế\s*sản\s*phẩm|báo\s*cáo|thuyết\s*trình/i.test(normalized)) {
    targetStep = 3;
  } else if (/chuyển\s*giao|giao\s*nhiệm\s*vụ|khởi\s*động/i.test(normalized)) {
    targetStep = 1;
  } else if (/kết\s*luận|tổng\s*kết|ghi\s*nhớ|củng\s*cố/i.test(normalized)) {
    targetStep = 4;
  }

  const stepIdx = col1.findIndex(item => new RegExp(`Bước\\s*${targetStep}\\b`, 'i').test(item));
  if (stepIdx !== -1) {
    let insertAt = stepIdx + 1;
    while (insertAt < col1.length && !/Bước\s*[1-4]\b/i.test(col1[insertAt])) {
      insertAt++;
    }
    col1.splice(insertAt, 0, normalized);
  } else {
    col1.push(normalized);
  }
};

/**
 * Đảm bảo trong mỗi bài tập / đề mục ở Cột 2 (Ví dụ, Luyện tập, Vận dụng, Bài 9.7, 9.8, 9.9, 9.10...),
 * hình vẽ minh họa luôn đứng TRƯỚC (ngay dưới tiêu đề bài tập), rồi mới đến lời giải / đáp án BÊN DƯỚI.
 */
export const reorderCol2ExerciseImagesFirst = (lines: string[]): string[] => {
  if (!lines || lines.length < 2) return lines;
  const EX_HEADING_RE = /^(?:\*\*)?(?:Bài\s*(?:tập\s*)?\d+(?:\.\d+)?|Ví\s*dụ(?:\s*\d+|\s*về\b)|Luyện\s*tập(?:\s*\d+|\b)|Thực\s*hành(?:\s*\d+|\b)|Vận\s*dụng(?:\s*\d+|\b)|Thử\s*thách(?:\s*nhỏ)?|HĐ\s*\d+|Câu\s*(?:hỏi\s*(?:phụ\s*)?)?\d+)(?:\s*[:.\(\-\*]|\s*$)/i;

  const sections: string[][] = [];
  let current: string[] = [];

  for (const ln of lines) {
    const plainHead = ln.replace(/^[\*\-\+•\s]+/, '').trim();
    if (EX_HEADING_RE.test(plainHead) && current.length > 0) {
      sections.push(current);
      current = [ln];
    } else {
      current.push(ln);
    }
  }
  if (current.length > 0) sections.push(current);

  const reordered: string[] = [];
  for (const sec of sections) {
    const headPlain = sec[0].replace(/^[\*\-\+•\s]+/, '').trim();
    if (sec.length < 2 || !EX_HEADING_RE.test(headPlain) || sec.some(l => /<table\b|data-pictogram/i.test(l))) {
      reordered.push(...sec);
      continue;
    }

    const bodyLines = sec.slice(1);
    const extractedImgs: string[] = [];
    const cleanedBody: string[] = [];
    let hasInlineDrawingNarrative = false;

    for (const bLine of bodyLines) {
      if (/(?:hình\s*minh\s*họa|vẽ\s*(?:tam\s*giác|\$\\Delta|hình))/i.test(bLine)) {
        hasInlineDrawingNarrative = true;
      }
      const lineImgs: string[] = [];
      const stripped = bLine
        .replace(IMAGE_TAG_REGEX, (m) => {
          if (isImageTag(m)) {
            lineImgs.push(m.trim());
            return '';
          }
          return m;
        })
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (lineImgs.length > 0) extractedImgs.push(...lineImgs);
      if (stripped) cleanedBody.push(stripped);
    }

    if (extractedImgs.length === 0 || cleanedBody.length === 0 || (extractedImgs.length >= 2 && hasInlineDrawingNarrative)) {
      reordered.push(...sec);
      continue;
    }

    reordered.push(sec[0], ...extractedImgs, ...cleanedBody);
  }

  return reordered;
};

/**
 * Quét hai ô (Cột 1 | Cột 2) để kéo toàn bộ bước, hành động HS/GV và nội dung tích hợp sót ở Cột 2 về Cột 1 & chuẩn hóa đề mục in đậm Cột 2.
 */
export const relocateAndSanitizeActivityCells = (
  col1Text: string,
  col2Text: string
): { col1Text: string; col2Text: string } => {
  const splitCellSegments = (raw: string): string[] => {
    if (!raw || !raw.trim()) return [];
    const tableBlocks: string[] = [];
    const masked = raw.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (m) => {
      const idx = tableBlocks.length;
      tableBlocks.push(m);
      return `<br>\uE002TBL${idx}\uE003<br>`;
    });
    return splitMergedStepsInCell(masked)
      .split(/<br\s*\/?>|\r?\n/gi)
      .map((p) => p.replace(/\uE002TBL(\d+)\uE003/g, (_m, i) => tableBlocks[Number(i)] || '').trim())
      .filter(Boolean);
  };

  const col1Lines = splitCellSegments(col1Text).map((l) => {
    if (isStepLine(l)) return normalizeStepFormatting(l);
    if (isActivityIntegrationToCol1(l) || isIntegrationLine(l)) return normalizeIntegrationLine(l);
    return repairLineBoldDelimiters(l);
  }).filter(Boolean);
  const col2RawLines = splitCellSegments(col2Text);
  const keptCol2Lines: string[] = [];
  const relocatedActions: Array<{ line: string; step: 1 | 2 | 3 | 4 }> = [];
  const relocatedIntegrations: string[] = [];

  for (const sp of col2RawLines) {
    if (isStepLine(sp)) {
      col1Lines.push(normalizeStepFormatting(sp));
    } else if (isActivityIntegrationToCol1(sp) || isIntegrationLine(sp)) {
      relocatedIntegrations.push(sp);
    } else {
      const actionStep = classifyProceduralCol1Action(sp);
      if (actionStep !== null) {
        relocatedActions.push({ line: sp, step: actionStep });
      } else {
        keptCol2Lines.push(formatCol2HeadingBold(sp));
      }
    }
  }

  for (const rel of relocatedActions) {
    insertProceduralActionIntoCol1(col1Lines, rel.line, rel.step);
  }
  for (const intLine of relocatedIntegrations) {
    insertIntegrationActionIntoCol1(col1Lines, intLine);
  }

  if (keptCol2Lines.length === 0) {
    keptCol2Lines.push(
      "- Bài làm, câu trả lời, sản phẩm học tập hoàn chỉnh.",
      "- Lời giải, đáp án chi tiết các bài tập / hoạt động."
    );
  }

  const finalCol2Lines = reorderCol2ExerciseImagesFirst(keptCol2Lines);

  return {
    col1Text: col1Lines.join('<br>'),
    col2Text: finalCol2Lines.join('<br>')
  };
};

// Helper to check if a line is an Activity header
export const isActivityHeader = (line: string): boolean => {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('|') && trimmed.endsWith('|')) return false;
  if (/^[\-\+•]\s+/.test(trimmed)) return false;
  const clean = trimmed
    .replace(/^#+\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^[\*\s]+|[\*\s]+$/g, '')
    .trim();
  if (clean.length > 140) return false;
  if (/^Hoạt\s*động\s*(?:của\s*(?:giáo\s*viên|gv|học\s*sinh|hs)|giáo\s*dục|trải\s*nghiệm|nhóm|cá\s*nhân|cặp\s*đôi|học\s*tập|dạy\s*học|nào|này|trên|dưới)/i.test(clean)) return false;
  if (/^(?:Vận\s*dụng|Luyện\s*tập|Khởi\s*động)\s+(?:được|kiến\s*thức|kĩ\s*năng|kỹ\s*năng|vào|các|bài|để|những|thực\s*tiễn)/i.test(clean)) return false;
  return /^(?:\d+[\.\)]\s*)?Hoạt\s*động\s*(?:\d+(?:\.\d+)?|[1-4]\b|Khởi\s*động|Hình\s*thành|Luyện\s*tập|Vận\s*dụng|Mở\s*đầu)/i.test(clean);
};

// Helper to check if a line is the start of Section IV or Homework section
export const isSectionEnd = (line: string): boolean => {
  const trimmed = line.trim();
  if (!trimmed) return false;
  const clean = trimmed
    .replace(/^#+\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .trim();
  return (
    /^\*?\s*Hướng\s*dẫn\s*(?:về\s*nhà|học\s*ở\s*nhà|tự\s*học)/i.test(clean) ||
    /^(?:IV|4)\s*[\.\)]\s*(?:HƯỚNG|Hướng|DẶN|Dặn|PHỤ|Phụ)/i.test(clean) ||
    /^(?:Dặn\s*dò|Giao\s*bài\s*về\s*nhà)/i.test(clean)
  );
};

/**
 * Repairs broken markdown table lines where linebreaks inside cells caused
 * integration text or steps to fall outside the table or duplicate table headers.
 */
export const repairBrokenTableInBlock = (block: string): string => {
  const lines = block.split('\n');
  const dIndex = lines.findIndex(l => 
    /(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình)/i.test(l) ||
    /^\|\s*(?:Hoạt\s*động\s*của|Tổ\s*chức\s*thực\s*hiện)/i.test(l.trim())
  );
  
  if (dIndex === -1) return block;

  const rawPreLines = lines.slice(0, dIndex);
  const preIntegrationLines: string[] = [];
  // Bỏ hoàn toàn các dòng c) Sản phẩm hoặc d) Tổ chức thực hiện trước bảng, và kéo dòng tích hợp (nếu lỡ đặt ở c) Sản phẩm) vào Cột 1
  const cleanPreLines = rawPreLines.filter(l => {
    const tr = l.trim();
    if (/(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình)/i.test(tr)) {
      return false;
    }
    if (isActivityIntegrationToCol1(tr) || isIntegrationLine(tr)) {
      preIntegrationLines.push(tr);
      return false;
    }
    return true;
  });

  const postLines = lines.slice(dIndex);

  // Collect all step / teacher / student actions (Col 1: Tổ chức thực hiện) and solutions / products (Col 2: Sản phẩm)
  const col1Items: string[] = [];
  const col2Items: string[] = [];

  // Thu hồi nội dung lời giải/sản phẩm nếu c) Sản phẩm cũ có ghi trực tiếp sau dấu hai chấm
  rawPreLines.forEach(l => {
    if (/(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Kết\s*quả)/i.test(l)) {
      const inlineContent = l.replace(/^(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Kết\s*quả)[^:]*:?\s*(?:\*\*)?/i, '').trim();
      if (inlineContent) {
        if (isActivityIntegrationToCol1(inlineContent) || isIntegrationLine(inlineContent)) {
          insertIntegrationActionIntoCol1(col1Items, inlineContent);
        } else {
          col2Items.push(inlineContent);
        }
      }
    }
  });

  let isInsideTable = false;

  for (let i = 0; i < postLines.length; i++) {
    const raw = postLines[i];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    // Check if line is a table header or separator line
    if (/^\|\s*(?:Hoạt\s*động\s*của\s*(?:giáo\s*viên|gv)|Tổ\s*chức\s*thực\s*hiện)[^|]*\|\s*(?:Kết\s*quả|Sản\s*phẩm)[^|]*\|/i.test(trimmed)) {
      isInsideTable = true;
      continue;
    }
    if (/^\|\s*:?---+\s*\|\s*:?---+\s*\|/.test(trimmed)) {
      isInsideTable = true;
      continue;
    }

    // If it's a table row with 2 columns: | col1 | col2 |
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
      const parts = trimmed.slice(1, -1).split('|');
      if (parts.length >= 2) {
        let c1 = parts[0].trim();
        let c2 = parts.slice(1).join('|').trim();

        // Trích xuất tranh ảnh, hình vẽ ra khỏi Cột 1 và chuyển sang Cột 2 (Sản phẩm)
        const extractedImgs: string[] = [];
        c1 = c1.replace(IMAGE_TAG_REGEX, (m) => {
          if (isImageTag(m)) {
            extractedImgs.push(m.trim());
            return '';
          }
          return m;
        }).replace(/(?:<br\s*\/?>\s*)+/gi, '<br>').replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi, '').trim();

        if (extractedImgs.length > 0) {
          const imgBlock = extractedImgs.join('<br>');
          c2 = c2 ? `${imgBlock}<br>${c2}` : imgBlock;
        }

        if (c1 && !c1.startsWith(':---')) {
          splitMergedStepsInCell(c1).split(/<br\s*\/?>|\r?\n/gi).map(p => p.trim()).filter(Boolean).forEach(lp => {
            col1Items.push(isStepLine(lp) ? normalizeStepFormatting(lp) : lp);
          });
        }
        if (c2 && !c2.startsWith(':---')) {
          const rightParts = splitMergedStepsInCell(c2).split(/<br\s*\/?>|\r?\n/gi).map(p => p.trim()).filter(Boolean);
          let movingToCol1 = false;
          for (const rp of rightParts) {
            if (isStepLine(rp)) {
              movingToCol1 = true;
              col1Items.push(normalizeStepFormatting(rp));
            } else if (isActivityIntegrationToCol1(rp) || isIntegrationLine(rp)) {
              insertIntegrationActionIntoCol1(col1Items, rp);
            } else {
              const actionStep = classifyProceduralCol1Action(rp);
              if (actionStep !== null) {
                insertProceduralActionIntoCol1(col1Items, rp, actionStep);
              } else if (movingToCol1 && /^(?:GV|Giáo\s*viên|HS|Học\s*sinh|\*?Tích\s*hợp)/i.test(rp.replace(/<[^>]+>/g, '').replace(/^[\*\-\+•\s]+/, ''))) {
                col1Items.push(rp);
              } else {
                movingToCol1 = false;
                col2Items.push(rp);
              }
            }
          }
        }
        continue;
      }
    }

    // Bỏ qua nếu dòng này là c) Sản phẩm hoặc d) Tổ chức thực hiện bị rơi ra
    if (/^(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình)/i.test(trimmed)) {
      const inlineContent = trimmed.replace(/^(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện)[^:]*:?\s*(?:\*\*)?/i, '').trim();
      if (inlineContent) {
        if (/Sản\s*phẩm/i.test(trimmed) && !isActivityIntegrationToCol1(inlineContent) && !isIntegrationLine(inlineContent)) {
          col2Items.push(inlineContent);
        } else {
          col1Items.push(inlineContent);
        }
      }
      continue;
    }

    // If it's loose text that fell out of table due to real newlines
    // Các bức tranh, hình vẽ học liệu [HINHANHGOC_...] chuyển sang Cột 2 (Sản phẩm)
    if (isImageTag(trimmed)) {
      col2Items.push(trimmed);
    } else if (/^(?:-\s*)?(?:HS\s*khuyết\s*tật|HSKT|Tích\s*hợp|Bước\s*[1-4]|GV|HS|Giáo\s*viên|Học\s*sinh|Nhiệm\s*vụ|Yêu\s*cầu|Bài\s*tập\s*\d+|Bài\s*\d+|Câu\s*\d+|Ví\s*dụ\s*\d+|Luyện\s*tập\s*\d+|Vận\s*dụng\s*\d+)/i.test(trimmed) || trimmed.startsWith('<span') || trimmed.endsWith('</span>')) {
      // If it explicitly says Lời giải or Đáp án, put in Col 2
      if (/^(?:Lời\s*giải|Đáp\s*án|Hướng\s*dẫn\s*giải)\s*:/i.test(trimmed)) {
        col2Items.push(trimmed);
      } else if (isStepLine(trimmed)) {
        splitMergedStepsInCell(trimmed).split(/<br\s*\/?>|\r?\n/gi).map(p => p.trim()).filter(Boolean).forEach(sp => {
          col1Items.push(isStepLine(sp) ? normalizeStepFormatting(sp) : sp);
        });
      } else {
        col1Items.push(trimmed);
      }
    } else if (/^(?:Lời\s*giải|Đáp\s*án|Hướng\s*dẫn\s*giải|Kết\s*quả\s*bài)/i.test(trimmed)) {
      col2Items.push(trimmed);
    } else {
      col1Items.push(trimmed);
    }
  }

  // Chuyển toàn bộ tranh ảnh, hình vẽ còn sót ở Cột 1 sang Cột 2
  const looseExtractedCol1: string[] = [];
  const safeCol1Items: string[] = [];
  col1Items.forEach(item => {
    const cleaned = item.replace(IMAGE_TAG_REGEX, (m) => {
      if (isImageTag(m)) {
        looseExtractedCol1.push(m.trim());
        return '';
      }
      return m;
    }).replace(/(?:<br\s*\/?>\s*)+/gi, '<br>').trim();
    if (cleaned) safeCol1Items.push(cleaned);
  });
  if (looseExtractedCol1.length > 0) {
    col2Items.unshift(...looseExtractedCol1);
  }

  // Kéo mọi hành động tổ chức HS/GV và nội dung tích hợp sót lại ở Cột 2 về Cột 1
  const sweptCol2: string[] = [];
  for (const item of col2Items) {
    if (isActivityIntegrationToCol1(item) || isIntegrationLine(item)) {
      insertIntegrationActionIntoCol1(safeCol1Items, item);
      continue;
    }
    const actionStep = classifyProceduralCol1Action(item);
    if (actionStep !== null) {
      insertProceduralActionIntoCol1(safeCol1Items, item, actionStep);
    } else {
      sweptCol2.push(formatCol2HeadingBold(item));
    }
  }
  col2Items.length = 0;
  col2Items.push(...reorderCol2ExerciseImagesFirst(sweptCol2));

  for (const preInt of preIntegrationLines) {
    insertIntegrationActionIntoCol1(safeCol1Items, preInt);
  }

  // If nothing collected in table, return original
  if (safeCol1Items.length === 0 && col2Items.length === 0) {
    return block;
  }

  // Format cell 1 and cell 2 cleanly with <br>
  const formatCell = (arr: string[]): string => {
    return arr
      .map(item => item.trim())
      .filter(Boolean)
      .join('<br>')
      .replace(/\r?\n/g, '<br>')
      .replace(/\|/g, '\\|');
  };

  const finalCol1 = formatCell(safeCol1Items) || '* **Bước 1: Chuyển giao nhiệm vụ:** GV giao nhiệm vụ cho HS.<br>* **Bước 2: Thực hiện nhiệm vụ:** HS làm việc cá nhân/nhóm.<br>* **Bước 3: Báo cáo, thảo luận:** HS báo cáo kết quả.<br>* **Bước 4: Kết luận, nhận định:** GV chuẩn hóa kiến thức.';
  const finalCol2 = formatCell(col2Items) || '- Bài làm, câu trả lời, sản phẩm học tập hoàn chỉnh.<br>- Lời giải, đáp án chi tiết các bài tập / hoạt động.';

  const tableMarkdown = `| Tổ chức thực hiện | Sản phẩm |\n| :--- | :--- |\n| ${finalCol1} | ${finalCol2} |`;

  return `${cleanPreLines.join('\n').trim()}\n\n${tableMarkdown}`;
};

/**
 * Converts an activity block that is outside the table into a standard 2-column table.
 */
export const convertActivityBlockToTable = (activityBlock: string): string => {
  // If block contains broken table lines or split tables, repair and merge it
  if (/\|[^\n]*\|/i.test(activityBlock) && (/(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình)/i.test(activityBlock) || /\|\s*(?:Hoạt\s*động\s*của|Tổ\s*chức\s*thực\s*hiện)[^|]*\|/i.test(activityBlock))) {
    return repairBrokenTableInBlock(activityBlock);
  }

  const lines = activityBlock.split('\n');
  if (lines.length === 0) return activityBlock;

  const headerLine = lines[0].trim();
  const restLines = lines.slice(1);

  let mucTieu: string[] = [];
  let noiDung: string[] = [];
  let toChuc: string[] = [];
  let sanPham: string[] = [];

  // State machine to parse a, b, c, d
  type SectionType = 'pre' | 'muctieu' | 'noidung' | 'tochuc' | 'sanpham';
  let currentSection: SectionType = 'pre';

  for (let i = 0; i < restLines.length; i++) {
    const raw = restLines[i];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    // Check section transitions
    if (/^(?:\*\*|\*|_)?a\s*[\)\.:\-]\s*(?:Mục\s*tiêu|Yêu\s*cầu)/i.test(trimmed)) {
      currentSection = 'muctieu';
      mucTieu.push(trimmed);
      continue;
    }
    if (/^(?:\*\*|\*|_)?b\s*[\)\.:\-]\s*(?:Nội\s*dung)/i.test(trimmed)) {
      currentSection = 'noidung';
      noiDung.push(trimmed);
      continue;
    }
    if (/^(?:\*\*|\*|_)?(?:c|d)\s*[\)\.:\-]\s*(?:Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình)/i.test(trimmed) ||
        /^(?:\*\*|\*|_)?Tổ\s*chức\s*thực\s*hiện\s*:?/i.test(trimmed)) {
      currentSection = 'tochuc';
      continue;
    }
    if (/^(?:\*\*|\*|_)?(?:c|d)\s*[\)\.:\-]\s*(?:Sản\s*phẩm|Kết\s*quả)/i.test(trimmed) ||
        /^(?:\*\*|\*|_)?Sản\s*phẩm\s*(?:học\s*tập)?\s*:?/i.test(trimmed)) {
      currentSection = 'sanpham';
      continue;
    }

    // Nội dung tích hợp trong hoạt động luôn đặt ở Cột 1 (Tổ chức thực hiện)
    if (currentSection !== 'muctieu' && (isActivityIntegrationToCol1(trimmed) || isIntegrationLine(trimmed))) {
      toChuc.push(trimmed);
      continue;
    }

    // Step indicators (Bước 1..4)
    if (isStepLine(trimmed)) {
      currentSection = 'tochuc';
      splitMergedStepsInCell(trimmed).split(/<br\s*\/?>|\r?\n/gi).map(p => p.trim()).filter(Boolean).forEach(sp => {
        toChuc.push(isStepLine(sp) ? normalizeStepFormatting(sp) : sp);
      });
      continue;
    }

    // Các bức tranh, hình vẽ học liệu chuyển sang mục sản phẩm
    if (isImageTag(trimmed)) {
      sanPham.push(trimmed);
      continue;
    }

    // Only switch to sanpham if line is explicitly a student solution or answer
    if (currentSection === 'tochuc' && /^(?:\*\*|\*|_)?(?:Lời\s*giải|Đáp\s*án|Hướng\s*dẫn\s*giải|Kết\s*quả\s*dự\s*kiến)\s*:/i.test(trimmed)) {
      currentSection = 'sanpham';
      sanPham.push(trimmed);
      continue;
    }

    // Append to current active section
    switch (currentSection) {
      case 'muctieu':
        mucTieu.push(trimmed);
        break;
      case 'noidung':
        noiDung.push(trimmed);
        break;
      case 'tochuc':
        toChuc.push(trimmed);
        break;
      case 'sanpham':
        sanPham.push(trimmed);
        break;
      default:
        // Before section a: could be general note or mục tiêu
        if (/mục\s*tiêu/i.test(trimmed)) {
          mucTieu.push(trimmed);
          currentSection = 'muctieu';
        } else {
          noiDung.push(trimmed);
        }
        break;
    }
  }

  const isLuyenTap = /Luyện\s*tập/i.test(headerLine);
  const isVanDung = /Vận\s*dụng/i.test(headerLine);

  // If toChuc is missing 4 steps, generate pedagogical 4 steps
  const hasStep1 = toChuc.some(l => /Bước\s*1/i.test(l));
  const hasStep2 = toChuc.some(l => /Bước\s*2/i.test(l));
  const hasStep3 = toChuc.some(l => /Bước\s*3/i.test(l));
  const hasStep4 = toChuc.some(l => /Bước\s*4/i.test(l));

  if (!hasStep1 || !hasStep2 || !hasStep3 || !hasStep4) {
    if (isLuyenTap) {
      toChuc = [
        "* **Bước 1: Chuyển giao nhiệm vụ:** GV giao các bài tập luyện tập trong SGK / phiếu học tập cho HS; yêu cầu HS làm việc cá nhân kết hợp thảo luận cặp đôi.",
        "* **Bước 2: Thực hiện nhiệm vụ:** HS làm bài tập vào vở ghi; GV quan sát, bao quát lớp, kịp thời phát hiện khó khăn để hỗ trợ, hướng dẫn HS.",
        "* **Bước 3: Báo cáo, thảo luận:** Đại diện HS lên bảng chữa bài / báo cáo kết quả; các HS khác theo dõi, nhận xét, đối chiếu bài làm.",
        "* **Bước 4: Kết luận, nhận định:** GV nhận xét thái độ làm việc, đánh giá kết quả, chuẩn hóa lời giải chi tiết và chốt phương pháp giải."
      ];
    } else if (isVanDung) {
      toChuc = [
        "* **Bước 1: Chuyển giao nhiệm vụ:** GV giao bài toán thực tiễn / nhiệm vụ tình huống / thử thách kiến thức cho HS thực hiện.",
        "* **Bước 2: Thực hiện nhiệm vụ:** HS vận dụng kiến thức bài học để nghiên cứu, trao đổi nhóm hoặc hoàn thiện nhiệm vụ ở lớp / tại nhà.",
        "* **Bước 3: Báo cáo, thảo luận:** HS nộp sản phẩm / đại diện trình bày phương án giải quyết vào tiết học tiếp theo; cả lớp cùng nhận xét, phản biện.",
        "* **Bước 4: Kết luận, nhận định:** GV nhận xét, đánh giá tinh thần tự học, khả năng vận dụng sáng tạo và tuyên dương các sản phẩm tốt."
      ];
    } else {
      toChuc = [
        "* **Bước 1: Chuyển giao nhiệm vụ:** GV phổ biến nhiệm vụ học tập rõ ràng, cụ thể cho học sinh.",
        "* **Bước 2: Thực hiện nhiệm vụ:** HS tích cực làm việc cá nhân / nhóm dưới sự hướng dẫn, quan sát của GV.",
        "* **Bước 3: Báo cáo, thảo luận:** Đại diện HS trình bày kết quả, các nhóm thảo luận, nhận xét và phản hồi.",
        "* **Bước 4: Kết luận, nhận định:** GV tổng kết, đánh giá quá trình học tập và chính xác hóa kiến thức."
      ];
    }
  }

    // If sanPham is empty, generate appropriate content based on type
  // Kéo mọi hành động tổ chức HS/GV và nội dung tích hợp sót ở sanPham về toChuc
  const filteredSanPham: string[] = [];
  for (const spItem of sanPham) {
    if (isActivityIntegrationToCol1(spItem) || isIntegrationLine(spItem)) {
      insertIntegrationActionIntoCol1(toChuc, spItem);
      continue;
    }
    const actionStep = classifyProceduralCol1Action(spItem);
    if (actionStep !== null) {
      insertProceduralActionIntoCol1(toChuc, spItem, actionStep);
    } else {
      filteredSanPham.push(formatCol2HeadingBold(spItem));
    }
  }
  sanPham = filteredSanPham;

  if (sanPham.length === 0) {
    if (isLuyenTap) {
      sanPham = [
        "- Bài làm hoàn chỉnh các bài tập luyện tập trong vở / phiếu học tập.",
        "- Đáp án và lời giải chi tiết, chuẩn xác của các bài tập trong SGK / phiếu bài tập."
      ];
    } else if (isVanDung) {
      sanPham = [
        "- Bài giải hoàn chỉnh cho bài toán thực tế / bài tập vận dụng được giao.",
        "- Sản phẩm học tập / phương án giải quyết vấn đề thực tiễn."
      ];
    } else {
      sanPham = [
        "- Câu trả lời, sản phẩm học tập hoặc kết quả kiến thức trọng tâm đạt được."
      ];
    }
  }

  // Chuyển toàn bộ tranh ảnh, hình vẽ trong toChuc sang sanPham
  const extractedImgsFromToChuc: string[] = [];
  toChuc = toChuc.map(line => {
    return line.replace(IMAGE_TAG_REGEX, (m) => {
      if (isImageTag(m)) {
        extractedImgsFromToChuc.push(m.trim());
        return '';
      }
      return m;
    }).replace(/(?:<br\s*\/?>\s*)+/gi, '<br>').trim();
  }).filter(Boolean);

  if (extractedImgsFromToChuc.length > 0) {
    sanPham.unshift(...extractedImgsFromToChuc);
  }

  // Helper to format text lines inside a single table cell (convert line breaks to <br>)
  const formatCellText = (arr: string[]): string => {
    return arr
      .map(line => line.trim())
      .filter(Boolean)
      .join('<br>')
      .replace(/\r?\n/g, '<br>')
      .replace(/\|/g, '\\|'); // escape pipe inside markdown cells
  };

  const toChucCell = formatCellText(toChuc);
  const sanPhamCell = formatCellText(sanPham);

  // Format mục tiêu, nội dung, sản phẩm, tổ chức thực hiện
  const mucTieuText = mucTieu.length > 0 
    ? mucTieu.join('\n') 
    : '**a) Mục tiêu:** Đạt được yêu cầu cần đạt của hoạt động.';
  const noiDungText = noiDung.length > 0 
    ? noiDung.join('\n') 
    : '**b) Nội dung:** Học sinh thực hiện các nhiệm vụ theo hướng dẫn của giáo viên.';
  
  return `${headerLine}\n${mucTieuText}\n${noiDungText}\n\n| Tổ chức thực hiện | Sản phẩm |\n| :--- | :--- |\n| ${toChucCell} | ${sanPhamCell} |`;
};

/**
 * Quét toàn bộ bảng 2 cột trong văn bản và chuyển tất cả các bức tranh, hình vẽ học liệu
 * từ Cột 1 (Tổ chức thực hiện / Tổ chức hoạt động) sang Cột 2 (Sản phẩm).
 */
export const moveImagesFromToChucToSanPham = (text: string): string => {
  if (!text) return text;

  const lines = text.split('\n');
  const result: string[] = [];

  let insideActivityTable = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Kiểm tra hàng bảng markdown 2 cột: | col1 | col2 |
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
      // Nhận diện tiêu đề bảng hoạt động 2 cột (Tổ chức thực hiện | Sản phẩm)
      if (/^\|\s*(?:Hoạt\s*động|Tổ\s*chức)[^|]*\|\s*(?:Kết\s*quả|Sản\s*phẩm)[^|]*\|/i.test(trimmed)) {
        insideActivityTable = true;
        result.push(line);
        continue;
      }
      if (/^\|\s*:?---+\s*\|\s*:?---+\s*\|/.test(trimmed)) {
        result.push(line);
        continue;
      }

      const parts = trimmed.slice(1, -1).split('|');
      const isActivityRow = insideActivityTable && /\b(?:Bước\s*[1-4]|GV|HS|Giáo\s*viên|Học\s*sinh|Tích\s*hợp|HS\s*khuyết\s*tật)\b/i.test(parts[0] || '');
      if (parts.length >= 2 && isActivityRow) {
        let c1 = parts[0];
        let c2 = parts.slice(1).join('|');

        // Tìm tất cả các thẻ tranh ảnh, hình vẽ trong Cột 1 (Tổ chức thực hiện)
        const extractedImgs: string[] = [];
        c1 = c1.replace(IMAGE_TAG_REGEX, (m) => {
          if (isImageTag(m)) {
            extractedImgs.push(m.trim());
            return '';
          }
          return m;
        });

        if (extractedImgs.length > 0) {
          // Làm sạch các thẻ <br> thừa trong Cột 1
          c1 = c1.replace(/(?:<br\s*\/?>\s*)+/gi, '<br>').replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi, '');
          const imgBlock = extractedImgs.join('<br>');
          const trimmedC2 = c2.trim();
          c2 = trimmedC2 ? ` ${imgBlock}<br>${trimmedC2} ` : ` ${imgBlock} `;
        }
        const relocatedRow = relocateAndSanitizeActivityCells(c1, c2);
        result.push(`| ${relocatedRow.col1Text} | ${relocatedRow.col2Text} |`);
        continue;
      }
      insideActivityTable = false;
    } else {
      insideActivityTable = false;
    }

    result.push(line);
  }

  return result.join('\n');
};

/**
 * Scans the entire lesson plan text and ensures every activity in Section III
 * is rendered in a 2-column table.
 */
export const ensureAllActivitiesInTwoColumnTable = (text: string): string => {
  if (!text) return text;

  const normalizedHtmlTables = text.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, match => match.replace(/\r?\n+/g, ' '));
  const lines = normalizedHtmlTables.split('\n');
  const resultLines: string[] = [];

  let inSectionIII = false;
  let currentActivityLines: string[] = [];
  let isCollectingActivity = false;
  const hasSectionIII = lines.some(l => isSectionIIIHeader(l));

  const flushActivity = () => {
    if (currentActivityLines.length > 0) {
      const block = currentActivityLines.join('\n');
      const converted = convertActivityBlockToTable(block);
      resultLines.push(converted);
      currentActivityLines = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Check if Section III starts
    if (/^(?:#+\s*)?(?:\*\*)?(?:III|3|[B-C])[\.\)]\s*(?:TIẾN\s*TRÌNH|Tiến\s*trình|CÁC\s*HOẠT\s*ĐỘNG|Các\s*hoạt\s*động)/i.test(trimmed)) {
      flushActivity();
      inSectionIII = true;
      resultLines.push(line);
      continue;
    }

    // Check if an activity starts (TUYỆT ĐỐI KHÔNG nhảy khung bảng trước "III. Tiến trình dạy học" nếu tài liệu có Phần III)
    if ((inSectionIII || !hasSectionIII) && isActivityHeader(trimmed)) {
      flushActivity();
      inSectionIII = true;
      isCollectingActivity = true;
      currentActivityLines.push(line);
      continue;
    }

    // Check if homework/conclusion or next Roman numeral starts
    if (isSectionEnd(trimmed) || (/^(?:#+\s*)?(?:\*\*)?(?:IV|V|VI)\s*[\.\)]/i.test(trimmed) && inSectionIII)) {
      flushActivity();
      inSectionIII = false;
      isCollectingActivity = false;
      resultLines.push(line);
      continue;
    }

    if (isCollectingActivity) {
      currentActivityLines.push(line);
    } else {
      resultLines.push(line);
    }
  }

  // Flush any trailing activity block
  flushActivity();

  return unwrapImageSolutionLayoutTables(moveImagesFromToChucToSanPham(resultLines.join('\n')));
};

export interface IntegrationFallbackConfig {
  integrateNLS?: boolean;
  integrateATM?: boolean;
  integrateAI?: boolean;
  integrateSTEM?: boolean;
  integrateGDQPAN?: boolean;
  integrateDisability?: boolean;
  fallbackNLSLine?: string;
  fallbackATMLine?: string;
  fallbackAILine?: string;
  fallbackSTEMLine?: string;
  fallbackGDQPANLine?: string;
  fallbackDisabilityLine?: string;
}

/**
 * Đảm bảo mọi nội dung tích hợp đã được chọn đều xuất hiện ở Cột 1 của Phần III (Tiến trình dạy học)
 * ngay cả khi AI quên lồng ghép vào các hoạt động trên giáo án dài.
 */
export const ensureRequiredIntegrationsInSectionIII = (
  text: string,
  cfg: IntegrationFallbackConfig
): string => {
  if (!text) return text;
  const sec3Match = text.match(/^(?:\*\*|#+\s*)?(?:III|3|[B-C])[\.\)]\s*(?:TIẾN\s*TRÌNH|CÁC\s*HOẠT\s*ĐỘNG)/mi);
  if (!sec3Match || sec3Match.index === undefined) return text;

  const sec1 = text.slice(0, sec3Match.index);
  const sec3 = text.slice(sec3Match.index);
  const missingLines: { kind: string; text: string; preferLast?: boolean }[] = [];

  const sec1NlsLine = sec1.match(/\b(\d\.\d\.(?:TC|NC)[1-9][a-z])\s*:\s*([^\n*]+)/i);
  const sec1AtmLine = sec1.match(/\b(ATM\s*[1-8]\s*[-–—]\s*\d\.\d\.[A-Za-z0-9]+)\s*:\s*([^\n*]+)/i);
  const sec1AiLine = sec1.match(/\[(AI_[A-Za-z0-9._-]+)\]\s*([^\n*]+)/i);

  if (cfg.integrateNLS && !/Tích\s*hợp\s*năng\s*lực\s*số|\d+\.\d+\.(?:TC|NC)[1-9][a-z]/i.test(sec3)) {
    const code = sec1NlsLine?.[1] || '';
    const desc = sec1NlsLine?.[2]?.trim() || 'GV hướng dẫn HS sử dụng công cụ số / phần mềm học tập trực quan để hỗ trợ giải quyết nhiệm vụ bài học';
    const line = cfg.fallbackNLSLine || `*Tích hợp năng lực số: ${desc.replace(/\.+$/, '')}.${code ? ` (Mã chỉ báo: ${code})` : ''}`;
    missingLines.push({ kind: 'NLS', text: normalizeIntegrationLine(line) });
  }
  if (cfg.integrateATM && !/ATM\s*[1-8]\b|An\s*toàn\s*mạng/i.test(sec3)) {
    const line = cfg.fallbackATMLine || (sec1AtmLine
      ? `*Tích hợp NLS - An toàn mạng (${sec1AtmLine[1].trim()}): Hướng dẫn HS ${sec1AtmLine[2].trim().replace(/\.+$/, '')}.`
      : `*Tích hợp NLS - An toàn mạng (ATM): Hướng dẫn HS khai thác, chia sẻ học liệu trực tuyến từ nguồn tin cậy, bảo mật thông tin và ứng xử văn minh trên không gian mạng.`);
    missingLines.push({ kind: 'ATM', text: normalizeIntegrationLine(line) });
  }
  if (cfg.integrateAI && !/Tích\s*hợp\s*năng\s*lực\s*AI|\bAI_[A-Za-z0-9]/i.test(sec3)) {
    const line = cfg.fallbackAILine || (sec1AiLine
      ? `*Tích hợp năng lực AI: GV tổ chức cho HS khai thác công cụ AI hỗ trợ học tập (${sec1AiLine[2].trim().replace(/\.+$/, '')}). (Mã chỉ báo: ${sec1AiLine[1]})`
      : `*Tích hợp năng lực AI: GV hướng dẫn HS sử dụng công cụ AI để gợi ý, kiểm chứng phương án giải quyết vấn đề và phản biện kết quả.`);
    missingLines.push({ kind: 'AI', text: normalizeIntegrationLine(line) });
  }
  if (cfg.integrateGDQPAN && !/Tích\s*hợp\s*(?:Lồng\s*ghép\s*)?GDQP/i.test(sec3)) {
    const line = cfg.fallbackGDQPANLine || `*Tích hợp Lồng ghép GDQP-AN: Giáo dục ý thức trách nhiệm công dân, tinh thần đoàn kết, kỷ luật và bảo vệ an ninh thông tin khi học tập, làm việc nhóm.`;
    missingLines.push({ kind: 'GDQP', text: normalizeIntegrationLine(line) });
  }
  if (cfg.integrateDisability && !/Tích\s*hợp\s*giáo\s*dục\s*hòa\s*nhập|HS\s*khuyết\s*tật/i.test(sec3)) {
    const line = cfg.fallbackDisabilityLine || `*Tích hợp giáo dục hòa nhập: GV giao nhiệm vụ vừa sức, tăng cường hướng dẫn trực quan và hỗ trợ bạn cùng bàn giúp HS khuyết tật hoàn thành yêu cầu cốt lõi.`;
    missingLines.push({ kind: 'HSKT', text: normalizeIntegrationLine(line) });
  }
  if (cfg.integrateSTEM && !/Tích\s*hợp\s*STEM/i.test(sec3)) {
    const line = cfg.fallbackSTEMLine || `*Tích hợp STEM: GV giao nhiệm vụ vận dụng kiến thức khoa học - công nghệ - kĩ thuật - toán học để thiết kế, giải quyết bài toán thực tiễn của bài học.`;
    missingLines.push({ kind: 'STEM', text: normalizeIntegrationLine(line), preferLast: true });
  }

  if (missingLines.length === 0) return text;

  const sec3Lines = sec3.split('\n');
  const tableRowIndices: number[] = [];
  for (let i = 0; i < sec3Lines.length; i++) {
    const tr = sec3Lines[i].trim();
    if (
      tr.startsWith('|') &&
      tr.endsWith('|') &&
      !/^\|\s*:?---+\s*\|/.test(tr) &&
      !/^\|\s*(?:Hoạt\s*động|Tổ\s*chức)[^|]*\|\s*(?:Kết\s*quả|Sản\s*phẩm)/i.test(tr) &&
      tr.split('|').length === 4
    ) {
      tableRowIndices.push(i);
    }
  }

  if (tableRowIndices.length > 0) {
    missingLines.forEach((item, idx) => {
      const targetPos = item.preferLast
        ? tableRowIndices[tableRowIndices.length - 1]
        : tableRowIndices[idx % tableRowIndices.length];
      const parts = sec3Lines[targetPos].split('|');
      const col1Segs = parts[1].split(/<br\s*\/?>/gi).map(s => s.trim()).filter(Boolean);
      insertIntegrationActionIntoCol1(col1Segs, item.text);
      sec3Lines[targetPos] = `| ${col1Segs.join('<br>')} | ${parts[2].trim()} |`;
    });
    return `${sec1}${sec3Lines.join('\n')}`;
  }

  const stepLineIndices: number[] = [];
  const tochucHeaderIndices: number[] = [];
  for (let i = 0; i < sec3Lines.length; i++) {
    const tr = sec3Lines[i].trim();
    if (/^\s*\*?\s*\*?\*?\s*Bước\s*[1-2]\s*:/i.test(tr)) {
      stepLineIndices.push(i);
    } else if (/^(?:\*\*)?d\)\s*Tổ\s*chức\s*thực\s*hiện:?/i.test(tr)) {
      tochucHeaderIndices.push(i);
    }
  }
  const noTableTargets = stepLineIndices.length > 0 ? stepLineIndices : tochucHeaderIndices;
  if (noTableTargets.length > 0) {
    const insertions = new Map<number, string[]>();
    missingLines.forEach((item, idx) => {
      const pos = item.preferLast
        ? noTableTargets[noTableTargets.length - 1]
        : noTableTargets[idx % noTableTargets.length];
      const arr = insertions.get(pos) || [];
      arr.push(item.text);
      insertions.set(pos, arr);
    });
    Array.from(insertions.entries())
      .sort((a, b) => b[0] - a[0])
      .forEach(([pos, arr]) => {
        sec3Lines.splice(pos + 1, 0, ...arr);
      });
    return `${sec1}${sec3Lines.join('\n')}`;
  }

  return text;
};

const splitMarkdownCellsRespectingMath = (line: string): string[] => {
  const cells: string[] = [];
  let cur = '';
  let inMath = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '$') inMath = !inMath;
    if (ch === '|' && !inMath) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  const trimmed = line.trim();
  if (trimmed.startsWith('|') && cells.length > 0 && cells[0] === '') cells.shift();
  if (trimmed.endsWith('|') && cells.length > 0 && cells[cells.length - 1] === '') cells.pop();
  return cells;
};

/**
 * Chuyển đổi toàn bộ các bảng hoạt động 2 cột (| Tổ chức thực hiện | Sản phẩm |
 * hoặc | Hoạt động của GV và HS | Kết quả hoạt động |) sang bố cục 1 luồng không chia cột (a, b, c, d),
 * đồng thời giữ nguyên 100% các bảng số liệu, bảng GT|KL, biểu đồ tranh và bảng đánh giá.
 */
export const convertTwoColumnActivityTablesToNoTable = (text: string): string => {
  if (!text) return text;
  const lines = text.split(/\r?\n/);
  const outLines: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) {
      outLines.push(lines[i]);
      i++;
      continue;
    }

    const blockLines: string[] = [];
    while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
      blockLines.push(lines[i]);
      i++;
    }

    const dataRows = blockLines
      .filter(ln => !/^\|\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)*\s*\|?$/.test(ln.trim()))
      .map(splitMarkdownCellsRespectingMath);

    if (dataRows.length === 0) {
      outLines.push(...blockLines);
      continue;
    }

    const headerRow = dataRows[0];
    const h0 = (headerRow[0] || '').replace(/\*+/g, '').trim();
    const h1 = (headerRow[1] || '').replace(/\*+/g, '').trim();
    const hasActivityHeader =
      headerRow.length === 2 &&
      /^(?:Hoạt\s*động\s*của\s*(?:GV|giáo\s*viên)|Tổ\s*chức\s*(?:thực\s*hiện|hoạt\s*động)|Hoạt\s*động\s*dạy\s*học)/i.test(h0) &&
      /^(?:Kết\s*quả|Sản\s*phẩm|Nội\s*dung\s*và\s*sản\s*phẩm)/i.test(h1);
    const hasStepsInRows =
      headerRow.length === 2 &&
      dataRows.some(r => /\bBước\s*[1-4]\s*:/i.test(r[0] || '') || /\bBước\s*[1-4]\s*:/i.test(r[1] || ''));

    if (!hasActivityHeader && !hasStepsInRows) {
      outLines.push(...blockLines);
      continue;
    }

    const contentRows = hasActivityHeader ? dataRows.slice(1) : dataRows;
    const rawCol1Parts: string[] = [];
    const rawCol2Parts: string[] = [];

    for (const cells of contentRows) {
      if (cells.length === 0) continue;
      const c1 = (cells[0] || '').trim();
      const c2 = cells.slice(1).join(' | ').trim();
      if (c1) rawCol1Parts.push(c1);
      if (c2) rawCol2Parts.push(c2);
    }

    const { col1Text, col2Text } = relocateAndSanitizeActivityCells(
      rawCol1Parts.join('<br>'),
      rawCol2Parts.join('<br>')
    );

    const toChucLines = col1Text
      .split(/<br\s*\/?>/gi)
      .map(s => s.trim())
      .filter(Boolean);
    const sanPhamLines = col2Text
      .split(/<br\s*\/?>/gi)
      .map(s => s.trim())
      .filter(Boolean);

    while (outLines.length > 0 && outLines[outLines.length - 1].trim() === '') {
      outLines.pop();
    }
    if (
      outLines.length > 0 &&
      /^(?:\*\*|\*|_)?(?:c|d)\s*[\)\.:\-]\s*(?:Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình(?:\s*hoạt\s*động)?)\s*:?(?:\*\*)?$/i.test(outLines[outLines.length - 1].trim())
    ) {
      outLines.pop();
      while (outLines.length > 0 && outLines[outLines.length - 1].trim() === '') {
        outLines.pop();
      }
    }

    let existingCIdx = -1;
    for (let k = outLines.length - 1; k >= 0; k--) {
      const lt = outLines[k].trim();
      if (/^(?:\*\*|\*|_)?c\s*[\)\.:\-]\s*(?:Sản\s*phẩm|Kết\s*quả)\b/i.test(lt)) {
        existingCIdx = k;
        break;
      }
      if (isActivityHeader(lt) || isSectionIIIHeader(lt) || /^(?:\*\*|\*|_)?[ab]\s*[\)\.:\-]\s*(?:Mục\s*tiêu|Nội\s*dung)/i.test(lt)) {
        break;
      }
    }

    if (existingCIdx !== -1) {
      const existingCLine = outLines[existingCIdx].trim();
      const inlineAfterC = existingCLine
        .replace(/^(?:\*\*|\*|_)?c\s*[\)\.:\-]\s*(?:Sản\s*phẩm|Kết\s*quả)\s*:?(?:\*\*)?\s*/i, '')
        .trim();
      const afterCLines = outLines.slice(existingCIdx + 1).map(l => l.trim()).filter(Boolean);
      const isGenericSp =
        sanPhamLines.length === 1 &&
        /(?:Bài\s*làm,\s*câu\s*trả\s*lời,\s*sản\s*phẩm\s*học\s*tập|Học\s*sinh\s*hoàn\s*thành\s*các\s*nhiệm\s*vụ)/i.test(sanPhamLines[0]);

      if (!inlineAfterC && afterCLines.length === 0) {
        outLines[existingCIdx] = '**c) Sản phẩm:**';
        outLines.push(...sanPhamLines);
      } else if (!isGenericSp) {
        const existingBody = [inlineAfterC, ...afterCLines].join('\n');
        const newLines = sanPhamLines.filter(sp => !existingBody.includes(sp));
        if (newLines.length > 0) {
          outLines.push(...newLines);
        }
      }
    } else {
      outLines.push('');
      outLines.push('**c) Sản phẩm:**');
      outLines.push(...sanPhamLines);
    }

    outLines.push('');
    outLines.push('**d) Tổ chức thực hiện:**');
    outLines.push(...toChucLines);
    outLines.push('');
  }

  return outLines.join('\n').replace(/\n{3,}/g, '\n\n');
};
