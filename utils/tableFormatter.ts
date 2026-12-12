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
 * Nhận diện các dòng mô tả hành động tổ chức của GV / HS (nhận nhiệm vụ, thảo luận, trình bày bảng,
 * theo dõi, đối chiếu, nhận xét...) để giữ/kéo đúng về Cột 1 (Tổ chức thực hiện), không để rơi sang Cột 2 (Sản phẩm).
 */
export const classifyProceduralCol1Action = (rawLine: string): 1 | 2 | 3 | 4 | null => {
  const clean = rawLine
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[\s\*\-\+•_]+/, '')
    .replace(/[\*\s_]+$/, '')
    .trim();
  if (!clean) return null;

  if (/^(?:Bài\s*làm|Đáp\s*án|Đáp\s*số|ĐS\b|Lời\s*giải|Hướng\s*dẫn\s*giải|Sản\s*phẩm|Kết\s*quả|Câu\s*trả\s*lời|Nội\s*dung\s*kiến\s*thức|Kiến\s*thức\s*trọng\s*tâm|Hộp\s*kiến\s*thức|Khung\s*kiến\s*thức|Quy\s*tắc|Kết\s*luận:|Nhận\s*xét:|Chú\s*ý:|Ví\s*dụ|Luyện\s*tập|Vận\s*dụng|Bài\s*(?:tập\s*)?\d)/i.test(clean)) {
    return null;
  }
  if (/hoàn\s*thành\s*(?:các\s*)?bài\s*tập|bài\s*làm\s*hoàn\s*chỉnh|đáp\s*án\s*(?:và\s*)?lời\s*giải/i.test(clean)) {
    return null;
  }

  const startsWithActor = /^(?:GV|Giáo\s*viên|HS|Học\s*sinh|Cả\s*lớp|Các\s*nhóm|Nhóm\s*(?:HS)?|Đại\s*diện(?:\s*(?:HS|nhóm))?|Từng\s*HS)\b/i.test(clean);
  if (!startsWithActor) return null;

  if (/(?:tiếp\s*nhận\s*nhiệm\s*vụ|nhận\s*nhiệm\s*vụ|lắng\s*nghe\s*(?:GV\s*)?(?:giao|hướng\s*dẫn|phổ\s*biến)|đọc\s*(?:kĩ\s*|kỹ\s*)?(?:yêu\s*cầu|đề\s*bài|nhiệm\s*vụ)|giao\s*nhiệm\s*vụ|chuyển\s*giao\s*nhiệm\s*vụ|phổ\s*biến\s*nhiệm\s*vụ)/i.test(clean)) {
    return 1;
  }
  if (/(?:thực\s*hiện\s*nhiệm\s*vụ|làm\s*việc\s*(?:cá\s*nhân|nhóm|cặp\s*đôi)|hoạt\s*động\s*(?:cá\s*nhân|nhóm|cặp\s*đôi)|thảo\s*luận\s*(?:nhóm|cặp\s*đôi)?|trao\s*đổi\s*(?:nhóm|cặp\s*đôi|bài)|suy\s*nghĩ|làm\s*bài(?:\s*tập)?\s*(?:vào\s*vở|cá\s*nhân|nhóm)|hoàn\s*thiện\s*nhiệm\s*vụ|nghiên\s*cứu\s*SGK|quan\s*sát[,\s]+(?:bao\s*quát|hỗ\s*trợ|nhắc\s*nhở))/i.test(clean)) {
    return 2;
  }
  if (/(?:trình\s*bày(?:\s*(?:bảng|lên\s*bảng|kết\s*quả|trước\s*lớp|sản\s*phẩm))?|lên\s*bảng(?:\s*(?:chữa|làm|trình\s*bày|viết))?|báo\s*cáo(?:\s*(?:kết\s*quả|sản\s*phẩm|bài\s*làm))?|theo\s*dõi(?:\s*và\s*đối\s*chiếu|\s*bài\s*làm|,\s*nhận\s*xét)?|đối\s*chiếu\s*bài\s*làm|nhận\s*xét[,\s]+(?:bổ\s*sung|góp\s*ý|chữa\s*bài|phản\s*biện)|phản\s*biện|góp\s*ý\s*cho\s*bạn)/i.test(clean)) {
    return 3;
  }
  if (/^(?:GV|Giáo\s*viên)\b.*?(?:nhận\s*xét|đánh\s*giá|chốt|tổng\s*kết|chuẩn\s*hóa|chữa\s*bài)/i.test(clean) ||
      /^(?:HS|Học\s*sinh|Cả\s*lớp)\b.*?(?:lắng\s*nghe.*?(?:ghi\s*bài|sửa\s*bài|tiếp\s*thu)|ghi\s*kiến\s*thức\s*vào\s*vở)/i.test(clean)) {
    return 4;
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
  // Bỏ hoàn toàn các dòng c) Sản phẩm hoặc d) Tổ chức thực hiện trước bảng
  const cleanPreLines = rawPreLines.filter(l => 
    !/(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình)/i.test(l.trim())
  );

  const postLines = lines.slice(dIndex);

  // Collect all step / teacher / student actions (Col 1: Tổ chức thực hiện) and solutions / products (Col 2: Sản phẩm)
  const col1Items: string[] = [];
  const col2Items: string[] = [];

  // Thu hồi nội dung lời giải/sản phẩm nếu c) Sản phẩm cũ có ghi trực tiếp sau dấu hai chấm
  rawPreLines.forEach(l => {
    if (/(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Kết\s*quả)/i.test(l)) {
      const inlineContent = l.replace(/^(?:\*\*|\*|_)?(?:c|d)\)\s*(?:Sản\s*phẩm|Kết\s*quả)[^:]*:?\s*(?:\*\*)?/i, '').trim();
      if (inlineContent) {
        col2Items.push(inlineContent);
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
            } else {
              const actionStep = classifyProceduralCol1Action(rp);
              if (actionStep !== null) {
                insertProceduralActionIntoCol1(col1Items, rp, actionStep);
              } else if (movingToCol1 && /^(?:GV|Giáo\s*viên|HS|Học\s*sinh|\*?Tích\s*hợp)/i.test(rp.replace(/^[\*\-\+•\s]+/, ''))) {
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
        if (/Sản\s*phẩm/i.test(trimmed)) col2Items.push(inlineContent);
        else col1Items.push(inlineContent);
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

  // Kéo mọi hành động tổ chức HS/GV (tiếp nhận, thảo luận, trình bày bảng, đối chiếu...) sót lại ở Cột 2 về Cột 1
  const sweptCol2: string[] = [];
  for (const item of col2Items) {
    const actionStep = classifyProceduralCol1Action(item);
    if (actionStep !== null) {
      insertProceduralActionIntoCol1(safeCol1Items, item, actionStep);
    } else {
      sweptCol2.push(item);
    }
  }
  col2Items.length = 0;
  col2Items.push(...sweptCol2);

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
  const finalCol2 = formatCell(col2Items) || 'Học sinh hoàn thành câu trả lời, sản phẩm học tập hoặc bài tập theo yêu cầu của giáo viên.';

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
  // Kéo mọi hành động tổ chức HS/GV sót ở sanPham về toChuc
  const filteredSanPham: string[] = [];
  for (const spItem of sanPham) {
    const actionStep = classifyProceduralCol1Action(spItem);
    if (actionStep !== null) {
      insertProceduralActionIntoCol1(toChuc, spItem, actionStep);
    } else {
      filteredSanPham.push(spItem);
    }
  }
  sanPham = filteredSanPham;

  if (sanPham.length === 0) {
    if (isLuyenTap) {
      sanPham = [
        "- Học sinh hoàn thành các bài tập luyện tập theo yêu cầu của giáo viên.",
        "- Đáp án và lời giải chi tiết, chuẩn xác của các bài tập trong SGK / phiếu bài tập."
      ];
    } else if (isVanDung) {
      sanPham = [
        "- Học sinh hoàn thành bài toán thực tế / bài tập vận dụng được giao.",
        "- Báo cáo kết quả giải quyết vấn đề hoặc sản phẩm sáng tạo của học sinh."
      ];
    } else {
      sanPham = [
        "- Câu trả lời, sản phẩm học tập hoặc kết quả thực hiện nhiệm vụ của học sinh."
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
          result.push(`| ${c1.trim()} |${c2}|`);
          continue;
        }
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

  return moveImagesFromToChucToSanPham(resultLines.join('\n'));
};
