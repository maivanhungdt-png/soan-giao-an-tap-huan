import { GoogleGenAI } from "@google/genai";
import { LessonInfo, ProcessingOptions } from "../types";
import { SYSTEM_INSTRUCTION, NLS_FRAMEWORK_DATA, GDQPAN_DATA, DISABILITY_PEDAGOGICAL_GUIDELINES } from "../constants";
import { extractAppendix3Match, buildAtmFrameworkContext } from "../data/atmData";
import { masterDataCsv } from "../masterData";
import { ensureAllActivitiesInTwoColumnTable, convertTwoColumnActivityTablesToNoTable, moveImagesFromToChucToSanPham, unwrapImageSolutionLayoutTables, ensureRequiredIntegrationsInSectionIII } from "../utils/tableFormatter";
import { imageCache, getUniqueValidEducationalImages, lookupCachedImage } from "./imageCache";
import { ensureFormulasAreProperLatex, convertMathImageTagsToLatex } from "../utils/mathFormatter";
import { optimizeHtmlKeepingNestedTables, restoreDroppedPictogramTables } from "../utils/docxChartExtractor";

const withTimeout = <T,>(promise: Promise<T>, ms: number, label = "Timeout"): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
};

const classifyGeminiError = (err: any) => {
  const msg = (err?.message || (typeof err === 'string' ? err : JSON.stringify(err || ''))).toLowerCase();
  const isFatalAuth =
    msg.includes("denied access") ||
    msg.includes("has been denied") ||
    msg.includes("permission_denied") ||
    msg.includes("api_key_invalid") ||
    msg.includes("api key not valid") ||
    msg.includes("invalid api key") ||
    msg.includes("api_key_missing") ||
    msg.includes("unauthenticated") ||
    msg.includes("403") ||
    msg.includes("401");
  const isNotFound =
    msg.includes("404") ||
    msg.includes("not_found") ||
    msg.includes("not found") ||
    msg.includes("unsupported") ||
    msg.includes("is not found");
  return { isFatalAuth, isNotFound, msg };
};

/**
 * Chuyển đổi các hình ảnh công thức toán học / phân số trong tài liệu sang mã LaTeX chuẩn $...$ bằng Gemini Vision
 */
export const transcribeMathImagesToLatex = async (
  content: string,
  apiKey: string,
  onProgress?: (text: string) => void
): Promise<string> => {
  if (!content || !apiKey) return content;

  // Tìm tất cả các mã chốt ảnh trong văn bản: [HINHANHGOC_1], [IMG1], [CONG_THUC_TOAN_1], v.v.
  const imgRegex = /\[\s*(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|IMG|IMAGE|HÌNH_ẢNH|HÌNH_VẼ|HÌNH|HINH|CONG_THUC_TOAN|CÔNG_THỨC_TOÁN|MATH_FORMULA|MATH)[_\s#\-]*(\d+)\s*\]/gi;
  const matches: { full: string; num: string }[] = [];
  let m;
  while ((m = imgRegex.exec(content)) !== null) {
    matches.push({ full: m[0], num: m[1] });
  }

  if (matches.length === 0) return content;

  // Lọc ra các ảnh là công thức toán:
  // - Ảnh có cờ isMathFormula hoặc tiền tố CONG_THUC/MATH
  // - Hoặc ảnh có kích thước đặc trưng của công thức (chiều cao <= 100px, chiều rộng <= 650px)
  // - TUYỆT ĐỐI KHÔNG động vào các hình vẽ hình học thực sự (chiều cao > 100px và chiều rộng > 200px)
  const candidateImages: { tag: string; num: string; dataUrl: string; cleanId: string }[] = [];

  for (const match of matches) {
    const isExplicitMathTag = /CONG_THUC|CÔNG_THỨC|MATH/i.test(match.full);
    const candidateKeys = [
      `CONG_THUC_TOAN_${match.num}`,
      `CONG_THUC_TOAN${match.num}`,
      `MATH_FORMULA_${match.num}`,
      `HINHANHGOC_${match.num}`,
      `IMG${match.num}`,
      match.num
    ];

    let cached: any = null;
    let foundKey = `HINHANHGOC_${match.num}`;
    for (const k of candidateKeys) {
      if (imageCache[k]) {
        cached = imageCache[k];
        foundKey = k;
        break;
      }
    }

    if (!cached || !cached.dataUrl || typeof cached.dataUrl !== 'string') continue;
    if (cached.dataUrl.startsWith('data:image/svg+xml')) continue;

    const h = cached.originalHeight || cached.height || 180;
    const w = cached.originalWidth || cached.width || 250;

    const isFlagged = Boolean(cached.isMathFormula) || isExplicitMathTag;
    const isFormulaDimension = h <= 45 && w <= 250;

    if (isFlagged || isFormulaDimension) {
      candidateImages.push({
        tag: match.full,
        num: match.num,
        dataUrl: cached.dataUrl,
        cleanId: foundKey
      });
    }
  }

  if (candidateImages.length === 0) return content;

  if (onProgress) {
    onProgress(`Đang chuyển đổi ${candidateImages.length} công thức toán từ dạng hình ảnh sang chuẩn LaTeX...`);
  }

  const ai = new GoogleGenAI({ apiKey });
  let updatedContent = content;

  // Xử lý từng ảnh công thức với Gemini Vision (thử các model vision flash)
  const transcriptionPromises = candidateImages.map(async (item) => {
    try {
      const mimeType = item.dataUrl.startsWith("data:image/png") ? "image/png" : "image/jpeg";
      const b64 = item.dataUrl.includes(",") ? item.dataUrl.split(",")[1] : item.dataUrl;

      const promptText = `Bạn là chuyên gia số hoá công thức toán học và biểu thức khoa học. Hãy đọc chính xác công thức toán hoặc phân số trong ảnh và chuyển đổi sang cú pháp LaTeX chuẩn tương thích MathType đặt trong cặp dấu $...$ (nội dòng) hoặc $$...$$ (độc lập).
QUY TẮC BẮT BUỘC:
1. Phân số: bắt buộc dùng \\frac{tử}{mẫu} (ví dụ: $-\\frac{5}{7}$, $\\frac{8}{21}$, $\\frac{25}{100}$, $\\frac{17}{12}$).
2. Dấu trừ trước phân số: viết dấu trừ liền trước lệnh \\frac (ví dụ: $-\\frac{7}{8}$).
3. Hỗn số: viết số nguyên liền trước phân số (ví dụ: $1\\frac{5}{12}$, $2\\frac{1}{3}$).
4. Căn bậc hai, số mũ, chỉ số: $\\sqrt{x}$, $x^2$, $x_0$, $x_1$.
5. Hệ phương trình: dùng $\\begin{cases} ... \\end{cases}$.
6. Chuỗi phép tính: Nếu ảnh chứa phép tính nhiều bước hoặc chuỗi dấu bằng liên tiếp, viết TOÀN BỘ trong CÙNG MỘT CẶP DẤU $...$ (ví dụ: $-\\frac{5}{7} - \\frac{8}{21} = -\\frac{15}{21} - \\frac{8}{21} = -\\frac{23}{21}$).
7. CHỈ TRẢ VỀ mã LaTeX đặt trong $...$, KHÔNG có bất kỳ lời giải thích nào, KHÔNG markdown bọc ngoài ngoài $.
8. Nếu ảnh hoàn toàn KHÔNG PHẢI công thức toán học (mà là hình học trực quan, sơ đồ, biểu đồ, ảnh chụp thực tế), chỉ trả về đúng chữ: NOT_MATH.`;

      const visionModels = ["gemini-2.0-flash", "gemini-2.5-flash", "gemini-1.5-flash"];
      let resText = "";

      for (const vModel of visionModels) {
        try {
          const fetchPromise = ai.models.generateContent({
            model: vModel,
            contents: [
              { text: promptText },
              { inlineData: { data: b64, mimeType } }
            ]
          });
          const response: any = await withTimeout(fetchPromise, 8000, "OCR Timeout");
          resText = (response && response.text) ? response.text.trim() : "";
          if (resText) break;
        } catch (mErr) {
          if (classifyGeminiError(mErr).isFatalAuth) {
            throw mErr;
          }
          // Thử model tiếp theo
        }
      }

      if (resText && resText.includes("NOT_MATH")) {
        return { item, latex: "", success: false, notMath: true };
      }
      if (resText && !resText.includes("NOT_MATH")) {
        const latexMatch = resText.match(/\$\$[\s\S]*?\$\$|\$[^\$\n\r]+?\$/);
        const finalLatex = latexMatch ? latexMatch[0] : (resText.startsWith("$") ? resText : `$${resText}$`);
        return { item, latex: finalLatex, success: true, notMath: false };
      }
      return { item, latex: "", success: false, notMath: false };
    } catch (err) {
      console.warn(`Lỗi nhận diện ảnh công thức ${item.cleanId}:`, err);
      return { item, latex: "", success: false, notMath: false };
    }
  });

  const results = await Promise.all(transcriptionPromises);

  for (const res of results) {
    const cachedObj = imageCache[res.item.cleanId];
    if (res.notMath) {
      // Ảnh thực tế là hình vẽ / biểu đồ / tranh minh họa (NOT_MATH) -> TUYỆT ĐỐI giữ nguyên, không xóa!
      if (cachedObj) {
        cachedObj.isMathFormula = false;
        if (/CONG_THUC|CÔNG_THỨC|MATH/i.test(res.item.tag)) {
          const restoredId = `HINHANHGOC_R_${res.item.num}`;
          const restoredObj = { ...cachedObj, id: restoredId, isMathFormula: false };
          imageCache[restoredId] = restoredObj;
          imageCache[`HINHANHGOC_${res.item.num}`] = imageCache[`HINHANHGOC_${res.item.num}`] || restoredObj;
          if (typeof window !== 'undefined' && window.__globalImageCache) {
            window.__globalImageCache[restoredId] = restoredObj;
          }
          updatedContent = updatedContent.replaceAll(res.item.tag, ` [${restoredId}] `);
        }
      }
      continue;
    }
    if (res.success && res.latex) {
      // Đánh dấu ảnh là công thức và lưu mã LaTeX
      if (cachedObj) {
        cachedObj.isMathFormula = true;
        cachedObj.latex = res.latex;
      }
      // Thay thế tag ảnh trong văn bản bằng mã LaTeX chuẩn
      updatedContent = updatedContent.replaceAll(res.item.tag, ` ${res.latex} `);
      console.log(`[Math OCR] Đã chuyển đổi thành công ảnh ${res.item.cleanId} thành LaTeX: ${res.latex}`);
    } else if (/CONG_THUC|CÔNG_THỨC|MATH/i.test(res.item.tag)) {
      // Chỉ chuyển thành placeholder khi thực sự là tag công thức toán bị lỗi OCR
      if (cachedObj) {
        cachedObj.isMathFormula = true;
      }
      updatedContent = updatedContent.replaceAll(res.item.tag, ` [CÔNG_THỨC_TOÁN: MathType] `);
    }
  }

  return updatedContent;
};

export const generateNLSLessonPlan = async (
  info: LessonInfo,
  options: ProcessingOptions,
  onProgress?: (text: string) => void
): Promise<string> => {
  
  // Priority 1: User's custom key, Priority 2: env key
  const rawKey = (options.customApiKey && options.customApiKey.trim()) 
    ? options.customApiKey 
    : (process.env.API_KEY || process.env.GEMINI_API_KEY || "");

  const activeApiKey = rawKey.trim().replace(/[\\`"']/g, '').trim();

  if (!activeApiKey) {
    throw new Error("Chưa có khóa API Google Gemini. Vui lòng nhấn nút 'Khóa API' ở góc trên bên phải để nhập mã API Key miễn phí từ Google AI Studio (hoặc cài đặt GEMINI_API_KEY trên Vercel).");
  }

  // 0. Tự động OCR chuyển đổi tất cả hình ảnh công thức toán (MathType / Phân số) sang chuẩn LaTeX
  try {
    info.content = await transcribeMathImagesToLatex(info.content, activeApiKey, onProgress);
    if (info.distributionContent) {
      info.distributionContent = await transcribeMathImagesToLatex(info.distributionContent, activeApiKey, onProgress);
    }
  } catch (ocrErr) {
    console.warn("Math formula image transcription error:", ocrErr);
  }

  const ai = new GoogleGenAI({ apiKey: activeApiKey });

  // Tiền xử lý để loại bỏ HTML dư thừa, chuyển bảng thành dạng text ngắn gọn nhưng giữ nguyên bảng con (Biểu đồ tranh / Bảng thống kê)
  const optimizeTextForTokenSaving = (html: string): string => {
    return optimizeHtmlKeepingNestedTables(html);
  };

  const cleanContent = optimizeTextForTokenSaving(info.content);
  let cleanDistribution = optimizeTextForTokenSaving(info.distributionContent || "");

  // Cấu hình danh sách Model Google Gemini chính thức có hỗ trợ rộng rãi
  const models = [
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash"
  ];
  
  const effectiveNLS = Boolean(options.integrateNLS || options.integrateATM);
  const appendixMatch = (effectiveNLS || options.integrateAI) && cleanDistribution
    ? extractAppendix3Match(cleanDistribution, info.lessonTitle, cleanContent)
    : undefined;

  let distributionContext = "";
  if ((effectiveNLS || options.integrateAI) && info.distributionContent && info.distributionContent.trim().length > 0) {
      distributionContext = `
      =========================================================
      🚨 QUY TẮC TÍCH HỢP TỪ PHÂN PHỐI CHƯƠNG TRÌNH / PHỤ LỤC 1 / PHỤ LỤC 3 (CV 5512):
      Người dùng ĐÃ CUNG CẤP nội dung Phân phối chương trình (PPCT) / Phụ lục 1 / Phụ lục 3.
      Đây là văn bản kế hoạch pháp quy, bạn phải tuân thủ TUYỆT ĐỐI các yêu cầu sau:
      1. Đọc tên bài học trong "NỘI DUNG GIÁO ÁN GỐC".
      2. Căn cứ vào các cột có trong bảng PPCT / Phụ lục 1 / Phụ lục 3 của bài học đó, hãy sử dụng NGUYÊN VĂN, CHÍNH XÁC:
         - Yêu cầu cần đạt (YCCĐ) theo chương trình.
         - Nội dung cột "Năng lực số" / "Năng lực số cốt lõi" (gồm các chỉ báo TT02 và các dòng An toàn mạng có mã ATM1–ATM8, ví dụ: ATM1 - 1.1.TC1b, ATM4 - 4.1.TC1b) nếu có.
         - Nội dung cột "Năng lực AI" (hoặc YCCĐ năng lực AI) nếu có.
         - Nội dung cột "Hoạt động AI lồng ghép" (Mục tiêu tích hợp) nếu có.
         - Nội dung cột "Mã 2422" (hoặc YCCĐ theo khung 2422) nếu có.
      3. Đưa toàn bộ nội dung đó vào phần Mục tiêu (dưới Năng lực số) và các Hoạt động dạy học tương ứng trong giáo án một cách hài hòa, chuẩn xác.
      
      ⛔️ CÁC ĐIỀU CẤM:
      - CẤM TUYỆT ĐỐI việc tự ý bịa thêm bất kỳ năng lực số, mã ATM hay hoạt động AI nào mâu thuẫn với Phụ lục 1 / Phụ lục 3 / PPCT đã nạp.
      - CẤM tự ý nâng cao hay thay đổi cấp độ nếu tài liệu không yêu cầu.
      - Nếu các cột NLS/AI trong bảng để trống, thực hiện tích hợp bổ sung phù hợp theo chuẩn Bộ GD&ĐT.

      NỘI DUNG PHÂN PHỐI CHƯƠNG TRÌNH / PHỤ LỤC 1 / PHỤ LỤC 3 (DỮ LIỆU CUNG CẤP):
      ${cleanDistribution}
      =========================================================
      `;
  }


  let aiTableContext = "";
  if (options.integrateAI) {
      let filteredMasterData = masterDataCsv;
      if (info.grade) {
          const targetLop = `,Lớp ${info.grade},`;
          const lines = masterDataCsv.split("\n");
          if (lines.length > 0) {
              const header = lines[0];
              const filteredLines = lines.slice(1).filter(line => line.includes(targetLop));
              if (filteredLines.length > 0) {
                  filteredMasterData = [header, ...filteredLines].join("\n");
              }
          }
      }

      if (info.manualAI && info.manualAI.length > 0) {
          aiTableContext = `
      =========================================================
      🤖 YÊU CẦU TÍCH HỢP NĂNG LỰC AI CỤ THỂ TỪ NGƯỜI DÙNG:
      Người dùng đã chỉ định cụ thể các Yêu cầu cần đạt AI sau đây:
      ${info.manualAI.map((m, i) => `${i + 1}. [${m.code}] ${m.name}: ${m.description}`).join('\n      ')}

      Yêu cầu BẮT BUỘC:
      1. TRONG PHẦN I. MỤC TIÊU:
         - Dưới mục "c) Năng lực trí tuệ nhân tạo (AI):" (hoặc "Năng lực AI:"), ĐÃ CÓ TIÊU ĐỀ MỤC NÊN TUYỆT ĐỐI KHÔNG LẶP LẠI chữ "Tích hợp năng lực AI:".
         - Ghi trực tiếp mã và nội dung YCCĐ bằng chữ màu đỏ: <span style="color: red;">*[${info.manualAI[0]?.code || 'Mã YCCĐ'}] ${info.manualAI.map(m => `[${m.code}] ${m.description}`).join('; ')}*</span>
      2. TRONG PHẦN II. TIẾN TRÌNH DẠY HỌC:
         - Tự sáng tạo 1 hoạt động hoặc điều chỉnh nội dung 1 hoạt động trong tiến trình dạy học (Khởi động, Hình thành kiến thức, Luyện tập, Vận dụng) để lồng ghép YCCĐ AI đó vào, BẮT BUỘC định dạng chữ màu đỏ và GHI RÕ MÃ CHỈ BÁO: <span style="color: red;">*Tích hợp năng lực AI: [Nhiệm vụ lồng ghép AI cụ thể] (Mã chỉ báo: [Mã YCCĐ])*</span>
      =========================================================
          `;
      } else {
          aiTableContext = `
      =========================================================
      🤖 YÊU CẦU TÍCH HỢP NĂNG LỰC AI (TỰ ĐỘNG PHÂN TÍCH):
      Người dùng yêu cầu Tích hợp năng lực AI nhưng KHÔNG chỉ định cụ thể YCCĐ.
      Bạn BẮT BUỘC phải dựa vào file DỮ LIỆU CHUẨN dưới đây để tự tìm Yêu cầu cần đạt (YCCĐ) AI phù hợp nhất với bài học này.

      1. Đọc tên bài học, môn học, lớp học trong "NỘI DUNG GIÁO ÁN GỐC".
      2. Tra cứu trong DỮ LIỆU CHUẨN AI bên dưới (lọc theo Cấp học/Lớp).
      3. Chọn 1-2 YCCĐ AI (Yêu cầu cần đạt) PHÙ HỢP NHẤT với nội dung của bài học hiện tại. Ưu tiên các nội dung "Cốt lõi". TUYỆT ĐỐI KHÔNG TỰ BỊA CHỈ BÁO NĂNG LỰC AI.
      4. TRONG PHẦN I. MỤC TIÊU:
         - Dưới mục "c) Năng lực trí tuệ nhân tạo (AI):" (hoặc "Năng lực AI:"), ĐÃ CÓ TIÊU ĐỀ MỤC NÊN TUYỆT ĐỐI KHÔNG LẶP LẠI chữ "Tích hợp năng lực AI:". Ghi trực tiếp Mã và Yêu cầu cần đạt bằng chữ màu đỏ: <span style="color: red;">*[Mã YCCĐ] [Nội dung YCCĐ cụ thể]*</span>
      5. TRONG PHẦN II. TIẾN TRÌNH DẠY HỌC:
         - Tự sáng tạo 1 hoạt động hoặc điều chỉnh nội dung 1 hoạt động trong tiến trình dạy học (Khởi động, Hình thành kiến thức, Luyện tập, Vận dụng) để lồng ghép YCCĐ AI đó vào, định dạng chữ màu đỏ: <span style="color: red;">*Tích hợp năng lực AI: [Nhiệm vụ lồng ghép AI cụ thể]*</span>
      
      DỮ LIỆU CHUẨN AI (Dùng để tra cứu mã năng lực và YCCĐ):
      ${filteredMasterData}
      =========================================================
          `;
      }
  }

  // Format manual entries
  let manualContext = "";
  if (effectiveNLS && info.manualNLS && info.manualNLS.length > 0) {
      const manualItems = info.manualNLS.map(item => `- Năng lực [${item.code} - ${item.name}]:\n  Nội dung yêu cầu: ${item.description}`).join("\n\n");
      manualContext = `
      =========================================================
      🎯 YÊU CẦU CỤ THỂ TỪ GIÁO VIÊN VỀ TÍCH HỢP NLS (MANUAL INPUT - ƯU TIÊN CAO NHẤT):
      Người dùng đã chỉ định cụ thể các năng lực và nội dung yêu cầu NLS cần tích hợp. 
      Bạn BẮT BUỘC phải đưa các nội dung này vào giáo án, ngay cả khi PPCT không đề cập.
      
      Danh sách yêu cầu:
      ${manualItems}
      
      NHIỆM VỤ QUAN TRỌNG:
      1. TRONG PHẦN I. MỤC TIÊU:
         - Dưới mục "b) Năng lực số (NLS):" (hoặc "b) Năng lực số:"), ĐÃ CÓ TIÊU ĐỀ NÊN TUYỆT ĐỐI KHÔNG LẶP LẠI chữ "Tích hợp năng lực số:".
         - Ghi trực tiếp nội dung chỉ báo bằng chữ màu đỏ: <span style="color: red;">*[Nội dung chỉ báo & yêu cầu cần đạt] (Mã chỉ báo: ${info.manualNLS.map(n => n.code).join(', ')})*</span>. TUYỆT ĐỐI KHÔNG GẠCH CHÂN.
      2. TRONG PHẦN II. TIẾN TRÌNH DẠY HỌC:
         - Tự động PHÂN TÍCH và XÁC ĐỊNH hoạt động phù hợp nhất trong tiến trình dạy học để đưa nhiệm vụ NLS vào.
         - Tích hợp khéo léo vào hành động GV/HS bằng chữ màu đỏ: <span style="color: red;">*Tích hợp năng lực số: [Nội dung chỉ báo & hành động] (Mã chỉ báo)*</span>. TUYỆT ĐỐI KHÔNG GẠCH CHÂN.
      =========================================================
      `;
  }

  let disabilityContext = "";
  if (options.integrateDisability && info.selectedDisabilities && info.selectedDisabilities.length > 0) {
      const selectedDisabilitiesStr = info.selectedDisabilities.join(", ");
      
      const detailedDisabilityGuidelines = info.selectedDisabilities.map((dis, idx) => {
          const guide = DISABILITY_PEDAGOGICAL_GUIDELINES[dis] || {
              name: `Học sinh khuyết tật ${dis}`,
              shortDesc: `Dạng khuyết tật ${dis}`,
              targetHint: "Điều chỉnh giảm tải mục tiêu kiến thức và kỹ năng phù hợp với khả năng tiếp thu của học sinh.",
              activityAdjustment: "Giáo viên hỗ trợ cá nhân hóa, hướng dẫn 1 kèm 1, tạo điều kiện thuận lợi nhất cho học sinh tham gia học tập cùng bạn bè."
          };
          return `
      ${idx + 1}. DẠNG KHUYẾT TẬT: ${dis.toUpperCase()} (${guide.name})
         - Đặc điểm: ${guide.shortDesc}
         - Yêu cầu điều chỉnh Mục tiêu: ${guide.targetHint}
         - Yêu cầu điều chỉnh Hoạt động (Tiến trình dạy học): ${guide.activityAdjustment}
         - Cú pháp dòng: + ${guide.name}: [Nội dung điều chỉnh riêng biệt]`;
      }).join("\n");

      disabilityContext = `
      =========================================================
      🧑‍🦽 QUY TẮC BẮT BUỘC TÍCH HỢP GIÁO DỤC HÒA NHẬP (CHUẨN HÓA CẤU TRÚC 1 TIÊU ĐỀ + XUỐNG DÒNG TỪNG LOẠI):
      Người dùng đã tích chọn ${info.selectedDisabilities.length} dạng khuyết tật: ${selectedDisabilitiesStr}
      
      🚨 ĐẶC BIỆT LƯU Ý VỀ CẤU TRÚC TRÌNH BÀY (TUYỆT ĐỐI TUÂN THỦ):
      Chữ "Tích hợp giáo dục hòa nhập" chỉ xuất hiện ĐÚNG 1 LẦN ở dòng tiêu đề, sau đó xuống dòng liệt kê từng dạng khuyết tật đã tích chọn với dấu "+", dạng nào tích thì xuống dòng ở dạng đó:

      ${detailedDisabilityGuidelines}

      1. TRONG PHẦN I. MỤC TIÊU:
         - 🚨 VỊ TRÍ BẮT BUỘC: Đặt ở CUỐI CÙNG của mục "3. Phẩm chất:" (sau khi đã liệt kê xong tất cả các phẩm chất Chăm chỉ, Trung thực, Trách nhiệm... ở mục 3; TUYỆT ĐỐI KHÔNG ĐƯỢC đặt ở mục 2. Năng lực hay trước mục 3. Phẩm chất).
         - Trình bày CHÍNH XÁC theo mẫu sau (TOÀN BỘ dùng chữ màu đỏ <span style="color: red;">...</span>, TUYỆT ĐỐI KHÔNG LẶP LẠI cụm từ "Tích hợp giáo dục hòa nhập" trên từng dòng):
         <span style="color: red;">*Tích hợp giáo dục hòa nhập:
${info.selectedDisabilities.map(d => `         - ${DISABILITY_PEDAGOGICAL_GUIDELINES[d]?.name || `HS khuyết tật ${d}`}: [Mục tiêu cụ thể đã giảm tải/điều chỉnh riêng cho dạng này]`).join('\n')}*</span>

      2. TRONG PHẦN II. TIẾN TRÌNH DẠY HỌC (CÁC HOẠT ĐỘNG):
         - Trong các Hoạt động dạy học, khi có điều chỉnh giáo dục hòa nhập, BẮT BUỘC đặt tại CỘT 1 ("Tổ chức thực hiện") và dùng thẻ <br> để xuống dòng bên trong ô bảng (TUYỆT ĐỐI KHÔNG đặt ở Cột 2 "Sản phẩm", KHÔNG DÙNG DẤU XUỐNG DÒNG THẬT):
         <span style="color: red;">*Tích hợp giáo dục hòa nhập:<br>${info.selectedDisabilities.map(d => `- ${DISABILITY_PEDAGOGICAL_GUIDELINES[d]?.name || `HS khuyết tật ${d}`}: [Biện pháp hỗ trợ/nhiệm vụ học tập điều chỉnh riêng]`).join('<br>')}*</span>
         - Dùng chữ màu đỏ <span style="color: red;">...</span>, TUYỆT ĐỐI KHÔNG GẠCH CHÂN.
      =========================================================
      `;
  }

  let gdqpanContext = "";
  if (options.integrateGDQPAN) {
      gdqpanContext = `
      =========================================================
      🇻🇳 YÊU CẦU TÍCH HỢP GIÁO DỤC QUỐC PHÒNG VÀ AN NINH (GDQPAN):
      Người dùng yêu cầu Tích hợp GDQPAN theo Thông tư của Bộ GD&ĐT.
      Bạn BẮT BUỘC phải tham chiếu "DỮ LIỆU TÍCH HỢP GIÁO DỤC QUỐC PHÒNG VÀ AN NINH (GDQPAN) THEO THÔNG TƯ" (nếu được cung cấp trong khối dữ liệu dưới) để lồng ghép.
      
      NHIỆM VỤ QUAN TRỌNG:
      1. Xác định Cấp học/Lớp học hiện tại.
      2. Đối chiếu Nội dung Chủ đề GDQPAN chung và Chủ đề GDQPAN cụ thể của lớp đó.
      3. Chọn ra 1-2 nội dung giáo dục liên quan hoặc dễ tích hợp nhất vào bài học này (chủ đề lịch sử, đoàn kết, chủ quyền biển đảo, an ninh mạng, v.v.).
      4. Bổ sung vào phần Mục tiêu và lồng ghép vào hoạt động dạy học tương ứng.
      5. BẮT BUỘC DÙNG CHỮ MÀU ĐỎ và tiền tố: <span style="color: red;">*Tích hợp Lồng ghép GDQP-AN: [Nội dung lồng ghép cụ thể]</span>. TUYỆT ĐỐI KHÔNG DÙNG MÀU XANH HAY GẠCH CHÂN.
      =========================================================
      `;
  }

  let stemContext = "";
  if (options.integrateSTEM) {
      const stemLabel = options.stemType === 'topic' ? "Chủ đề STEM" : "Tích hợp STEM";
      stemContext = `
      =========================================================
      🔬 YÊU CẦU TÍCH HỢP BÀI HỌC STEM / CHỦ ĐỀ STEM (THEO QUY ĐỊNH BỘ GD&ĐT):
      1. TÊN BÀI HỌC: Vẫn ghi tên bài dạy chuẩn nhưng mở ngoặc: (${stemLabel})
         Ví dụ: # BÀI 5: ĐỊNH DẠNG VĂN BẢN VÀ BẢNG BIỂU (${stemLabel})
      2. HOẠT ĐỘNG STEM TRONG TIẾN TRÌNH:
         - Nội dung hướng dẫn tổ chức hoạt động STEM (GV giao thử thách, HS thiết kế chế tạo sản phẩm, quy trình kỹ thuật/khoa học/công nghệ/toán) BẮT BUỘC ĐƯỢC ĐẶT TẠI CỘT 1 ("Tổ chức thực hiện") của Hoạt động Vận dụng; sản phẩm kết quả tương ứng đặt ở Cột 2 ("Sản phẩm").
         - Trong Cột 1 của Hoạt động Vận dụng, nêu rõ bằng chữ màu đỏ: <span style="color: red;">*Tích hợp STEM: [Thử thách/Nhiệm vụ thiết kế sản phẩm của HS, Tiêu chí đánh giá sản phẩm]</span>.
      =========================================================
      `;
  }

  const isEnglishPrompt = info.isEnglish 
    ? "- Yêu cầu đặc biệt: BẮT BUỘC TRẢ VỀ GIÁO ÁN BẰNG NGÔN NGỮ TIẾNG ANH (ENGLISH). Toàn bộ nội dung, tiêu đề, các bước, hoạt động đều phải được dịch và trình bày bằng tiếng Anh." 
    : "";

  let nlsFrameworkContext = "";
  if (effectiveNLS) {
      nlsFrameworkContext = `
  DỮ LIỆU THAM CHIẾU KHUNG NĂNG LỰC SỐ (Chỉ sử dụng khi KHÔNG CÓ file PPCT hoặc để hiểu rõ mã năng lực trong PPCT):
  ${NLS_FRAMEWORK_DATA}
  `;
  }

  let atmContext = "";
  if (options.integrateATM) {
      atmContext = buildAtmFrameworkContext(info.subject, info.grade, {
        selectedAtmGroups: options.selectedAtmGroups,
        atmSyncMode: options.atmSyncMode,
        appendixMatch,
        useRedHtmlSpan: true
      });
  }

  const activeIntegrations: string[] = [];
  if (options.integrateNLS) activeIntegrations.push("Năng lực số (NLS)");
  if (options.integrateATM) activeIntegrations.push("An toàn mạng toàn diện (ATM trong NLS)");
  if (options.integrateAI) activeIntegrations.push("Năng lực Trí tuệ nhân tạo (AI)");
  if (options.integrateDisability) activeIntegrations.push("Giáo dục hòa nhập (HS khuyết tật)");
  if (options.integrateGDQPAN) activeIntegrations.push("Giáo dục quốc phòng và an ninh (GDQP-AN)");
  if (options.integrateSTEM) activeIntegrations.push(options.stemType === 'topic' ? "Chủ đề STEM" : "Tích hợp STEM");

  const activeListStr = activeIntegrations.length > 0 ? activeIntegrations.join(", ") : "KHÔNG TÍCH HỢP LOẠI NÀO (Chỉ chuẩn hóa kế hoạch bài dạy theo Phụ lục 4)";
  const isNoTableLayout = options.layoutFormat === 'no_table';

  let userPromptText = `
  ${nlsFrameworkContext}
    THÔNG TIN BÀI HỌC (CHỈ ĐỂ THAM KHẢO, NẾU LỆCH VỚI GIÁO ÁN GỐC THÌ PHẢI THEO GIÁO ÁN GỐC):
    ${info.subject ? `- Môn học: ${info.subject}` : '- Môn học: (Tính toán tự động)'}
    ${info.grade ? `- Khối lớp: ${info.grade}` : '- Khối lớp: (Tính toán tự động)'}
    ${info.lessonTitle ? `- Tên bài dạy: ${info.lessonTitle}` : ''}
    ${info.duration ? `- Số tiết: ${info.duration}` : ''}
    ... (Các thông tin này chỉ là thông tin người dùng điền ngắn gọn, GIÁO ÁN GỐC (nếu có) luôn luôn là ưu tiên tối đa).
    ${isEnglishPrompt}
    
    =========================================================
    🚨 YÊU CẦU QUAN TRỌNG VỀ GIỮ NGUYÊN THÔNG TIN GỐC, BẢO TOÀN HÌNH VẼ & CẤU TRÚC PHÁP QUY:
    - BẠN BẮT BUỘC PHẢI DỰA VÀO "NỘI DUNG GIÁO ÁN GỐC" BÊN DƯỚI ĐỂ LÀM KHUNG CHUẨN KHI CHỈNH SỬA.
    - BẮT BUỘC GIỮ NGUYÊN TÊN BÀI HỌC, ĐỀ TÀI, MÔN HỌC, LỚP HỌC của "NỘI DUNG GIÁO ÁN GỐC".
    - TUYỆT ĐỐI KHÔNG ĐƯỢC TỰ SUY DIỄN, tự sáng tác hoặc lấy tên bài học từ Dữ liệu bổ sung (PPCT / Bảng AI) để thay thế bài học gốc.
    - 🚨 BẢO TOÀN 100% HÌNH VẼ, HÌNH ẢNH, SƠ ĐỒ GỐC (BẮT BUỘC TUYỆT ĐỐI):
      * Tất cả các hình vẽ, hình ảnh, sơ đồ trong giáo án gốc có mã [HINHANHGOC_1], [HINHANHGOC_2]... hoặc [HINH_ANH_GOC_1], [IMG1]... BẮT BUỘC PHẢI GIỮ NGUYÊN 100% VỊ TRÍ VÀ NGUYÊN MÃ ĐỊNH DANH ĐÓ trong bảng hoạt động hoặc trong các bước thực hiện của giáo án mới (ưu tiên ghi dưới dạng [HINHANHGOC_1], [HINHANHGOC_2]...).
      * TUYỆT ĐỐI KHÔNG ĐƯỢC XÓA BỎ, KHÔNG ĐƯỢC THAY ĐỔI MÃ, KHÔNG ĐƯỢC BỎ QUÊN.
      * 🚨 ${isNoTableLayout ? 'VỊ TRÍ ĐẶT HÌNH ẢNH BẮT BUỘC (KHÔNG CHIA CỘT):' : 'VỊ TRÍ ĐẶT HÌNH ẢNH BẮT BUỘC TRONG BẢNG 2 CỘT:'}
        ${isNoTableLayout ? `- TẤT CẢ CÁC BỨC TRANH, HÌNH VẼ, HÌNH ẢNH, SƠ ĐỒ HỌC LIỆU BẮT BUỘC ĐẶT TRONG MỤC **c) Sản phẩm:** (phía trên bài giải tương ứng), TUYỆT ĐỐI KHÔNG để ở mục **d) Tổ chức thực hiện:**!` : `- TẤT CẢ CÁC BỨC TRANH, HÌNH VẼ, HÌNH ẢNH, SƠ ĐỒ HỌC LIỆU (minh họa SGK, hình học, thí nghiệm, tranh ảnh đề bài...) BẮT BUỘC ĐẶT Ở CỘT 2 ("Sản phẩm")!
        - CỘT 1 ("Tổ chức thực hiện") CHỈ DÀNH CHO các bước tổ chức của giáo viên và học sinh (Bước 1: Chuyển giao nhiệm vụ, Bước 2: Thực hiện nhiệm vụ, Bước 3: Báo cáo, thảo luận, Bước 4: Kết luận, nhận định). TUYỆT ĐỐI CẤM KHÔNG ĐỂ HÌNH VẼ, TRANH ẢNH Ở CỘT 1 ("Tổ chức thực hiện")!
        - CỘT 2 ("Sản phẩm") BẮT BUỘC CHỨA CÁC BỨC TRANH, HÌNH VẼ HỌC LIỆU tương ứng với nội dung/bài tập của hoạt động đó, dùng cú pháp: <br>[HINHANHGOC_1]<br> cùng với câu trả lời, lời giải chi tiết, kết quả của học sinh.
        - TUYỆT ĐỐI CẤM KHÔNG ĐỂ HÌNH ẢNH Ở NGOÀI BẢNG, KHÔNG TẠO TRANG RIÊNG CHO HÌNH VẼ. Khi đặt hình trong ô bảng 2 cột, hãy dùng cú pháp: <br>[HINHANHGOC_1]<br>.`}
    - KẾ HOẠCH BÀI DẠY (PHỤ LỤC 4) XÂY DỰNG THEO BÀI HỌC HOÀN CHỈNH. TUYỆT ĐỐI KHÔNG GHI NGÀY SOẠN, NGÀY GIẢNG. Thứ tự tiết ghi theo Phụ lục 3, sau hoạt động đầu tiên của mỗi tiết.
    - PHẦN MỤC TIÊU:
      1. Kiến thức: YCCĐ theo chương trình GDPT 2018.
      2. Năng lực: TUYỆT ĐỐI KHÔNG GHI NĂNG LỰC CHUNG. CHỈ CÓ:
         - a) Năng lực đặc thù (hoặc Năng lực môn học)
         ${effectiveNLS ? `- b) Năng lực số (NLS): ĐÃ CÓ TIÊU ĐỀ NÊN TUYỆT ĐỐI KHÔNG GHI LẶP LẠI chữ "Tích hợp năng lực số:". Ghi TRỰC TIẾP nội dung chỉ báo bằng chữ màu đỏ: <span style="color: red;">*[Nội dung chỉ báo & yêu cầu cần đạt] (Mã chỉ báo)*</span>.${options.integrateATM ? ' Khi có ATM ghi rõ dòng: <span style="color: red;">*ATM[Số] - [Mã NLS]: [YCCĐ An toàn mạng theo cấu trúc A-B-C khớp Phụ lục 3]*</span>.' : ''}` : ''}
         ${options.integrateAI ? `- ${effectiveNLS ? 'c)' : 'b)'} Năng lực trí tuệ nhân tạo (AI): ĐÃ CÓ TIÊU ĐỀ NÊN TUYỆT ĐỐI KHÔNG GHI LẶP LẠI chữ "Tích hợp năng lực AI:". Ghi TRỰC TIẾP nội dung bằng chữ màu đỏ: <span style="color: red;">*[Mã YCCĐ] [Nội dung YCCĐ cụ thể]*</span>.` : ''}
      3. Phẩm chất: Các phẩm chất cốt lõi gắn liền với bài học (Chăm chỉ, Trung thực, Trách nhiệm...).
      ${options.integrateDisability ? `* 🚨 VỊ TRÍ GIÁO DỤC HÒA NHẬP: Đặt ở CUỐI CÙNG của mục "3. Phẩm chất:" (sau khi đã liệt kê xong các phẩm chất):\n<span style="color: red;">*Tích hợp giáo dục hòa nhập:\n${info.selectedDisabilities?.map(d => `         - ${DISABILITY_PEDAGOGICAL_GUIDELINES[d]?.name || `HS khuyết tật ${d}`}: [Mục tiêu điều chỉnh riêng]`).join('\n') || '         - HS khuyết tật: [Mục tiêu điều chỉnh]*'}*</span>` : ''}
    - PHẦN THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU: Phải giống với Phụ lục 1 và 3 theo danh mục Thông tư 38 của Bộ GD&ĐT, chỉ thêm Ti vi (hoặc máy chiếu) vào Phụ lục 4. Trình bày theo 2 mục: 1. Giáo viên (Thiết bị theo TT 38, Ti vi, bài giảng...) và 2. Học sinh (SGK, đồ dùng học tập...) hoặc 1. Thiết bị dạy học; 2. Học liệu.
    - CẤU TRÚC TIẾN TRÌNH HOẠT ĐỘNG:
      ${isNoTableLayout ? `* KHÔNG CHIA CỘT / KHÔNG KẺ BẢNG 2 CỘT -> 🚨 BẮT BUỘC BỎ BẢNG 2 CỘT (kể cả khi giáo án gốc có kẻ bảng 2 cột), trình bày nối tiếp theo 1 luồng văn bản với đủ 4 phần cho 100% các hoạt động: **a) Mục tiêu:**, **b) Nội dung:**, **c) Sản phẩm:** (kèm hình vẽ [HINHANHGOC_...] ở trên bài giải chi tiết), **d) Tổ chức thực hiện:** (gồm 4 bước * **Bước 1..4:**).` : `* CÓ KẺ BẢNG -> 🚨 BẮT BUỘC 100% TẤT CẢ 4 HOẠT ĐỘNG (1. Khởi động, 2. Hình thành kiến thức mới, 3. Luyện tập, 4. Vận dụng) ĐỀU PHẢI TRÌNH BÀY ĐÚNG THEO HÌNH THỨC 2 CỘT MỚI:
        - BỎ HOÀN TOÀN 2 mục "c) Sản phẩm" và "d) Tổ chức thực hiện" (hoặc "c) Tổ chức thực hiện") ở phía trên bảng.
        - Sau mục "**b) Nội dung:**" là KẺ BẢNG 2 CỘT NGAY.
        - TÊN 2 CỘT CỦA BẢNG BẮT BUỘC ĐỔI THÀNH: Cột 1 là "Tổ chức thực hiện" và Cột 2 là "Sản phẩm":
        Cấu trúc mỗi hoạt động gồm:
        **a) Mục tiêu:** ...
        **b) Nội dung:** ...
      | Tổ chức thực hiện | Sản phẩm |
      | :--- | :--- |
      | (Cột 1: Đặt tên chính xác là "Tổ chức thực hiện" gồm đủ 4 bước: **Bước 1: Chuyển giao nhiệm vụ:** [Nhiệm vụ GV giao, bài tập cụ thể]; **Bước 2: Thực hiện nhiệm vụ:** [HS làm bài, GV quan sát hỗ trợ]; **Bước 3: Báo cáo, thảo luận:** [HS trình bày, đối chiếu]; **Bước 4: Kết luận, nhận định:** [GV chốt kiến thức và phương pháp]) | (Cột 2: Đặt tên chính xác là "Sản phẩm" chứa sản phẩm học tập/lời giải chi tiết bài tập/kết quả thực hiện tương ứng) |`}
    - PHẦN DẶN DÒ / HƯỚNG DẪN HỌC Ở NHÀ Ở CUỐI BÀI:
      * BẮT BUỘC dùng tiêu đề dạng: * Hướng dẫn về nhà (TUYỆT ĐỐI KHÔNG DÙNG "IV. HƯỚNG DẪN TỰ HỌC VÀ DẶN DÒ VỀ NHÀ" HAY "IV. ...").
      * Trình bày gồm các mục:
        1. Ôn tập kiến thức: (Nội dung ôn tập kiến thức cốt lõi)
        2. Bài tập về nhà: (Bài tập cụ thể trong SGK/SBT hoặc bài tập ứng dụng)
        3. Chuẩn bị bài mới: (Nội dung bài tiếp theo cần đọc trước)
    =========================================================
    `;
    
    if (!info.isAutoGenerate && cleanContent) {
        userPromptText += `
    ------------- ĐÂY LÀ TÀI LIỆU CỐT LÕI MANG TÍNH QUYẾT ĐỊNH -------------
    NỘI DUNG GIÁO ÁN GỐC CẦN SỬA:
    ${cleanContent}
    --------------------------------------------------------------------------
        `;
    }

    userPromptText += `
    CÁC DỮ LIỆU BỔ SUNG ĐỂ TÍCH HỢP:
    ${distributionContext}

    ${atmContext}

    ${aiTableContext}

    ${manualContext}
    
    ${disabilityContext}
    
    ${gdqpanContext}

    ${stemContext}
    `;

    let filteredGDQPAN = GDQPAN_DATA;
    if (options.integrateGDQPAN && info.grade) {
        const gradeNum = Number(info.grade);
        const gradeStr = `Lớp ${info.grade}`;
        const lines = GDQPAN_DATA.split('\n');
        const matchedLine = lines.find(l => l.startsWith(`- ${gradeStr}:`));
        let capHoc = "";
        if (gradeNum <= 5) capHoc = "Chủ đề chung (Lớp 1-5):";
        else if (gradeNum <= 9) capHoc = "Chủ đề chung (Lớp 6-9):";
        else capHoc = "Chủ đề chung (Lớp 10-12):";
        const chungLine = lines.find(l => l.includes(capHoc));
        if (matchedLine || chungLine) {
            filteredGDQPAN = `[DỮ LIỆU TÍCH HỢP GDQPAN CHO ${gradeStr}]\n${chungLine ? chungLine : ''}\n${matchedLine ? matchedLine : ''}`;
        }
    }

    if (options.integrateGDQPAN) {
       userPromptText += `\n${filteredGDQPAN}\n`;
    }

    userPromptText += `
    [QUY CHUẨN KẾ HOẠCH BÀI DẠY (PHỤ LỤC 4) & TIẾN TRÌNH HOẠT ĐỘNG]
    - Tuân thủ chuẩn sư phạm, CHỈ TÍCH HỢP ĐÚNG CÁC LOẠI ĐÃ ĐƯỢC CHỌN: ${activeListStr}. TUYỆT ĐỐI KHÔNG TÍCH HỢP LAN MAN BẤT KỲ LOẠI NÀO NGOÀI DANH SÁCH NÀY.
    - Cấu trúc tiến trình dạy học:
    ${isNoTableLayout ? `
      * HÌNH THỨC KHÔNG CHIA CỘT / KHÔNG KẺ BẢNG 2 CỘT (4 PHẦN NỐI TIẾP CHO MỖI HOẠT ĐỘNG):
      🚨 TUYỆT ĐỐI CẤM KẺ BẢNG 2 CỘT (cấm dùng "| Tổ chức thực hiện | Sản phẩm |" hoặc "| Hoạt động... | Kết quả... |"), kể cả khi GIÁO ÁN GỐC đang chia 2 cột — BẮT BUỘC chuyển toàn bộ sang dạng văn bản 1 luồng (a, b, c, d):
      **a) Mục tiêu:** ...
      **b) Nội dung:** ...
      **c) Sản phẩm:** [Toàn bộ nội dung kiến thức, kết quả, lời giải chi tiết các bài tập và hình vẽ [HINHANHGOC_...]]
      **d) Tổ chức thực hiện:**
      * **Bước 1: Chuyển giao nhiệm vụ:** [Nhiệm vụ GV giao & HS tiếp nhận]
      * **Bước 2: Thực hiện nhiệm vụ:** [HS thực hiện, thảo luận; GV quan sát hỗ trợ]
      * **Bước 3: Báo cáo, thảo luận:** [HS trình bày bảng/báo cáo, cả lớp theo dõi, nhận xét, đối chiếu]
      * **Bước 4: Kết luận, nhận định:** [GV chốt kiến thức và phương pháp]
    ` : `
      * HÌNH THỨC KẺ BẢNG 2 CỘT (CHUẨN HÌNH THỨC MỚI):
      🚨 BẮT BUỘC 100% CÁC HOẠT ĐỘNG (Hoạt động 1: Khởi động, Hoạt động 2: Hình thành kiến thức mới, Hoạt động 3: Luyện tập, Hoạt động 4: Vận dụng) ĐỀU PHẢI TRÌNH BÀY ĐÚNG THEO HÌNH THỨC:
      - BỎ 2 mục "c) Sản phẩm" và "d) Tổ chức thực hiện" ở phía trên bảng.
      - Sau mục "**b) Nội dung:**" là KẺ BẢNG 2 CỘT NGAY.
      - TÊN 2 CỘT CỦA BẢNG BẮT BUỘC LÀ: Cột 1 là "Tổ chức thực hiện" và Cột 2 là "Sản phẩm":
      Mỗi hoạt động gồm các phần:
      **a) Mục tiêu:** ...
      **b) Nội dung:** ...
      | Tổ chức thực hiện | Sản phẩm |
      | :--- | :--- |
      | Gồm 4 bước (chỉ đặt ở Cột 1, đúng 1 dấu * + in đậm tên bước): * **Bước 1: Chuyển giao nhiệm vụ:** [Nhiệm vụ GV giao & HS tiếp nhận]<br>* **Bước 2: Thực hiện nhiệm vụ:** [HS thực hiện, thảo luận; GV quan sát hỗ trợ]<br>* **Bước 3: Báo cáo, thảo luận:** [HS trình bày bảng/báo cáo, cả lớp theo dõi, nhận xét, đối chiếu]<br>* **Bước 4: Kết luận, nhận định:** [GV chốt kiến thức và phương pháp] | Toàn bộ sản phẩm, lời giải chi tiết các bài tập, câu trả lời đầy đủ của HS (TUYỆT ĐỐI KHÔNG để Bước 1..4 hay các câu hành động như "- HS tiếp nhận nhiệm vụ...", "- HS thảo luận...", "- HS trình bày bảng...", "- HS cả lớp theo dõi, đối chiếu..." ở cột này) |
    `}
    - VỊ TRÍ TÍCH HỢP (BẮT BUỘC TUYỆT ĐỐI): Mọi nội dung tích hợp (NLS, An toàn mạng ATM, Năng lực AI, STEM, GDQP-AN, HS khuyết tật) trong các hoạt động dạy học BẮT BUỘC phải được đưa đầy đủ (KHÔNG ĐƯỢC BỎ SÓT) ${isNoTableLayout ? 'vào mục **d) Tổ chức thực hiện:** — gắn trực tiếp vào bước thực hiện (Bước 1..4) tương ứng, dùng chữ màu đỏ <span style="color: red;">*Tích hợp...</span>; TUYỆT ĐỐI CẤM đặt nội dung tích hợp vào mục **c) Sản phẩm:**.' : 'vào CỘT 1 ("Tổ chức thực hiện") của bảng 2 cột — gắn liền vào hành động của GV/HS, dùng chữ màu đỏ <span style="color: red;">*Tích hợp...</span>; TUYỆT ĐỐI CẤM đặt nội dung tích hợp vào Cột 2 ("Sản phẩm").'}
    - KHÔNG chia thời lượng từng hoạt động.
    - BẢNG CON / BẢNG SỐ LIỆU / BIỂU ĐỒ TRANH NẰM TRONG CỘT: Bắt buộc dùng HTML \`<table><tr><td>...</td></tr></table>\` với \`style="font-size: 10pt; width: 100%;"\`. TUYỆT ĐỐI KHÔNG dùng ký tự markdown | | | bên trong bảng 2 cột vì sẽ làm biến dạng cấu trúc 2 cột.
      + 🚨 KHÔNG ĐÓNG KHUNG BẢNG CHO BÀI TẬP CÓ HÌNH VẼ + LỜI GIẢI: Nếu một bài tập/ví dụ (như phần Vận dụng, Luyện tập, Bài 9.8, 9.9, 9.10...) vừa có hình vẽ minh họa vừa có bài giải (kể cả khi giáo án gốc xếp cạnh nhau 2 cột), TUYỆT ĐỐI KHÔNG đóng khung thành bảng con \`<table>\` hay \`| |\`; bắt buộc đặt hình vẽ \`[HINHANHGOC_...]\` LÊN TRÊN trước, sau đó mới đến lời giải chi tiết BÊN DƯỚI.
      + 🚨 BẢO TOÀN 100% BẢNG THỐNG KÊ VÀ BIỂU ĐỒ TRANH TRONG GIÁO ÁN GỐC: Mọi bảng con \`<table>...</table>\` và biểu đồ tranh (gồm từng hàng đối tượng và số lượng mã \`[HINHANHGOC_...]\` lặp lại đúng từng hàng kèm chú thích "Mỗi [HINHANHGOC_...] ứng với ...") BẮT BUỘC phải giữ nguyên đầy đủ 100% các hàng/cột và số lượng biểu tượng bằng thẻ HTML \`<table>...</table>\`, TUYỆT ĐỐI KHÔNG tóm tắt thành câu văn!
    - BẢNG ĐỘC LẬP: Bắt buộc dùng Markdown Table.
    - CÔNG THỨC TOÁN HỌC & KHOA HỌC (CHUẨN LATEX 100% TƯƠNG THÍCH MATHTYPE):
      + BẮT BUỘC 100% tất cả các công thức toán, biểu thức, biến số ($x$, $y$, $z$, $a$, $b$, $c$), điểm ($A$, $B$, $C$, $\\Delta ABC$), phân số ($\\frac{a}{b}$), căn bậc hai ($\\sqrt{x}$), số mũ ($x^2$), chỉ số dưới ($x_0$, $y_0$, $x_1$, $x_2$), hệ phương trình ($\\begin{cases} ax+by=c \\ a'x+b'y=c' \\end{cases}$), góc ($\\widehat{ABC}$, $\\widehat{A}$), độ ($^\\circ$), véc-tơ ($\\vec{u}$, $\\overrightarrow{AB}$), ký hiệu hình học ($\\parallel$, $\\perp$), tập hợp ($\\in$, $\\notin$, $\\subset$, $\\cap$, $\\cup$, $\\emptyset$, $\\mathbb{R}$, $\\mathbb{N}$), quan hệ so sánh ($\\le$, $\\ge$, $\\neq$, $\\approx$), phép toán ($\\times$, $\\cdot$, $\\div$, $\\pm$) PHẢI viết bằng cú pháp LaTeX chuẩn đặt trong cặp dấu $...$ (nội dòng) hoặc $$...$$ (độc lập) để giáo viên có thể chuyển đổi trực tiếp sang MathType trong Word bằng 1 phím tắt Alt+\\ mà không bao giờ bị lỗi.
      + 🚨 CẤM TUYỆT ĐỐI VIẾT PHÂN SỐ VÀ BẤT ĐẲNG THỨC BẰNG TEXT THÔ:
        * CẤM viết phân số bằng dấu gạch chéo thô (như 2024/1000, 24/1000, -2022/2023, 1/2). BẮT BUỘC dùng phân số LaTeX trong $...$: ví dụ $\\frac{2024}{1000} = 2 + \\frac{24}{1000} > 1,9$ hoặc $-\\frac{2022}{2023} = -1 + \\frac{1}{2023} > -1,1$ hoặc $\\frac{1}{2}$.
        * CẤM viết bất đẳng thức hoặc so sánh bằng Unicode thô (như a≤50, b≤50, x≥0, x≠3). BẮT BUỘC dùng cú pháp LaTeX trong $...$: ví dụ $a \\le 50$, $b \\le 50$, $x \\ge 0$, $x \\neq 3$.
      + 🚨 PHỤC HỒI CÔNG THỨC MATHTYPE BỊ LỖI: Khi thấy "[CÔNG_THỨC_TOÁN: MathType]", "EMBED Equation.DSMT4", "Equation.DSMT4", "Equation.3" hoặc công thức bị mất từ file Word cũ, AI BẮT BUỘC dựa vào ngữ cảnh bài dạy để PHỤC HỒI LẠI TOÀN BỘ CÔNG THỨC TOÁN CHUẨN LATEX (ví dụ: bài Hệ hai phương trình bậc nhất hai ẩn thì phục hồi $\\begin{cases} ax + by = c \\\\ a'x + b'y = c' \\end{cases}$, $(x_0; y_0)$, $ax+by=c$,...). TUYỆT ĐỐI KHÔNG ĐƯỢC để lại chuỗi "EMBED Equation" hay "DSMT4" trong kết quả trả về!
      + 🚨 QUY TẮC LATEX CHO MATHTYPE: Không để khoảng trắng sát dấu $ (dùng $x + y = 1$, KHÔNG dùng $ x + y = 1 $); Hệ phương trình dùng $\\begin{cases} ... \\end{cases}$; TUYỆT ĐỐI KHÔNG chèn thẻ HTML hoặc dấu markdown bên trong $...$.
      + 🚨 TUYỆT ĐỐI KHÔNG ĐỂ CÔNG THỨC TOÁN / PHÂN SỐ THÀNH ẢNH: Tất cả phân số, biểu thức đại số, phép tính toán học (kể cả chuỗi phép tính nhiều bước liên tiếp, ví dụ: $-\\frac{5}{7} - \\frac{8}{21} = -\\frac{15}{21} - \\frac{8}{21} = -\\frac{23}{21}$) BẮT BUỘC PHẢI VIẾT BẰNG MÃ LATEX ĐẶT TRONG $...$, TUYỆT ĐỐI CẤM tạo mã [HINHANHGOC_...] hay chèn ảnh cho công thức toán!
      + 🚨 BẢO TOÀN 100% HÌNH VẼ MINH HỌA, SƠ ĐỒ HÌNH HỌC VÀ TRANH ẢNH SGK:
        * BẮT BUỘC giữ nguyên và đặt đầy đủ các mã hình vẽ minh họa [HINHANHGOC_1], [HINHANHGOC_2]... từ giáo án gốc hoặc trang SGK vào đúng hoạt động tương ứng và ${isNoTableLayout ? 'ĐẶT TRONG MỤC **c) Sản phẩm:**.' : 'BẮT BUỘC ĐẶT TẠI CỘT 2 ("Sản phẩm").'}
        * TUYỆT ĐỐI KHÔNG ĐƯỢC XÓA BỎ các hình vẽ minh họa thực tế, sơ đồ hình học (tam giác, góc, đường tròn...), biểu đồ!
        * Chỉ cấm tạo ảnh cho công thức/phân số (công thức/phân số bắt buộc viết bằng LaTeX $...$). Còn TẤT CẢ bức tranh, hình vẽ, sơ đồ minh họa bài học BẮT BUỘC PHẢI GIỮ LẠI [HINHANHGOC_...] ${isNoTableLayout ? 'trong mục **c) Sản phẩm:**' : 'VÀ ĐẶT TRONG CỘT 2 ("Sản phẩm")'}!
    
    [ĐÁNH DẤU TÍCH HỢP - CHỈ TÍCH HỢP ĐÚNG CÁC LOẠI ĐÃ ĐƯỢC CHỌN: ${activeListStr}]
    🚨 QUY TẮC BẮT BUỘC: BẠN CHỈ ĐƯỢC TÍCH HỢP CÁC LOẠI ĐÃ TÍCH CHỌN DƯỚI ĐÂY. TUYỆT ĐỐI CẤM KHÔNG ĐƯỢC TỰ Ý TÍCH HỢP LAN MAN BẤT KỲ LOẠI NÀO KHÁC NGOÀI DANH SÁCH:
    ${effectiveNLS ? `- NLS${options.integrateATM ? ' & ATM' : ''}: <span style="color: red;">*Tích hợp năng lực số: [Nội dung & hành động] (Mã chỉ báo: ...)*</span>${options.integrateATM ? ' và/hoặc <span style="color: red;">*Tích hợp NLS - An toàn mạng (ATM... - Mã ...): [Tình huống giả định/nhiệm vụ thực hành cụ thể]*</span>' : ''}` : '- NLS: KHÔNG TÍCH HỢP (TUYỆT ĐỐI CẤM đưa nội dung, mục tiêu hoặc chỉ báo NLS vào giáo án)'}
    ${options.integrateAI ? '- AI: <span style="color: red;">*Tích hợp năng lực AI: [Nhiệm vụ lồng ghép AI] (Mã chỉ báo: AI_...)*</span>' : '- AI: KHÔNG TÍCH HỢP (TUYỆT ĐỐI CẤM đưa nội dung, mục tiêu hoặc nhiệm vụ AI vào giáo án)'}
    ${options.integrateGDQPAN ? '- GDQPAN: <span style="color: red;">*Tích hợp Lồng ghép GDQP-AN: [Nội dung GDQPAN] (Chủ đề: ...)*</span>' : '- GDQPAN: KHÔNG TÍCH HỢP (TUYỆT ĐỐI CẤM đưa nội dung GDQPAN vào giáo án)'}
    ${options.integrateDisability ? '- HSKT: <span style="color: red;">*Tích hợp giáo dục hòa nhập (HS khuyết tật [Tên dạng khuyết tật]): [Nội dung điều chỉnh riêng biệt]*</span>' : '- HSKT: KHÔNG TÍCH HỢP (TUYỆT ĐỐI CẤM đưa Giáo dục hòa nhập vào giáo án)'}
    ${options.integrateSTEM ? '- STEM: <span style="color: red;">*Tích hợp STEM: [Thử thách/Nhiệm vụ thiết kế]*</span>' : '- STEM: KHÔNG TÍCH HỢP (TUYỆT ĐỐI CẤM đưa nội dung STEM vào giáo án)'}
    - TUYỆT ĐỐI KHÔNG GẠCH CHÂN (KHÔNG DÙNG THẺ <u>).
    - TUYỆT ĐỐI KHÔNG DÙNG DẤU THĂNG (#####, ####, ###) CHO CÁC MỤC a), b), c)... (Dùng in đậm **a) Mục tiêu:**, **b) Nội dung:**...).
    
    [ĐẦU RA - QUY CÁCH THÔNG TƯ 30]
    - Định dạng Markdown chuẩn, chuyên nghiệp, không rác định dạng.
    - KHÔNG có lời dẫn.
${info.isAutoGenerate ? `    - Bắt đầu bằng Heading 1: # TÊN BÀI HỌC ${options.integrateSTEM ? `(${options.stemType === 'topic' ? 'Chủ đề STEM' : 'Tích hợp STEM'})` : ''}\n    - Dòng 2: <center>Môn học: ${info.subject} - Khối: ${info.grade} - Thời lượng: ${info.duration || 'Theo PPCT'}</center>` : `    - Bắt đầu ngay bằng Tên bài học GỐC ${options.integrateSTEM ? `(${options.stemType === 'topic' ? 'Chủ đề STEM' : 'Tích hợp STEM'})` : ''}.`}`;
    
    userPromptText += `
    YÊU CẦU QUAN TRỌNG VỀ LÀM SẠCH KẾT QUẢ CẦN TUÂN THỦ TÍCH CỰC:
    - TUYỆT ĐỐI KHÔNG DÙNG DẤU THĂNG (như #####, ####) ở đầu các tiểu mục.
    - TUYỆT ĐỐI KHÔNG được thêm các thông tin không phải bài giảng vào Tên bài học hoặc đầu trang.
    - TUYỆT ĐỐI KHÔNG ghi tên Nhóm tác giả, Tên người soạn giáo án (ví dụ như SP Tin, Anh Nguyet, Pham Huy, Giáo viên, Tổ chuyên môn...) vào phần đầu hoặc cuối kết quả trả về. Hãy CẮT BỎ hoàn toàn những thông tin rác rưởi này nêú trích xuất từ dữ liệu đầu vào.
    - TUYỆT ĐỐI KHÔNG sinh ra các dòng chỉ chứa toàn dấu chấm (....................) hoặc khoảng trắng kéo dài vô tận. Nếu giáo án gốc có các dòng điền chỗ trống dài (như phần Rút kinh nghiệm), hãy thu gọn chúng lại thành một dòng ngắn hoặc chỉ để lại "...".
    - KHÔNG được đảo vị trí các nội dung nếu không cần thiết.

    [CHECKLIST BẮT BUỘC TRƯỚC KHI XUẤT KẾT QUẢ - TUYỆT ĐỐI KHÔNG BỎ SÓT TÍCH HỢP]:
    - Đang bật các tích hợp: ${activeListStr}.
    - Phần I (Mục tiêu): BẮT BUỘC có đủ tiểu mục & mã chỉ báo tương ứng cho TẤT CẢ các loại đang bật${options.integrateATM ? ' (gồm cả mục Năng lực số VÀ các dòng *ATM... khớp Phụ lục 3)' : ''}.
    - Phần III (Tiến trình dạy học): ${isNoTableLayout ? 'KHÔNG kẻ bảng 2 cột (trình bày nối tiếp 4 mục a, b, c, d), BẮT BUỘC lồng ghép TẤT CẢ các loại đang bật vào mục d) Tổ chức thực hiện (gắn vào Bước 1..4).' : 'BẮT BUỘC lồng ghép TẤT CẢ các loại đang bật vào Cột 1 ("Tổ chức thực hiện") của các hoạt động chính — TUYỆT ĐỐI KHÔNG để trống tích hợp trong Tiến trình dạy học.'}
    - Trong ${isNoTableLayout ? 'mục c) Sản phẩm' : 'cột Sản phẩm'} của các bài tập có hình vẽ (Vận dụng, Luyện tập, Bài 9.7..9.10...): ĐẶT HÌNH VẼ [HINHANHGOC_...] LÊN TRÊN trước, lời giải BÊN DƯỚI, KHÔNG đóng khung bảng con.
    `;

  let filteredImages = info.sgkImagesBase64 || [];

  if (info.isAutoGenerate && filteredImages.length > 20 && info.lessonTitle) {
    if (onProgress) onProgress("Agent 1: Đang đọc Mục lục bằng AI để trích xuất vị trí bài học...");
    try {
      const first5 = filteredImages.slice(0, 5);
      const last5 = filteredImages.slice(-5);
      const tocImages = [...first5, ...last5];

      const tocPrompt = `BẠN LÀ TRỢ LÝ ĐỌC MỤC LỤC SÁCH GIÁO KHOA.
Tên bài học cần tìm: "${info.lessonTitle}"

Dưới đây là hình ảnh các trang đầu và trang cuối của cuốn sách (nơi thường chứa Mục lục).
Hãy tìm bài học trên trong Mục lục, sau đó trả về SỐ TRANG in trên sách (startPage) và trang bắt đầu của bài học tiếp theo (endPage). Nếu là bài cuối, endPage lớn hơn startPage khoảng 5-10 trang.

TRẢ VỀ CHUỖI JSON HỢP LỆ, KHÔNG BỌC TRONG THẺ \`\`\`json, KHÔNG GIẢI THÍCH:
{
  "found": true/false,
  "startPage": số nguyên,
  "endPage": số nguyên
}`;

      let tocParts: any[] = [{ text: tocPrompt }];
      tocImages.forEach((b64) => {
          const mimeType = b64.startsWith("data:image/png") ? "image/png" : "image/jpeg";
          const data = b64.includes(",") ? b64.split(",")[1] : b64;
          tocParts.push({ inlineData: { data, mimeType } });
      });

      const tocResponse = await withTimeout(
        ai.models.generateContent({
          model: "gemini-2.0-flash",
          contents: tocParts
        }),
        25000,
        "TOC Timeout"
      );

      if (tocResponse && tocResponse.text) {
        const textResp = tocResponse.text.trim().replace(/```json/gi, '').replace(/```/g, '');
        const jsonResult = JSON.parse(textResp);
        
        if (jsonResult.found && typeof jsonResult.startPage === 'number') {
           const startP = jsonResult.startPage;
           const endP = typeof jsonResult.endPage === 'number' && jsonResult.endPage > startP 
                          ? jsonResult.endPage 
                          : startP + 5;
           
           // Giả định offset (sai số giữa số trang và index mảng) tối đa +- 15
           const startIndex = Math.max(0, startP - 15);
           const endIndex = Math.min(filteredImages.length, endP + 10);
           
           filteredImages = filteredImages.slice(startIndex, endIndex);
           if (onProgress) onProgress(`Agent 1: Đã lọc ra ${filteredImages.length} trang sách có liên quan để tiết kiệm Token.`);
           console.log(`[Agent 1 ToC] start: ${startP}, end: ${endP}, startIndex: ${startIndex}, endIndex: ${endIndex}`);
        }
      }
    } catch (e) {
      console.warn("TOC extraction failed", e);
    }
  }

  let parts: any[] = [{ text: userPromptText }];
  
  if (info.isAutoGenerate && filteredImages.length > 0) {
    filteredImages.forEach((base64Str) => {
      const mimeType = base64Str.startsWith("data:image/png") ? "image/png" : "image/jpeg"; 
      const data = base64Str.includes(",") ? base64Str.split(",")[1] : base64Str;
      parts.push({
        inlineData: {
          data: data,
          mimeType: mimeType
        }
      });
    });
  }

  // === CƠ CHẾ CONTEXT CACHING ===
  let cachedContentName = "";

  
  const setupContextCache = async (aiInstance: GoogleGenAI, modelId: string) => {
    if (userPromptText.length > 110000 && !cachedContentName) {
      try {
        console.log(`[Cache] Phát hiện siêu văn bản (${userPromptText.length} ký tự). Đang yêu cầu cung cấp Context Caching...`);
        const cache = await aiInstance.caches.create({
          model: modelId,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            ttl: "3600s",
          },
        });
        cachedContentName = cache.name;
        console.log(`[Cache] Tạo Context Caching thành công: ${cachedContentName}.`);
      } catch (cacheErr) {
        console.warn(`[Cache] Thất bại khởi tạo Context Cache. Tự động dùng luồng xử lý thông thường...`);
      }
    }
  };

  let lastProgressEmit = 0;
  let pendingProgressTimer: ReturnType<typeof setTimeout> | undefined;
  const emitProgress = (previewText: string, force = false) => {
    if (!onProgress) return;
    const now = Date.now();
    if (force || now - lastProgressEmit >= 200) {
      if (pendingProgressTimer !== undefined) {
        clearTimeout(pendingProgressTimer);
        pendingProgressTimer = undefined;
      }
      lastProgressEmit = now;
      onProgress(previewText);
    } else if (pendingProgressTimer === undefined) {
      pendingProgressTimer = setTimeout(() => {
        pendingProgressTimer = undefined;
        lastProgressEmit = Date.now();
        onProgress(previewText);
      }, 200);
    }
  };

  const callModel = async (modelId: string) => {
    await setupContextCache(ai, modelId);
    
    const requestConfig: any = {
       temperature: 0.2
    };
    if ((modelId.includes("2.5-flash") || modelId.includes("3.")) && !modelId.includes("pro")) {
      requestConfig.thinkingConfig = {
        thinkingBudget: 1024
      };
    }
    
    if (cachedContentName) {
       requestConfig.cachedContent = cachedContentName;
    } else {
       requestConfig.systemInstruction = SYSTEM_INSTRUCTION;
    }

    let text = "";
    try {
      const responseStream = await withTimeout(
        ai.models.generateContentStream({
          model: modelId,
          config: requestConfig,
          contents: cachedContentName 
            ? "Xin hãy tạo giáo án phối hợp tối ưu hóa năng lực theo thông tin đã set ở Cache." 
            : parts,
        }),
        25000,
        `Kết nối streaming tới ${modelId} quá thời gian (25s).`
      );
      
      const iterator = responseStream[Symbol.asyncIterator]();
      let lastNonEmptyChunkAt = Date.now();
      while (true) {
        const nextStep = await withTimeout(
          iterator.next(),
          30000,
          `Phản hồi streaming từ ${modelId} bị gián đoạn quá lâu (30s).`
        );
        if (nextStep.done) break;
        const chunk = nextStep.value;
        if (chunk?.text) {
            lastNonEmptyChunkAt = Date.now();
            text += chunk.text;
            if (onProgress) {
                let previewText = text.replace(/^[ \t]*-[ \t]+([a-zA-Z]+\.|[0-9]+\.|[a-zA-Z]+\))/gmi, '$1');
                emitProgress(previewText);
            }
        } else if (Date.now() - lastNonEmptyChunkAt > 45000) {
            throw new Error(`Phản hồi streaming từ ${modelId} không có dữ liệu mới quá lâu (45s).`);
        }
      }
    } catch (streamErr) {
      if (pendingProgressTimer !== undefined) {
        clearTimeout(pendingProgressTimer);
        pendingProgressTimer = undefined;
      }
      const { isFatalAuth, isNotFound } = classifyGeminiError(streamErr);
      if (isFatalAuth || isNotFound || text.trim().length <= 800) {
        throw streamErr;
      }
      console.warn(`[Stream] Model ${modelId} dừng giữa chừng nhưng đã nhận ${text.length} ký tự, sử dụng kết quả hiện có.`);
    } finally {
      if (pendingProgressTimer !== undefined) {
        clearTimeout(pendingProgressTimer);
        pendingProgressTimer = undefined;
      }
    }

    text = text.replace(/^[ \t]*-[ \t]+([a-zA-Z]+\.|[0-9]+\.|[a-zA-Z]+\))/gmi, '$1');
    
    // Rút gọn các dòng chứa quá nhiều dấu chấm, gạch dưới (hạn chế AI sinh hàng trăm trang)
    text = text.replace(/(?:[._…]\s*){15,}/g, '...');

    // 🚨 CHUYỂN ĐỔI TOÀN DIỆN CÔNG THỨC TOÁN HỌC SANG CHUỖI LATEX CHUẨN THAY VÌ HÌNH ẢNH
    // Đảm bảo 100% công thức, phân số, phương trình được định dạng LaTeX đồng bộ, không bị sót dạng ảnh
    text = ensureFormulasAreProperLatex(text);

    // BẮT BUỘC BÔI ĐỎ 100% CÁC ĐOẠN TÍCH HỢP VÀ GẮN MÃ CHỈ BÁO
    // Tìm mã chỉ báo NLS/AI từ phần Mục tiêu (nếu có)
    const nlsCodeMatch = text.match(/(?:Mã chỉ báo|Mã YCCĐ)[\s:]*([0-9a-zA-Z._,\s-]+)\)/i) || text.match(/\[([A-Z]{2,4}_[0-9a-zA-Z._-]+)\]/i);
    const discoveredCode = nlsCodeMatch ? nlsCodeMatch[1].trim() : '';

    const integrationKeywords = [
      'Tích hợp NLS - An toàn mạng',
      'Tích hợp an toàn mạng',
      'Tích hợp năng lực số',
      'Tích hợp năng lực AI',
      'Tích hợp giáo dục hòa nhập',
      'Tích hợp GDQP-AN',
      'Tích hợp GDQP',
      'Tích hợp Giáo dục quốc phòng',
      'Tích hợp STEM',
      'Tích hợp Lồng ghép',
      'Tích hợp đạo đức',
      'Tích hợp kĩ năng sống',
      'Tích hợp kỹ năng sống',
      'Tích hợp môi trường',
      'Tích hợp biển đảo'
    ];

    integrationKeywords.forEach(kw => {
      // Tìm các đoạn tích hợp chưa được bọc thẻ span màu đỏ
      const regex = new RegExp(`(?<!<span[^>]*style="[^"]*color:\\s*red[^"]*"[^>]*>)(?:\\*+)?(${kw}[^\\n\\r<*|]+)(?:\\*+)?`, 'gi');
      text = text.replace(regex, (match, content) => {
        if (match.includes('style="color: red') || match.includes('color="red"')) return match;
        let clean = content.trim().replace(/^\*+|\*+$/g, '');
        if (kw.includes('năng lực số') && !clean.toLowerCase().includes('chỉ báo') && discoveredCode) {
          clean += ` (Mã chỉ báo: ${discoveredCode})`;
        }
        return `<span style="color: red;">*${clean}*</span>`;
      });
    });

    // Bôi đỏ các dòng ATM1–ATM8 (VD: ATM1 - 1.1.TC1b: ...) nếu chưa được bọc thẻ span màu đỏ
    text = text.replace(/(?<!<span[^>]*>)(?:^\s*[\-\*•]?\s*\*?)(ATM\s*[1-8]\s*[-–—]\s*\d\.\d\.[^\n\r<*|]+)(?:\*+)?/gmi, (_m, content) => {
      const clean = content.trim().replace(/^\*+|\*+$/g, '');
      return `<span style="color: red;">*${clean}*</span>`;
    });

    // Khôi phục bảng Biểu đồ tranh gốc (<table> chứa icon + chú thích) trước khi kiểm tra ảnh sót
    text = restoreDroppedPictogramTables(
      text,
      cleanContent,
      options.layoutFormat === 'no_table',
      (tag) => Boolean(lookupCachedImage(tag)?.isPictogramIcon)
    );

    // BẢO TOÀN 100% HÌNH VẼ GỐC: Kiểm tra tất cả ảnh học liệu THỰC SỰ trong cache và khôi phục các thẻ bị AI bỏ sót
    const validEduImages = getUniqueValidEducationalImages();
    if (validEduImages.length > 0) {
      const missingTags = validEduImages
        .filter(({ num, tag }) => {
          if (text.includes(tag)) return false;
          if (num !== null) {
            const numTagRe = new RegExp(`\\[(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|SƠ_ĐỒ|SO_DO|TRANH)[_\\s#:.-]*${num}\\b`, 'i');
            if (numTagRe.test(text)) return false;
          }
          return true;
        })
        .map(v => v.tag);

      if (missingTags.length > 0) {
        if (options.layoutFormat !== 'no_table') {
          const imgBlock = missingTags.join('<br>');
          const updated = text.replace(/(\|\s*:---+\s*\|\s*:---+\s*\|\s*\r?\n\|[^\n|]+\|)([^|\n]*)(\|)/i, `$1 ${imgBlock}<br>$2$3`);
          text = updated !== text ? updated : `${text}\n\n${missingTags.join('\n\n')}`;
        } else {
          const updated = text.replace(/(\*\*c\)\s*Sản\s*phẩm:[^\n]*)/i, `$1\n${missingTags.join('\n')}`);
          text = updated !== text ? updated : `${text}\n\n${missingTags.join('\n\n')}`;
        }
      }
    }

    // Đảm bảo tất cả các hoạt động (đặc biệt Luyện tập và Vận dụng) đều nằm trong bảng 2 cột và không bị vỡ hàng
    if (options.layoutFormat !== 'no_table') {
      text = ensureAllActivitiesInTwoColumnTable(text);
      // Bỏ hoàn toàn các mục c) Sản phẩm và d) Tổ chức thực hiện trước bảng theo đúng hình thức Ảnh 2 (không xóa nếu chứa dòng Tích hợp)
      text = text.replace(/(?:\n|^)[ \t]*(?:\*\*)?[cd]\s*[\)\.:\-][ \t]*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình\s*hoạt\s*động)[ \t]*:?[ \t]*(?!.*Tích\s*hợp)[^\n|]*(?=\n|$)/gi, '');
      // Chuẩn hóa dòng tiêu đề bảng thành: | Tổ chức thực hiện | Sản phẩm |
      text = text.replace(/\|\s*(?:Hoạt\s*động\s*của\s*GV\s*và\s*HS\s*(?:\([^)]*\))?|Hoạt\s*động\s*của\s*giáo\s*viên\s*và\s*học\s*sinh|Tổ\s*chức\s*thực\s*hiện|Tổ\s*chức\s*hoạt\s*động)\s*\|\s*(?:Sản\s*phẩm\s*dự\s*kiến|Sản\s*phẩm\s*học\s*tập|Sản\s*phẩm|Kết\s*quả\s*hoạt\s*động|Kết\s*quả)\s*\|/gi, '| Tổ chức thực hiện | Sản phẩm |');
      // Chuyển toàn bộ các bức tranh, hình vẽ học liệu từ Cột 1 (Tổ chức thực hiện) sang Cột 2 (Sản phẩm)
      text = moveImagesFromToChucToSanPham(text);
    }

    // Chuẩn hóa lần cuối để đảm bảo toàn bộ công thức toán học đều là LaTeX đồng bộ
    text = ensureFormulasAreProperLatex(text);
    text = unwrapImageSolutionLayoutTables(text, (tag) => Boolean(lookupCachedImage(tag)?.isPictogramIcon));
    if (options.layoutFormat === 'no_table') {
      text = convertTwoColumnActivityTablesToNoTable(text);
    }
    text = ensureRequiredIntegrationsInSectionIII(text, {
      integrateNLS: Boolean(options.integrateNLS),
      integrateATM: Boolean(options.integrateATM),
      integrateAI: Boolean(options.integrateAI),
      integrateSTEM: Boolean(options.integrateSTEM),
      integrateGDQPAN: Boolean(options.integrateGDQPAN),
      integrateDisability: Boolean(options.integrateDisability),
    });

    return text.trim();
  };

  try {
    let lastError: any = null;
    let non404Failures = 0;
    
    for (const modelId of models) {
        try {
            console.log(`Đang thử xử lý với model: ${modelId}`);
            let text = await callModel(modelId);
            if (!text) throw new Error("API trả về kết quả rỗng.");
            return text;
        } catch (error: any) {
            console.warn(`Model ${modelId} gặp sự cố hoặc không khả dụng.`, error);
            lastError = error;
            const { isFatalAuth, isNotFound } = classifyGeminiError(error);
            if (isFatalAuth) {
              break;
            }
            if (!isNotFound) {
              non404Failures++;
              if (non404Failures >= 3) {
                break;
              }
            }
        }
    }

    // Format human-friendly error from lastError
    const parseError = (err: any): string => {
      const errStr = typeof err === 'string' ? err : (err?.message || JSON.stringify(err || ''));
      if (errStr.includes("API_KEY_INVALID") || errStr.includes("API key not valid") || errStr.includes("INVALID_ARGUMENT")) {
        return "Khóa API không hợp lệ hoặc đã bị vô hiệu hóa. Vui lòng nhấn nút 'Khóa API' ở góc trên để cập nhật lại API Key mới từ Google AI Studio.";
      }
      if (errStr.includes("quota") || errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED")) {
        return "Khóa API đã hết hạn mức sử dụng (Quota / 429). Vui lòng nhấn nút 'Khóa API' để đổi khóa API khác.";
      }
      if (errStr.includes("404") || errStr.includes("NOT_FOUND") || errStr.includes("not found")) {
        return "Không tìm thấy model hoặc khóa API chưa được cấp quyền truy cập. Vui lòng nhấn nút 'Khóa API' ở góc trên để nhập khóa API cá nhân của bạn.";
      }
      if (errStr.includes("PERMISSION_DENIED") || errStr.includes("403")) {
        return "Khóa API bị từ chối quyền truy cập (Permission Denied). Vui lòng kiểm tra quyền truy cập của mã khóa trên Google AI Studio.";
      }
      return `Lỗi kết nối Gemini API (${err?.message || "Không nhận được phản hồi"}). Vui lòng nhấn nút 'Khóa API' để kiểm tra lại mã khóa.`;
    };

    throw new Error(parseError(lastError));
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    const errStr = error?.message || "";
    if (errStr.includes("API_KEY_INVALID") || errStr.includes("API key not valid") || errStr.includes("INVALID_ARGUMENT")) {
      throw new Error("Khóa API không hợp lệ hoặc đã bị vô hiệu hóa. Vui lòng nhấn nút 'Khóa API' ở góc trên để nhập mã khóa mới.");
    } else if (errStr.includes("quota") || errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED")) {
      throw new Error("Hạn mức API đã đạt giới hạn (Quota / 429). Vui lòng nhấn nút 'Khóa API' để chuyển sang dùng Khóa API cá nhân của bạn.");
    }
    throw new Error(error.message || "Không thể gọi Gemini API. Vui lòng thử lại hoặc kiểm tra lại Khóa API.");
  }
};